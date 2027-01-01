/** What a drawing is made of besides its lines: where each part can be seen, and the picture that is kept. */
import { SHEET } from './pictures'
import { api } from '../lib/api'
import type { Point } from './lay'

const STEP = 13, COLS = Math.floor(SHEET.w / STEP), ROWS = Math.floor(SHEET.h / STEP)
export interface Seen { /** The part that is on top there, or -1. */ at: (p: Point) => number; /** Another part that is asked for and close by: a finger is not exact. */ near: (p: Point, far: number, wants: (i: number) => boolean) => number; /** In the middle of what one sees of it, and how much room there is. */ middle: ({ x: number; y: number; room: number } | null)[] }

/** `paths` lie over each other, the last on top. `under`: there something else lies over all of them. Null where nothing can be drawn, as in a test. */
export function look(paths: string[], under: (p: Point) => boolean = () => false): Seen | null {
  const pen = typeof Path2D === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (!pen) return null
  const all = paths.map(p => new Path2D(p)), at = (p: Point) => { for (let i = all.length - 1; i >= 0; i--) if (pen.isPointInPath(all[i]!, p.x, p.y)) return i; return -1 }
  const place = (k: number) => ({ x: (k % COLS + .5) * STEP, y: (Math.floor(k / COLS) + .5) * STEP }), cells = Array.from({ length: COLS * ROWS }, (_, k) => under(place(k)) ? -1 : at(place(k))), far = cells.map(() => 0)
  // How many steps to something else, there and back.
  const step = (k: number, dx: number, dy: number) => { const x = k % COLS + dx, y = Math.floor(k / COLS) + dy; return x < 0 || y < 0 || x >= COLS || y >= ROWS || cells[y * COLS + x] !== cells[k] ? 0 : far[y * COLS + x]! }
  for (let k = 0; k < cells.length; k++) far[k] = 1 + Math.min(step(k, -1, 0), step(k, 0, -1), step(k, -1, -1), step(k, 1, -1))
  for (let k = cells.length - 1; k >= 0; k--) far[k] = Math.min(far[k]!, 1 + Math.min(step(k, 1, 0), step(k, 0, 1), step(k, 1, 1), step(k, -1, 1)))
  const best = paths.map(() => -1)
  cells.forEach((i, k) => { if (i >= 0 && (best[i]! < 0 || far[k]! > far[best[i]!]!)) best[i] = k })
  return {
    at, middle: best.map(k => k < 0 ? null : { ...place(k), room: far[k]! * STEP }),
    near: (p, reach, wants) => cells.reduce<[number, number]>((found, i, k) => { if (i < 0 || !wants(i)) return found; const q = place(k), d = Math.hypot(q.x - p.x, q.y - p.y); return d < found[1] ? [i, d] : found }, [-1, reach])[0],
  }
}

/** The sheet as a picture of 1200 by 900: that is how it hangs. */
async function picture(svg: SVGSVGElement, crayon: HTMLCanvasElement | null) {
  const paper = document.createElement('canvas'), pen = Object.assign(paper, { width: 1200, height: 900 }).getContext('2d')!, high = 1200 * SHEET.h / SHEET.w, own = svg.cloneNode(true) as SVGSVGElement, image = new Image()
  for (const [k, v] of Object.entries({ width: 1200, height: Math.round(high), xmlns: 'http://www.w3.org/2000/svg' })) own.setAttribute(k, `${v}`)
  own.querySelectorAll('[data-help]').forEach(e => e.remove())
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(own))}`
  await image.decode()
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, 1200, 900)
  pen.drawImage(image, 0, (900 - high) / 2, 1200, high)
  if (crayon) pen.drawImage(crayon, 0, (900 - high) / 2, 1200, high)
  return new Promise<Blob>((yes, no) => paper.toBlob(b => b ? yes(b) : no(new Error('No picture')), 'image/jpeg', .9))
}
export async function hang(svg: SVGSVGElement, crayon: HTMLCanvasElement | null) {
  const form = new FormData()
  form.append('file', await picture(svg, crayon), 'drawing.jpg')
  await api('/api/kids/drawings', { method: 'POST', form })
}
