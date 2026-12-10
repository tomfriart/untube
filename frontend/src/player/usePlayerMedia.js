// Everything the watch page needs from a playing video, for both the custom
// and the native player: source/HLS setup, resume, progress and watch-time
// tracking, buffering, chapters, storyboard, subtitle tracks and SponsorBlock.
//
// The hooks take the <video> *element* (not a ref), so they re-run when the
// element is replaced: switching player mode, crossing the mobile/desktop
// breakpoint, or opening another video.
import { useCallback, useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'
import { API, apiFetch, authHeaders } from '../utils'
import { chapterIndexAt, segmentToSkip } from './playerUtils'

export const isOriginalQuality = q => !q || q === 'original'

const resumePoint = (saved, duration) =>
  (saved > 2 && duration > 0 && saved / duration < 0.95 ? saved : 0)

/** Ask the server to stop an on-demand HLS transcode. Safe during page unload. */
export function stopHls(videoId, quality) {
  if (!videoId || isOriginalQuality(quality)) return
  apiFetch(`${API}/api/hls/${videoId}/${quality}/stop`, { method: 'POST', keepalive: true }).catch(() => {})
}

const postJson = (url, method, data) => {
  const body = JSON.stringify(data)
  if (document.visibilityState === 'hidden' || !document.hasFocus()) {
    // sendBeacon always POSTs and cannot set headers, so it only fits POST
    // routes without an API key. keepalive fetch also survives the page
    // closing and supports PUT and the key.
    if (method === 'POST' && !authHeaders()['X-API-Key'] && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
      return Promise.resolve()
    }
    return apiFetch(url, { method, keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {})
  }
  return apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {})
}

/** Save the watch position of a video; resolves once the request has finished. */
export function saveProgress(videoId, t) {
  if (!videoId || t === undefined || t === null || t < 0) return Promise.resolve()
  return postJson(`${API}/api/progress/${videoId}`, 'PUT', { time: t })
}

/**
 * Load the right source into the video element: the original file, or an
 * HLS transcode at `quality`. Returns `onLoaded` (resume + volume, for the
 * element's onLoadedMetadata) and `rememberPosition` (call it before a
 * quality change so playback continues at the same point).
 */
export function useVideoSource({ video, cur, quality, autoplay, volume, wpRef }) {
  const pendingSeekRef = useRef(null)
  const autoplayRef = useRef(autoplay)
  useEffect(() => { autoplayRef.current = autoplay }, [autoplay])

  const rememberPosition = useCallback(() => {
    if (video) pendingSeekRef.current = video.currentTime
  }, [video])

  useEffect(() => {
    if (!video || !cur) return
    let hls = null
    if (isOriginalQuality(quality)) {
      video.src = `/media/${cur.file_path}`
      video.load()
    } else {
      const url = `${API}/api/hls/${cur.id}/${quality}/index.m3u8`
      const pending = pendingSeekRef.current
      const saved = wpRef.current[cur.id] || 0
      const seekTarget = pending && pending > 2
        ? pending
        : resumePoint(saved, video.duration || cur.duration || 0)
      if (Hls.isSupported()) {
        hls = new Hls({
          maxBufferLength: 30, maxMaxBufferLength: 60, enableWorker: true,
          startPosition: seekTarget > 0 ? seekTarget : -1,
          maxBufferHole: 2, maxFragLookUpTolerance: 0.5,
        })
        hls.loadSource(url)
        hls.attachMedia(video)
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          pendingSeekRef.current = null
          if (autoplayRef.current !== false) video.play().catch(() => {})
        })
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (!data.fatal) return
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad()
          else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
          else hls.destroy()
        })
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari plays HLS natively.
        video.src = url
        video.load()
        video.addEventListener('loadedmetadata', () => {
          if (seekTarget > 0) video.currentTime = seekTarget
          pendingSeekRef.current = null
          if (autoplayRef.current !== false) video.play().catch(() => {})
        }, { once: true })
      }
    }
    const onPageHide = () => stopHls(cur.id, quality)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      if (hls) hls.destroy()
      stopHls(cur.id, quality)
    }
    // wpRef is a ref; the source only changes with the element, video or quality.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, cur?.id, quality])

  const onLoaded = useCallback(() => {
    if (!video || !cur) return
    let didSeek = false
    if (isOriginalQuality(quality)) {
      const pending = pendingSeekRef.current
      if (pending && pending > 2) {
        video.currentTime = pending
        pendingSeekRef.current = null
        didSeek = true
      } else {
        const r = resumePoint(wpRef.current[cur.id] || 0, video.duration || cur.duration || 0)
        if (r) { video.currentTime = r; didSeek = true }
      }
    }
    if (volume !== undefined && volume !== null) video.volume = volume
    if (didSeek && autoplay !== false) video.play().catch(() => {})
  }, [video, cur, quality, volume, autoplay, wpRef])

  return { onLoaded, rememberPosition }
}

