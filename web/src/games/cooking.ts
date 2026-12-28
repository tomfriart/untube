import { type Chance } from './chance'
import { grid, inside, type Area, type Box, type Point } from './lay'
import type { ThingName } from './things'
import { DISHES, FRUIT, share, smoothie, TAPS, treat, type Treat } from './treats'

export const VEG = ['carrot', 'tomato', 'potato', 'mushroom', 'corn', 'pea', 'onion', 'broccoli', 'pumpkin'] as const
/** What nobody puts in soup. */
export const NOT = ['boot', 'sock', 'duck', 'ball'] as const satisfies readonly ('boot' | ThingName)[]
/** For on a pizza. */
export const TOPS = ['tomato', 'mushroom', 'olive', 'pepper', 'basil', 'pineapple'] as const
export type Food = typeof VEG[number] | typeof NOT[number] | typeof TOPS[number] | typeof FRUIT[number]

export interface Ask { food: Food; n: number; /** Only on the left (0) or the right (1) of a pizza. */ half?: 0 | 1 }
export interface Cooking {
  dish: 'soup' | 'pizza' | 'smoothie'; /** The hands do the work: a tap is not enough any more. */ hands: boolean; want: Ask[]; /** In the order in which it lies there. */ shelf: Food[]
  /** The recipe has a picture of each piece, or one with a number. */ shows: 'pictures' | 'numbers'
  /** After so many milliseconds the recipe turns over; 0: never. */ hides: number
  /** The child counts itself: nothing says when it is enough, and there can be too much. */ alone: boolean
  /** In so many pieces a whole one is cut; for a pizza with help as many as are missing. */
  parts: number
}
const from = (at: number, n: number, first: number, last: number) => Math.round(first + (last - first) * at / (n - 1))

type Recipe = Omit<Cooking, 'hands'>
/** `step`: from 1 to 30. */
export function soup(step: number, c: Chance): Recipe {
  const part = Math.floor((step - 1) / 10), at = (step - 1) % 10, veg = c.mix(VEG), [total, kinds, most, there] = ([
    [from(at, 10, 2, 5), at < 4 ? 2 : 3, 3, from(at, 10, 4, 6)], [from(at, 10, 4, 8), at < 5 ? 3 : 4, 4, from(at, 10, 5, 8)], [from(at, 10, 3, 6), at < 3 ? 2 : at < 7 ? 3 : 4, 3, from(at, 10, 6, 8)],
  ] as const)[part]!, not = there < 7 ? 1 : 2
  return { dish: 'soup', want: share(c, total, kinds, most).map((n, i) => ({ food: veg[i]!, n })), shelf: c.mix<Food>([...veg.slice(0, there - not), ...c.some(NOT, not)]), shows: part === 1 ? 'numbers' : 'pictures', hides: part === 2 ? from(at, 10, 6000, 3500) : 0, alone: false, parts: step < 4 ? 3 : step < 12 ? 4 : 5 }
}
export function pizza(step: number, c: Chance): Recipe {
  const part = step < 9 ? 0 : step < 17 ? 1 : step < 25 ? 2 : 3, at = step - [1, 9, 17, 25][part]!, tops = c.mix(TOPS), rest = { dish: 'pizza', shows: 'numbers', hides: 0, alone: part % 2 === 1, parts: 4 } as const
  if (part < 2) { const total = part ? from(at, 8, 8, 13) : from(at, 8, 6, 11), kinds = part ? at < 4 ? 3 : 4 : at < 4 ? 2 : 3; return { ...rest, want: share(c, total, kinds, 5, part ? 2 : 3).map((n, i) => ({ food: tops[i]!, n })), shelf: c.mix(tops.slice(0, Math.min(6, kinds + 1 + Math.floor(at / 4)))) } }
  const total = part === 2 ? from(at, 8, 6, 12) : from(at, 6, 9, 13), kinds = part === 2 ? at < 3 ? 1 : 2 : at < 2 ? 2 : 3, there = tops.slice(0, kinds + 2)
  for (;;) {
    const [a, b] = [0, 1].map(half => { const foods = c.some(there, kinds); return share(c, half ? Math.floor(total / 2) : Math.ceil(total / 2), kinds, 6).map((n, i): Ask => ({ food: foods[i]!, n, half: half as 0 | 1 })) }) as [Ask[], Ask[]], of = (h: Ask[]) => h.map(x => `${x.food}${x.n}`).sort().join()
    if (of(a) !== of(b)) return { ...rest, want: [...a, ...b], shelf: c.mix(tops.slice(0, Math.min(6, kinds + 3))) }
  }
}
export function make(level: number, c: Chance): Cooking | Treat {
  const n = DISHES.length, dish = DISHES[(level - 1) % n]!, turn = Math.floor((level - 1) / n), hands = level > TAPS, step = Math.ceil(level / 2)
  return { ...(dish === 'soup' ? soup(step, c) : dish === 'pizza' ? pizza(step, c) : dish === 'smoothie' ? smoothie(turn, c) : treat(dish, turn, c)), hands } as Cooking | Treat
}

