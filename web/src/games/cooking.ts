import { type Chance } from './chance'
import { grid, type Area, type Box, type Point } from './lay'
import type { ThingName } from './things'

export const VEG = ['carrot', 'tomato', 'potato', 'mushroom', 'corn', 'pea', 'onion', 'broccoli', 'pumpkin'] as const
/** What nobody puts in soup. */
export const NOT = ['boot', 'sock', 'duck', 'ball'] as const satisfies readonly ('boot' | ThingName)[]
/** For on a pizza. */
export const TOPS = ['tomato', 'mushroom', 'olive', 'pepper', 'basil', 'pineapple'] as const
export type Food = typeof VEG[number] | typeof NOT[number] | typeof TOPS[number]

export interface Ask { food: Food; n: number; /** Only on the left (0) or the right (1) of a pizza. */ half?: 0 | 1 }
export interface Cooking {
  dish: 'soup' | 'pizza'; want: Ask[]; /** In the order in which it lies there. */ shelf: Food[]
  /** The recipe has a picture of each piece, or one with a number. */ shows: 'pictures' | 'numbers'
  /** After so many milliseconds the recipe turns over; 0: never. */ hides: number
  /** The child counts itself: nothing says when it is enough, and there can be too much. */ alone: boolean
}
const from = (at: number, n: number, first: number, last: number) => Math.round(first + (last - first) * at / (n - 1))
/** So many pieces over so many kinds: at least one of each, and no more than `most`. */
function share(c: Chance, total: number, kinds: number, most: number) { const n = Array.from({ length: kinds }, () => 1); for (let left = total - kinds; left > 0;) { const i = c.int(kinds); if (n[i]! < most) { n[i]!++; left-- } } return n }

function soup(step: number, c: Chance): Cooking {
  const part = Math.floor((step - 1) / 10), at = (step - 1) % 10, veg = c.mix(VEG), [total, kinds, most, there] = ([
    [from(at, 10, 3, 8), at < 3 ? 2 : 3, 3, from(at, 10, 4, 6)], [from(at, 10, 6, 14), at < 5 ? 3 : 4, 5, from(at, 10, 5, 8)], [from(at, 10, 4, 9), at < 3 ? 2 : at < 7 ? 3 : 4, 3, from(at, 10, 6, 9)],
  ] as const)[part]!, not = there < 7 ? 1 : 2
  return { dish: 'soup', want: share(c, total, kinds, most).map((n, i) => ({ food: veg[i]!, n })), shelf: c.mix<Food>([...veg.slice(0, there - not), ...c.some(NOT, not)]), shows: part === 1 ? 'numbers' : 'pictures', hides: part === 2 ? from(at, 10, 6000, 3500) : 0, alone: false }
}
function pizza(step: number, c: Chance): Cooking {
  const part = step < 9 ? 0 : step < 17 ? 1 : step < 25 ? 2 : 3, at = step - [1, 9, 17, 25][part]!, tops = c.mix(TOPS), rest = { dish: 'pizza', shows: 'numbers', hides: 0, alone: part % 2 === 1 } as const
  if (part < 2) { const total = part ? from(at, 8, 7, 13) : from(at, 8, 3, 9), kinds = part ? at < 4 ? 3 : 4 : at < 4 ? 2 : 3; return { ...rest, want: share(c, total, kinds, 5).map((n, i) => ({ food: tops[i]!, n })), shelf: c.mix(tops.slice(0, Math.min(6, kinds + 1 + Math.floor(at / 4)))) } }
  const total = part === 2 ? from(at, 8, 6, 12) : from(at, 6, 9, 15), kinds = part === 2 ? at < 3 ? 1 : 2 : at < 2 ? 2 : 3, there = tops.slice(0, kinds + 2)
  for (;;) {
    const [a, b] = [0, 1].map(half => { const foods = c.some(there, kinds); return share(c, half ? Math.floor(total / 2) : Math.ceil(total / 2), kinds, 6).map((n, i): Ask => ({ food: foods[i]!, n, half: half as 0 | 1 })) }) as [Ask[], Ask[]], of = (h: Ask[]) => h.map(x => `${x.food}${x.n}`).sort().join()
    if (of(a) !== of(b)) return { ...rest, want: [...a, ...b], shelf: c.mix(tops.slice(0, Math.min(6, kinds + 3))) }
  }
}
export const make = (level: number, c: Chance): Cooking => (level % 2 ? soup : pizza)(Math.ceil(level / 2), c)

