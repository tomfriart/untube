/** The video a child watches: the file as it is, or a film the way it gets to this screen; where it is, and how long it played. */
import { batch, signal } from '@preact/signals'
import type Hls from 'hls.js'
import type { Film as Details } from '../films/source'
import { api, type ApiError } from '../lib/api'
import { MADE, mayDo, resumeAt, shows, unseen } from '../player/logic'
import type { Source } from '../player/playback'
import { Sponsor } from '../player/sponsor'
import { openStream } from '../player/stream'
import { Telling } from '../player/telling'
import { ask, heard, hill, home, saying, type Film, type Now } from './state'

/** Every so many seconds the server hears of it, and that is the most it takes at once. */
const TELL = 10, MOST = 60, AFTER = 1500

export class Reel {
  readonly playing = signal(false)
  readonly time = signal(0)
  readonly length = signal(0)
  readonly broken = signal(false)
  readonly #sponsor = new Sponsor()
  #ready = false
  #last = 0
  /** Seconds that were not said yet, and seconds since the last try. */
  #played = 0
  #since = 0
  /** Of a film: how it comes here, in which quality, and which voices. `#turn`: which opening counts. */
  #source: Source | undefined
  #quality = ''
  #sound = 0
  #hls: Hls | undefined
  #turn = 0
  /** This tablet does not show the file itself: the server converts it while it plays. */
  #made: boolean

  /** What the admins see while it plays. */
  readonly #telling = new Telling(() => this.#began && !this.el.ended && !this.broken.peek() ? { video: this.film.id, time: this.time.peek(), duration: this.length.peek(), paused: this.el.paused, made: this.#made ? Number(MADE) : this.#source?.made?.(this.#quality, this.#sound) ?? 0 } : null)
  #began = false
  /** It goes home by itself a moment after the end, unless something else happens first. */
  #leaves: ReturnType<typeof setTimeout> | undefined
  #left = false