/** Fewer pieces is hardly cutting, and more do not fit on the board. */
const LEAST = 3, MOST_PARTS = 5
/** In how many pieces it is cut, while so many are missing on the pizza. */
export const partsFor = ({ dish, alone, parts }: Pick<Cooking, 'dish' | 'alone' | 'parts'>, missing: number) => dish !== 'pizza' || alone ? parts : Math.max(LEAST, Math.ceil(missing / Math.max(1, Math.ceil(missing / MOST_PARTS))))
/** The line nearest to where the knife went, of those that are not cut yet: 1 is the first; 0 when there is none. `x`: from its beginning (0) to its end (1). */
export const cutAt = (parts: number, cuts: readonly number[], x: number) => { let best = 0; for (let i = 1; i < parts; i++) if (!cuts.includes(i) && (!best || Math.abs(i / parts - x) < Math.abs(best / parts - x))) best = i; return best }
/** What still holds together, each from line to line. */
export const groups = (parts: number, cuts: readonly number[]) => { const all = [0, ...[...cuts].sort((a, b) => a - b), parts]; return all.slice(1).map((to, i): [number, number] => [all[i]!, to]) }
/** How it lies on the board: long things on their side, and from where to where there is something of it. */
const lying = (from: number, to: number, turn = 0) => ({ from, to, turn })
export const LIES: Partial<Record<Food, ReturnType<typeof lying>>> = {
  carrot: lying(4, 96, 90), corn: lying(4, 96, 90), pineapple: lying(3, 97, 90), tomato: lying(10, 90), potato: lying(17, 83), mushroom: lying(6, 94), pea: lying(6, 94), onion: lying(12, 88), broccoli: lying(7, 94), pumpkin: lying(4, 96), olive: lying(18, 82), pepper: lying(12, 88), basil: lying(6, 94), strawberry: lying(14, 86), banana: lying(12, 88), kiwi: lying(8, 92), orange: lying(10, 90), apple: lying(13, 87),
}

