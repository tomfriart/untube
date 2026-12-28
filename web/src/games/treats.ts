/** What one makes in the kitchen besides soup and pizza: the recipes, and where things lie. */
import type { Chance } from './chance'
import type { Ask, Cooking, Food } from './cooking'
import type { Area, Box, Point } from './lay'

/** One after the other: the same comes back after eight levels, and asks more. */
export const DISHES = ['soup', 'pizza', 'icecream', 'burger', 'smoothie', 'cookies', 'pancakes', 'skewer'] as const
export type Dish = typeof DISHES[number]
/** In so many levels a tap will do. After that one cuts, carries, shakes and holds. */
export const TAPS = 10

export const FLAVOURS = ['vanilla', 'chocolate', 'strawberry', 'mint', 'blueberry', 'lemon'] as const
export type Flavour = typeof FLAVOURS[number]
export const STREWS = ['sprinkles', 'flakes', 'hearts'] as const
export type Strew = typeof STREWS[number]
/** Between the two halves of the bun. */
export const LAYERS = ['patty', 'cheese', 'lettuce', 'tomato', 'onion', 'pickle', 'egg'] as const
export type Layer = typeof LAYERS[number]
export const SHAPES = ['star', 'heart', 'moon', 'flower', 'tree', 'fish'] as const
export type Shape = typeof SHAPES[number]
export const ICINGS = ['pink', 'yellow', 'blue', 'green', 'brown'] as const
export type Icing = typeof ICINGS[number]
export const FRUIT = ['strawberry', 'banana', 'kiwi', 'orange', 'apple', 'pineapple', 'blueberry', 'grape'] as const
/** What one can cut for in the mixer. */
export const CUTS = ['strawberry', 'banana', 'kiwi', 'orange', 'apple', 'pineapple'] as const

interface By { /** The hands do the work: a tap is not enough any more. */ hands: boolean }
export interface IceCream extends By { dish: 'icecream'; /** From below. */ scoops: Flavour[]; tubs: Flavour[]; strew: Strew; jars: Strew[]; hides: number }
export interface Burger extends By { dish: 'burger'; /** From below, without the bun. */ layers: Layer[]; shelf: Layer[]; hides: number }
export interface Bake { shape: Shape; icing: Icing; n: number }
export interface Cookies extends By { dish: 'cookies'; want: Bake[]; cutters: Shape[]; icings: Icing[] }
export interface Pancakes extends By { dish: 'pancakes'; stack: number; want: Ask[]; shelf: Food[] }
export interface Skewer extends By { dish: 'skewer'; want: Food[]; /** So many of them are on the recipe; how it goes on one finds out oneself. */ shown: number; shelf: Food[] }
export type Treat = IceCream | Burger | Cookies | Pancakes | Skewer

/** So many pieces over so many kinds: at least `least` of each, and no more than `most`. */
export function share(c: Chance, total: number, kinds: number, most: number, least = 1) { const n = Array.from({ length: kinds }, () => least); for (let left = total - kinds * least; left > 0;) { const i = c.int(kinds); if (n[i]! < most) { n[i]!++; left-- } } return n }

