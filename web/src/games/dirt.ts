/** How dirt, foam and drops look: each on a canvas of its own over the toy, so that one tool takes away one of them. */
import { STEP, type Layer, type Spot } from './washing'

/** A canvas goes this far beside the toy, in its box of 100. */
export const EDGE = 12
const FULL = Math.PI * 2, CHALK = ['#ff9ad0', '#fff27a', '#9fe3ff', '#c5f59a']
type Pen = CanvasRenderingContext2D
/** The same again for the same place, so nothing jumps when the screen turns. */
const chanceAt = (x: number, y: number, n: number) => { const s = Math.sin(x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453; return s - Math.floor(s) }

function lump(pen: Pen, { x, y, r }: Spot, wild: number) {
  const n = 14, at = (i: number) => { const a = i / n * FULL, far = r * (1 - wild + wild * 1.6 * chanceAt(x, y, i % n)); return [x + far * Math.cos(a), y + far * Math.sin(a)] as const }
  pen.beginPath()
  for (let i = 0; i <= n; i++) { const [ax, ay] = at(i), [bx, by] = at(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2; if (i) pen.quadraticCurveTo(ax, ay, mx, my); else pen.moveTo(mx, my) }
  pen.fill()
}
const dot = (pen: Pen, x: number, y: number, r: number) => { pen.beginPath(); pen.arc(x, y, r, 0, FULL); pen.fill() }

function mud(pen: Pen, s: Spot) {
  pen.fillStyle = '#6b4423'; lump(pen, s, s.r > 40 ? .08 : .16)
  pen.fillStyle = '#7f5430'; lump(pen, { x: s.x - s.r * .08, y: s.y - s.r * .1, r: s.r * .78 }, .2)
  const n = Math.round(s.r * .9)
  for (let i = 0; i < n; i++) { const a = chanceAt(s.x, i, 1) * FULL, far = s.r * .72 * Math.sqrt(chanceAt(s.y, i, 2)); pen.fillStyle = i % 3 ? '#573518' : '#99683f'; dot(pen, s.x + far * Math.cos(a), s.y + far * Math.sin(a), 1.1 + 1.7 * chanceAt(i, s.x, 3)) }
}
function jam(pen: Pen, s: Spot) {
  pen.fillStyle = '#c4123f'; lump(pen, s, .2)
  // It runs down a little.
  for (const k of [-.45, .3]) { const long = s.r * (.9 + .5 * chanceAt(s.x, s.y, k * 9)); pen.beginPath(); pen.roundRect(s.x + k * s.r - 2.4, s.y, 4.8, long, 2.4); pen.fill() }
  pen.fillStyle = '#e8305f'; lump(pen, { x: s.x, y: s.y - s.r * .06, r: s.r * .72 }, .22)
  pen.fillStyle = 'rgb(255 255 255 / .75)'; pen.beginPath(); pen.ellipse(s.x - s.r * .32, s.y - s.r * .38, s.r * .24, s.r * .12, -.6, 0, FULL); pen.fill()
}
function chalk(pen: Pen, s: Spot, i: number) {
  pen.strokeStyle = CHALK[i % CHALK.length]!; pen.lineWidth = 3.6; pen.lineCap = pen.lineJoin = 'round'
  pen.beginPath(); for (let k = 0; k <= 26; k++) { const p = k / 26, x = s.x - s.r * .85 + p * s.r * 1.7, y = s.y + Math.sin(p * 17 + s.x) * s.r * .72; if (k) pen.lineTo(x, y); else pen.moveTo(x, y) } pen.stroke()
  // Chalk leaves some of what lies under it free.
  pen.globalCompositeOperation = 'destination-out'
  for (let k = 0; k < 60; k++) dot(pen, s.x + (chanceAt(k, s.x, 5) - .5) * 2 * s.r, s.y + (chanceAt(s.y, k, 6) - .5) * 2 * s.r, .55)
  pen.globalCompositeOperation = 'source-over'
}
export const DRAW = { mud, jam, chalk }

/** One looks through it: a thin skin, and a light on it. `tint`: for on something white. */
export function bubble(pen: Pen, x: number, y: number, r: number, tint = 'rgb(255 255 255 / .26)') {
  pen.fillStyle = tint; dot(pen, x, y, r); pen.strokeStyle = 'rgb(255 255 255 / .85)'; pen.lineWidth = .8; pen.stroke()
  pen.fillStyle = 'rgb(255 255 255 / .95)'; dot(pen, x - r * .35, y - r * .38, r * .22)
}
export function drop(pen: Pen, x: number, y: number, r: number) {
  pen.fillStyle = 'rgb(70 150 245 / .72)'; pen.beginPath(); pen.moveTo(x, y - r * 1.7); pen.quadraticCurveTo(x + r * 1.15, y - r * .2, x + r, y + r * .25); pen.arc(x, y + r * .25, r, 0, Math.PI); pen.quadraticCurveTo(x - r * 1.15, y - r * .2, x, y - r * 1.7); pen.fill()
  pen.fillStyle = 'rgb(255 255 255 / .85)'; dot(pen, x - r * .35, y + r * .05, r * .28)
}
/** A canvas whose unit is that of the toy. */
export function penOf(el: HTMLCanvasElement | null | undefined): Pen | null {
  const pen = el?.getContext?.('2d'); if (!pen || !el) return null
  const k = el.width / (100 + 2 * EDGE); pen.setTransform(k, 0, 0, k, EDGE * k, EDGE * k); return pen
}
export const empty = (el: HTMLCanvasElement | null | undefined) => { const pen = el?.getContext?.('2d'); if (pen && el) { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, el.width, el.height) } }
/** Takes away what lies between here and there. */
export function wipe(el: HTMLCanvasElement | null | undefined, from: { x: number; y: number }, to: { x: number; y: number }, reach: number) {
  const pen = penOf(el); if (!pen) return
  pen.globalCompositeOperation = 'destination-out'; pen.strokeStyle = '#000'; pen.lineCap = 'round'; pen.lineWidth = reach * 2; pen.beginPath(); pen.moveTo(from.x, from.y); pen.lineTo(to.x, to.y + .01); pen.stroke(); pen.globalCompositeOperation = 'source-over'
}
/** How far a point reaches when it gets thinner, and how soft that is: so that points beside each other make one even stain, without squares. */
const SOFT = 9, SPREAD = 3.4, SHARE = STEP * STEP / (2 * Math.PI * SPREAD * SPREAD)
/** Leaves only a part of what is there: around a point, softly. Its neighbours do the rest. */
export function thin(el: HTMLCanvasElement | null | undefined, { x, y }: { x: number; y: number }, stays: number, r = SOFT) {
  const pen = penOf(el); if (!pen) return
  const g = pen.createRadialGradient(x, y, 0, x, y, r)
  for (let i = 0; i < 6; i++) { const far = i / 6 * r; g.addColorStop(i / 6, `rgb(0 0 0 / ${(1 - stays ** (SHARE * Math.exp(-far * far / (2 * SPREAD * SPREAD)))).toFixed(3)})`) }
  g.addColorStop(1, 'rgb(0 0 0 / 0)')
  pen.globalCompositeOperation = 'destination-out'; pen.fillStyle = g; dot(pen, x, y, r); pen.globalCompositeOperation = 'source-over'
}
/** Where there is something of the toy: from the drawing itself. Everywhere, when it can not be looked at. */
export async function shapeOf(svg: SVGSVGElement | null | undefined): Promise<{ on: (x: number, y: number) => boolean; mask: HTMLCanvasElement | null }> {
  const all = { on: () => true, mask: null }; if (!svg || typeof Image === 'undefined') return all
  try {
    const copy = svg.cloneNode(true) as SVGSVGElement, N = 2 * (100 + 2 * EDGE), el = document.createElement('canvas'); el.width = el.height = N
    const pen = el.getContext('2d', { willReadFrequently: true }); if (!pen) return all
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', '200'); copy.setAttribute('height', '200')
    const img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`; await img.decode()
    // A little wider than the toy itself: dirt sticks to its side too.
    for (let i = 0; i < 12; i++) pen.drawImage(img, 2 * EDGE + 3 * Math.cos(i / 12 * FULL), 2 * EDGE + 3 * Math.sin(i / 12 * FULL), 200, 200)
    const seen = pen.getImageData(0, 0, N, N).data
    return { on: (x, y) => { const px = Math.round((x + EDGE) * 2), py = Math.round((y + EDGE) * 2); return px >= 0 && py >= 0 && px < N && py < N && seen[(py * N + px) * 4 + 3]! > 90 }, mask: el }
  } catch { return all }
}
/** Only what lies on the toy stays. */
export function clip(el: HTMLCanvasElement | null | undefined, mask: HTMLCanvasElement | null) {
  const pen = el?.getContext?.('2d'); if (!pen || !el || !mask) return
  pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalCompositeOperation = 'destination-in'; pen.drawImage(mask, 0, 0, el.width, el.height); pen.globalCompositeOperation = 'source-over'
}
/** From behind to the front: the dirt lies on the foam, so one always sees what is still to be washed off. */
export const LAYERS: readonly Layer[] = ['foam', 'chalk', 'jam', 'mud', 'drops']
