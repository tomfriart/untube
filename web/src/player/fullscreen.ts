/** Fullscreen, everywhere. Apple's phones only allow it for the bare video, so
    our own player covers the screen there instead ("pseudo"). On Android the bar of the browser stays
    in sight then, and on an iPad that of the system with the clock, so there the real one is asked for
    at every moment at which it is allowed. An iPad has none for an app on its home screen: there the
    bar is black for as long as the player covers it (night() in lib/roof.ts). */
import { computed, signal } from '@preact/signals'
import { night } from '../lib/roof'
import { isIOS, isIPhone, isMobile } from './device'

type Old = { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void }
type Turning = ScreenOrientation & { lock?: (way: string) => Promise<void> }
/** What fills the screen; that UnTube itself does, on Android, does not count. */
export const current = () => { const e = document.fullscreenElement ?? (document as Old).webkitFullscreenElement ?? null; return e === document.documentElement ? null : e }
const unlock = () => { try { screen.orientation?.unlock?.() } catch { /* was not locked */ } }

/** An app on the home screen reaches the lower edge, but not always the upper one. */
function stripAbove(lies: boolean): number {
  if (!(navigator as { standalone?: boolean }).standalone) return 0
  const all = (lies ? Math.min : Math.max)(screen.width, screen.height), above = all - innerHeight
  return above > 0 && above < 100 ? above : 0
}

export class Fullscreen {
  readonly real = signal(false)
  readonly pseudo = signal(false)
  /** What lies above the app, in px: on the home screen of an iPhone it starts below the clock. */
  readonly above = signal(0)
  readonly on = computed(() => this.real.value || this.pseudo.value)
  #target: OldElement | null = null
  #video: HTMLVideoElement | null = null
  readonly #lying = matchMedia('(orientation: landscape)')
  /** Left by hand while the phone lies: it stays that way until the next turn. */
  #left = false
  /** It came because the phone was turned: turning it back ends it, but on an iPhone. */
  #turned = false
  /** An iPhone only has it for the bare video, in the player of Apple: never that one. An old iPad has none either. */
  get #never() { return isIPhone || (isIOS && !this.#target?.requestFullscreen) }
  /** Ends the black behind the clock of an iPad. */
  #day: (() => void) | null = null
  /** The browser was asked and did not answer yet. */
  #asks = false

  /** `target` is our own player, or the video itself for the browser's player. */
  attach(target: HTMLElement, video: HTMLVideoElement): () => void {
    this.#target = target
    this.#video = video
    const changed = () => { const was = this.real.peek(); this.real.value = current() === target; if (was && !this.real.peek()) this.#left = lying.matches; if (this.real.peek() && this.pseudo.peek()) this.#uncover(); if (!current()) unlock() }
    const lying = this.#lying, way = isMobile && !isIOS ? screen.orientation as ScreenOrientation | undefined : undefined, across = () => !!way?.type.startsWith('landscape')
    let was = lying.matches, timer: ReturnType<typeof setTimeout> | undefined
    const measure = () => { this.above.value = isIOS ? stripAbove(lying.matches) : 0 }
    const cover = (turned = false) => { if (lying.matches && !this.#left && !this.#asks && !this.on.peek() && !current()) void this.enter(turned) }, plays = () => cover()
    // Turning the phone covers the screen, playing or not, and turning it back
    // ends that. An iPhone keeps it until one leaves it by hand, at the wish of who uses it.
    // Not every turn is told in the same way, so all of them count.
    const turned = () => {
      measure()
      if (lying.matches === was) return
      was = lying.matches; this.#left = false
      clearTimeout(timer)
      // Ours is only a style and follows at once; the browser's own waits for the end of the turn.
      timer = setTimeout(() => { if (lying.matches) cover(isIOS); else if (!isIPhone) { this.#uncover(); if (isIOS && this.#turned && current() === target) { this.exit(); this.#left = false } } }, isIOS ? 0 : 300)
    }
    // Android allows it without a tap only within this very event, so nothing may come in between.
    let lay = across()
    const spun = () => {
      if (across() === lay) return
      lay = !lay; this.#left = false
      if (lay) { if (!this.on.peek() && !current()) void this.enter(true) } else if (this.#turned && current() === target) { this.exit(); this.#left = false }
    }
    // Or with a tap: the first one on a player that only covers the page.
    const tapped = () => { if (this.#never || !this.pseudo.peek()) return; this.#uncover(); void this.enter(this.#turned) }
    // The player keeps the click of a finger on the picture to itself. One that slid counts for nothing; a button says itself what it does.
    const touched = (e: Event) => { if (navigator.userActivation?.isActive !== false && !(e.target as Element).closest('button, [role=slider]')) tapped() }
    document.addEventListener('fullscreenchange', changed); document.addEventListener('webkitfullscreenchange', changed)
    if (isMobile) { lying.addEventListener('change', turned); addEventListener('resize', turned); video.addEventListener('play', plays); way?.addEventListener?.('change', spun); target.addEventListener('click', tapped); target.addEventListener('touchend', touched) }
    return () => {
      clearTimeout(timer)
      document.removeEventListener('fullscreenchange', changed); document.removeEventListener('webkitfullscreenchange', changed)
      lying.removeEventListener('change', turned); removeEventListener('resize', turned); video.removeEventListener('play', plays); way?.removeEventListener?.('change', spun); target.removeEventListener('click', tapped); target.removeEventListener('touchend', touched)
      if (current() === target) this.exit()
      this.#left = false
      this.#uncover()
      unlock()
    }
  }
  /** In the browser's top layer: iOS can cut off what covers the screen from within a
      page that scrolls, although it has the right size. */
  #cover() {
    const t = this.#target!
    this.pseudo.value = true
    if (isIOS) this.above.value = stripAbove(this.#lying.matches)
    if (t.showPopover && !t.hasAttribute('popover')) { t.setAttribute('popover', 'manual'); t.showPopover() }
    this.#day ??= night()
  }
  #uncover() {
    const t = this.#target
    this.pseudo.value = false
    this.#day?.(); this.#day = null
    if (t?.hasAttribute('popover')) { if (t.matches(':popover-open')) t.hidePopover(); t.removeAttribute('popover') }
  }
  /** `turned`: by turning the phone, which then goes on deciding which way up it is. */
  enter = async (turned = false) => {
    const t = this.#target, v = this.#video, own = t !== v
    if (!t) return
    this.#turned = turned
    if (this.#never && own) { this.#cover(); return }
    this.#asks = true
    try {
      if (t.requestFullscreen) await t.requestFullscreen({ navigationUI: 'hide' })
      else if (t.webkitRequestFullscreen) t.webkitRequestFullscreen()
      else if (!own && t.webkitEnterFullscreen) t.webkitEnterFullscreen()
      else throw new Error('not here')
    } catch { if (own) this.#cover(); return } finally { this.#asks = false }
    // Upright videos stay upright, and an iPad is large enough either way.
    if (isMobile && !isIOS && !turned && !(v && v.videoHeight > v.videoWidth)) (screen.orientation as Turning | undefined)?.lock?.('landscape').catch(() => {})
  }
  exit = () => {
    this.#left = this.#lying.matches
    if (this.pseudo.peek()) { this.#uncover(); unlock(); return }
    if (!current()) return
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {}); else (document as Old).webkitExitFullscreen?.()
  }
  /** Asks the browser itself: its event, which sets `real`, comes a moment later. */
  toggle = () => { if (this.pseudo.peek() || (this.#target && current() === this.#target)) this.exit(); else void this.enter() }
}
