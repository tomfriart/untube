// Lock-screen and notification controls (the Media Session API): the video's
// title, channel and thumbnail, play/pause, seeking, next/previous in a
// playlist, and the position bar. Works the same for the custom and the
// native player because it only talks to the <video> element.
import { useEffect, useRef } from 'react'
import { thumbUrl } from '../utils'

const SEEK_STEP = 10

const session = () => (typeof navigator !== 'undefined' ? navigator.mediaSession : undefined)

/**
 * `onNext` / `onPrev` are called by the next/previous track buttons; pass
 * null when there is no video to go to and those buttons are hidden.
 */
export function useMediaSession({ video, cur, onNext = null, onPrev = null }) {
  const nextRef = useRef(onNext)
  const prevRef = useRef(onPrev)
  nextRef.current = onNext
  prevRef.current = onPrev
  const hasNext = !!onNext
  const hasPrev = !!onPrev

  const hasVideo = !!video
  useEffect(() => {
    const ms = session()
    if (!ms || !cur || !hasVideo || typeof MediaMetadata === 'undefined') return
    const art = thumbUrl(cur.thumbnail)
    ms.metadata = new MediaMetadata({
      title: cur.title || '',
      artist: cur.channel_name || '',
      artwork: art ? [{ src: new URL(art, window.location.href).href }] : [],
    })
    return () => { ms.metadata = null }
  }, [hasVideo, cur?.id, cur?.title, cur?.channel_name, cur?.thumbnail]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ms = session()
    if (!ms || !video) return
    const clamp = t => {
      const end = Number.isFinite(video.duration) ? video.duration : Infinity
      return Math.min(Math.max(0, t), end)
    }
    const actions = {
      play: () => { video.play().catch(() => {}) },
      pause: () => video.pause(),
      seekbackward: d => { video.currentTime = clamp(video.currentTime - (d?.seekOffset || SEEK_STEP)) },
      seekforward: d => { video.currentTime = clamp(video.currentTime + (d?.seekOffset || SEEK_STEP)) },
      seekto: d => {
        if (d?.seekTime === undefined || d.seekTime === null) return
        if (d.fastSeek && typeof video.fastSeek === 'function') video.fastSeek(d.seekTime)
        else video.currentTime = clamp(d.seekTime)
      },
      previoustrack: hasPrev ? () => prevRef.current?.() : null,
      nexttrack: hasNext ? () => nextRef.current?.() : null,
    }
    const set = (action, handler) => {
      try { ms.setActionHandler(action, handler) } catch { /* action not supported here */ }
    }
    Object.entries(actions).forEach(([action, handler]) => set(action, handler))
    return () => Object.keys(actions).forEach(action => set(action, null))
  }, [video, hasNext, hasPrev])

  useEffect(() => {
    const ms = session()
    if (!ms || !video) return
    const reportPosition = () => {
      const duration = video.duration
      if (typeof ms.setPositionState !== 'function' || !Number.isFinite(duration) || duration <= 0) return
      try {
        ms.setPositionState({
          duration,
          playbackRate: video.playbackRate || 1,
          position: Math.min(Math.max(0, video.currentTime || 0), duration),
        })
      } catch { /* rejected while the media is still loading */ }
    }
    const onPlay = () => { ms.playbackState = 'playing'; reportPosition() }
    const onPause = () => { ms.playbackState = 'paused'; reportPosition() }
    const events = {
      play: onPlay, playing: onPlay, pause: onPause,
      loadedmetadata: reportPosition, durationchange: reportPosition,
      ratechange: reportPosition, seeked: reportPosition,
    }
    Object.entries(events).forEach(([name, fn]) => video.addEventListener(name, fn))
    return () => {
      Object.entries(events).forEach(([name, fn]) => video.removeEventListener(name, fn))
      ms.playbackState = 'none'
    }
  }, [video])
}
