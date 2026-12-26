/** The page in the colours of the video in view: its picture, shrunk to a few dots of colour, mixed, and
    stretched over the whole screen. That looks like a very strong blur and costs almost nothing. */
import { effect } from '@preact/signals'
import { read, write } from '../lib/storage'
import { colours as wanted, glassStrength, guests, painted } from '../theme/theme'
import './ground.css'
import { blur, N, tone } from './hues'

const small = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const root = document.documentElement
const on = () => wanted.value

/** Each picture as 16 x 9 dots, made once, and as early as possible: while scrolling there is no time for it. */
const [ACROSS, DOWN] = [16, 9], known = new Map<string, HTMLCanvasElement>(), asked = new Set<string>()
const fresh = (img: HTMLImageElement) => img.complete && !!img.naturalWidth && !known.has(img.currentSrc || img.src) && !asked.has(img.currentSrc || img.src), AT_ONCE = 2
function dots(img: HTMLImageElement): HTMLCanvasElement | null {
  const at = img.currentSrc || img.src, had = known.get(at)
  if (had) return had
  if (!fresh(img)) return null
  asked.add(at)
  const keep = (from: CanvasImageSource) => {
    // In two steps, so that all of the picture counts and not just a few of its points.
    const half = small(128, 72), c = small(ACROSS, DOWN), a = half.getContext('2d')!, b = c.getContext('2d')!
    a.imageSmoothingQuality = b.imageSmoothingQuality = 'high'
    a.drawImage(from, 0, 0, 128, 72); b.drawImage(half, 0, 0, ACROSS, DOWN)
    if (known.size > 300) known.clear()
    known.set(at, c); asked.delete(at); soon()
  }
  // One that cannot be read stays asked for, so it is not tried again and again.
  createImageBitmap(img, { resizeWidth: 128, resizeHeight: 72, resizeQuality: 'high' }).then(b => { keep(b); b.close() }).catch(() => keep(img)).catch(() => {})
  return null
}

/** The colours lie on the page in layers. A new one fades in over all others, which then go. The browser does that by
    itself, on every frame and also while one scrolls; and since nothing below stops, a new one can come at any time.
    Each has two canvases: the page, and the same piece of it for the strip along the top of an iPhone. */
interface Layer { on: HTMLCanvasElement[]; plays: Animation[]; z: number }
/** How long a fade takes and how long after its start the next may begin, in ms. The layers have to be enough for that. */
const FADE = 1400, GAP = 300, LAYERS = 7
let layers: Layer[] = [], newest: Layer | null = null, z = 0, begunAt = -1e9
const out = new ImageData(N, N); out.data.fill(255)
function put(l: Layer, p: Float32Array) {
  const top = [0, 0, 0]
  for (let i = 0, k = 0; i < p.length; i++) { out.data[k++] = p[i]!; if (i < N * 3) top[i % 3]! += p[i]! / N; if (i % 3 === 2) k++ }
  for (const c of l.on) c.getContext('2d')!.putImageData(out, 0, 0)
  root.style.setProperty('--roof', `rgb(${top.map(Math.round).join(' ')})`)
}
function leave(l: Layer) { l.z = 0; for (const a of l.plays) a.cancel(); l.plays = []; for (const c of l.on) c.style.visibility = 'hidden' }
const alone = (l: Layer) => { for (const x of layers) if (x.z && x.z < l.z) leave(x) }
/** Letters change at once with the theme, so the page has to as well. */
function replace(l: Layer, p: Float32Array) { put(l, p); for (const a of l.plays) a.finish(); alone(l) }
/** False when all layers are still busy. */
function cover(p: Float32Array): boolean {
  const l = layers.find(x => !x.z)
  if (!l) return false
  put(l, p); l.z = ++z
  for (const c of l.on) { c.style.zIndex = String(z); c.style.visibility = 'visible' }
  if (newest) {
    l.plays = l.on.map(c => c.animate({ opacity: [0, 1] }, { duration: FADE, easing: 'cubic-bezier(.45, 0, .55, 1)' }))
    l.plays[0]!.finished.then(() => alone(l)).catch(() => {})
  }
  newest = l; begunAt = performance.now()
  return true
}

/** The colours on screen before they are made darker or lighter, and the picture they are from. */
let shown: HTMLCanvasElement | null = null, leading = ''
const mix = small(N, N), pen = mix.getContext('2d', { willReadFrequently: true })!
function colours(d: HTMLCanvasElement) {
  // The middle of the picture, so it is zoomed in as well.
  pen.imageSmoothingQuality = 'high'; pen.drawImage(d, 2, 1, ACROSS - 4, DOWN - 2, 0, 0, N, N)
  const p = Float32Array.from(pen.getImageData(0, 0, N, N).data.filter((_, i) => i % 4 < 3))
  blur(p, 6); tone(p, root.dataset.theme === 'dark', guests.peek().length ? 1 : glassStrength.peek() / 100)
  return p
}

