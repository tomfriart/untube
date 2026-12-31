/** Shopping: what is on the list, from the shelves into the basket, over the beam of the till, and then paying by counting coins. */
import type { Chance } from './chance'
import type { Food } from './cooking'
import type { About } from './game'
import { grid, type Area, type Box, type Point } from './lay'
import type { ThingName } from './things'

export const OWN = ['bread', 'milk', 'cheese', 'cookie', 'teddy', 'train'] as const
export const GROCERIES = ['apple', 'banana', 'strawberry', 'pear', 'egg', 'grapes', 'carrot', 'tomato', 'potato', 'mushroom', 'corn', 'broccoli', 'pumpkin', 'pineapple', 'bread', 'milk', 'cheese', 'cookie'] as const satisfies readonly (Food | ThingName | typeof OWN[number])[]
export const PLAYTHINGS = ['ball', 'kite', 'balloon', 'yoyo', 'car', 'boat', 'guitar', 'teddy', 'train', 'block'] as const satisfies readonly (ThingName | typeof OWN[number])[]
export type Ware = typeof GROCERIES[number] | typeof PLAYTHINGS[number]
export type Coin = 1 | 2 | 5

export interface Wish { what: Ware; n: number; /** Of one of them. */ price: number }
export interface Pay { total: number; coins: Coin[]; /** There is a place for every coin, and it is paid when they are full. */ slots: boolean; /** The till shows the prices, and the child adds them up. */ adds: boolean }
export interface Shop { list: Wish[]; shelf: Ware[]; /** The list turns over when one begins. */ turns: boolean; pay: Pay | null }
/** So many coins fit in the tray. */
export const MOST = 12
export const worth = (coins: readonly number[]) => coins.reduce((a, b) => a + b, 0)

const between = (c: Chance, from: number, to: number) => from + c.int(to - from + 1)
/** The least and the most that it costs. */
function costs(band: number, on: number): [number, number] {
  if (band === 3) return on < 5 ? [2, 3 + Math.ceil(on / 2)] : [4, 6 + on - 5]
  if (band === 4) return on < 5 ? [3, 6] : [5, 10]
  if (band === 5) return [4 + Math.floor(on / 3), 7 + Math.floor(on / 3)]
  return [9 + Math.floor(on / 2), 13 + Math.floor(on * .8)]
}
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Shop {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, kinds = band < 3 ? 2 + Math.floor(on / 4) : band === 3 ? on > 5 ? 3 : 2 : band === 4 ? on > 3 ? 3 : 2 : band === 5 ? 3 : on > 5 ? 5 : 4
  const toys = c.some(PLAYTHINGS, 6), food = c.some(GROCERIES, 12), wants = c.mix<Ware>([toys.pop()!, food.pop()!, ...c.some<Ware>([...toys, ...food], kinds - 2)]), many = band === 2 || band === 6
  const list: Wish[] = wants.map(what => ({ what, n: 1, price: 1 }))
  // More of some, and of one always just one: with that every price can be made.
  if (many) for (let left = (band === 2 ? 4 + Math.ceil(on * .5) : 6 + Math.floor(on / 4)) - kinds; left > 0; left--) { const more = list.slice(band === 6 ? 1 : 0).filter(x => x.n < (band === 6 ? 2 : 4)); if (!more.length) break; c.pick(more).n++ }
  const shelf = c.mix<Ware>([...wants, ...c.some<Ware>([...toys, ...food].filter(w => !wants.includes(w)), Math.min(12, 5 + Math.ceil(at / 8)) - kinds)])
  if (band < 3) return { list: c.mix(list), shelf, turns: false, pay: null }
  const [low, high] = costs(band, on), total = Math.max(worth(list.map(x => x.n)), between(c, low, high)); let sum = worth(list.map(x => x.n))
  while (sum < total) { const x = c.pick(list.filter(x => sum + x.n <= total)); x.price++; sum += x.n }
  return { list: c.mix(list), shelf, turns: band === 6, pay: { total, coins: band < 5 ? [1] : band === 5 ? [1, 2] : [1, 2, 5], slots: band === 3 && on < 5, adds: band === 4 } }
}

