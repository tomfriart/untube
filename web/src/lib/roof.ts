import { signal } from '@preact/signals'
import { ios, ipad } from './screen'
import { unread } from './unclosed'

/* iOS lays a blur over the top of an app on the home screen, unless it finds something fixed along that edge with a colour of its own (styles/shell.css).
   That is .roof, which index.html lays down before anything else. An iPhone looks again whenever something fixed comes or goes. An iPad looks only until the
   first touch after the page has loaded; from then on it remembers the element it found and its colour, and once that element is gone the blur is back until the
   page loads again (Page::canSampleTopFixedContainerEdge and updateFixedContainerEdges in WebKit). So there is one strip, which is never replaced, hidden or
   covered: only its colour changes. The one exception is bare(), after which the page has to be loaded anew.
   As an app on the home screen an iPad does go on looking, as its page is never done loading (lib/unclosed.ts). There the strip keeps that colour all the same, and is black only for as long as a video covers the app: night(). */
const strip = ios ? document.querySelector<HTMLElement>('.roof') : null, root = document.documentElement
/** The colour of the page over its own top, for as long as an iPhone is being turned (styles/shell.css, lib/turn.ts). */
const veil = strip && !ipad ? document.createElement('div') : null
if (veil) { veil.className = 'veil'; strip!.after(veil) }
const screens: { of: string; behind: boolean }[] = []
let knock: HTMLElement | undefined

/** The colour that an iPad keeps from the first touch on, and empty until then. `kept`: as the screen of then named it. */
export const stays = signal('')
let kept = '', worn = ''
const theme = () => `${root.dataset.theme} ${root.dataset.skin}`
/** An iPad has one colour along the top, whatever comes on screen later. So there a page that lies over another one is a sheet below that colour, and names none of its own. */
export const sheets = !!strip && ipad
/** An iPhone as an app has nothing behind the clock while it lies on its side. There the strip keeps the colour that it needs upright: iOS begins with what it found last once the phone stands up again. */
export const keeps = !!strip && !ipad && (navigator as { standalone?: boolean }).standalone === true
/** Whether a screen of this colour goes with what is along the top. */
export const fits = (of: string) => !stays.value || kept === of

const BLACK = 'rgb(0, 0, 0)'
/** How many want black along the top. */
let nights = 0
/** Something fixed that comes and goes, so that iOS looks again. */
const look = () => { knock?.remove(); knock = document.createElement('i'); knock.className = 'knock'; root.append(knock) }
function behind() {
  const top = screens.at(-1), of = top?.of
  // What lies behind the page shows beside it while an iPhone is being turned. An iPad takes it for the bar whenever it does not count the strip, as under a player that covers the app: there it is that of the theme, but for a child.
  root.style.background = nights ? BLACK : !of || (ipad && !top!.behind) ? '' : strip!.isConnected ? stays.peek() || of : BLACK
}
function paint() {
  if (!strip) return
  behind()
  if (stays.peek()) return
  const of = screens.at(-1)?.of
  for (const s of [strip, veil]) if (of) s?.style.setProperty('--roof', of); else s?.style.removeProperty('--roof')
  look()
}

/** The colour along the top while a screen is there. The one that came last has its way. `behind`: on an iPad it also lies behind the page. */
export function cover(of: string, behind = false) {
  const s = { of, behind }; screens.push(s); paint()
  return { turn(to: string) { s.of = to; paint() }, leave() { screens.splice(screens.indexOf(s), 1); paint() } }
}

/** The colour of the strip, also while it is black. */
function own() {
  if (!nights) return getComputedStyle(strip!).backgroundColor
  const was = strip!.style.backgroundColor; strip!.style.backgroundColor = ''; const is = getComputedStyle(strip!).backgroundColor; strip!.style.backgroundColor = was
  return is
}

if (strip && ipad) for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { if (stays.peek()) return; worn = theme(); kept = strip.style.getPropertyValue('--roof').trim(); stays.value = own(); if (!nights) strip.style.backgroundColor = stays.peek() }, { capture: true, once: true })

