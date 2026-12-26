/** The video that plays: its source, position, sound and speed. One <video>
    element stays in use from one video to the next, so fullscreen is kept. */
import { batch, computed, effect, signal } from '@preact/signals'
import type Hls from 'hls.js'
import { showTime } from '../data/actions'
import { channelById, channels, saveSettings, settings } from '../data/library'
import type { VideoDetails } from '../data/types'
import { api, background } from '../lib/api'
import { toast } from '../ui/Toast'
import { canSetVolume } from './device'
import { bufferedEnd, chapterAt, chaptersOf, type Chapter, cueLines, pickTrack, qualityFor, resumeAt, type Track } from './logic'
import { Sponsor } from './sponsor'
import { openStream } from './stream'
import { msg } from '../lib/words'

/** Where a film comes from, that is not a video UnTube downloaded. */
export interface Source {
  /** What there is to choose, the best first, and what it starts with. */
  qualities: () => [string, string][]; first: () => string
  sounds: string[]; tracks: Track[]; chapters: Chapter[]
  /** `stream`: it comes in pieces. */
  at: (quality: string, sound: number, from: number) => { url: string; stream: boolean }
  /** What to try when this quality does not play; the same one may come another way. */
  worse: (quality: string) => string | null
  /** Remembers how far one is, in seconds. */
  keep: (time: number, duration: number) => void
  /** Nobody watches any more. */
  stop: () => void
}

const SAVE_EVERY = 10_000, COUNT_EVERY = 10, STORYBOARD_AGAIN = 5000, STORYBOARD_TRIES = 10
export interface Storyboard { url: string; cols: number; tile_w: number; tile_h: number; interval: number; count: number }
const at = encodeURIComponent
/** The pass opens it for a TV, which plays by itself and is not signed in. */
const withPass = (url: string, v: VideoDetails) => v.pass ? `${url}?pass=${at(v.pass)}` : url
const fileUrl = (v: VideoDetails) => withPass(`/media/${v.file_path.split('/').map(at).join('/')}`, v)

export class Playback {
  readonly video = signal<VideoDetails | null>(null)
  readonly playing = signal(false)
  readonly time = signal(0)
  readonly duration = signal(0)
  readonly buffered = signal(0)
  readonly waiting = signal(false)
  readonly ended = signal(false)
  readonly broken = signal(false)
  readonly volume = signal(1)
  readonly muted = signal(false)
  readonly rate = signal(1)
  readonly quality = signal('original')
  /** The height of the file, 0 while it is not known. */
  readonly height = signal(0)
  readonly storyboard = signal<Storyboard | null>(null)
  readonly tracks = signal<Track[]>([])
  /** Lines of subtitles to show now. */
  readonly lines = signal<string[]>([])
  readonly canPip = signal(false)
  /** Goes up with every jump in the video. */
  readonly jumps = signal(0)
  readonly sponsor = new Sponsor()

  /** Which of its sounds, of a film that has several. */
  readonly sound = signal(0)
  /** Why it does not play, when the server said so. */
  readonly trouble = signal('')

  readonly chapters = computed(() => this.video.value?.source?.chapters ?? chaptersOf(this.video.value?.description, this.duration.value))
  /** The chapter being played, or -1. */
  readonly chapter = computed(() => chapterAt(this.chapters.value, this.time.value))
  readonly track = computed(() => settings.value.show_subtitles ? pickTrack(this.tracks.value, settings.value.subtitle_lang) : undefined)
  readonly id = computed(() => this.video.value?.id)
  /** A channel can have its own speed; otherwise all videos share one. */
  readonly #ownSpeed = computed(() => { const s = Number(channelById.value.get(this.video.value?.channel_id ?? '')?.playback_speed); return s > 0 && s !== 1 ? s : undefined })
  #chosen = signal<number | undefined>(undefined)

