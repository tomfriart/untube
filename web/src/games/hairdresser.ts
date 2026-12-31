/** The hairdresser: somebody with a lot of hair, and what is done to it. All places are in the box of 100 of the head. */
import { away, type Job } from './bench'
import type { Chance } from './chance'
import { bubble, drop } from './dirt'
import type { About } from './game'
import type { Point } from './lay'

export const DECORS = ['bow', 'flower', 'crown', 'star'] as const
export type Decor = typeof DECORS[number]
export type Work = 'dirt' | 'foam' | 'drops' | 'comb' | 'cut' | 'colour' | 'decor'
export interface Hair {
  /** One of the eight colours, and which of its own colours the hair has. */ face: number; own: number; /** From 1 to 3, as it is and as it has to be. */ long: number; want: number; washes: boolean; cuts: boolean
  /** What every lock becomes; so many have it already; and what one can choose from. */ colours: number[]; given: number; cans: number[]; decor: Decor | null; decors: Decor[]; /** How it has to be. */ photo: 'none' | 'hangs' | 'turns'; helps: boolean
}
export const LOCKS = 11
const HEAD: Point = { x: 50, y: 58 }, ROOT = 21, OFF = 7
/** A lock from its root to its end; `mid` is where one works on it. Those at the side hang down. */
export function lockAt(i: number, long: number): { root: Point; mid: Point; tip: Point } {
  const a = (198 - i * 21.6) * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), far = 9 + long * 8, root = { x: HEAD.x + dx * ROOT, y: HEAD.y + dy * ROOT }, tip = { x: root.x + dx * far * .92, y: root.y + dy * far + Math.abs(dx) ** 2 * far * .5 }
  return { root, tip, mid: { x: root.x + (tip.x - root.x) * .62, y: root.y + (tip.y - root.y) * .62 } }
}
export const inHair = (long: number) => { const all = Array.from({ length: LOCKS }, (_, i) => lockAt(i, long)); return (x: number, y: number) => Math.hypot(x - HEAD.x, y - HEAD.y) > ROOT + 6 && all.some(l => away({ x, y }, l.root, l.tip) <= OFF) }

const CLEAR = [0, 1, 2, 3, 5, 6, 7]
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Hair {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, face = c.int(8), cuts = band === 1 ? on > 2 : band === 2 ? on > 4 : band === 4 || band === 6, want = cuts ? band < 3 ? 2 : 1 + c.int(2) : 0
  const cans = band < 3 ? [] : c.some(CLEAR.filter(x => x !== face), band === 3 ? on < 5 ? 2 : 3 : 4), kinds = band < 5 ? 1 : band === 5 ? on < 5 ? 2 : 3 : 2, decors = band === 4 || band === 6 ? c.some(DECORS, 3) : []
  return {
    // Its own hair is not of the colour of its face.
    face, own: c.pick([0, 1, 2, 3].filter(o => !(o === 2 && face === 7) && !(o === 3 && (face === 1 || face === 4)))), long: cuts ? 3 : 2, want: want || 2, washes: band === 2 || band === 6 && on > 4, cuts,
    colours: cans.length ? Array.from({ length: LOCKS }, (_, i) => cans[i % kinds]!) : [], given: band === 5 ? kinds * 2 : 0, cans: [...cans].sort((a, b) => a - b), decor: decors[0] ?? null, decors: c.mix(decors), photo: band === 3 || band === 4 ? 'hangs' : band === 6 ? 'turns' : 'none', helps: at < 31,
  }
}
const all = (long: number) => Array.from({ length: LOCKS }, (_, i) => ({ ...lockAt(i, long).mid, r: 7 }))
/** What there is to do, one after another. */
export function stagesOf(r: Hair): Job[][] {
  const on = inHair(r.long), jobs: Job[] = []
  if (r.washes) jobs.push(
    { id: 'dirt', how: 'rub', tool: 'shampoo', on, shows: true, times: 4, reach: 10, makes: 'foam', draw: (pen, points) => points.forEach((p, i) => { pen.fillStyle = ['#7f5430', '#99683f', '#5f7a35'][i % 3]!; pen.globalAlpha = .85; pen.beginPath(); pen.arc(p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 1.200 + i * 13 % 4 * .5, 0, Math.PI * 2); pen.fill(); pen.globalAlpha = 1 }) },
    { id: 'foam', how: 'rub', tool: 'shower', on, times: 3, reach: 13, draw: (pen, points) => points.forEach((p, i) => bubble(pen, p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 3 + i * 13 % 4 * .8, 'rgb(255 255 255 / .5)')) },
    { id: 'drops', how: 'rub', tool: 'dryer', on, times: 3, reach: 13, draw: (pen, points) => points.forEach((p, i) => { if (i % 4 === 0) drop(pen, p.x, p.y, 1.900 + i % 3 * .4) }) })
  jobs.push({ id: 'comb', how: 'touch', tool: 'comb', by: 'rub', needs: 24, reach: 4, spots: all(r.long) })
  if (r.cuts) jobs.push({ id: 'cut', how: 'touch', tool: 'scissors', by: 'enter', needs: r.long - r.want, reach: 2, spots: all(r.long).map((_, i) => { const a = lockAt(i, r.want).tip, b = lockAt(i, r.long).tip; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: 6 } }) })
  if (r.colours.length) jobs.push({ id: 'colour', how: 'touch', tool: '', by: 'rub', needs: 22, reach: 3, spots: all(r.want).map((s, i) => ({ ...s, tool: `c${r.colours[i]!}` })).slice(r.given) })
  if (r.decor) jobs.push({ id: 'decor', how: 'put', spots: [{ x: 50, y: 34, r: 12, tool: r.decor }] })
  return jobs.map(j => [j])
}