const G = 10
/** The list and the basket beside the shelves, or above them on a high screen. */
export function layShop({ w, h }: Box, { shelf, list: wants }: Pick<Shop, 'shelf' | 'list'>) {
  const wide = w > h, side = Math.max(236, Math.min(w * .29, 340)), top = Math.max(h * .26, 146), list: Area = wide ? { x: G, y: G, w: side, h: (h - 3 * G) * .54 } : { x: G, y: G, w: (w - 3 * G) * .56, h: top }
  const basket: Area = wide ? { x: G, y: list.h + 2 * G, w: side, h: h - list.h - 3 * G } : { x: list.w + 2 * G, y: G, w: w - list.w - 3 * G, h: top }, rack: Area = wide ? { x: side + 2 * G, y: G, w: w - side - 3 * G, h: h - 2 * G } : { x: G, y: top + 2 * G, w: w - 2 * G, h: h - top - 3 * G }
  const room = { x: rack.x + 8, y: rack.y + 8, w: rack.w - 16, h: rack.h - 24 }, lies = grid(shelf.length, room), size = Math.min(lies.size * .82, 180), rows = Array.from({ length: lies.rows }, (_, r) => lies.at(r * lies.cols).y)
  // As large as they can be on the paper, with the number beside them when it says how many.
  const counts = wants.some(x => x.n > 1), on = grid(wants.length, { x: 0, y: 0, w: list.w - 24, h: list.h - 40 }, counts ? 1.75 : 1.1), pic = Math.min(on.size * .92, 130)
  return { list, basket, rack, rows, size, at: lies.at, cols: on.cols, pic }
}
/** Behind the counter somebody and what the till shows; on it first the things, the beam and the bag, and then the tray and the purse. */
export function layTill({ w, h }: Box, things: number, coins: number) {
  const wide = w > h, counter = h * (wide ? .4 : .28), clerk = Math.min(counter * .92, w * .36, 210), desk: Area = { x: G, y: counter + G * 1.4, w: w - 2 * G, h: h - counter - G * 2.4 }
  // From the left to the right, or down on a high screen.
  const beam: Area = wide ? { x: desk.x + desk.w * .6, y: desk.y, w: desk.w * .1, h: desk.h } : { x: desk.x, y: desk.y + desk.h * .54, w: desk.w, h: desk.h * .1 }, belt: Area = wide ? { ...desk, w: desk.w * .6 - 6 } : { ...desk, h: desk.h * .54 - 6 }
  const bag: Area = wide ? { x: beam.x + beam.w + 4, y: desk.y, w: desk.x + desk.w - beam.x - beam.w - 4, h: desk.h } : { x: desk.x + desk.w * .24, y: beam.y + beam.h + 6, w: desk.w * .52, h: desk.y + desk.h - beam.y - beam.h - 6 }
  const lies = grid(things, belt), size = Math.min(lies.size * .84, 130)
  // Beside each other, or the tray above the purse.
  const tray: Area = wide ? { x: desk.x, y: desk.y, w: desk.w * .52, h: desk.h } : { x: desk.x, y: desk.y, w: desk.w, h: desk.h * .56 }, purse: Area = wide ? { x: tray.x + tray.w + G, y: desk.y, w: desk.w - tray.w - G, h: desk.h } : { x: desk.x, y: tray.y + tray.h + G, w: desk.w, h: desk.h - tray.h - G }
  const inTray = { x: tray.x + 8, y: tray.y + 8, w: tray.w - 16, h: tray.h - 16 }, money = grid(MOST, inTray), piles = grid(coins + 1, purse)
  return { counter, wide, clerk: { x: wide ? w * .36 : w * .24, y: counter - clerk * .44, size: clerk }, shows: { x: wide ? w * .5 : w * .44, y: counter * .22, w: wide ? Math.min(w * .3, 340) : w * .5, h: counter * .56 } as Area, belt, beam, bag, size, at: (i: number): Point => lies.at(i), tray, coin: Math.min(money.size * .9, 96), coinAt: (i: number): Point => money.at(i), pile: Math.min(piles.size * .84, 140), pileAt: (i: number): Point => piles.at(i) }
}