/**
 * Save progress (every 3 s of playback, on pause, on end, on leave), count
 * watch time, persist volume changes, and report buffering and PiP support.
 */
export function useWatchTracking({ video, cur, setWp, onVolumeChange, onSaved, incognito = false }) {
  const [isBuffering, setIsBuffering] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const curRef = useRef(cur)
  useEffect(() => { curRef.current = cur }, [cur])
  // Incognito: no progress, no watch time. Read through a ref so toggling it
  // takes effect immediately without re-attaching the listeners.
  const incognitoRef = useRef(incognito)
  useEffect(() => { incognitoRef.current = incognito }, [incognito])
  const onVolumeRef = useRef(onVolumeChange)
  useEffect(() => { onVolumeRef.current = onVolumeChange }, [onVolumeChange])
  // Called once the position saved on leaving a video has reached the server,
  // so lists built from saved progress (Continue watching) can refresh.
  const onSavedRef = useRef(onSaved)
  useEffect(() => { onSavedRef.current = onSaved }, [onSaved])

  useEffect(() => {
    setIsBuffering(false)
    if (!video || !cur) return
    const id = cur.id
    let lastTime = video.currentTime
    let pendingSeconds = 0
    let saveTimer = null
    let volTimer = null

    const standardPip = !!(document.pictureInPictureEnabled && !video.disablePictureInPicture)
    const webkitPip = typeof video.webkitSetPresentationMode === 'function'
    setPipSupported(window.navigator.standalone !== true && (standardPip || webkitPip))

    const flushWatch = () => {
      const secs = Math.round(pendingSeconds)
      if (secs <= 0) return
      pendingSeconds = 0
      if (incognitoRef.current) return
      postJson(`${API}/api/watch-stats`, 'POST', { seconds: secs })
    }
    const record = t => {
      if (incognitoRef.current) return
      saveProgress(id, t); setWp(p => ({ ...p, [id]: t }))
    }

    const onTime = () => {
      const now = video.currentTime
      const delta = now - lastTime
      lastTime = now
      if (delta > 0 && delta <= 3) {
        pendingSeconds += delta
        if (pendingSeconds >= 10) flushWatch()
      }
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => record(video.currentTime), 3000)
    }
    const onPause = () => { record(video.currentTime); flushWatch() }
    const onEnded = () => {
      if (incognitoRef.current) return
      const d = curRef.current?.duration || video.duration
      saveProgress(id, d)
      flushWatch()
      setWp(p => {
        const next = { ...p, [id]: d }
        const keys = Object.keys(next)
        if (keys.length <= 500) return next
        const keep = new Set(keys.slice(keys.length - 250))
        return Object.fromEntries(Object.entries(next).filter(([k]) => keep.has(k)))
      })
    }
    const onVolume = () => {
      clearTimeout(volTimer)
      volTimer = setTimeout(() => onVolumeRef.current?.(video.volume), 500)
    }
    const onWaiting = () => setIsBuffering(true)
    const onReady = () => setIsBuffering(false)

    const events = [
      ['timeupdate', onTime], ['pause', onPause], ['ended', onEnded],
      ['volumechange', onVolume], ['waiting', onWaiting],
      ['playing', onReady], ['canplay', onReady],
    ]
    events.forEach(([name, fn]) => video.addEventListener(name, fn))
    return () => {
      events.forEach(([name, fn]) => video.removeEventListener(name, fn))
      clearTimeout(saveTimer)
      clearTimeout(volTimer)
      const t = video.currentTime
      if (t > 2 && !incognitoRef.current) {
        setWp(p => ({ ...p, [id]: t }))
        saveProgress(id, t).then(() => onSavedRef.current?.())
      }
      flushWatch()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, cur?.id, setWp])

  return { isBuffering, pipSupported }
}

