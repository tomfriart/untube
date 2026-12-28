/** Find the differences: a place with things and friends in it, twice, and what is not the same. */
import { count, type Chance } from './chance'
import { inside, type Area, type Box } from './lay'
import { ANY, type ThingName } from './things'

/** Of a friend: its colour and its shape, of eight; whether it sleeps; and what is drawn on it. */
export interface Pal { friend: number; shape: number; asleep: boolean; belly?: ThingName }
export type Item = { what: ThingName; colour?: number } | Pal
/** What stands somewhere, how large it is of what it can be, and how far it is turned. */
export interface Put { item: Item; k: number; turn: number }
export interface Spot { /** The middle of its foot, and its size, in a picture of 120 by 90. */ x: number; y: number; s: number; was: Put | null; is: Put | null }
export type Place = 'meadow' | 'beach' | 'deep' | 'street' | 'shelf' | 'snow' | 'stage'
export interface Picture { place: Place; spots: Spot[]; /** Which of them are not the same. */ different: number[] }
export interface Differences { pictures: Picture[]; /** One picture, which changes behind a curtain. */ curtain: boolean }

type May = ThingName | 'friend'
interface Where { x: number; y: number; s: number; has: readonly May[] }
const row = (has: readonly May[], ...at: [number, number, number][]): Where[] => at.map(([x, y, s]) => ({ x, y, s, has }))
const SKY: May[] = ['sun', 'kite', 'balloon', 'rocket'], SWIMS: May[] = ['fish', 'octopus', 'whale']
const HOME: May[] = ['cup', 'pan', 'jug', 'apple', 'banana', 'pear', 'strawberry', 'lamp', 'owl', 'ball', 'block', 'hat', 'shoe', 'yoyo', 'egg', 'cat', 'guitar', 'duck', 'car', 'boat', 'cactus', 'grapes']
export const PLACES: Record<Place, Where[]> = {
  meadow: [...row(SKY, [15, 27, 20], [45, 24, 17], [75, 27, 18], [105, 24, 17]), ...row(['tree', 'house', 'tent'], [18, 57, 27], [60, 55, 26], [102, 57, 27]), ...row(['cat', 'frog', 'ball', 'friend', 'duck', 'umbrella', 'strawberry', 'guitar', 'block', 'hat'], [12, 87, 20], [36, 84, 20], [60, 87, 21], [84, 84, 20], [108, 87, 20])],
  beach: [...row(['sun', 'kite', 'balloon'], [16, 24, 20], [60, 21, 16], [102, 24, 17]), ...row(['boat', 'whale', 'duck'], [20, 50, 22], [54, 47, 18], [92, 50, 22]), ...row(['umbrella', 'ball', 'friend', 'hat', 'shoe', 'cup', 'block', 'strawberry', 'guitar', 'jug'], [34, 70, 17], [70, 70, 17], [106, 70, 17], [14, 89, 17.500], [50, 89, 17], [86, 89, 17])],
  deep: [...row(SWIMS, [16, 26, 20], [46, 22, 16], [78, 26, 20], [106, 22, 16], [22, 54, 20], [56, 50, 18], [94, 54, 22]), ...row(['octopus', 'ring', 'shoe', 'jug', 'cup', 'friend', 'hat'], [12, 87, 18], [36, 84, 20], [60, 87, 18], [84, 84, 20], [108, 87, 18])],
  street: [...row(SKY, [14, 24, 17], [54, 22, 16], [104, 24, 18]), ...row(['house', 'tree'], [18, 55, 27], [46, 53, 22], [74, 55, 26], [103, 53, 22]), ...row(['car', 'bus', 'friend', 'cat', 'duck', 'ball', 'umbrella', 'shoe'], [12, 87, 18], [34, 88, 22], [60, 87, 19], [86, 88, 22], [109, 87, 18])],
  shelf: row(HOME, ...[29, 58, 87].flatMap(y => [16, 45, 75, 104].map((x): [number, number, number] => [x, y, 20]))),
  snow: [...row(SKY, [15, 27, 20], [45, 24, 17], [75, 27, 18], [105, 24, 17]), ...row(['igloo', 'tree', 'house'], [20, 55, 26], [60, 54, 26], [100, 55, 26]), ...row(['friend', 'hat', 'owl', 'sock', 'ball', 'block', 'cat', 'shoe', 'lamp'], [12, 87, 20], [36, 84, 20], [60, 87, 21], [84, 84, 20], [108, 87, 20])],
  stage: row(['friend'], ...[29, 58, 87].flatMap(y => [20, 60, 100].map((x): [number, number, number] => [x, y, 27]))),
}
type Kind = 'gone' | 'other' | 'colour' | 'size' | 'turn' | 'friend'
const COLOURED: readonly ThingName[] = [...ANY, 'fish', 'octopus', 'block', 'rocket', 'tent', 'umbrella', 'jug', 'yoyo']
/** Of which one sees at once that it is upside down. */
const UPRIGHT: readonly ThingName[] = ['tree', 'house', 'tent', 'car', 'bus', 'boat', 'cup', 'hat', 'lamp', 'jug', 'pan', 'rocket', 'cat', 'frog', 'duck', 'shirt', 'umbrella', 'cactus', 'igloo', 'whale', 'owl', 'shoe', 'sock', 'kite', 'balloon', 'octopus']
/** Colours and shapes that nobody takes for each other. */
export const FAR = [[1, 3, 7, 4], [0, 2, 5, 3], [1, 4, 6, 7], [0, 4, 6, 5], [2, 3, 5], [1, 4, 7, 6], [2, 3, 5, 7], [0, 2, 5, 6]], SHAPE = [[5, 7], [4, 3], [5, 3], [4, 5], [6, 3], [6, 3], [4, 5], [4, 0]]
/** On a friend, and on which colours one would not see it. */
const BELLIES: Partial<Record<ThingName, number[]>> = { apple: [4, 6], fish: [5, 0], car: [5, 0], ball: [4, 1], moon: [7, 3, 1], banana: [7, 3, 1], balloon: [4, 6], strawberry: [4, 6] }
const bellies = (friend: number) => (Object.keys(BELLIES) as ThingName[]).filter(b => !BELLIES[b]!.includes(friend))
const SMALL = .55
const kindsAt = (level: number): Kind[] => level < 11 ? ['gone', 'other'] : level < 21 ? ['colour', 'gone', 'other'] : level < 31 ? ['size', 'turn', 'colour', 'other', 'gone'] : level < 41 ? ['friend', 'friend', 'friend', 'gone'] : level < 51 ? ['gone', 'other', 'colour'] : ['friend', 'size', 'turn', 'colour', 'other', 'gone']
const many = (level: number) => level < 5 ? 2 : level < 14 ? 3 : level < 24 ? 4 : level < 31 ? 5 : level < 41 ? 3 + Math.floor((level - 31) / 4) : level < 51 ? 1 + Math.floor((level - 41) / 4) : 5 + Math.floor((level - 51) / 4)
const things = (level: number) => level > 30 && level < 41 ? 6 + Math.floor((level - 31) / 3) : level > 40 && level < 51 ? 5 + Math.floor((level - 41) / 4) : count(level, 5, 12)

