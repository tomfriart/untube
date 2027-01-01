/** What a finger draws on the sheet, written down as well: then it can be drawn again when the child comes back to it. */
import { PAINT } from './drawing'
import { friends, sponge, STAMPS } from './stamps'

/** With what one draws on the sheet itself. */
export type Draws = 'crayon' | 'sponge' | 'roller' | 'stamp'
export const DRAWS: Draws[] = ['crayon', 'sponge', 'roller', 'stamp']
/** `p`: where the finger went, x and y by turns, in whole points of the sheet. `n`: which of the stamps. */
export interface Stroke { t: Draws; c: number; p: number[]; n?: number }
const WIDE = { crayon: 30, roller: 128 }, STAMP = 190, DAB = 34, STEP = 6
/** More numbers than this take too much room: then every second point of the lines goes, which one hardly sees. */
export const MOST = 14_000

/** One more place where the finger is. Says whether there is something to draw. */
export function goes(s: Stroke, x: number, y: number): boolean {
  const a = Math.round(x), b = Math.round(y), l = s.p.length, far = l ? Math.hypot(a - s.p[l - 2]!, b - s.p[l - 1]!) : Infinity
  // One friend for each time the finger comes down.
  if (l && (s.t === 'stamp' || far < (s.t === 'sponge' ? DAB : STEP))) return false
  s.p.push(a, b); return true
}
/** Draws it from this place on. */
export function draw(pen: CanvasRenderingContext2D, { t, c, p, n = 0 }: Stroke, from = 0) {
  const colour = PAINT[c] ?? PAINT[0]!
  for (let i = from; i < p.length; i += 2) {
    const x = p[i]!, y = p[i + 1]!
    if (t === 'stamp') friends(pen, n, x, y, STAMP, colour)
    else if (t === 'sponge') sponge(pen, x, y, colour)
    else { pen.strokeStyle = colour; pen.lineWidth = WIDE[t]; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(p[i - 2] ?? x, p[i - 1] ?? y); pen.lineTo(x, y + .01); pen.stroke() }
  }
}
/** The next stamp is always another one. */
export const nextStamp = (all: readonly Stroke[]) => all.filter(s => s.t === 'stamp').length % STAMPS
/** As many as there is room for. */
export function short(all: Stroke[]): Stroke[] {
  if (all.reduce((sum, s) => sum + s.p.length, 0) <= MOST) return all
  return all.map(s => s.t in WIDE && s.p.length > 8 ? { ...s, p: s.p.filter((_, i) => i < 2 || i >= s.p.length - 2 || i % 4 < 2) } : s)
}
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
/** Whether what was kept can be drawn. */
export const known = (v: unknown): v is Stroke[] => Array.isArray(v) && v.every((s: Partial<Stroke> | null) => !!s && DRAWS.includes(s.t!) && number(s.c) && Array.isArray(s.p) && s.p.length % 2 === 0 && s.p.every(number))
