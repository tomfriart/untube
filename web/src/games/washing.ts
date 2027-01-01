/** Washing toys: each kind of dirt comes off with its own thing, then the foam is rinsed away and the toy is rubbed dry. All places are in the box of 100 of a toy. */
import { LEVELS, type Chance } from './chance'
import type { ThingName } from './things'

export type Dirt = 'mud' | 'jam' | 'chalk'
export type Tool = 'brush' | 'sponge' | 'cloth' | 'shower' | 'towel'
/** What comes off with what. The foam and the drops come by washing. */
export type Layer = Dirt | 'foam' | 'drops'
export const TAKES: Record<Tool, Layer> = { brush: 'mud', sponge: 'jam', cloth: 'chalk', shower: 'foam', towel: 'drops' }
export const WITH = Object.fromEntries(Object.entries(TAKES).map(([t, l]) => [l, t])) as Record<Layer, Tool>
export const DIRTS: readonly Dirt[] = ['mud', 'jam', 'chalk'], WATER: readonly Tool[] = ['shower', 'towel']

export interface Spot { x: number; y: number; r: number }
export interface Toy { name: ThingName; colour?: number; dirt: Partial<Record<Dirt, Spot[]>>; /** Under the mud, so one does not see what it is. */ hidden: boolean }
export interface Washing { toys: Toy[]; /** In the order in which they lie there. */ tools: Tool[]; /** How wide a tool reaches. */ reach: number; /** So many times one goes over the same place: with soap, and then with water and the towel. */ times: { soap: number; water: number }; /** The next tool says at once that it wants to be taken. */ helps: boolean; /** Each tool shows what it takes away. */ shows: boolean }

/** Only what goes in a bath: nothing of paper, and nothing to eat. */
export const TOYS: readonly ThingName[] = ['duck', 'car', 'ball', 'boat', 'fish', 'bus', 'frog', 'block', 'whale', 'rocket', 'octopus', 'yoyo', 'cup', 'shoe', 'jug', 'zebra']
/** Where each of them ends below, in its box of 100: so all stand equally deep in the water. */
export const ENDS: Partial<Record<ThingName, number>> = { duck: 84, car: 90, ball: 92, boat: 91, fish: 76, bus: 90, frog: 90, block: 92, whale: 78, rocket: 96, octopus: 94, yoyo: 95, cup: 88, shoe: 88, jug: 92, zebra: 86 }
const COLOURED: readonly ThingName[] = ['car', 'ball', 'bus', 'cup', 'shoe']
/** From these levels on. */
export const FROM = { towel: 4, mixed: 4, all: 8, two: 26, three: 46, choose: 12, hidden: 5, heart: 31 }
const EACH = 5
/** One kind of dirt at first, another one every level; then two of them, and then all. */
const dirtAt = (level: number) => level < FROM.mixed ? [DIRTS[level - 1]!] : level < FROM.all ? DIRTS.filter((_, i) => i !== level % 3) : [...DIRTS]
/** Now and then there are two before that. */
const toysAt = (level: number) => level >= FROM.three ? 3 : level >= FROM.two || level > EACH && level % EACH === 1 ? 2 : 1
/** With one toy, two and three: each has to be washed all over. With one it takes a time more from these levels on. */
const SOAP = [5, 5, 3], RINSE = [4, 3, 3], TOUGHER = [8, 17]
/** The shower reaches further than the rest. */
export const WIDE: Partial<Record<Tool, number>> = { shower: 1.35 }
export const timesOf = ({ times }: Pick<Washing, 'times'>, t: Tool) => WATER.includes(t) ? times.water : times.soap