/** At the door the page has the colours of who can go in, or the three of who was tapped. None becomes wine red in the dark. */
const HUES = [[28, 46, 20], [217, 188, 246], [20, 40, 262], [254, 222, 264], [133, 168, 100], [43, 26, 80], [180, 146, 214], [282, 252, 222]] as const
const PLACES = [[.2, .14], [.84, .42], [.24, .88], [.82, .9]] as const
function people(tints: readonly number[]) {
  const c = small(ACROSS, DOWN), x = c.getContext('2d')!
  x.fillStyle = '#08080c'; x.fillRect(0, 0, ACROSS, DOWN)
  x.scale(ACROSS, DOWN)
  const all = tints.length > 1 ? tints.map(t => HUES[t]![0]) : HUES[tints[0]!]!
  all.slice(0, PLACES.length).forEach((hue, i) => {
    const [a, b] = PLACES[i]!, g = x.createRadialGradient(a!, b!, 0, a!, b!, .62)
    g.addColorStop(0, `hsl(${hue} 80% 58%)`); g.addColorStop(1, `hsl(${hue} 80% 58% / 0)`); x.fillStyle = g; x.fillRect(0, 0, 1, 1)
  })
  return c
}

let ofStage: HTMLImageElement | null = null
/** The pictures on screen; on the page of a video only its own. */
function pictures(): { img: HTMLImageElement; box: DOMRect }[] {
  const page = document.querySelector('.page:not([data-coming])'), stage = page?.querySelector<HTMLElement>('.stage')
  if (stage) {
    const url = /url\("(.+?)"\)/.exec(stage.style.backgroundImage)?.[1]
    if (url && ofStage?.getAttribute('src') !== url) { ofStage = new Image(); ofStage.src = url; ofStage.onload = soon }
    return ofStage ? [{ img: ofStage, box: stage.getBoundingClientRect() }] : []
  }
  const all = [...page?.querySelectorAll<HTMLImageElement>('.th img') ?? []].map(img => ({ img, box: img.getBoundingClientRect() })).filter(({ box }) => box.width > 60 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth)
  const cards = all.filter(a => a.img.closest('.card'))
  return cards.length ? cards : all
}

function look() {
  if (!on()) return
  if (guests.peek().length) {
    const name = `people ${guests.peek().join()}`
    if (name === leading) return
    const d = people(guests.peek())
    if (performance.now() - begunAt < GAP || !cover(colours(d))) return soon()
    shown = d; leading = name
    return
  }
  const all = pictures()
  if (!all.length) return // a page without videos keeps the colours it was reached with
  // The one nearest to the middle; another one has to be clearly nearer, or two would keep taking turns.
  const far = ({ img, box: b }: typeof all[number]) => Math.hypot(b.top + b.height / 2 - innerHeight * .42, (b.left + b.width / 2 - innerWidth / 2) * .3) - (img.src === leading ? 24 : 0)
  const { img } = all.reduce((x, y) => far(y) < far(x) ? y : x), d = dots(img)
  // The others for later, a few at a time: the browser stands still while it reads a picture, and a page can have dozens.
  const others = all.filter(a => fresh(a.img)); for (const a of others.slice(0, AT_ONCE)) dots(a.img)
  if (others.length > AT_ONCE) soon()
  if (!d || d === shown) return
  if (performance.now() - begunAt < GAP || !cover(colours(d))) return soon()
  shown = d; leading = img.src
}
let waiting = false
function soon() {
  if (waiting) return
  waiting = true
  setTimeout(() => { waiting = false; look() }, 80)
}

/** The last colours, so that the app opens with them. */
const KEY = 'untube_glass_colours', LENGTH = ACROSS * DOWN * 4
const isDots = (v: unknown): v is number[] => Array.isArray(v) && v.length === LENGTH && v.every(n => Number.isInteger(n) && n >= 0 && n <= 255)
function remember() { if (shown && !guests.peek().length) write(KEY, [...shown.getContext('2d')!.getImageData(0, 0, ACROSS, DOWN).data]) }
function recall() {
  const v = read<number[] | null>(KEY, null, isDots)
  if (!v) return
  shown = small(ACROSS, DOWN); shown.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(v), ACROSS, DOWN), 0, 0)
  cover(colours(shown))
}

/** Fine grain: without it one sees steps in such soft, dark colours. */
function grain() {
  const c = small(128, 128), x = c.getContext('2d')!, d = x.createImageData(128, 128)
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 9 }
  x.putImageData(d, 0, 0); return c.toDataURL()
}

let begun = false
export function startGround() {
  if (begun) return
  begun = true
  const page = document.createElement('div'), top = document.createElement('div'); page.className = 'ground'; top.className = 'ground-top'
  for (const d of [page, top]) { d.setAttribute('aria-hidden', 'true'); document.body.prepend(d) }
  layers = Array.from({ length: LAYERS }, () => ({ on: [page, top].map(d => { const c = small(N, N); c.style.visibility = 'hidden'; d.append(c); return c }), plays: [], z: 0 }))
  root.style.setProperty('--grain', `url(${grain()})`)
  recall()
  document.addEventListener('scroll', soon, true); addEventListener('resize', soon); document.addEventListener('load', soon, true)
  document.addEventListener('visibilitychange', () => { if (document.hidden) remember() })
  // For what nothing tells of, such as another page coming on screen with pictures that were already there.
  setInterval(() => { if (!document.hidden) look() }, 500)
  effect(() => { if (guests.value.length) look() })
  effect(() => { painted.value; const now = on(); root.toggleAttribute('data-ground', now); page.hidden = top.hidden = !now; if (!now) return; if (shown && newest) replace(newest, colours(shown)); soon() })
}