  el: HTMLVideoElement | null = null
  /** Goes up with every source, so answers for an older one are ignored. */
  #turn = 0
  #hls: Hls | undefined
  /** Ends what the server does for this. */
  #stream: (() => void) | undefined
  /** Subtitles that were asked for, and what the browser keeps of them. */
  #texts = new Set<string>()
  #kept: string[] = []
  #ready = false
  /** Where this source starts, and where the viewer wants to be by now. */
  #from = 0
  #goal = 0
  #play = true
  #last = 0
  #watched = 0
  #saved = 0
  #savedAt = 0
  #hold = false
  #volumeTimer: ReturnType<typeof setTimeout> | undefined
  #board: ReturnType<typeof setTimeout> | undefined

  attach(el: HTMLVideoElement): () => void {
    this.el = el
    const on: Partial<Record<keyof HTMLMediaElementEventMap | 'leavepictureinpicture', () => void>> = {
      loadedmetadata: this.#loaded, timeupdate: this.#tick, ended: this.#end, volumechange: this.#sound,
      play: () => batch(() => { this.playing.value = true; this.ended.value = false }),
      pause: () => { this.playing.value = false; if (this.#ready && !el.ended) { this.save(); this.#count() } },
      playing: () => { this.waiting.value = false }, canplay: () => { this.waiting.value = false }, waiting: () => { this.waiting.value = true },
      progress: this.#buffer, seeked: () => batch(() => { if (this.#ready) this.time.value = el.currentTime; this.#buffer(); this.jumps.value++ }), seeking: () => this.sponsor.jumped(),
      durationchange: () => { if (el.duration > 0 && Number.isFinite(el.duration)) this.duration.value = el.duration },
      ratechange: () => { if (el.playbackRate > 0) this.rate.value = el.playbackRate },
      error: () => { if (!this.#hls && el.getAttribute('src')) { if (this.video.peek()?.source) this.#worse(); else this.#break() } },
    }
    const names = Object.entries(on)
    names.forEach(([n, f]) => el.addEventListener(n, f))
    const hidden = () => { if (document.visibilityState === 'hidden') { this.save(); this.#count() } }
    const closing = () => { this.save(); this.#count(); this.#stopStream() }
    document.addEventListener('visibilitychange', hidden)
    addEventListener('pagehide', closing)
    this.canPip.value = (navigator as { standalone?: boolean }).standalone !== true
      && ((document.pictureInPictureEnabled && !el.disablePictureInPicture) || typeof (el as { webkitSetPresentationMode?: unknown }).webkitSetPresentationMode === 'function')
    const stops = [
      effect(() => { const v = settings.value.volume; if (canSetVolume && typeof v === 'number' && v >= 0 && v <= 1 && !this.#volumeTimer) el.volume = v }),
      effect(() => { this.id.value; const r = this.#chosen.value ?? this.#ownSpeed.value ?? (Number(settings.value.playback_rate) || 1); el.defaultPlaybackRate = r; el.playbackRate = r; this.rate.value = r }),
      effect(() => { const t = this.track.value; if (t?.later) void this.#fetchText(t) }),
      effect(() => { const id = this.id.value; if (id && !this.video.peek()!.source && this.sponsor.on.value && !this.sponsor.segments.peek().length) void this.sponsor.load(id) }),
    ]
    return () => {
      this.#leave()
      this.#turn++
      stops.forEach(stop => stop())
      names.forEach(([n, f]) => el.removeEventListener(n, f))
      document.removeEventListener('visibilitychange', hidden)
      removeEventListener('pagehide', closing)
      el.pause()
      el.removeAttribute('src')
      el.load() // lets go of the file
      this.el = null
      this.video.value = null
    }
  }

  /** Plays a video, from where it was left. The same video only gets new details. */
  open(v: VideoDetails) {
    const before = this.video.peek()
    if (before?.id === v.id && before.file_path === v.file_path) { this.video.value = v; return }
    this.#leave()
    this.#saved = v.time
    this.#savedAt = Date.now()
    this.#hold = false
    this.sponsor.forget()
    const from = resumeAt(v.time, v.duration)
    batch(() => {
      this.video.value = v; this.time.value = from; this.duration.value = v.duration; this.buffered.value = 0; this.ended.value = false; this.#chosen.value = undefined
      this.height.value = v.height; this.quality.value = v.source ? v.source.first() : qualityFor(settings.peek().playback_quality, v.height); this.sound.value = 0
      this.storyboard.value = null; this.tracks.value = []; this.lines.value = []
    })
    if (this.el && this.quality.peek() !== 'original') { this.el.removeAttribute('src'); this.el.load() } // takes the last video off the screen
    this.#start(from, settings.peek().autoplay !== false)
    this.#extras(v)
  }

  #start(from: number, play: boolean) {
    const el = this.el, v = this.video.peek()
    if (!el || !v) return
    const turn = ++this.#turn, quality = this.quality.peek(), film = v.source?.at(quality, this.sound.peek(), from)
    this.#stopStream(film?.stream)
    this.#ready = false; this.#from = this.#goal = from; this.#play = play; this.#last = from
    batch(() => { this.broken.value = false; this.trouble.value = ''; this.waiting.value = true })
    el.autoplay = play
    if (film) {
      if (!film.stream) { el.src = film.url; el.load(); return }
      el.pause()
      this.#stream = v.source!.stop
      void this.#openStream(el, film.url, turn, true)
      return
    }
    if (quality === 'original') { el.src = fileUrl(v); el.load(); return }
    el.pause()
    this.#stream = () => { void api(`/api/hls/${at(v.id)}/${quality}/stop`, { method: 'POST', quiet: true, keepalive: true }).catch(() => {}) }
    void this.#openStream(el, withPass(`/api/hls/${at(v.id)}/${quality}/index.m3u8`, v), turn)
  }

  #openStream(el: HTMLVideoElement, url: string, turn: number, film = false) {
    return openStream(el, url, {
      from: this.#goal, film, wanted: () => turn === this.#turn, opened: hls => { this.#hls = hls }, ready: () => { if (this.#play) this.play() }, fails: () => this.#giveUp(),
      ...(film && { busy: () => this.#break(msg`The server is converting as many films as it can at this moment.`) }),
    })
  }
  #giveUp() {
    if (this.video.peek()?.source) { this.#worse(); return }
    toast(msg`This quality could not be played. Playing the original file.`, { kind: 'error' })
    const from = this.#ready ? this.time.peek() : this.#goal
    this.quality.value = 'original'
    this.#start(from, this.#play)
  }
  #break(why = '') { batch(() => { this.trouble.value = why; this.broken.value = true; this.waiting.value = false }) }
  /** The next way that a film can be played, at the same moment. */
  #worse() {
    const next = this.video.peek()!.source!.worse(this.quality.peek())
    if (next === null) { this.#break(); return }
    const from = this.#ready ? this.time.peek() : this.#goal
    this.quality.value = next
    this.#start(from, this.#play)
  }
  /** Ends the conversion on the server, which otherwise goes on for a while. `more`: the next one of this film takes its place. */
  #stopStream(more = false) {
    this.#hls?.destroy()
    this.#hls = undefined
    const stop = this.#stream
    this.#stream = undefined
    if (!more) stop?.()
  }

  #loaded = () => {
    const el = this.el!, v = this.video.peek()!
    // Without a known length only now is it clear whether to continue.
    if (!v.duration && !this.#goal) this.#goal = resumeAt(v.time, el.duration)
    if (this.#goal && !(this.#hls && this.#goal === this.#from)) el.currentTime = this.#goal
    this.#ready = true
    if (this.#play) this.play(); else this.waiting.value = false
  }
  #buffer = () => { const el = this.el!; this.buffered.value = bufferedEnd(el.buffered, el.currentTime) }
  #tick = () => {
    const el = this.el!
    if (!this.#ready) return
    const t = el.currentTime, step = t - this.#last
    this.#last = t
    batch(() => { this.time.value = t; this.#buffer() })
    if (el.paused) return
    if (step > 0 && step <= 3 && (this.#watched += step) >= COUNT_EVERY) this.#count()
    if (Date.now() - this.#savedAt >= SAVE_EVERY) this.save()
    const skipTo = this.sponsor.reach(t)
    if (skipTo !== undefined) el.currentTime = Math.min(skipTo, el.duration || skipTo)
  }
  #end = () => {
    const v = this.video.peek()
    this.save(v?.duration || this.el!.duration)
    this.#count()
    batch(() => { this.playing.value = false; this.ended.value = true })
  }
  #sound = () => {
    const { volume, muted } = this.el!
    batch(() => { this.volume.value = volume; this.muted.value = muted })
    clearTimeout(this.#volumeTimer)
    this.#volumeTimer = undefined
    if (canSetVolume && volume !== settings.peek().volume) this.#volumeTimer = setTimeout(() => { this.#volumeTimer = undefined; void saveSettings({ volume }, true) }, 500)
  }

  /** Remembers the position, unless in incognito or marked as watched meanwhile. */
  save(t = this.#ready ? this.el?.currentTime ?? 0 : 0) {
    const v = this.video.peek()
    if (!v || this.#hold || settings.peek().incognito || !(t > 2) || Math.abs(t - this.#saved) < 1) return
    const time = Math.round(t * 10) / 10
    this.#saved = time
    this.#savedAt = Date.now()
    if (v.source) { v.source.keep(time, this.duration.peek()); return }
    showTime(v.id, time, v.duration)
    void background(`/api/progress/${at(v.id)}`, { method: 'PUT', json: { time }, keepalive: true })
  }
  /** Stops or restarts saving the position of this video. */
  hold(on: boolean) { this.#hold = on; this.#saved = 0 }
  #count() {
    const seconds = Math.round(this.#watched)
    if (seconds <= 0) return
    this.#watched = 0
    if (!settings.peek().incognito && !this.video.peek()?.source) void background('/api/watch-stats', { method: 'POST', json: { seconds }, keepalive: true })
  }
  #leave() {
    this.save()
    this.#count()
    this.#stopStream()
    this.#ready = false
    clearTimeout(this.#board)
    this.#kept.splice(0).forEach(url => URL.revokeObjectURL(url))
    this.#texts.clear()
  }

  /** Subtitles that the server takes out of a film, which can last as long as reading all of it. */
  async #fetchText({ url }: Track) {
    if (this.#texts.has(url)) return
    this.#texts.add(url)
    const wanted = () => this.#texts.has(url) && this.track.peek()?.url === url
    for (let tries = 0; tries < 120 && wanted(); tries++) {
      const got = await fetch(url).catch(() => null)
      if (!wanted()) break
      if (got?.ok) {
        const text = URL.createObjectURL(await got.blob())
        this.#kept.push(text)
        this.tracks.value = this.tracks.peek().map(t => t.url === url ? { ...t, url: text, later: false } : t)
        return
      }
      if (got && got.status !== 503) { toast(msg`These subtitles could not be read.`, { kind: 'error' }); return }
      await new Promise(r => setTimeout(r, 5000))
    }
    this.#texts.delete(url) // somebody may choose them again
  }

  #extras(v: VideoDetails) {
    if (v.source) { this.tracks.value = v.source.tracks; return }
    const current = () => this.video.peek()?.id === v.id && !!this.el, path = `/api/videos/${at(v.id)}`
    api<Track[]>(`${path}/subtitles`).then(got => { if (current() && Array.isArray(got)) this.tracks.value = got }, () => {})
    if (!v.height) api<{ height: number }>(`${path}/resolution`).then(got => { if (current()) this.height.value = got.height || 0 }, () => {})
    let tries = 0
    const board = async () => {
      const got = await api<Partial<Storyboard>>(`${path}/storyboard`).catch(() => null)
      if (!got || !current()) return
      if (got.url) this.storyboard.value = got as Storyboard
      else if (tries++ < STORYBOARD_TRIES) this.#board = setTimeout(board, STORYBOARD_AGAIN) // still being made
    }
    void board()
  }

  play = () => { this.el?.play()?.catch(() => { this.waiting.value = false }) }
  pause = () => { this.el?.pause() }
  toggle = () => { if (this.el?.paused) this.play(); else this.pause() }
  seek = (t: number) => {
    const el = this.el, end = this.duration.peek()
    if (!el || !end) return
    const to = Math.max(0, Math.min(end, t))
    if (!this.#ready) this.#goal = to; else el.currentTime = to
    batch(() => { this.time.value = to; this.ended.value = false })
  }
  /** Jumps to a chapter or time and plays from there. */
  playFrom = (t: number) => { this.seek(t); this.play() }
  skip = (by: number) => this.seek((this.#ready ? this.el!.currentTime : this.time.peek()) + by)
  undoSkip = () => { const t = this.sponsor.undo(); if (t !== undefined) this.playFrom(t) }
  setVolume = (v: number) => { const el = this.el; if (el && canSetVolume) { el.volume = Math.max(0, Math.min(1, v)); el.muted = el.volume === 0 } }
  toggleMute = () => {
    const el = this.el
    if (!el) return
    if (!el.muted && el.volume > 0) { el.muted = true; return }
    el.muted = false
    if (el.volume === 0) el.volume = 0.5
  }
  setRate = (rate: number) => {
    const c = this.#ownSpeed.peek() && channelById.peek().get(this.video.peek()!.channel_id)
    this.#chosen.value = rate
    if (!c) { void saveSettings({ playback_rate: rate }, true); return }
    channels.value = channels.peek().map(x => x.id === c.id ? { ...x, playback_speed: rate } : x)
    void background(`/api/channels/${at(c.id)}/speed`, { method: 'PUT', json: { speed: rate } })
  }
  /** Goes on at the same moment in another quality. */
  setQuality = (quality: string) => {
    if (quality === this.quality.peek() && !this.broken.peek()) return
    const from = this.time.peek(), play = this.playing.peek() || this.waiting.peek() || this.broken.peek()
    this.quality.value = quality
    if (!this.video.peek()?.source) void saveSettings({ playback_quality: quality }, true)
    this.#start(from, play)
  }
  /** Goes on at the same moment with another sound. */
  setSound = (n: number) => {
    if (n === this.sound.peek()) return
    this.sound.value = n
    this.#start(this.time.peek(), this.playing.peek() || this.waiting.peek())
  }
  retry = () => this.#start(this.time.peek(), true)
  setSubtitles = (lang: string | false) => { void saveSettings(lang === false ? { show_subtitles: false } : { show_subtitles: true, subtitle_lang: lang }, true) }
  /** Follows the chosen subtitles. Our own player draws the lines itself, the
      browser's player gets them switched on. Returns how to stop. */
  followSubtitles(own: boolean): () => void {
    const el = this.el, lang = this.track.value?.lang
    if (!el?.textTracks) return () => {}
    let active: TextTrack | undefined
    const show = () => { this.lines.value = active && own ? cueLines(active.activeCues as unknown as VTTCue[] | null) : [] }
    for (const t of Array.from(el.textTracks)) {
      if (t.kind !== 'subtitles') continue
      const mine = lang !== undefined && t.language === lang
      t.mode = !mine ? 'disabled' : own ? 'hidden' : 'showing'
      if (mine) active = t
    }
    active?.addEventListener('cuechange', show)
    show()
    return () => active?.removeEventListener('cuechange', show)
  }
  pictureInPicture = () => {
    const el = this.el as (HTMLVideoElement & { webkitSetPresentationMode?: (m: string) => void; webkitPresentationMode?: string }) | null
    if (!el) return
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {})
    else if (el.requestPictureInPicture) el.requestPictureInPicture().catch(() => toast(msg`Picture in picture did not start.`, { kind: 'error' }))
    else el.webkitSetPresentationMode?.(el.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture')
  }
}
