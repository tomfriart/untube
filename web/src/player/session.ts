/** Lock screen, notification and media keys. */
import { computed, effect, signal } from '@preact/signals'
import { titleFor } from '../data/dearrow'
import type { Playback } from './playback'

const STEP = 10
/** What a browser takes along as data is no longer than 2 MB, and that way a picture is a third longer. */
const MOST = 1_400_000
/** What a locked phone shows of what plays. `pictures`: the first one that is there. */
export interface Shown { title: string; by: string; pictures: string[] }

/** The picture itself instead of where it is: a phone gets that only after it heard of it, and a page that sleeps behind a locked screen gets nothing. Null when there is none. */
async function artOf(src: string): Promise<MediaImage | null> {
  const answer = await fetch(src)
  if (!answer.ok) return null
  const file = await answer.blob(), image = await createImageBitmap(file).catch(() => null), size = image && { sizes: `${image.width}x${image.height}` }
  image?.close()
  if (file.size > MOST) return { src, ...size }
  const bytes = new Uint8Array(await file.arrayBuffer()); let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return { src: `data:${file.type};base64,${btoa(text)}`, ...size, type: file.type }
}
async function firstOf(pictures: string[]): Promise<MediaImage | null> {
  for (const src of pictures) {
    // Without a connection the phone may still have it, or get it later.
    const art = await artOf(src).catch(() => ({ src }))
    if (art) return art
  }
  return null
}
const sessionOf = () => typeof navigator === 'undefined' ? undefined : navigator.mediaSession
const set = (action: MediaSessionAction, how: MediaSessionActionHandler | null) => { try { sessionOf()!.setActionHandler(action, how) } catch { /* not known to this browser */ } }

/** The keys for another video, apart from the rest: the picture stays when the next one becomes known. */
export function mediaKeys({ next, prev }: { next?: (() => void) | undefined; prev?: (() => void) | undefined }): () => void {
  if (!sessionOf()) return () => {}
  set('previoustrack', prev ?? null); set('nexttrack', next ?? null)
  return () => { set('previoustrack', null); set('nexttrack', null) }
}

/** Tells what plays, and whether it does. A phone drops the picture with everything new that it hears: so nothing is told that it knows, above all not when one pauses, which locking an iPhone does by itself. */
export function tells(what: () => Shown | null, playing: () => boolean): () => void {
  const session = sessionOf()
  if (!session || typeof MediaMetadata === 'undefined') return () => {}
  const title = computed(() => what()?.title ?? ''), by = computed(() => what()?.by ?? ''), pictures = computed(() => JSON.stringify((what()?.pictures ?? []).map(p => new URL(p, location.href).href)))
  const art = signal<MediaImage | null>(null), /** The one that began: some phones let go of what they heard before that. */ began = signal('')
  const stops = [
    effect(() => {
      let gone = false
      art.value = null
      void firstOf(JSON.parse(pictures.value) as string[]).then(a => { if (!gone && a) art.value = a })
      return () => { gone = true }
    }),
    effect(() => { const which = title.value + pictures.value; if (playing()) began.value = which }),
    effect(() => {
      began.value
      if (title.value) session.metadata = new MediaMetadata({ title: title.value, artist: by.value, ...(art.value && { artwork: [art.value] }) })
    }),
    effect(() => { session.playbackState = playing() ? 'playing' : 'paused' }),
  ]
  return () => { stops.forEach(s => s()); session.metadata = null; session.playbackState = 'none' }
}

const shownOf = (p: Playback): Shown | null => {
  const v = p.video.value, s = v?.source
  return v && { title: titleFor(v), by: s?.by ?? v.channel_name ?? '', pictures: s ? s.pictures ?? (s.poster ? [s.poster] : []) : [`/api/videos/${encodeURIComponent(v.id)}/thumb`] }
}

export function mediaSession(p: Playback): () => void {
  const session = sessionOf()
  if (!session) return () => {}
  const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler | null>> = {
    play: p.play, pause: p.pause,
    seekbackward: d => p.skip(-(d.seekOffset || STEP)), seekforward: d => p.skip(d.seekOffset || STEP),
    seekto: d => { if (d.seekTime != null) p.seek(d.seekTime) },
  }
  const all = Object.entries(actions) as [MediaSessionAction, MediaSessionActionHandler | null][]
  all.forEach(([a, how]) => set(a, how))
  const stops = [
    tells(() => shownOf(p), () => p.playing.value),
    // The system counts on by itself; it only has to hear about jumps and changes.
    effect(() => {
      const duration = p.duration.value, playbackRate = p.rate.value
      p.playing.value; p.jumps.value
      const position = Math.min(p.time.peek(), duration)
      if (duration > 0) try { session.setPositionState?.({ duration, playbackRate, position }) } catch { /* while it is still loading */ }
    }),
  ]
  return () => { stops.forEach(s => s()); all.forEach(([a]) => set(a, null)) }
}