/** `turn`: how often it came before, from 0 to 7. */
const icecream = (turn: number, c: Chance) => {
  const n = [2, 2, 3, 3, 4, 4, 5, 5][turn]!, there = [3, 3, 4, 4, 5, 5, 6, 6][turn]!, tubs = c.some(FLAVOURS, there), scoops = c.some(tubs, Math.min(n, there)); while (scoops.length < n) scoops.push(c.pick(tubs.filter(f => f !== scoops.at(-1))))
  const jars = c.some(STREWS, turn < 2 ? 2 : 3); return { dish: 'icecream', scoops, tubs, strew: c.pick(jars), jars, hides: [0, 0, 0, 0, 0, 6000, 5000, 4000][turn]! } as const
}
const burger = (turn: number, c: Chance) => {
  const n = [3, 4, 4, 5, 5, 6, 6, 7][turn]!, there = [4, 5, 6, 6, 7, 7, 7, 7][turn]!, shelf = ['patty' as Layer, ...c.some(LAYERS.slice(1), there - 1)], rest = c.some(shelf.slice(1), Math.min(n - 1, there - 1))
  while (rest.length < n - 1) rest.push(c.pick(shelf.slice(1).filter(l => l !== rest.at(-1))))
  // The meat lies at the bottom, or on one thing.
  const layers = [...rest]; layers.splice(turn % 2, 0, 'patty'); return { dish: 'burger', layers, shelf: c.mix(shelf), hides: [0, 0, 0, 0, 0, 0, 7000, 6000][turn]! } as const
}
const cookies = (turn: number, c: Chance) => {
  const total = [3, 3, 4, 4, 5, 6, 6][turn]!, kinds = [1, 2, 2, 3, 3, 3, 3][turn]!, cutters = c.some(SHAPES, [3, 3, 4, 4, 5, 6, 6][turn]!), icings = c.some(ICINGS, [2, 3, 3, 4, 4, 5, 5][turn]!), colours = c.some(icings, kinds)
  return { dish: 'cookies', want: share(c, total, kinds, 3).map((n, i) => ({ shape: cutters[i]!, icing: colours[i]!, n })), cutters: c.mix(cutters), icings: c.mix(icings) } as const
}
const pancakes = (turn: number, c: Chance) => {
  const total = [2, 3, 4, 5, 6, 8, 9][turn]!, kinds = [1, 2, 2, 2, 3, 3, 3][turn]!, shelf = c.some(FRUIT.filter(f => f !== 'apple' && f !== 'pineapple'), [3, 3, 4, 4, 5, 5, 6][turn]!)
  return { dish: 'pancakes', stack: [2, 2, 2, 3, 3, 3, 4][turn]!, want: share(c, total, kinds, 5).map((n, i): Ask => ({ food: shelf[i]!, n })), shelf: c.mix(shelf) } as const
}
/** What comes back, each number a fruit; and how often it is laid. */
const ROWS = [[[0, 1], 4], [[0, 1], 6], [[0, 1, 2], 6], [[0, 0, 1], 6], [[0, 1, 1], 6], [[0, 1, 0, 2], 8], [[0, 0, 1, 1], 8]] as const
const skewer = (turn: number, c: Chance) => {
  const [row, long] = ROWS[turn]!, kinds = Math.max(...row) + 1, shelf = c.some(FRUIT.filter(f => f !== 'apple'), kinds + [1, 1, 1, 2, 2, 2, 3][turn]!)
  return { dish: 'skewer', want: Array.from({ length: long }, (_, i): Food => shelf[row[i % row.length]!]!), shown: turn ? row.length + 1 : long, shelf: c.mix(shelf) } as const
}
/** Cut as for soup, but for in the mixer. */
export const smoothie = (turn: number, c: Chance): Omit<Cooking, 'hands'> => {
  const kinds = [2, 2, 2, 3, 3, 3, 4][turn]!, total = [2, 3, 3, 4, 4, 5, 6][turn]!, fruit = c.mix(CUTS), there = [3, 4, 4, 5, 5, 6, 6][turn]!
  return { dish: 'smoothie', want: share(c, total, kinds, 3).map((n, i) => ({ food: fruit[i]!, n })), shelf: c.mix<Food>([...fruit.slice(0, there), c.pick(['boot', 'sock', 'duck', 'ball'] as const)]), shows: turn % 2 ? 'numbers' : 'pictures', hides: 0, alone: false, parts: turn < 2 ? 3 : 4 }
}
const MAKE = { icecream, burger, cookies, pancakes, skewer }
export const treat = (dish: Treat['dish'], turn: number, c: Chance): Omit<Treat, 'hands'> => MAKE[dish](turn, c)

const GAP = 12
export interface Counter { card: Area; /** Where it is made. */ work: Area; /** Where everything lies that one can take. */ side: Area; guest: Point & { size: number } | null }
/** `tall`: what is made is high, and so is its picture. */
export function counter({ w, h }: Box, tall: boolean): Counter {
  if (h > w) {
    const low = Math.round(h * .27), top = h - low - 3 * GAP, side = { x: GAP, y: h - GAP - low, w: w - 2 * GAP, h: low }
    if (tall) { const a = Math.round(w * .3), g = Math.min(a * .9, top * .25); return { card: { x: GAP, y: GAP, w: a, h: top - g - 32 }, work: { x: a + 2 * GAP, y: GAP, w: w - a - 3 * GAP, h: top }, side, guest: { x: GAP + a / 2, y: GAP + top - g / 2, size: g } } }
    const c = Math.round(top * .28), g = Math.min(c * .88, w * .2); return { card: { x: GAP, y: GAP, w: w - 3 * GAP - g, h: c }, work: { x: GAP, y: c + 2 * GAP, w: w - 2 * GAP, h: top - c - GAP }, side, guest: { x: w - GAP - g / 2, y: GAP + c - g / 2, size: g } }
  }
  const large = h >= 480, a = Math.round(w * (large ? .23 : .2)), s = Math.round(w * (large ? .28 : .3)), high = h - 2 * GAP, g = large ? Math.min(a * .62, high * .26) : 0
  return { card: { x: GAP, y: GAP, w: a, h: large ? high - g - 34 : high }, work: { x: a + 2 * GAP, y: GAP, w: w - a - s - 4 * GAP, h: high }, side: { x: w - GAP - s, y: GAP, w: s, h: high }, guest: large ? { x: GAP + a * .42, y: GAP + high - g / 2, size: g } : null }
}
/** The pan and the plate: beside each other, or below each other. */
export function twice({ x, y, w, h }: Area): [Area, Area] { return w > h * 1.15 ? [{ x, y, w: (w - GAP) / 2, h }, { x: x + (w + GAP) / 2, y, w: (w - GAP) / 2, h }] : [{ x, y, w, h: (h - GAP) / 2 }, { x, y: y + (h + GAP) / 2, w, h: (h - GAP) / 2 }] }
