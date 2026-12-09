// Fullscreen handling shared by the custom and the native (browser) player.
//
// - Desktop and Android: real element fullscreen. On phones the screen is
//   then locked to landscape for landscape videos (orientation lock only
//   works while the document is fullscreen).
// - iPhone: Safari cannot make an element fullscreen, so the custom player
//   uses a CSS "pseudo fullscreen" (fixed, covering the viewport) and the
//   native player uses the video's own webkitEnterFullscreen().
import { useCallback, useEffect, useState } from 'react'

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
export const isIOS = /iPad|iPhone|iPod/.test(ua) ||
  (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isAndroid = /Android/.test(ua)
export const isMobileDevice = isIOS || isAndroid
// Mobile browsers expose a read-only volume; the hardware buttons control it.
export const canSetVolume = !isMobileDevice

export const fullscreenElement = () =>
  document.fullscreenElement || document.webkitFullscreenElement || null

const lockLandscape = video => {
  if (!isMobileDevice || !screen.orientation?.lock) return
  // Keep portrait videos (Shorts-style) upright.
  if (video && video.videoWidth && video.videoHeight && video.videoHeight > video.videoWidth) return
  screen.orientation.lock('landscape').catch(() => {})
}

const unlockOrientation = () => {
  try { screen.orientation?.unlock?.() } catch (_) {}
}

/** Request real fullscreen on `el`. Resolves true on success. */
async function requestNative(el, video) {
  try {
    if (isIOS && el.tagName === 'VIDEO' && el.webkitEnterFullscreen) { el.webkitEnterFullscreen(); return true }
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    else if (video?.webkitEnterFullscreen) { video.webkitEnterFullscreen(); return true }
    else return false
  } catch (_) {
    return false
  }
  lockLandscape(video)
  return true
}

/**
 * Fullscreen state and controls for a player.
 *
 * `container` is the element to make fullscreen (the custom player's root, or
 * the <video> itself for the native player). With `allowPseudo`, iPhone and
 * any refused request fall back to CSS pseudo fullscreen. With `autoRotate`,
 * turning a phone to landscape while a video plays enters fullscreen, and
 * turning it back exits an automatic or pseudo fullscreen.
 */
export function useFullscreen(container, video, { allowPseudo = false, autoRotate = true } = {}) {
  const [pseudo, setPseudo] = useState(false)
  const [nativeFs, setNativeFs] = useState(false)

  useEffect(() => {
    const onChange = () => {
      const active = !!container && fullscreenElement() === container
      setNativeFs(active)
      if (!fullscreenElement()) unlockOrientation()
    }
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('webkitfullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('webkitfullscreenchange', onChange)
    }
  }, [container])

  // Leaving the player (or switching videos) must not leave the page stuck
  // in pseudo fullscreen with a locked orientation.
  useEffect(() => () => { unlockOrientation() }, [])

  const enter = useCallback(async () => {
    if (!container) return
    if (allowPseudo && isIOS) { setPseudo(true); return }
    const ok = await requestNative(container, video)
    if (!ok && allowPseudo) setPseudo(true)
  }, [container, video, allowPseudo])

  const exit = useCallback(() => {
    if (pseudo) { setPseudo(false); unlockOrientation(); return }
    if (fullscreenElement()) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {})
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen()
    }
  }, [pseudo])

  const isFullscreen = pseudo || nativeFs
  const toggle = useCallback(() => { isFullscreen ? exit() : enter() }, [isFullscreen, enter, exit])

  useEffect(() => {
    if (!autoRotate || !isMobileDevice || !video) return
    let timer = null
    const check = () => {
      clearTimeout(timer)
      // Let the layout settle after a rotation before measuring.
      timer = setTimeout(() => {
        const landscape = window.matchMedia('(orientation: landscape)').matches
        const fs = pseudo || !!fullscreenElement()
        if (landscape && !fs && !video.paused) enter()
        else if (!landscape && pseudo) setPseudo(false)
      }, 300)
    }
    const media = window.matchMedia('(orientation: landscape)')
    media.addEventListener?.('change', check)
    video.addEventListener('play', check)
    return () => {
      clearTimeout(timer)
      media.removeEventListener?.('change', check)
      video.removeEventListener('play', check)
    }
  }, [autoRotate, video, pseudo, enter])

  return { isFullscreen, pseudo, enter, exit, toggle }
}