  constructor(readonly film: Film, readonly el: HTMLVideoElement) { this.#made = !film.film && !shows(film.codec) }

  start(): () => void {
    const { el, film } = this, from = resumeAt(film.time, film.duration)
    const on: Partial<Record<keyof HTMLMediaElementEventMap, () => void>> = {
      loadedmetadata: () => {
        if (!film.film && !this.#made && unseen(el, film.codec)) { this.#convert(); return }
        // The file knows best how long it is: at its very end there would be nothing to see.
        if (!this.#source && el.duration > 0) { this.length.value = el.duration; this.time.value = resumeAt(this.time.peek(), el.duration) }
        if (this.time.peek() && !(this.#hls && this.time.peek() === this.#from)) el.currentTime = this.time.peek()
        this.#last = el.currentTime; this.#ready = true; this.play(); this.tell()
      },
      timeupdate: this.#tick, seeking: () => { clearTimeout(this.#leaves); this.#sponsor.jumped() },
      play: () => { clearTimeout(this.#leaves); this.playing.value = this.#began = true; this.#telling.changed() }, pause: () => { this.playing.value = false; this.#telling.changed(); if (this.#ready && !el.ended) this.tell() },
      seeked: () => this.#telling.changed(), ended: () => { this.#telling.over(); this.tell(); this.#leaves = setTimeout(home, AFTER) },
      // Perhaps because the time is over: then the answer leads away from here.
      error: () => { if (!this.#hls && el.getAttribute('src')) { if (this.#source) this.#worse(); else if (!this.#made && mayDo(el)) this.#convert(); else this.#fails() } },
    }
    const names = Object.entries(on), hidden = () => { if (document.visibilityState === 'hidden') this.tell() }, closing = () => { this.tell(); this.#telling.over() }
    names.forEach(([n, f]) => el.addEventListener(n, f))
    document.addEventListener('visibilitychange', hidden)
    addEventListener('pagehide', closing)
    batch(() => { this.time.value = from; this.length.value = film.duration })
    if (!film.film) void this.#sponsor.load(film.id)
    void this.#open()
    return () => {
      clearTimeout(this.#leaves); this.#left = true
      if (this.#played >= .5) this.tell()
      names.forEach(([n, f]) => el.removeEventListener(n, f))
      document.removeEventListener('visibilitychange', hidden)
      removeEventListener('pagehide', closing)
      this.#turn++; this.#close(); this.#source?.stop(); if (this.#made) this.#stop()
      this.#telling.over()
      el.pause(); el.removeAttribute('src'); el.load() // lets go of the file
    }
  }
  #from = 0
  async #open() {
    const { film, el } = this, turn = ++this.#turn, wanted = () => turn === this.#turn
    this.#ready = false; this.broken.value = false; this.#close()
    if (this.#made) {
      void openStream(el, `/api/hls/${encodeURIComponent(film.id)}/${MADE}/index.m3u8`, { from: this.#from = this.time.peek(), wanted, opened: hls => { this.#hls = hls }, ready: this.play, fails: this.#fails })
      return
    }
    if (!film.film) { el.src = `/media/${film.file_path!.split('/').map(encodeURIComponent).join('/')}`; el.load(); return }
    if (!this.#source) try {
      const [{ filmSource }, got] = await Promise.all([import('../films/source'), api<Details>(`/api/films/${encodeURIComponent(film.id)}`)])
      if (!wanted()) return
      const source = this.#source = filmSource(got), speaks = got.sounds.findIndex(s => s.lang === hill.peek()?.language)
      this.#quality = source.first(); this.#sound = Math.max(0, speaks)
      batch(() => { this.length.value = got.duration || film.duration; this.time.value = resumeAt(got.time, this.length.peek()) })
    } catch (e) {
      if (wanted()) { if ((e as ApiError).status === 404) home(); else this.#fails() }
      return
    }
    const from = this.#from = this.time.peek(), { url, stream } = this.#source.at(this.#quality, this.#sound, from)
    if (!stream) { el.src = url; el.load(); return }
    void openStream(el, url, { from, film: true, wanted, opened: hls => { this.#hls = hls }, ready: this.play, busy: this.#fails, fails: this.#worse })
  }
  #close() { this.#hls?.destroy(); this.#hls = undefined }
  /** The file does not play here: it goes on at the same moment, converted. */
  #convert() { this.#made = true; void this.#open() }
  #stop() { void api(`/api/hls/${encodeURIComponent(this.film.id)}/${MADE}/stop`, { method: 'POST', quiet: true, keepalive: true }).catch(() => {}) }
  /** Perhaps because the time is over: then the answer leads away from here. */
  #fails = () => { this.broken.value = true; void ask() }
  /** The next way that a film can be played, at the same moment. */
  #worse = () => { const next = this.#source!.worse(this.#quality); if (next === null) this.#fails(); else { this.#quality = next; void this.#open() } }

  #tick = () => {
    if (!this.#ready) return
    const { el } = this, t = el.currentTime, step = t - this.#last
    this.#last = t
    this.time.value = t
    if (el.paused) return
    if (step > 0 && step <= 3) { this.#played += step; this.#since += step }
    if (this.#since >= TELL) this.tell()
    const to = this.#sponsor.reach(t)
    if (to !== undefined) el.currentTime = Math.min(to, el.duration || to)
  }

  /** Where it is, and for how long it played. What does not arrive is said the next time. */
  tell() {
    if (!this.#ready) return
    const seconds = Math.min(MOST, Math.round(this.#played))
    this.#played -= seconds; this.#since = 0
    saying(api<Now>('/api/kids/playing', { method: 'POST', json: { video: this.film.id, time: Math.round(this.time.peek() * 10) / 10, seconds, ...(this.film.film && { duration: Math.round(this.length.peek()) }) }, keepalive: true }).then(now => heard(now, this.film.id), (e: ApiError) => {
      this.#played += seconds
      if (e.status === 404 && !this.#left) home() // it was taken away
    }))
  }

  play = () => { this.el.play()?.catch(() => { /* the button is there */ }) }
  toggle = () => { if (this.el.paused) this.play(); else this.el.pause() }
  seek = (t: number) => {
    const to = Math.max(0, Math.min(this.length.peek() - 1, t))
    this.time.value = to
    if (this.#ready) this.el.currentTime = to
  }
  retry = () => {
    if (this.#source && this.broken.peek()) this.#source = undefined
    if (this.#made && shows(this.film.codec)) this.#made = false // perhaps it was not the file
    void this.#open()
  }
}
