import { useState, useEffect, useRef, useCallback } from 'react'
import { I } from '../icons'
import { sponsorSettings } from '../utils'
import { canSetVolume, useFullscreen } from '../player/fullscreen'
import { isOriginalQuality } from '../player/usePlayerMedia'
import { SkipNotice } from '../player/SkipNotice'
import {
  SPEED_OPTS, SPONSOR_COLORS, bufferedEnd, chapterIndexAt, cueLines, fmtTime,
  fmtTimeSpoken, langLabel, nextSpeed, pickSubtitleTrack, shouldHandlePlayerKey,
} from '../player/playerUtils'

const HIDE_AFTER_MS = 3000
// How often a drag on the seek bar may seek the original file. Transcoded
// (HLS) playback only seeks on release: every far seek restarts ffmpeg.
const LIVE_SEEK_INTERVAL_MS = 250
const stopTouch = e => e.stopPropagation()

/**
 * Custom video controls around a <video> element.
 *
 * Loading the source, resume, progress saving, SponsorBlock skipping and the
 * asset fetches live in ../player/usePlayerMedia.js (shared with the native
 * player); this component only renders controls and handles input.
 */
export function CustomPlayer({
  video, videoRef, cur, chapters, sponsorSegs, settings,
  playbackQ, qualityOpts, changeQuality,
  isBuffering, pipSupported, onPip, onLoaded,
  subtitleTracks = [], onSubsToggle, onSubtitleLang, onRateChange, storyboard,
  onPlayNext, onPlayPrev,
  skipNotice, onUndoSkip, onDismissSkip,
}) {
  const [container, setContainer] = useState(null)
  const seekBarRef = useRef(null)
  const hideTimerRef = useRef(null)
  const seekingRef = useRef(false)
  const scrubRef = useRef(null)

  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(cur?.duration || 0)
  const [volume, setVolume] = useState(settings.volume ?? 1)
  const [muted, setMuted] = useState(false)
  const [buffered, setBuffered] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const [showChaptersPanel, setShowChaptersPanel] = useState(false)
  const [showVolumeSlider, setShowVolumeSlider] = useState(false)
  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  const [settingsView, setSettingsView] = useState('main')
  const [playbackRate, setPlaybackRate] = useState(settings.playback_rate || 1)
  const [hoverPct, setHoverPct] = useState(null)
  const [scrubPct, setScrubPct] = useState(null)
  const [showSubs, setShowSubs] = useState(!!settings.show_subtitles)
  const [subLines, setSubLines] = useState([])
  const [countdown, setCountdown] = useState(null)
  const [tapFeedback, setTapFeedback] = useState(null) // 'back' | 'fwd'

  const fs = useFullscreen(container, video, { allowPseudo: true })

  // Menus that keep the controls on screen. The volume slider is excluded:
  // it opens on hover, and hovering the controls already keeps them visible.
  const menusOpen = showSettingsMenu || showChaptersPanel
  const menusOpenRef = useRef(menusOpen)
  const showSubsRef = useRef(showSubs)
  const onPlayNextRef = useRef(onPlayNext)
  const onSubsToggleRef = useRef(onSubsToggle)
  const settingsRef = useRef(settings)
  useEffect(() => { onPlayNextRef.current = onPlayNext }, [onPlayNext])
  useEffect(() => { onSubsToggleRef.current = onSubsToggle }, [onSubsToggle])
  useEffect(() => { showSubsRef.current = showSubs }, [showSubs])
  useEffect(() => { settingsRef.current = settings }, [settings])
  useEffect(() => { menusOpenRef.current = menusOpen }, [menusOpen])

  // Settings can load after the player mounts, so keep local player state in sync.
  useEffect(() => {
    const next = !!settings.show_subtitles
    showSubsRef.current = next
    setShowSubs(next)
  }, [settings.show_subtitles])
  useEffect(() => {
    const rate = Number(settings.playback_rate)
    if (Number.isFinite(rate) && rate > 0) setPlaybackRate(rate)
  }, [settings.playback_rate])

  // ── Video element → local state ──────────────────────────────────────
  useEffect(() => {
    const v = video
    if (!v) return
    // Never show the browser's own controls under the custom ones. iOS can
    // turn them on by itself (e.g. after its native fullscreen or PiP).
    const noNativeControls = () => { if (v.controls) v.controls = false }
    noNativeControls()
    const updateBuffered = () => setBuffered(bufferedEnd(v.buffered, v.currentTime))
    const onPlay = () => setPlaying(true)
    const onPause = () => {
      setPlaying(false)
      setShowControls(true)
      clearTimeout(hideTimerRef.current)
    }
    const onTimeUpdate = () => {
      // While dragging, the bar shows the drag position, not the playhead.
      if (!seekingRef.current) setCurrentTime(v.currentTime)
      updateBuffered()
    }
    const onDurationChange = () => { if (v.duration && isFinite(v.duration)) setDuration(v.duration) }
    const onVolumeChange = () => { setVolume(v.volume); setMuted(v.muted) }
    const onEnded = () => {
      setPlaying(false)
      setShowControls(true)
      clearTimeout(hideTimerRef.current)
      if (onPlayNextRef.current) {
        const cd = settingsRef.current.playlist_countdown ?? 5
        if (cd > 0) setCountdown(cd)
        else onPlayNextRef.current()
      }
    }
    const events = [
      ['play', onPlay], ['pause', onPause], ['timeupdate', onTimeUpdate],
      ['durationchange', onDurationChange], ['volumechange', onVolumeChange],
      ['progress', updateBuffered], ['seeked', updateBuffered], ['ended', onEnded],
      ['loadedmetadata', noNativeControls], ['playing', noNativeControls],
      ['webkitendfullscreen', noNativeControls], ['leavepictureinpicture', noNativeControls],
    ]
    events.forEach(([n, fn]) => v.addEventListener(n, fn))
    setPlaying(!v.paused)
    return () => events.forEach(([n, fn]) => v.removeEventListener(n, fn))
  }, [video])

  // Cleanup timers on unmount
  useEffect(() => () => clearTimeout(hideTimerRef.current), [])

  // Playlist countdown timer
  useEffect(() => {
    if (countdown === null) return
    if (countdown <= 0) {
      setCountdown(null)
      onPlayNextRef.current?.()
      return
    }
    const t = setTimeout(() => setCountdown(c => (c === null ? null : c - 1)), 1000)
    return () => clearTimeout(t)
  }, [countdown])

  // Apply playback rate. A new source resets the rate, so re-apply on load too.
  useEffect(() => {
    const v = video
    if (!v) return
    v.playbackRate = playbackRate
    const onLoad = () => { v.playbackRate = playbackRate }
    v.addEventListener('loadedmetadata', onLoad)
    return () => v.removeEventListener('loadedmetadata', onLoad)
  }, [playbackRate, video])

  const setRate = useCallback(r => {
    setPlaybackRate(r)
    setSettingsView('main')
    onRateChange?.(r)
  }, [onRateChange])

  // ── Subtitles ────────────────────────────────────────────────────────
  const selectedTrack = pickSubtitleTrack(subtitleTracks, settings.subtitle_lang)
  const hasSubs = subtitleTracks.length > 0

  const setSubsOn = useCallback(next => {
    showSubsRef.current = next
    setShowSubs(next)
    onSubsToggleRef.current?.(next)
  }, [])
  const toggleSubs = useCallback(() => setSubsOn(!showSubsRef.current), [setSubsOn])

  // Native rendering stays hidden; a custom overlay shows the active cues.
  useEffect(() => {
    const v = video
    setSubLines([])
    if (!v || !v.textTracks) return
    let active = null
    const onCue = () => setSubLines(active ? cueLines(active.activeCues) : [])
    const apply = () => {
      if (active) active.removeEventListener('cuechange', onCue)
      active = null
      for (const tt of Array.from(v.textTracks)) {
        if (tt.kind !== 'subtitles') continue
        if (showSubs && selectedTrack && tt.language === selectedTrack.lang) {
          tt.mode = 'hidden'
          active = tt
        } else {
          tt.mode = 'disabled'
        }
      }
      if (active) active.addEventListener('cuechange', onCue)
      onCue()
    }
    apply()
    v.textTracks.addEventListener?.('addtrack', apply)
    return () => {
      v.textTracks.removeEventListener?.('addtrack', apply)
      if (active) active.removeEventListener('cuechange', onCue)
    }
  }, [video, showSubs, selectedTrack?.lang, selectedTrack?.url])

  // ── Controls visibility ──────────────────────────────────────────────
  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimerRef.current)
    const v = video
    if (v && !v.paused && !menusOpenRef.current) {
      hideTimerRef.current = setTimeout(() => {
        if (!seekingRef.current) setShowControls(false)
      }, HIDE_AFTER_MS)
    }
  }, [video])

  const showControlsNow = useCallback(() => {
    setShowControls(true)
    scheduleHide()
  }, [scheduleHide])

  const hideControlsNow = useCallback(() => {
    clearTimeout(hideTimerRef.current)
    if (video && !video.paused && !menusOpenRef.current) setShowControls(false)
  }, [video])

  // Close popup menus when the controls auto-hide
  useEffect(() => {
    if (!showControls) {
      setShowSettingsMenu(false)
      setSettingsView('main')
      setShowVolumeSlider(false)
      setShowChaptersPanel(false)
    }
  }, [showControls])

  useEffect(() => {
    if (menusOpen) {
      clearTimeout(hideTimerRef.current)
      setShowControls(true)
      return
    }
    if (playing) scheduleHide()
    return () => clearTimeout(hideTimerRef.current)
  }, [menusOpen, playing, scheduleHide])

  // ── Playback actions ─────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const v = video
    if (!v) return
    v.paused ? v.play().catch(() => {}) : v.pause()
  }, [video])

  const seekTo = useCallback(t => {
    const v = video
    if (!v || !duration) return
    v.currentTime = Math.max(0, Math.min(duration, t))
    setCurrentTime(v.currentTime)
  }, [video, duration])

  const seekRelative = useCallback(secs => {
    if (!video) return
    seekTo(video.currentTime + secs)
    showControlsNow()
  }, [video, seekTo, showControlsNow])

  const toggleMute = useCallback(() => {
    const v = video
    if (!v) return
    if (v.muted || v.volume === 0) {
      v.muted = false
      if (v.volume === 0) v.volume = 0.5
    } else {
      v.muted = true
    }
  }, [video])

  const handleVolumeChange = e => {
    const v = video
    if (!v) return
    const val = parseFloat(e.target.value)
    v.volume = val
    v.muted = val === 0
  }

  // ── Seek bar (pointer events cover mouse, touch and pen) ─────────────
  const getSeekPct = useCallback(clientX => {
    const bar = seekBarRef.current
    if (!bar) return 0
    const rect = bar.getBoundingClientRect()
    if (!rect.width) return 0
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }, [])

  const onSeekPointerDown = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch (_) {}
    const p = getSeekPct(e.clientX)
    seekingRef.current = true
    scrubRef.current = { pct: p, lastLiveSeek: 0 }
    setScrubPct(p)
    setShowControls(true)
    clearTimeout(hideTimerRef.current)
  }

  const onSeekPointerMove = e => {
    const p = getSeekPct(e.clientX)
    if (!seekingRef.current) {
      if (e.pointerType === 'mouse') setHoverPct(p)
      return
    }
    e.preventDefault()
    scrubRef.current.pct = p
    setScrubPct(p)
    if (isOriginalQuality(playbackQ) && duration) {
      const now = performance.now()
      if (now - scrubRef.current.lastLiveSeek >= LIVE_SEEK_INTERVAL_MS) {
        scrubRef.current.lastLiveSeek = now
        if (video) video.currentTime = p * duration
      }
    }
  }

  const onSeekPointerEnd = e => {
    if (!seekingRef.current) return
    e.stopPropagation()
    seekingRef.current = false
    const p = scrubRef.current?.pct
    scrubRef.current = null
    setScrubPct(null)
    if (p != null) seekTo(p * duration)
    showControlsNow()
  }

  const onSeekKeyDown = e => {
    if (!duration || !video) return
    const t = video.currentTime
    const big = duration * 0.1
    const map = {
      ArrowLeft: t - 5, ArrowDown: t - 5, ArrowRight: t + 5, ArrowUp: t + 5,
      PageDown: t - big, PageUp: t + big, Home: 0, End: duration,
    }
    if (!(e.key in map)) return
    e.preventDefault()
    e.stopPropagation()
    seekTo(map[e.key])
    showControlsNow()
  }

  // ── Video area: mouse click and touch taps ───────────────────────────
  // Desktop: click plays/pauses, double-click toggles fullscreen.
  // Touch: tap shows/hides the controls, double-tap on the left/right third
  // seeks ∓/± 10 s. The touch handler cancels the emulated click.
  const onAreaClick = () => {
    if (countdown !== null) return
    togglePlay()
    showControlsNow()
  }

  const lastTapRef = useRef({ t: 0, x: 0 })
  const tapFeedbackTimer = useRef(null)
  useEffect(() => () => clearTimeout(tapFeedbackTimer.current), [])

  const onAreaTouchEnd = e => {
    e.preventDefault()
    const touch = e.changedTouches && e.changedTouches[0]
    if (!touch || !container) return
    const rect = container.getBoundingClientRect()
    const x = touch.clientX - rect.left
    const now = Date.now()
    const last = lastTapRef.current
    const isDouble = now - last.t < 300 && Math.abs(touch.clientX - last.x) < 60
    lastTapRef.current = { t: now, x: touch.clientX }
    if (isDouble) {
      const third = rect.width / 3
      if (x < third || x > rect.width - third) {
        const back = x < third
        seekRelative(back ? -10 : 10)
        setTapFeedback(back ? 'back' : 'fwd')
        clearTimeout(tapFeedbackTimer.current)
        tapFeedbackTimer.current = setTimeout(() => setTapFeedback(null), 500)
        lastTapRef.current = { t: 0, x: 0 }
        return
      }
    }
    if (showControls && video && !video.paused) hideControlsNow()
    else showControlsNow()
  }

  // ── Keyboard shortcuts ───────────────────────────────────────────────
  // space/k play, ←/→ ±5 s, j/l ±10 s, ↑/↓ volume, m mute, f fullscreen,
  // c subtitles, 0-9 percent-seek, </> speed, shift+→ next video.
  const keyCtxRef = useRef({})
  keyCtxRef.current = {
    togglePlay, seekRelative, seekTo, toggleMute, toggleFullscreen: fs.toggle,
    duration, playbackRate, setRate, hasSubs, toggleSubs, showControlsNow, container,
  }
  useEffect(() => {
    const onKey = e => {
      const ctx = keyCtxRef.current
      const v = video
      if (!v || !shouldHandlePlayerKey(e, ctx.container, document.activeElement)) return
      if (e.key === 'ArrowRight' && e.shiftKey && onPlayNextRef.current) {
        e.preventDefault(); onPlayNextRef.current(); return
      }
      let handled = true
      switch (e.key) {
        case ' ': case 'k': case 'K': ctx.togglePlay(); break
        case 'ArrowLeft': ctx.seekRelative(-5); break
        case 'ArrowRight': ctx.seekRelative(5); break
        case 'j': case 'J': ctx.seekRelative(-10); break
        case 'l': case 'L': ctx.seekRelative(10); break
        case 'ArrowUp':
          if (!canSetVolume) { handled = false; break }
          v.volume = Math.min(1, v.volume + 0.05); v.muted = false; break
        case 'ArrowDown':
          if (!canSetVolume) { handled = false; break }
          v.volume = Math.max(0, v.volume - 0.05); break
        case 'm': case 'M': ctx.toggleMute(); break
        case 'f': case 'F': ctx.toggleFullscreen(); break
        case 'c': case 'C': if (ctx.hasSubs) ctx.toggleSubs(); else handled = false; break
        case '<': ctx.setRate(nextSpeed(ctx.playbackRate, -1)); break
        case '>': ctx.setRate(nextSpeed(ctx.playbackRate, 1)); break
        default:
          if (/^[0-9]$/.test(e.key) && ctx.duration > 0) ctx.seekTo((parseInt(e.key, 10) / 10) * ctx.duration)
          else handled = false
      }
      if (handled) { e.preventDefault(); ctx.showControlsNow() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [video])

  // ── Derived values ───────────────────────────────────────────────────
  const shownTime = scrubPct !== null && duration > 0 ? scrubPct * duration : currentTime
  const pct = duration > 0 ? Math.min((shownTime / duration) * 100, 100) : 0
  const bufferedPct = duration > 0 ? Math.min((buffered / duration) * 100, 100) : 0
  const sponsor = sponsorSettings(settings)
  const activeCats = sponsor.categories
  const currentChapterIdx = chapterIndexAt(chapters, currentTime)
  const tipPct = scrubPct !== null ? scrubPct : hoverPct
  const tipTime = tipPct !== null && duration > 0 ? tipPct * duration : null
  const tipChapter = tipTime !== null ? chapters[chapterIndexAt(chapters, tipTime)] || null : null
  const chapterAtPlayhead = chapters[currentChapterIdx]

  const closeSettings = e => { e?.stopPropagation(); setShowSettingsMenu(false); setSettingsView('main') }

  return (
    <div
      className={`custom-player${fs.pseudo ? ' pseudo-fs' : ''}${showControls ? '' : ' cp-idle'}`}
      ref={setContainer}
      onMouseMove={showControlsNow}
      onClick={onAreaClick}
      onDoubleClick={fs.toggle}
      onTouchEnd={onAreaTouchEnd}
    >
      <video
        ref={videoRef}
        playsInline
        webkit-playsinline="true"
        x-webkit-airplay="allow"
        loop={settings.loop_video === true}
        autoPlay={settings.autoplay !== false && isOriginalQuality(playbackQ)}
        onLoadedMetadata={onLoaded}
      >
        {subtitleTracks.map(t => (
          <track key={t.lang} kind="subtitles" src={t.url} srcLang={t.lang} label={langLabel(t.lang)} />
        ))}
      </video>

      {isBuffering && <div className="player-buffering-overlay"><I.Buffering /></div>}

      {tapFeedback && (
        <div className={`cp-tap-feedback ${tapFeedback === 'back' ? 'left' : 'right'}`}>
          {tapFeedback === 'back' ? <><I.Rewind10 /><span>-10s</span></> : <><I.Skip10 /><span>+10s</span></>}
        </div>
      )}

      {showSubs && subLines.length > 0 && (
        <div className={`cp-subtitle-overlay${showControls ? ' controls-visible' : ''}`} aria-live="off">
          {subLines.map((line, i) => <span key={i}>{line}</span>)}
        </div>
      )}

      <SkipNotice skip={skipNotice} onUndo={onUndoSkip} onDismiss={onDismissSkip} />

      {/* Center overlay: rewind / play-pause / skip */}
      <div className={`cp-center-overlay${showControls ? '' : ' hidden'}`}>
        <button type="button" className="cp-center-btn" aria-label="Rewind 10 seconds" title="Rewind 10s"
          onClick={e => { e.stopPropagation(); seekRelative(-10) }} onTouchEnd={stopTouch} onDoubleClick={stopTouch}>
          <I.Rewind10 />
        </button>
        <button type="button" className="cp-center-btn cp-center-play" aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}
          onClick={e => { e.stopPropagation(); togglePlay() }} onTouchEnd={stopTouch} onDoubleClick={stopTouch}>
          {playing ? <I.Pause /> : <I.Play />}
        </button>
        <button type="button" className="cp-center-btn" aria-label="Skip 10 seconds" title="Skip 10s"
          onClick={e => { e.stopPropagation(); seekRelative(10) }} onTouchEnd={stopTouch} onDoubleClick={stopTouch}>
          <I.Skip10 />
        </button>
      </div>

      <div
        className={`cp-controls${showControls ? '' : ' hidden'}`}
        onClick={e => e.stopPropagation()}
        onDoubleClick={e => e.stopPropagation()}
        onMouseEnter={() => { clearTimeout(hideTimerRef.current); setShowControls(true) }}
        onMouseLeave={showControlsNow}
        onTouchStart={e => { e.stopPropagation(); showControlsNow() }}
        onTouchEnd={stopTouch}
      >
        <div className="cp-gradient" />

        {/* Seek bar */}
        <div
          className={`cp-seek-wrap${scrubPct !== null ? ' scrubbing' : ''}`}
          ref={seekBarRef}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration) || 0}
          aria-valuenow={Math.round(shownTime) || 0}
          aria-valuetext={`${fmtTimeSpoken(shownTime)} of ${fmtTimeSpoken(duration)}${chapterAtPlayhead ? `, ${chapterAtPlayhead.label}` : ''}`}
          onPointerDown={onSeekPointerDown}
          onPointerMove={onSeekPointerMove}
          onPointerUp={onSeekPointerEnd}
          onPointerCancel={onSeekPointerEnd}
          onPointerLeave={() => setHoverPct(null)}
          onKeyDown={onSeekKeyDown}
        >
          <div className="cp-seek-track" />
          <div className="cp-seek-buffered" style={{ width: `${bufferedPct}%` }} />
          <div className="cp-seek-progress" style={{ width: `${pct}%` }} />

          {sponsor.enabled && duration > 0 && sponsorSegs.map((seg, i) => {
            const [start, end] = seg.segment || []
            if (start == null || end == null) return null
            const left = Math.max(0, Math.min(100, (start / duration) * 100))
            const width = Math.max(0.5, Math.min(100 - left, ((end - start) / duration) * 100))
            return (
              <div
                key={i}
                className="cp-seek-sponsor"
                style={{
                  left: `${left}%`,
                  width: `${width}%`,
                  background: SPONSOR_COLORS[seg.category] || '#fff',
                  opacity: activeCats.includes(seg.category) ? 0.85 : 0.25,
                }}
              />
            )
          })}

          {/* Chapter tick marks (skip index 0, the start of the video) */}
          {duration > 0 && chapters.map((c, i) => i > 0 && (
            <div key={i} className="cp-seek-chapter-tick" style={{ left: `${(c.time / duration) * 100}%` }} />
          ))}

          <div className="cp-seek-thumb" style={{ left: `${pct}%` }} />

          {/* Time / chapter / storyboard preview: mouse hover and while dragging */}
          {tipTime !== null && (
            <div className="cp-seek-tooltip" style={{ left: `${Math.max(2, Math.min(98, tipPct * 100))}%` }}>
              {storyboard && storyboard.url && (() => {
                const idx = Math.max(0, Math.min(storyboard.count - 1, Math.floor(tipTime / storyboard.interval)))
                const col = idx % storyboard.cols
                const row = Math.floor(idx / storyboard.cols)
                return (
                  <div
                    className="cp-seek-preview"
                    style={{
                      width: storyboard.tile_w,
                      height: storyboard.tile_h,
                      backgroundImage: `url(${storyboard.url})`,
                      backgroundPosition: `-${col * storyboard.tile_w}px -${row * storyboard.tile_h}px`,
                    }}
                  />
                )
              })()}
              {fmtTime(tipTime)}
              {tipChapter && <div className="cp-seek-tooltip-chapter">{tipChapter.label}</div>}
            </div>
          )}
        </div>

        {/* Button row */}
        <div className="cp-btn-row">
          {onPlayPrev && (
            <button type="button" className="cp-btn" onClick={onPlayPrev} aria-label="Previous video" title="Previous">
              <I.SkipPrev />
            </button>
          )}
          <button type="button" className="cp-btn" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (k)' : 'Play (k)'}>
            {playing ? <I.Pause /> : <I.Play />}
          </button>
          {onPlayNext && (
            <button type="button" className="cp-btn" onClick={onPlayNext} aria-label="Next video" title="Next (shift+→)">
              <I.SkipNext />
            </button>
          )}

          {/* Volume: click mutes; the slider opens on hover or focus.
              Mobile browsers expose a read-only volume, so use system controls. */}
          {canSetVolume && (
            <div
              className="cp-vol-wrap"
              onMouseEnter={() => setShowVolumeSlider(true)}
              onMouseLeave={() => setShowVolumeSlider(false)}
              onFocus={() => setShowVolumeSlider(true)}
              onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setShowVolumeSlider(false) }}
            >
              <button
                type="button"
                className="cp-btn"
                onClick={toggleMute}
                aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
                title={muted || volume === 0 ? 'Unmute (m)' : 'Mute (m)'}
              >
                {muted || volume === 0 ? <I.VolumeMuted /> : <I.Volume />}
              </button>
              {showVolumeSlider && (
                <input
                  className="cp-vol-slider"
                  type="range" min="0" max="1" step="0.05"
                  aria-label="Volume"
                  value={muted ? 0 : volume}
                  onChange={handleVolumeChange}
                />
              )}
            </div>
          )}

          <span className="cp-time">{fmtTime(shownTime)} / {fmtTime(duration)}</span>

          <div style={{ flex: 1 }} />

          {/* Settings menu */}
          <div className="cp-menu-wrap" style={{ position: 'relative' }}>
            <button
              type="button"
              className={`cp-btn${showSettingsMenu ? ' cp-btn-active' : ''}`}
              aria-label="Settings"
              aria-haspopup="menu"
              aria-expanded={showSettingsMenu}
              title="Settings"
              onClick={() => { setShowSettingsMenu(s => !s); setSettingsView('main') }}
            >
              <I.Settings />
            </button>
          </div>

          {/* Chapters */}
          {chapters.length > 0 && (
            <div className="cp-chapters-btn-wrap" style={{ position: 'relative' }}>
              <button
                type="button"
                className="cp-btn"
                aria-label="Chapters"
                aria-expanded={showChaptersPanel}
                title="Chapters"
                onClick={() => setShowChaptersPanel(p => !p)}
              >
                <I.List />
              </button>
              {showChaptersPanel && (
                <div className="cp-chapters-panel" role="menu">
                  {chapters.map((c, i) => (
                    <button
                      type="button"
                      role="menuitem"
                      key={i}
                      className={`cp-chapter-item${currentChapterIdx === i ? ' active' : ''}`}
                      aria-current={currentChapterIdx === i ? 'true' : undefined}
                      onClick={() => {
                        seekTo(c.time)
                        video?.play().catch(() => {})
                        setShowChaptersPanel(false)
                      }}
                    >
                      <span className="chapter-time">{c.display}</span>
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Fullscreen */}
          <button
            type="button"
            className="cp-btn"
            aria-label={fs.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title={fs.isFullscreen ? 'Exit fullscreen (f)' : 'Fullscreen (f)'}
            onClick={fs.toggle}
          >
            {fs.isFullscreen ? <I.ExitFullscreen /> : <I.Fullscreen />}
          </button>
        </div>
      </div>

      {/* Playlist countdown overlay */}
      {countdown !== null && (
        <div className="cp-countdown-overlay" onClick={stopTouch} onDoubleClick={stopTouch} onTouchEnd={stopTouch}>
          <div className="cp-countdown-box" role="alertdialog" aria-label="Next video">
            <div className="cp-countdown-number">{countdown}</div>
            <div className="cp-countdown-label">Next video</div>
            <div className="cp-countdown-actions">
              <button type="button" className="cp-countdown-btn" onClick={() => { setCountdown(null); onPlayNextRef.current?.() }}>
                Play now
              </button>
              <button type="button" className="cp-countdown-btn cp-countdown-cancel" onClick={() => setCountdown(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings menu: top level so it sits above the center overlay */}
      {showSettingsMenu && (
        <div
          className="cp-settings-backdrop"
          onClick={closeSettings}
          onDoubleClick={stopTouch}
          onTouchEnd={closeSettings}
          onPointerDown={stopTouch}
        />
      )}
      {showSettingsMenu && (
        <div
          className="cp-settings-menu"
          role="menu"
          onClick={stopTouch}
          onDoubleClick={stopTouch}
          onTouchStart={stopTouch}
          onTouchEnd={stopTouch}
          onPointerDown={stopTouch}
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeSettings() } }}
        >
          {settingsView === 'main' && (
            <>
              {hasSubs && (
                <button type="button" role="menuitem" className="cp-settings-row" onClick={() => setSettingsView('subs')}>
                  <span className="cp-settings-icon"><I.CC /></span>
                  <span className="cp-settings-label">Subtitles</span>
                  <span className={`cp-settings-value${showSubs ? ' active' : ''}`}>
                    {showSubs && selectedTrack ? langLabel(selectedTrack.lang) : 'Off'}
                  </span>
                </button>
              )}

              <button type="button" role="menuitem" className="cp-settings-row" onClick={() => setSettingsView('speed')}>
                <span className="cp-settings-icon"><I.Speed /></span>
                <span className="cp-settings-label">Playback speed</span>
                <span className={`cp-settings-value${playbackRate !== 1 ? ' active' : ''}`}>{playbackRate === 1 ? 'Normal' : `${playbackRate}x`}</span>
              </button>

              <button type="button" role="menuitem" className="cp-settings-row" onClick={() => setSettingsView('quality')}>
                <span className="cp-settings-icon"><I.Settings /></span>
                <span className="cp-settings-label">Quality</span>
                <span className="cp-settings-value">{(qualityOpts.find(o => o.v === playbackQ) || qualityOpts[0])?.l ?? playbackQ}</span>
              </button>

              {pipSupported && (
                <button type="button" role="menuitem" className="cp-settings-row" onClick={() => { closeSettings(); onPip?.() }}>
                  <span className="cp-settings-icon"><I.Pip /></span>
                  <span className="cp-settings-label">Picture in Picture</span>
                </button>
              )}
            </>
          )}

          {settingsView === 'subs' && (
            <>
              <button type="button" className="cp-settings-row cp-settings-back" onClick={() => setSettingsView('main')}>
                <span className="cp-settings-icon"><I.Back /></span>
                <span className="cp-settings-label">Subtitles</span>
              </button>
              <div className="cp-settings-sub">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!showSubs}
                  className={`cp-popup-item${!showSubs ? ' active' : ''}`}
                  onClick={() => { setSubsOn(false); setSettingsView('main') }}
                >
                  Off
                </button>
                {subtitleTracks.map(t => {
                  const on = showSubs && selectedTrack?.lang === t.lang
                  return (
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={on}
                      key={t.lang}
                      className={`cp-popup-item${on ? ' active' : ''}`}
                      onClick={() => {
                        if (t.lang !== selectedTrack?.lang) onSubtitleLang?.(t.lang)
                        setSubsOn(true)
                        setSettingsView('main')
                      }}
                    >
                      {langLabel(t.lang)}
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {settingsView === 'speed' && (
            <>
              <button type="button" className="cp-settings-row cp-settings-back" onClick={() => setSettingsView('main')}>
                <span className="cp-settings-icon"><I.Back /></span>
                <span className="cp-settings-label">Playback speed</span>
              </button>
              <div className="cp-settings-sub">
                {SPEED_OPTS.map(s => (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={s === playbackRate}
                    key={s}
                    className={`cp-popup-item${s === playbackRate ? ' active' : ''}`}
                    onClick={() => setRate(s)}
                  >
                    {s === 1 ? 'Normal' : `${s}x`}
                  </button>
                ))}
              </div>
            </>
          )}

          {settingsView === 'quality' && (
            <>
              <button type="button" className="cp-settings-row cp-settings-back" onClick={() => setSettingsView('main')}>
                <span className="cp-settings-icon"><I.Back /></span>
                <span className="cp-settings-label">Quality</span>
              </button>
              <div className="cp-settings-sub">
                {qualityOpts.map(o => (
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={o.v === playbackQ}
                    key={o.v}
                    className={`cp-popup-item${o.v === playbackQ ? ' active' : ''}`}
                    onClick={() => { setSettingsView('main'); changeQuality(o.v) }}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
