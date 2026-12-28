const nav = typeof navigator === 'undefined' ? undefined : navigator
/** iPads say they are a Mac, but have a touch screen. */
export const isIOS = /iPad|iPhone|iPod/.test(nav?.userAgent ?? '') || (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1)
export const isIPhone = /iPhone|iPod/.test(nav?.userAgent ?? '')
export const isMobile = isIOS || /Android/.test(nav?.userAgent ?? '')
/** On phones only the buttons on the side change the volume. */
export const canSetVolume = !isMobile
