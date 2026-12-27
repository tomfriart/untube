/** Lock screen, notification and media keys. */
import { effect, signal } from '@preact/signals'
import { titleFor } from '../data/dearrow'
import type { Playback } from './playback'

const STEP = 10
/** What every lock screen shows; anything else becomes a JPEG, no wider than this. */
const SHOWN = ['image/jpeg', 'image/png'], WIDE = 640
/** The picture with its size and kind: an iPhone puts one without a size last. */
async function artOf(src: string): Promise<MediaImage> {
  const answer = await fetch(src)
  if (!answer.ok) throw new Error('no picture')
  const file = await answer.blob(), image = await createImageBitmap(file), { width, height } = image
  try {
    if (SHOWN.includes(file.type)) return { src, sizes: `${width}x${height}`, type: file.type }
    const w = Math.min(WIDE, width), h = Math.round(height * w / width), canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
    canvas.getContext('2d')!.drawImage(image, 0, 0, w, h)
    return { src: canvas.toDataURL('image/jpeg', .85), sizes: `${w}x${h}`, type: 'image/jpeg' }
  } finally { image.close() }
}
const sessionOf = () => typeof navigator === 'undefined' ? undefined : navigator.mediaSession
const set = (action: MediaSessionAction, how: MediaSessionActionHandler | null) => { try { sessionOf()!.setActionHandler(action, how) } catch { /* not known to this browser */ } }

/** The keys for another video, apart from the rest: the picture stays when the next one becomes known. */
export function mediaKeys({ next, prev }: { next?: (() => void) | undefined; prev?: (() => void) | undefined }): () => void {
  if (!sessionOf()) return () => {}
  set('previoustrack', prev ?? null); set('nexttrack', next ?? null)
  return () => { set('previoustrack', null); set('nexttrack', null) }
}

export function mediaSession(p: Playback): () => void {
  const session = sessionOf()
  if (!session) return () => {}
  const art = signal<MediaImage | null>(null), actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler | null>> = {
    play: p.play, pause: p.pause,
    seekbackward: d => p.skip(-(d.seekOffset || STEP)), seekforward: d => p.skip(d.seekOffset || STEP),
    seekto: d => { if (d.seekTime != null) p.seek(d.seekTime) },
  }
  const all = Object.entries(actions) as [MediaSessionAction, MediaSessionActionHandler | null][]
  all.forEach(([a, how]) => set(a, how))
  const stops = [
    effect(() => {
      const v = p.video.value, src = v && (!v.source || v.source.poster) ? new URL(v.source?.poster ?? `/api/videos/${encodeURIComponent(v.id)}/thumb`, location.href).href : ''
      let gone = false
      art.value = src ? { src } : null
      if (src) artOf(src).then(a => { if (!gone) art.value = a }, () => { /* then as it is */ })
      return () => { gone = true }
    }),
    // Also when it begins to play: what was told before that, a phone may have let go.
    effect(() => {
      const v = p.video.value, picture = art.value
      p.playing.value
      if (v && typeof MediaMetadata !== 'undefined') session.metadata = new MediaMetadata({ title: titleFor(v), artist: v.channel_name || '', ...(picture && { artwork: [picture] }) })
    }),
    effect(() => { session.playbackState = p.playing.value ? 'playing' : 'paused' }),
    // The system counts on by itself; it only has to hear about jumps and changes.
    effect(() => {
      const duration = p.duration.value, playbackRate = p.rate.value
      p.playing.value; p.jumps.value
      const position = Math.min(p.time.peek(), duration)
      if (duration > 0) try { session.setPositionState?.({ duration, playbackRate, position }) } catch { /* while it is still loading */ }
    }),
  ]
  return () => { stops.forEach(s => s()); all.forEach(([a]) => set(a, null)); session.metadata = null; session.playbackState = 'none' }
}