export function make(level: number, c: Chance): Differences {
  const curtain = level > 40 && level < 51, places = c.mix((Object.keys(PLACES) as Place[]).filter(p => p !== 'stage'))
  return { curtain, pictures: Array.from({ length: curtain ? 3 : 2 }, (_, i) => picture(level, c, level > 30 && level < 41 ? 'stage' : places[i]!)) }
}
function picture(level: number, c: Chance, place: Place): Picture {
  const wheres = PLACES[place], taken = c.some(wheres.map((_, i) => i), things(level)).sort((a, b) => a - b).map(i => wheres[i]!), used = new Set<May>()
  const pal = (): Pal => { const friend = c.int(8); return { friend, shape: c.int(8), asleep: false, ...(c.int(2) && { belly: c.pick(bellies(friend)) }) } }
  /** One that is not there yet; there is never a second sun. */
  const item = (has: readonly May[], not?: May): Item => {
    const fresh = has.filter(h => h !== not && h !== 'friend' && !used.has(h)), pick = !not && has.includes('friend') && c.int(3) === 0 || has.length === 1 ? 'friend' : c.pick(fresh.length ? fresh : has.filter(h => h !== not && h !== 'friend' && h !== 'sun'))
    used.add(pick); return pick === 'friend' ? pal() : { what: pick, ...(COLOURED.includes(pick) && level > 10 && { colour: c.int(8) }) }
  }
  const spots: Spot[] = taken.map(({ x, y, s, has }) => { const put: Put = { item: item(has), k: 1, turn: 0 }; return { x, y, s, was: put, is: put } })
  const can = (kind: Kind, i: number) => { const it = spots[i]!.was!.item; return kind === 'friend' ? 'friend' in it : kind === 'colour' ? 'what' in it && COLOURED.includes(it.what) : kind === 'turn' ? 'what' in it && UPRIGHT.includes(it.what) : kind === 'other' ? taken[i]!.has.length > 1 : true }
  // Each way in turn, as far as there is something left for it.
  const kinds = c.mix(kindsAt(level)), free = new Set(spots.map((_, i) => i)), different: number[] = []
  for (let k = 0; different.length < many(level); k++) {
    const kind = kinds[k % kinds.length]!, i = c.mix([...free]).find(i => can(kind, i)); if (i === undefined) continue
    free.delete(i); different.push(i); change(kind, spots[i]!, taken[i]!, c, item)
  }
  return { place, spots, different: different.sort((a, b) => a - b) }
}
function change(kind: Kind, spot: Spot, where: Where, c: Chance, other: (has: readonly May[], not?: May) => Item) {
  const was = spot.was!, it = was.item
  // Now and then the other way round, so that it is not always the second one where something is missing.
  const both = (a: Put | null, b: Put | null) => { [spot.was, spot.is] = c.int(2) ? [a, b] : [b, a] }
  switch (kind) {
    case 'gone': both(was, null); return
    case 'other': both(was, { ...was, item: other(where.has, 'what' in it ? it.what : 'friend') }); return
    case 'size': both(was, { ...was, k: SMALL }); return
    case 'turn': both(was, { ...was, turn: 180 }); return
    case 'colour': if ('what' in it) { const colour = it.colour ?? c.int(8); both({ ...was, item: { ...it, colour } }, { ...was, item: { ...it, colour: c.pick(FAR[colour]!) } }) } return
    case 'friend': if ('friend' in it) both(was, { ...was, item: changed(it, c) })
  }
}
function changed(it: Pal, c: Chance): Pal {
  const { belly, ...bare } = it
  switch (c.int(4)) {
    case 0: { const fits = FAR[it.friend]!.filter(f => !belly || !BELLIES[belly]!.includes(f)); return { ...it, friend: c.pick(fits.length ? fits : FAR[it.friend]!) } }
    case 1: return { ...it, shape: c.pick(SHAPE[it.shape]!) }
    case 2: return { ...it, asleep: true }
    default: return belly ? c.int(2) ? bare : { ...it, belly: c.pick(bellies(it.friend).filter(b => b !== belly)) } : { ...it, belly: c.pick(bellies(it.friend)) }
  }
}