export function make(level: number, c: Chance): Washing {
  const hidden = level >= FROM.hidden && level % EACH === 0, many = toysAt(level), known = TOYS.slice(0, Math.min(TOYS.length, 4 + Math.floor(level / 3)))
  const kinds = dirtAt(level), first = level % 2 && level >= FROM.all ? c.mix(kinds) : kinds
  const toys = c.some(known, many).map((name, i): Toy => {
    // One that is alone has all kinds of dirt there are; of several each has a part of them.
    const has = many === 1 ? kinds : [...new Set([hidden ? 'mud' as const : first[i % first.length]!, ...c.some(kinds, Math.min(2, kinds.length))])], dirt: Toy['dirt'] = {}
    for (const d of has) dirt[d] = d === 'mud' && hidden ? [{ x: 50, y: 50, r: 54 }] : spots(d, level, c)
    return { name, ...(COLOURED.includes(name) && { colour: c.int(8) }), dirt, hidden }
  })
  return { toys, tools: [...first.map(d => WITH[d]), 'shower', ...(level >= FROM.towel ? ['towel' as const] : [])], reach: 21 - 9 * (level - 1) / (LEVELS - 1), times: { soap: SOAP[many - 1]! + (many === 1 ? TOUGHER.filter(l => level >= l).length : 0), water: RINSE[many - 1]! }, helps: level < FROM.choose, shows: level < FROM.heart }
}
/** Here and there on it, not all in one place. */
function spots(d: Dirt, level: number, c: Chance): Spot[] {
  const n = d === 'mud' ? 4 + Math.floor(level / 30) : 2 + Math.floor(level / 25), turn = c() * Math.PI * 2
  return Array.from({ length: n }, (_, i) => { const a = turn + i * Math.PI * 2 / n + (c() - .5) * .5, far = 14 + 14 * c(); return { x: 50 + far * Math.cos(a), y: 54 + far * Math.sin(a) * .9, r: d === 'mud' ? 14 + 5 * c() : 11 + 4 * c() } })
}

/** Points on a toy that are to be washed. */
export const STEP = 5
/** `worn`: how far a tool has gone over it. */
export type Points = { x: number; y: number; worn?: number }[]
/** What is left of a layer, and how much it was; written down, a point is one number for its place and one for how far it is worn. */
export interface Left { left: Points; of: number }
const ROW = 100 / STEP
export const pack = ({ left, of }: Left): number[] => [of, ...left.flatMap(p => [Math.floor(p.y / STEP) * ROW + Math.floor(p.x / STEP), Math.round((p.worn ?? 0) * 10) / 10])]
export const unpack = ([of = 0, ...all]: number[]): Left => ({ of, left: Array.from({ length: all.length / 2 }, (_, i) => { const n = all[2 * i]!, worn = all[2 * i + 1]!; return { x: (n % ROW + .5) * STEP, y: (Math.floor(n / ROW) + .5) * STEP, ...(worn && { worn }) } }) })
const inside = (spots: Spot[], x: number, y: number) => spots.some(s => Math.hypot(s.x - x, s.y - y) <= s.r)
/** `on`: whether there is something of the toy there. */
export function points(spots: Spot[] | 'all', on: (x: number, y: number) => boolean): Points {
  const all: Points = []
  for (let y = STEP / 2; y < 100; y += STEP) for (let x = STEP / 2; x < 100; x += STEP) if (on(x, y) && (spots === 'all' || inside(spots, x, y))) all.push({ x, y })
  return all
}
/** How much of the way from here to there lies within reach of a point; -1 when it never comes near. */
function over(p: { x: number; y: number }, from: { x: number; y: number }, to: { x: number; y: number }, reach: number) {
  const dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy), fx = from.x - p.x, fy = from.y - p.y
  if (!long) return Math.hypot(fx, fy) <= reach ? 0 : -1
  const b = (fx * dx + fy * dy) / long, root = b * b - (fx * fx + fy * fy - reach * reach); if (root < 0) return -1
  const in_ = Math.max(0, -b - Math.sqrt(root)), out = Math.min(long, -b + Math.sqrt(root)); return out < in_ ? -1 : out - in_
}
/** A tool goes from here to there: what is still there, what went, and what became thinner, with how much is left of it. To go over the middle of a point once is twice the reach. */
export function scrub(points: Points, from: { x: number; y: number }, to: { x: number; y: number }, reach: number, times = 1): { /** It went over something, even when nothing shows of that yet. */ busy: boolean; left: Points; gone: Points; thinner: { x: number; y: number; from: number; to: number }[] } {
  const left: Points = [], gone: Points = [], thinner = []; let busy = false
  for (const p of points) {
    const far = over(p, from, to, reach); if (far < 0) { left.push(p); continue }
    busy = true
    const was = p.worn ?? 0, worn = was + far, once = 2 * reach, needs = once * (times - 1)
    if (worn >= needs) { gone.push(p); continue }
    left.push({ x: p.x, y: p.y, worn })
    const a = Math.floor(was / once * 2), b = Math.floor(worn / once * 2); if (b > a) thinner.push({ x: p.x, y: p.y, from: thick(a, times), to: thick(b, times) })
  }
  return { busy, left, gone, thinner }
}
/** How much one still sees of it after so many half times. */
const thick = (half: number, times: number) => 1 - .8 * half / (2 * (times - 1))
export const seen = (worn: number, reach: number, times: number) => thick(Math.floor(worn / reach), times)
/** So little that is left goes by itself: nobody has to look for the last bit. */
export const enough = (left: Points, of: number) => left.length <= of * .1