/** Index of the chapter being played, plus a WebVTT chapters track on the element. */
export function useChapterTracking({ video, chapters, duration }) {
  const [activeIdx, setActiveIdx] = useState(-1)

  useEffect(() => {
    setActiveIdx(-1)
    if (!video || chapters.length === 0) return
    let last = -1
    const onTime = () => {
      const idx = chapterIndexAt(chapters, video.currentTime)
      if (idx !== last) { last = idx; setActiveIdx(idx) }
    }
    video.addEventListener('timeupdate', onTime)
    return () => video.removeEventListener('timeupdate', onTime)
  }, [video, chapters])

  useEffect(() => {
    if (!video || chapters.length === 0 || !duration) return
    const fmt = t => {
      const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60)
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.000`
    }
    const vtt = 'WEBVTT\n\n' + chapters
      .map((c, i) => `${fmt(c.time)} --> ${fmt(chapters[i + 1]?.time ?? duration)}\n${c.label}`)
      .join('\n\n')
    const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
    const track = Object.assign(document.createElement('track'), { kind: 'chapters', src: url, default: true })
    video.appendChild(track)
    return () => {
      try { video.removeChild(track) } catch (_) {}
      URL.revokeObjectURL(url)
    }
  }, [video, chapters, duration])

  return activeIdx
}

/** Storyboard (seek previews), subtitle tracks and the file's real height. */
export function usePlayerAssets(cur) {
  const [storyboard, setStoryboard] = useState(null)
  const [subtitleTracks, setSubtitleTracks] = useState([])
  const [origHeight, setOrigHeight] = useState(0)
  const id = cur?.id

  useEffect(() => {
    setStoryboard(null); setSubtitleTracks([]); setOrigHeight(0)
    if (!id) return
    let cancelled = false
    let tries = 0
    let timer = null

    // 202 means the storyboard is still being generated: poll a few times.
    const loadStoryboard = async () => {
      try {
        const r = await apiFetch(`${API}/api/videos/${id}/storyboard`)
        if (cancelled) return
        if (r.status === 200) {
          const meta = await r.json()
          if (!cancelled && meta.url) setStoryboard(meta)
        } else if (r.status === 202 && tries++ < 10) {
          timer = setTimeout(loadStoryboard, 5000)
        }
      } catch (_) {}
    }
    loadStoryboard()

    apiFetch(`${API}/api/videos/${id}/subtitles`)
      .then(r => (r.ok ? r.json() : []))
      .then(d => { if (!cancelled && Array.isArray(d)) setSubtitleTracks(d) })
      .catch(() => {})

    apiFetch(`${API}/api/videos/${id}/resolution`)
      .then(r => (r.ok ? r.json() : {}))
      .then(d => { if (!cancelled) setOrigHeight(d.height || 0) })
      .catch(() => {})

    return () => { cancelled = true; clearTimeout(timer) }
  }, [id])

  return { storyboard, subtitleTracks, origHeight }
}

/**
 * SponsorBlock segments and automatic skipping.
 *
 * Only "skip" segments are skipped ("mute", highlight and whole-video labels
 * are not). A segment is skipped when playback runs into it; seeking into a
 * segment, or pressing Undo on the notice, plays it. `lastSkip` drives the
 * "Skipped sponsor · Undo" notice.
 */
export function useSponsorBlock({ video, cur, sponsor }) {
  const [segments, setSegments] = useState([])
  const [lastSkip, setLastSkip] = useState(null)
  const allowedRef = useRef(new Set())
  const id = cur?.id
  const catsKey = sponsor.categories.join(',')

  useEffect(() => {
    setSegments([]); setLastSkip(null)
    allowedRef.current = new Set()
    if (!id) return
    let cancelled = false
    apiFetch(`${API}/api/sponsorblock/${id}`)
      .then(r => (r.ok ? r.json() : []))
      .then(d => { if (!cancelled && Array.isArray(d)) setSegments(d) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [id, sponsor.enabled, catsKey])

  useEffect(() => {
    if (!video || !sponsor.enabled) return
    const skippable = segments.filter(s =>
      sponsor.categories.includes(s.category) && (!s.actionType || s.actionType === 'skip'))
    if (skippable.length === 0) return
    let prev = video.currentTime
    let seeked = false
    const onSeeking = () => { seeked = true }
    const onTime = () => {
      const t = video.currentTime
      if (seeked) { seeked = false; prev = t; return }
      const seg = segmentToSkip(skippable, prev, t, allowedRef.current)
      prev = t
      if (!seg) return
      const [start, end] = seg.segment
      video.currentTime = end
      setLastSkip({ category: seg.category, start, end, at: Date.now() })
    }
    video.addEventListener('seeking', onSeeking)
    video.addEventListener('timeupdate', onTime)
    return () => {
      video.removeEventListener('seeking', onSeeking)
      video.removeEventListener('timeupdate', onTime)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, segments, sponsor.enabled, catsKey])

  const undoSkip = useCallback(() => {
    if (!lastSkip) return
    allowedRef.current.add(lastSkip.start)
    if (video) {
      video.currentTime = lastSkip.start
      video.play().catch(() => {})
    }
    setLastSkip(null)
  }, [lastSkip, video])

  const dismissSkip = useCallback(() => setLastSkip(null), [])

  return { segments, lastSkip, undoSkip, dismissSkip }
}