/** Where the next piece comes when it was tapped: far from the others. In parts of the pizza from its middle. */
const spread = (all: [number, number][]) => { const left = [...all], out = left.splice(0, 1); while (left.length) { const d = left.map(p => Math.min(...out.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); out.push(left.splice(d.indexOf(Math.max(...d)), 1)[0]!) } return out }
const disc = (n: number, r: number) => Array.from({ length: n }, (_, i): [number, number] => { const a = i * 2.39996 + .6, d = r * Math.sqrt((i + .5) / n); return [d * Math.cos(a), d * Math.sin(a)] })
const WHOLE = spread(disc(20, .74)), RIGHT = spread(disc(44, .75).filter(([x]) => x > .15))
export const spotOn = (i: number, half: 0 | 1 | undefined): [number, number] => { if (half === undefined) return WHOLE[i % WHOLE.length]!; const [x, y] = RIGHT[i % RIGHT.length]!; return [half ? x : -x, y] }
/** More does not fit on it. */
export const MOST = 20

/** Groups of so many cells beside each other, over as many rows as makes them largest. */
export function heaps(wide: number[], { w, h }: Box) {
  let cols = 1, size = 0
  for (let c = 1; c <= wide.length; c++) { const rows = Math.ceil(wide.length / c), most = Math.max(...Array.from({ length: rows }, (_, r) => { const of = wide.slice(r * c, r * c + c); return of.reduce((a, b) => a + b, 0) + (of.length - 1) * .4 })), s = Math.min(w / most, h / (rows * 1.12)); if (s > size + .01) { size = s; cols = c } }
  return { cols, size }
}
/** A picture with its number takes so many cells. */
export const PAIR = 2.1
const GAP = 12, PAD = 14
export interface Kitchen { card: Area; /** The pan, or the pizza. */ work: Area; shelf: Area; /** Who waits for it, where there is room. */ guest: Point & { size: number } | null; lies: ReturnType<typeof grid>; row: ReturnType<typeof heaps>; /** The halves are below each other on the card. */ below: boolean; /** On the pizza. */ topping: number }
export function kitchen({ w, h }: Box, r: Cooking): Kitchen {
  let card: Area, work: Area, shelf: Area, guest: Kitchen['guest'] = null
  if (h > w) {
    const c = Math.round(h * .24), g = Math.min(c * .8, w * .24), m = Math.round(h * .46)
    card = { x: GAP, y: GAP, w: w - 3 * GAP - g, h: c }; work = { x: GAP, y: c + 2 * GAP, w: w - 2 * GAP, h: m }; shelf = { x: GAP, y: c + m + 3 * GAP, w: w - 2 * GAP, h: h - c - m - 4 * GAP }; guest = { x: w - GAP - g / 2, y: GAP + c - g / 2, size: g }
  } else {
    const large = h >= 480, a = Math.round(w * (large ? .25 : .27)), low = large && r.dish === 'soup', b = Math.round(w * (low ? .46 : large ? .42 : .38)), s = low ? Math.round(h * .22) : 0
    card = { x: GAP, y: GAP, w: a, h: large ? Math.round(h * .46) : h - 2 * GAP }; work = { x: a + 2 * GAP, y: GAP, w: b, h: h - 2 * GAP - (s ? s + GAP : 0) }
    shelf = s ? { x: GAP, y: h - GAP - s, w: w - 2 * GAP, h: s } : { x: a + b + 3 * GAP, y: GAP, w: w - a - b - 4 * GAP, h: h - 2 * GAP }
    if (large) { const top = card.y + card.h + 34, size = Math.min(a * .62, work.y + work.h - top); guest = { x: card.x + a * .42, y: work.y + work.h - size / 2, size } }
  }
  const inner = { w: card.w - 2 * PAD, h: card.h - 2 * PAD }, halves = r.want.some(a => a.half !== undefined), below = inner.h > inner.w, wide = r.want.map(a => r.shows === 'pictures' ? a.n : PAIR)
  const row = !halves ? heaps(wide, inner) : (() => { const all = [0, 1].map(half => heaps(wide.filter((_, i) => r.want[i]!.half === half), below ? { w: inner.w * .74, h: inner.h / 2 - 8 } : { w: inner.w / 2 - 8, h: inner.h * .76 })); return all[0]!.size < all[1]!.size ? all[0]! : all[1]! })()
  return { card, work, shelf, guest, lies: grid(r.shelf.length, shelf, r.dish === 'pizza' ? 1.2 : 1), row: { ...row, size: Math.min(row.size, r.shows === 'pictures' ? 112 : 84) }, below, topping: Math.max(40, Math.min(work.w, work.h) * .155) }
}