/** Opens something over everything: `show`. Now and then an iPad may look at its top again (after each script that Safari itself runs), which no page is told of. What lies over the strip then is taken for it, and
    with the next touch that is what has to stay: a window or menu, and once it closes the blur lies over the app until the page is loaded anew. So there the strip is put back above whatever opens. An iPhone looks again by itself, and takes the colour of the window. */
export function over(show: () => void) {
  show()
  if (sheets) lift()
}
/** The strip above all that is open. */
function lift() {
  if (!strip!.isConnected || !strip!.showPopover) return
  if (strip!.matches(':popover-open')) strip!.hidePopover(); else strip!.setAttribute('popover', 'manual')
  strip!.showPopover()
}

/** Black behind the page, for as long as a video covers the app: what it gives back ends that. It shows beside the page while an iPhone is being turned.
    And on an iPad black along the top. There it has to be the strip that is black, above the player: of what fills the screen iPadOS does not take the colour (`isViewportSized` in LocalFrameView::fixedContainerEdges).
    Only on one that goes on looking; on another nothing changes. */
export function night(): () => void {
  if (!strip || (ipad && !unread())) return () => {}
  let on = true; nights++; shade()
  return () => { if (on) { on = false; nights--; shade() } }
}
function shade() {
  if (ipad) { strip!.style.backgroundColor = nights ? BLACK : stays.peek(); if (nights) lift() }
  behind(); look()
}

/** For a screen that is black along the top, on an iPad that keeps another colour. Without the strip its blur lies there, and of black that is black. Only a new page has the strip back. Returns whether it is black for good.
    One that goes on looking needs none of that: there it is night() that makes it black. */
export function bare(): boolean { if (sheets && unread()) return true; if (strip?.isConnected && stays.peek() && stays.peek() !== BLACK) { strip.remove(); paint() } return spent() }
/** Whether the blur of an iPad lies over the top of the page, as there is nothing any more that keeps it away. */
export const blurs = () => !!strip && ipad && !strip.isConnected
/** Whether an iPad can only show the colour of another screen again once the page is loaded anew. */
export const spent = () => sheets && !unread() && (!strip!.isConnected || stays.peek() === BLACK)

/** The colour of the page along its top edge, while that is not one of the theme: for the strip of iPhones and iPads. */
export const roof = signal('')

/** Whether an iPad has the colour of another theme along the top than the page below it: it changed after the first touch, by hand or with the evening. Only a page that is loaded anew has the right one.
    A screen with a colour of its own has nothing to do with the theme, and the colours of videos go over into the one that is there (skins/ground.css). */
export function outworn(): boolean {
  const of = screens.at(-1)?.of
  if (!strip || !stays.peek() || of === undefined || of !== roof.peek()) return false
  if (worn !== theme()) return true
  if (of) return false
  const was = strip.style.backgroundColor; strip.style.backgroundColor = ''; const now = getComputedStyle(strip).backgroundColor; strip.style.backgroundColor = was
  return now !== stays.peek()
}

const STEP = 140
let now: readonly number[] = [], t: ReturnType<typeof setInterval> | undefined

/** To another colour, along with a page that fades in `ms`. In steps, as iOS looks again at each of them. */
export function turnRoof(to: readonly number[], ms = 0) {
  clearInterval(t)
  const from = now, begun = performance.now()
  const step = () => {
    const at = from.length && ms ? Math.min(1, (performance.now() - begun) / ms) : 1, soft = at * at * (3 - 2 * at)
    now = to.map((c, i) => at < 1 ? from[i]! + (c - from[i]!) * soft : c); roof.value = `rgb(${now.map(Math.round).join(' ')})`
    if (at === 1) clearInterval(t)
    return at
  }
  if (step() < 1) t = setInterval(step, STEP)
}

/** The page has a colour of the theme again. */
export function noRoof() { clearInterval(t); now = []; roof.value = '' }
