import { signal } from '@preact/signals'
import { ios, ipad } from './screen'

/* iOS lays a blur over the top of an app on the home screen, unless it finds something fixed along that edge with a colour of its own (styles/shell.css).
   That is .roof, which index.html lays down before anything else. An iPhone looks again whenever something fixed comes or goes. An iPad looks only until the
   first touch after the page has loaded; from then on it remembers the element it found and its colour, and once that element is gone the blur is back until the
   page loads again (Page::canSampleTopFixedContainerEdge and updateFixedContainerEdges in WebKit). So there is one strip, which is never replaced, hidden or
   covered: only its colour changes. The one exception is bare(), after which the page has to be loaded anew. */
const strip = ios ? document.querySelector<HTMLElement>('.roof') : null, root = document.documentElement
/** The colour of the page over its own top, for as long as an iPhone is being turned (styles/shell.css, lib/turn.ts). */
const veil = strip && !ipad ? document.createElement('div') : null
if (veil) { veil.className = 'veil'; strip!.after(veil) }
const screens: { of: string }[] = []
let knock: HTMLElement | undefined

/** The colour that an iPad keeps from the first touch on, and empty until then. `kept`: as the screen of then named it. */
export const stays = signal('')
let kept = '', worn = ''
const look = () => `${root.dataset.theme} ${root.dataset.skin}`
/** An iPad has one colour along the top, whatever comes on screen later. So there a page that lies over another one is a sheet below that colour, and names none of its own. */
export const sheets = !!strip && ipad
/** Whether a screen of this colour goes with what is along the top. */
export const fits = (of: string) => !stays.value || kept === of

const BLACK = 'rgb(0, 0, 0)'
function paint() {
  if (!strip) return
  const of = screens.at(-1)?.of
  // What lies behind the page shows beside it while the device is being turned.
  root.style.background = !of ? '' : strip.isConnected ? stays.peek() || of : BLACK
  if (stays.peek()) return
  for (const s of [strip, veil]) if (of) s?.style.setProperty('--roof', of); else s?.style.removeProperty('--roof')
  // Something fixed that comes and goes, so that iOS looks again.
  knock?.remove(); knock = document.createElement('i'); knock.className = 'knock'; root.append(knock)
}

/** The colour along the top while a screen is there. The one that came last has its way. */
export function cover(of: string) {
  const s = { of }; screens.push(s); paint()
  return { turn(to: string) { s.of = to; paint() }, leave() { screens.splice(screens.indexOf(s), 1); paint() } }
}

if (strip && ipad) for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { if (stays.peek()) return; worn = look(); kept = strip.style.getPropertyValue('--roof').trim(); strip.style.backgroundColor = stays.value = getComputedStyle(strip).backgroundColor }, { capture: true, once: true })

/** For a screen that is black along the top, on an iPad that keeps another colour. Without the strip its blur lies there, and of black that is black. Only a new page has the strip back. Returns whether it is black for good. */
export function bare(): boolean { if (strip?.isConnected && stays.peek() && stays.peek() !== BLACK) { strip.remove(); paint() } return spent() }
/** Whether the blur of an iPad lies over the top of the page, as there is nothing any more that keeps it away. */
export const blurs = () => !!strip && ipad && !strip.isConnected
/** Whether an iPad can only show the colour of another screen again once the page is loaded anew. */
export const spent = () => !!strip && ipad && (!strip.isConnected || stays.peek() === BLACK)

/** The colour of the page along its top edge, while that is not one of the theme: for the strip of iPhones and iPads. */
export const roof = signal('')

/** Whether an iPad has the colour of another theme along the top than the page below it: it changed after the first touch, by hand or with the evening. Only a page that is loaded anew has the right one.
    A screen with a colour of its own has nothing to do with the theme, and the colours of videos go over into the one that is there (skins/ground.css). */
export function outworn(): boolean {
  const of = screens.at(-1)?.of
  if (!strip || !stays.peek() || of === undefined || of !== roof.peek()) return false
  if (worn !== look()) return true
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
