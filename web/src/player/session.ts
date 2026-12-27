/** Lock screen, notification and media keys. */
import { effect } from '@preact/signals'
import { titleFor } from '../data/dearrow'
import type { Playback } from './playback'

const STEP = 10
export function mediaSession(p: Playback, { next, prev }: { next?: (() => void) | undefined; prev?: (() => void) | undefined }): () => void {
  const session = typeof navigator === 'undefined' ? undefined : navigator.mediaSession
  if (!session) return () => {}
  const set = (action: MediaSessionAction, how: MediaSessionActionHandler | null) => { try { session.setActionHandler(action, how) } catch { /* not known to this browser */ } }
  const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler | null>> = {
    play: p.play, pause: p.pause,
    seekbackward: d => p.skip(-(d.seekOffset || STEP)), seekforward: d => p.skip(d.seekOffset || STEP),
    seekto: d => { if (d.seekTime != null) p.seek(d.seekTime) },
    previoustrack: prev ?? null, nexttrack: next ?? null,
  }
  const all = Object.entries(actions) as [MediaSessionAction, MediaSessionActionHandler | null][]
  all.forEach(([a, how]) => set(a, how))
  const stops = [
    effect(() => {
      const v = p.video.value
      if (!v || typeof MediaMetadata === 'undefined') return
      session.metadata = new MediaMetadata({ title: titleFor(v), artist: v.channel_name || '', ...((!v.source || v.source.poster) && { artwork: [{ src: new URL(v.source?.poster ?? `/api/videos/${encodeURIComponent(v.id)}/thumb`, location.href).href }] }) })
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