const WIDE = 4 / 3, GAP = 12, BETWEEN = 22
/** Beside each other or below each other, with a row below them for how many there are, and the curtain. */
export function layPictures({ w, h }: Box, curtain: boolean): { pictures: Area[]; pips: Area } {
  const low = curtain ? h < 400 ? 58 : 66 : h < 400 ? 26 : 34, high = h - low - 2 * GAP, wide = w > h, pips = { x: GAP, y: h - low - 4, w: w - 2 * GAP, h: low }
  /** As wide as there is room for, and where there is more height it gets that too: the sky and the ground are larger then. */
  const fits = (a: Area): Area => { const least = inside(a, WIDE), tall = Math.min(a.h, least.w); return { ...least, y: a.y + (a.h - tall) / 2, h: tall } }
  if (curtain) return { pictures: [fits({ x: GAP, y: GAP / 2, w: w - 2 * GAP, h: high })], pips }
  const one = fits(wide ? { x: 0, y: 0, w: (w - 2 * GAP - BETWEEN) / 2, h: high } : { x: 0, y: 0, w: w - 2 * GAP, h: (high - BETWEEN) / 2 }), size = { w: one.w, h: one.h }, x = (w - (wide ? 2 * one.w + BETWEEN : one.w)) / 2, y = GAP / 2 + (high - (wide ? one.h : 2 * one.h + BETWEEN)) / 2
  return { pictures: [0, 1].map(i => ({ x: x + (wide ? i * (one.w + BETWEEN) : 0), y: y + (wide ? 0 : i * (one.h + BETWEEN)), ...size })), pips }
}
