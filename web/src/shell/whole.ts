/** On Android UnTube takes the whole screen, without the bars. A browser allows that only for a tap, and ends it when a page is loaded anew, as happens when somebody goes in. */
import { signal } from '@preact/signals'
import { door } from '../data/me'
import { read, write } from '../lib/storage'
import { isIOS, isMobile } from '../player/device'

const KEY = 'untube_whole'
/** Elsewhere there is nothing to win: a computer has room, and an iPhone or iPad only allows it for a video. */
export const fits = isMobile && !isIOS
/** It belongs to the device, not to a person. */
export const whole = signal(read<boolean>(KEY, true, v => typeof v === 'boolean'))
/** What brings up a keyboard or another page, and the player, which asks for itself. */
const NOT_FOR = 'input, textarea, select, [contenteditable], a[target], .player'

/** As an app on the home screen it can begin that way: Android reads that here. The address is the same, as a service in front of UnTube may let only that one through. */
const describe = () => { document.querySelector('link[rel=manifest]')?.setAttribute('href', whole.peek() ? '/manifest.json?whole' : '/manifest.json') }
const tapped = (e: Event) => {
  if (!whole.peek() || door.peek() || document.fullscreenElement || (e.target as Element).closest?.(NOT_FOR)) return
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { /* with the next tap */ })
}
export function setWhole(on: boolean) {
  whole.value = on; write(KEY, on); describe()
  if (!on && document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {})
}
export function startWhole(): () => void {
  if (!fits) return () => {}
  describe(); document.addEventListener('click', tapped)
  return () => document.removeEventListener('click', tapped)
}
