/** Fullscreen, everywhere. Apple's phones only allow it for the bare video, so
    our own player covers the screen there instead ("pseudo"). */
import { computed, signal } from '@preact/signals'
import { isIOS, isMobile } from './device'

type Old = { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void }
type Turning = ScreenOrientation & { lock?: (way: string) => Promise<void> }
const current = () => document.fullscreenElement ?? (document as Old).webkitFullscreenElement ?? null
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

  /** `target` is our own player, or the video itself for the browser's player. */
  attach(target: HTMLElement, video: HTMLVideoElement): () => void {
    this.#target = target
    this.#video = video
    const changed = () => { this.real.value = current() === target; if (!current()) unlock() }
    const lying = this.#lying
    let was = lying.matches, timer: ReturnType<typeof setTimeout> | undefined
    const measure = () => { this.above.value = isIOS ? stripAbove(lying.matches) : 0 }
    const cover = () => { if (lying.matches && !this.#left && !this.on.peek() && !current()) void this.enter() }
    // Turning the phone covers the screen, playing or not, and turning it back
    // ends that. Not every turn is told in the same way, so all of them count.
    const turned = () => {
      measure()
      if (lying.matches === was) return
      was = lying.matches; this.#left = false
      clearTimeout(timer)
      // Ours is only a style and follows at once; the browser's own waits for the end of the turn.
      timer = setTimeout(() => { if (lying.matches) cover(); else this.#uncover() }, isIOS ? 0 : 300)
    }
    document.addEventListener('fullscreenchange', changed); document.addEventListener('webkitfullscreenchange', changed)
    if (isMobile) { lying.addEventListener('change', turned); addEventListener('resize', turned); video.addEventListener('play', cover) }
    return () => {
      clearTimeout(timer)
      document.removeEventListener('fullscreenchange', changed); document.removeEventListener('webkitfullscreenchange', changed)
      lying.removeEventListener('change', turned); removeEventListener('resize', turned); video.removeEventListener('play', cover)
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
  }
  #uncover() {
    const t = this.#target
    this.pseudo.value = false
    if (t?.hasAttribute('popover')) { if (t.matches(':popover-open')) t.hidePopover(); t.removeAttribute('popover') }
  }
  enter = async () => {
    const t = this.#target, v = this.#video, own = t !== v
    if (!t) return
    if (isIOS && own) { this.#cover(); return }
    try {
      if (t.requestFullscreen) await t.requestFullscreen({ navigationUI: 'hide' })
      else if (t.webkitRequestFullscreen) t.webkitRequestFullscreen()
      else if (!own && t.webkitEnterFullscreen) t.webkitEnterFullscreen()
      else throw new Error('not here')
    } catch { if (own) this.#cover(); return }
    // Upright videos stay upright.
    if (isMobile && !(v && v.videoHeight > v.videoWidth)) (screen.orientation as Turning | undefined)?.lock?.('landscape').catch(() => {})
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
