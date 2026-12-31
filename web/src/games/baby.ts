/** Caring for a baby: its bottle, a clean nappy, a bath, what it cries for, porridge, and to bed. A baby sits where an animal sits (caring.ts), in a box of 100 of its own; all places here are in that of the workbench. */
import type { Job, Spot } from './bench'
import { standOf } from './caring'
import { rise, type Chance } from './chance'
import { bubble, drop } from './dirt'
import type { About } from './game'
import type { Point } from './lay'

export const BABIES = 5
export const PICS = ['star', 'heart', 'moon', 'flower'] as const, WEAVES = ['dots', 'stripes', 'stars', 'hearts'] as const, TINTS = ['b', 'y', 'r', 'g'] as const
export type Pic = typeof PICS[number]
export type Weave = typeof WEAVES[number]
export type Tint = typeof TINTS[number]
export type Nappy = `${Pic}${Tint}`
export type Suit = `${Weave}${Tint}`
/** What it puts on or in its mouth, and what lies beside it. */
const WORN = ['dummy', 'blanket', 'hat'] as const, LIES = ['bear', 'rattle', 'duck', 'book', 'ball'] as const
export type Item = typeof WORN[number] | typeof LIES[number]
export type Nurse = 'milk' | 'burp' | 'off' | 'wipe' | 'powder' | 'nappy' | 'soap' | 'foam' | 'wet' | 'dress' | 'eat' | 'mouth' | 'song' | 'wish'
export interface Nursing {
  /** How they look, 0 to 4. */ babies: number[]; suit: Suit; /** What lies there to choose from; empty: it is not about that. */ suits: Suit[]; nappy: Nappy; nappies: Nappy[]; /** Which of the places are dirty. */ smears: number[]
  baths: boolean; milk: boolean; burp: boolean; eats: boolean; cries: boolean; bed: boolean; wishes: Item[]; tray: Item[]; times: number; reach: number; helps: boolean
}
const put = (many: number, i: number, [x, y]: readonly [number, number]): Point => { const p = standOf(many, i); return { x: p.x + x * p.s, y: p.y + y * p.s } }
const MOUTH = [50, 49] as const, BACK = [50, 74] as const, WAIST = [50, 85] as const, /** On the cloth over its lap: five in the middle, one beside it. */ SMEARS = [[45, 86], [55, 86], [50, 92.500], [40.500, 92], [59.500, 92], [33.500, 87]] as const, PUFFS = [[34, 89], [66, 89]] as const, MESS = [[41, 52], [60, 52], [50, 57], [36, 45]] as const
export const mouthAt = (many: number, i: number) => put(many, i, MOUTH)
/** So far the dirty nappy is pulled down, in a box of the baby. */
export const PULL = 16
export const downAt = () => put(1, 0, [50, 89])
export const smearAt = (k: number) => put(1, 0, SMEARS[k]!)
export const puffAt = (k: number) => put(1, 0, PUFFS[k]!)
export const messAt = (k: number) => put(1, 0, MESS[k]!)
export const MESSES = MESS.length
/** Its hair and its shoulders above the water, or all of it in a towel; never the face. */
export const toWash = (all: boolean) => (x: number, y: number) => { const p = standOf(1, 0), u = (x - p.x) / p.s, v = (y - p.y) / p.s; return Math.hypot(u - 50, v - 35) < 25 && ((u - 50) / 19) ** 2 + ((v - 39) / 16) ** 2 > 1 || ((u - 50) / 25) ** 2 + ((v - 73) / 23) ** 2 < 1 && (all || v < 64) }

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Nursing {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, later = on > 4, two = band === 5 && later, dresses = band === 3 || band === 6
  const pics = c.mix(PICS), nappy: Nappy = `${pics[0]!}${c.pick(TINTS)}`, tint = nappy.slice(-1) as Tint, weaves = c.mix(WEAVES), suit: Suit = `${weaves[0]!}${c.pick(TINTS)}`, dye = suit.slice(-1) as Tint, other = (not: Tint) => c.pick(TINTS.filter(t => t !== not))
  // First another picture, then also the same one in another colour.
  const nappies: Nappy[] = band !== 2 ? [] : c.mix<Nappy>([nappy, `${pics[1]!}${c.pick(TINTS)}`, `${pics[2]!}${later ? tint : c.pick(TINTS)}`, ...later ? [`${pics[0]!}${other(tint)}` as const] : []])
  const suits: Suit[] = !dresses ? [] : c.mix<Suit>([suit, `${weaves[1]!}${c.pick(TINTS)}`, `${weaves[2]!}${later ? dye : c.pick(TINTS)}`, ...later ? [`${weaves[0]!}${other(dye)}` as const] : []])
  const wishes: Item[] = band === 4 ? c.mix([...c.some(LIES, 2), ...c.some(WORN, later ? 2 : 1)]).sort((a, b) => Number(a === 'dummy') - Number(b === 'dummy')) : band === 1 || band === 5 ? c.some<Item>([...WORN, ...LIES], two ? 2 : 1) : [], many = band === 1 ? on < 3 ? 2 : on < 6 ? 3 : 4 : band === 4 ? later ? 6 : 4 : 4
  return {
    babies: c.some(Array.from({ length: BABIES }, (_, i) => i), two ? 2 : 1), suit, suits, nappy, nappies, smears: band === 2 ? (n => [...c.some([0, 1, 2, 3, 4], Math.min(5, n)), ...n > 5 ? [5] : []])(3 + Math.floor(on / 3)) : [],
    baths: dresses, milk: band === 1 || band === 6 || band === 2 && later || band === 3 && later || two, burp: band === 1 || band === 6 || band === 3 && later || two, eats: band === 5 && !two, cries: band === 4, bed: band === 6,
    wishes, tray: wishes.length ? c.mix([...wishes, ...c.mix([...WORN, ...LIES].filter(x => !wishes.includes(x))).slice(0, many - wishes.length)]) : [], times: later ? 4 : 3, reach: rise(at, 12, 9), helps: at < 31,
  }
}
const anywhere = (two: boolean, i: number, tool: string): Spot => two ? { x: i ? 77 : 23, y: 70, r: 14, tool } : { x: 40, y: 66, r: 32, tool }
/** What there is to do, one after another. */
export function stagesOf(r: Nursing): Job[][] {
  const n = r.babies.length, two = n > 1, jobs: Job[] = [], each = (p: readonly [number, number], wide: number) => r.babies.map((_, i) => ({ ...put(n, i, p), r: two ? wide * .7 : wide }))
  if (r.nappies.length) jobs.push(
    { id: 'off', how: 'touch', tool: 'hand', by: 'down', needs: PULL * standOf(1, 0).s, reach: 2, spots: [{ ...put(1, 0, WAIST), r: 22 }] }, { id: 'wipe', how: 'touch', tool: 'wipe', by: 'rub', needs: 90, reach: 2.5, spots: r.smears.map(k => ({ ...smearAt(k), r: 5 })) },
    { id: 'powder', how: 'touch', tool: 'powder', by: 'hold', needs: 1300, reach: 2, spots: PUFFS.map((_, k) => ({ ...puffAt(k), r: 10 })) }, { id: 'nappy', how: 'put', spots: [anywhere(false, 0, r.nappy)] })
  if (r.baths) jobs.push(
    { id: 'soap', how: 'rub', tool: 'sponge', on: toWash(false), shows: true, times: r.times, reach: r.reach, makes: 'foam', draw: (pen, all) => all.forEach((p, i) => { if (i % 2) return; pen.fillStyle = ['#8a6a4a', '#a07c58'][i % 4 / 2]!; pen.globalAlpha = .75; pen.beginPath(); pen.arc(p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 1.300 + i * 13 % 5 * .4, 0, Math.PI * 2); pen.fill(); pen.globalAlpha = 1 }) },
    { id: 'foam', how: 'rub', tool: 'shower', on: toWash(false), times: 2, reach: r.reach * 1.2, draw: (pen, all) => all.forEach((p, i) => bubble(pen, p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 3 + i * 13 % 4 * .8, 'rgb(255 255 255 / .5)')) },
    { id: 'wet', how: 'rub', tool: 'towel', on: toWash(true), times: 2, reach: r.reach * 1.2, draw: (pen, all) => all.forEach((p, i) => { if (i % 3 === 0) drop(pen, p.x, p.y, 1.900 + i % 4 * .4) }) }, { id: 'dress', how: 'put', spots: [anywhere(false, 0, r.suit)] })
  if (r.milk) jobs.push({ id: 'milk', how: 'touch', tool: 'bottle', by: 'hold', needs: two ? 2600 : 3400, reach: 2, spots: each(MOUTH, 13) })
  if (r.burp) jobs.push({ id: 'burp', how: 'touch', tool: 'hand', by: 'enter', needs: two ? 4 : 5, reach: 1, spots: each(BACK, 19) })
  if (r.eats) jobs.push({ id: 'eat', how: 'touch', tool: 'spoon', by: 'enter', needs: 6, reach: 1, spots: each(MOUTH, 11) }, { id: 'mouth', how: 'touch', tool: 'cloth', by: 'rub', needs: 26, reach: 2.5, spots: MESS.map((_, k) => ({ ...messAt(k), r: 4 })) })
  if (two) jobs.push({ id: 'wish0', how: 'put', spots: r.wishes.map((w, i) => anywhere(true, i, w)) }); else r.wishes.forEach((w, i) => jobs.push({ id: `wish${i}`, how: 'put', spots: [anywhere(false, 0, w)] }))
  if (r.bed) jobs.push({ id: 'song', how: 'touch', tool: 'box', by: 'hold', needs: 6000, reach: 4, spots: [{ x: 44, y: 62, r: 44 }] })
  return jobs.map(j => [j])
}
export const nurseOf = (id: string) => id.replace(/\d+$/, '') as Nurse