/** Where the next piece comes when it was tapped: far from the others. In parts of the pizza from its middle. */
const spread = (all: [number, number][]) => { const left = [...all], out = left.splice(0, 1); while (left.length) { const d = left.map(p => Math.min(...out.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); out.push(left.splice(d.indexOf(Math.max(...d)), 1)[0]!) } return out }
const disc = (n: number, r: number) => Array.from({ length: n }, (_, i): [number, number] => { const a = i * 2.39996 + .6, d = r * Math.sqrt((i + .5) / n); return [d * Math.cos(a), d * Math.sin(a)] })
const WHOLE = spread(disc(20, .74)), AFLOAT = spread(disc(32, .76)), RIGHT = spread(disc(44, .75).filter(([x]) => x > .15))
export const spotOn = (i: number, half: 0 | 1 | undefined): [number, number] => { if (half === undefined) return WHOLE[i % WHOLE.length]!; const [x, y] = RIGHT[i % RIGHT.length]!; return [half ? x : -x, y] }
/** How large a piece is in the pan, by how many there will be: many are smaller. */
export const sizeAfloat = ({ want, parts }: Pick<Cooking, 'want' | 'parts'>) => { const all = want.reduce((sum, a) => sum + a.n, 0) * parts; return all <= 12 ? .74 : all <= 24 ? .62 : .52 }
/** In the pan there are more of them. */
export const afloat = (i: number) => AFLOAT[i % AFLOAT.length]!
/** More does not fit on it. */
export const MOST = 20

/** Groups of so many cells beside each other, over as many rows as makes them largest. `more`: so many cells of the width and height are for something else. */
export function heaps(wide: number[], { w, h }: Box, more: Box = { w: 0, h: 0 }) {
  let cols = 1, size = 0
  for (let c = 1; c <= wide.length; c++) { const rows = Math.ceil(wide.length / c), most = Array.from({ length: c }, (_, k) => Math.max(...wide.filter((_, i) => i % c === k))).reduce((a, b) => a + b, 0) + (c - 1) * .4, s = Math.min(w / (most + more.w), h / (rows * 1.12 + more.h)); if (s > size + .01) { size = s; cols = c } }
  return { cols, size }
}
/** A picture with its number takes so many cells. */
export const PAIR = 2.1
/** The picture of a half, for a cell. */
const MOON = .8
const GAP = 12, PAD = 10
/** The board is at least and at most so wide for its height. */
const WIDE = [1.35, 2.1] as const
export interface Kitchen { card: Area; /** The pan, or the pizza. */ work: Area; /** The wooden board one cuts on. */ board: Area; /** How large something lies on it, and where its pieces lie. */ whole: number; bits: (n: number) => ReturnType<typeof grid>; shelf: Area; /** On a low screen board and shelf have a table of their own. */ table: Area | null; /** Who waits for it, where there is room. */ guest: Point & { size: number } | null; lies: ReturnType<typeof grid>; row: ReturnType<typeof heaps>; /** The halves are below each other on the card. */ below: boolean; /** On the pizza. */ topping: number }
export function kitchen({ w, h }: Box, r: Pick<Cooking, 'dish' | 'want' | 'shelf' | 'shows'>): Kitchen {
  let card: Area, work: Area, room: Area, shelf: Area, guest: Kitchen['guest'] = null, table: Area | null = null
  if (h > w) {
    const free = h - 5 * GAP, c = Math.round(free * .2), m = Math.round(free * .36), b = Math.round(free * .22), g = Math.min(c * .88, w * .2), y = c + m + 3 * GAP
    card = { x: GAP, y: GAP, w: w - 3 * GAP - g, h: c }; work = { x: GAP, y: c + 2 * GAP, w: w - 2 * GAP, h: m }; room = { x: GAP, y, w: w - 2 * GAP, h: b }; shelf = { x: GAP, y: y + b + GAP, w: w - 2 * GAP, h: h - y - b - 2 * GAP }; guest = { x: w - GAP - g / 2, y: GAP + c - g / 2, size: g }
  } else if (h >= 480 && r.dish !== 'pizza') {
    // Board and vegetables lie below the pan, on the table it stands on.
    const a = Math.round(w * .25), low = Math.round(h * .36), high = h - low - 3 * GAP, b = Math.round(w * .4), y = h - GAP - low, c = Math.round(high * .6), size = Math.min(a * .62, high - c - 34)
    card = { x: GAP, y: GAP, w: a, h: c }; work = { x: a + 2 * GAP, y: GAP, w: w - a - 3 * GAP, h: high }; room = { x: w - GAP - b, y, w: b, h: low }; shelf = { x: GAP, y, w: w - b - 3 * GAP, h: low }; guest = { x: card.x + a * .42, y: GAP + high - size / 2, size }
  } else {
    const large = h >= 480, a = Math.round(w * (large ? .25 : .24)), b = Math.round(w * (large ? .42 : .34)), x = a + b + 3 * GAP, side = w - x - GAP, high = Math.round((h - 3 * GAP) * (large ? .42 : .5))
    card = { x: GAP, y: GAP, w: a, h: large ? Math.round(h * .46) : h - 2 * GAP }; work = { x: a + 2 * GAP, y: GAP, w: b, h: h - 2 * GAP }; room = { x, y: GAP, w: side, h: high }; shelf = { x, y: high + 2 * GAP, w: side, h: h - high - 3 * GAP }
    if (large) { const top = card.y + card.h + 34, size = Math.min(a * .62, work.y + work.h - top); guest = { x: card.x + a * .42, y: work.y + work.h - size / 2, size } }
    else if (r.dish !== 'pizza') table = { x: x - GAP / 2, y: 0, w: side + 1.5 * GAP, h }
  }
  const board = inside(room, Math.min(WIDE[1], Math.max(WIDE[0], room.w / room.h))), whole = Math.min(board.h * .86, board.w * .58), edge = Math.min(board.w, board.h) * .08
  const inner = { w: card.w - 2 * PAD, h: card.h - 2 * PAD }, halves = r.want.some(a => a.half !== undefined), below = inner.h > inner.w, wide = r.want.map(a => r.shows === 'pictures' ? a.n : PAIR)
  const row = !halves ? heaps(wide, inner) : (() => { const all = [0, 1].map(half => heaps(wide.filter((_, i) => r.want[i]!.half === half), below ? { w: inner.w - 10, h: inner.h / 2 - 8 } : { w: inner.w / 2 - 8, h: inner.h - 6 }, below ? { w: MOON, h: 0 } : { w: 0, h: MOON })); return all[0]!.size < all[1]!.size ? all[0]! : all[1]! })()
  return { card, work, board, whole, bits: n => grid(n, { x: board.x + edge, y: board.y + edge, w: board.w - 2 * edge, h: board.h - 2 * edge }), shelf, table, guest, lies: grid(r.shelf.length, shelf), row: { ...row, size: Math.min(row.size, r.shows === 'pictures' ? 112 : 84) }, below, topping: Math.max(40, Math.min(work.w, work.h) * .155) }
}
