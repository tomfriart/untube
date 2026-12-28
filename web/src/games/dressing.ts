/** Getting dressed: for the weather behind the window, in an order that works, for two at a time, or just as on a photo. */
import type { Chance } from './chance'
import { FAR } from './differences'
import { grid, type Area, type Box } from './lay'

export type Weather = 'sun' | 'rain' | 'snow' | 'wind' | 'night' | 'beach'
export type Beast = 'bear' | 'cat' | 'mouse' | 'dog'
/** Where it goes: only one thing in each place. */
export const SLOT = {
  cap: 'head', sunhat: 'head', rainhat: 'head', woolhat: 'head', nightcap: 'head', sunglasses: 'eyes', scarf: 'neck', tshirt: 'top', jumper: 'top', pyjamas: 'top', raincoat: 'coat', wintercoat: 'coat', jacket: 'coat',
  shorts: 'legs', trousers: 'legs', trunks: 'legs', pyjamapants: 'legs', socks: 'socks', sandals: 'feet', wellies: 'feet', snowboots: 'feet', sneakers: 'feet', slippers: 'feet', mittens: 'hands', armbands: 'arms', umbrella: 'right', kite: 'right', teddy: 'left', bucket: 'left',
} as const
export type Garment = keyof typeof SLOT
export const SUITS: Record<Weather, Garment[]> = {
  sun: ['cap', 'sunglasses', 'tshirt', 'shorts', 'sandals'], rain: ['rainhat', 'raincoat', 'jumper', 'trousers', 'socks', 'wellies', 'umbrella'], snow: ['woolhat', 'scarf', 'wintercoat', 'jumper', 'trousers', 'socks', 'snowboots', 'mittens'],
  wind: ['jacket', 'scarf', 'jumper', 'trousers', 'socks', 'sneakers', 'kite'], night: ['nightcap', 'pyjamas', 'pyjamapants', 'slippers', 'teddy'], beach: ['sunhat', 'sunglasses', 'trunks', 'armbands', 'sandals', 'bucket'],
}
/** What nobody would put on then; what one could argue about is in neither list. */
export const NEVER: Record<Weather, Garment[]> = {
  sun: ['woolhat', 'scarf', 'wintercoat', 'mittens', 'snowboots', 'nightcap'], rain: ['sunglasses', 'sandals', 'trunks', 'sunhat', 'slippers', 'armbands'], snow: ['shorts', 'sandals', 'trunks', 'sunhat', 'slippers', 'armbands'],
  wind: ['trunks', 'sandals', 'sunhat', 'armbands', 'slippers', 'nightcap'], night: ['wellies', 'wintercoat', 'sunglasses', 'umbrella', 'snowboots', 'sunhat', 'jacket'], beach: ['woolhat', 'scarf', 'wintercoat', 'mittens', 'snowboots', 'jumper'],
}
const FEET: Garment[] = ['socks', 'trousers'], OVER: Garment[] = ['jumper']
/** What has to be on already, when it hangs there. */
export const FIRST: Partial<Record<Garment, Garment[]>> = { wellies: FEET, snowboots: FEET, sneakers: FEET, raincoat: OVER, wintercoat: OVER, jacket: OVER }
/** Of this one sees less than a third once those are worn over it, measured on the drawings: so nobody can copy it from a photo. */
const COVERED: [Garment, Garment[][]][] = [['jumper', [['raincoat'], ['wintercoat'], ['jacket']]], ['socks', [['wellies'], ['snowboots'], ['sneakers'], ['slippers']]], ['trousers', [['raincoat', 'wellies'], ['raincoat', 'snowboots'], ['wintercoat', 'wellies'], ['wintercoat', 'snowboots']]]]
export const unseen = (worn: readonly Garment[]) => COVERED.filter(([g, by]) => worn.includes(g) && by.some(all => all.every(x => worn.includes(x)))).map(([g]) => g)
/** So many as one can all see, or as many as there are. */
function inSight(suit: readonly Garment[], n: number, c: Chance) {
  let best: Garment[] = []
  for (let i = 0; i < 12 && best.length < n; i++) { const on: Garment[] = []; for (const g of c.mix(suit)) if (on.length < n && !unseen([...on, g]).length) on.push(g); if (on.length > best.length) best = on }
  return best
}
const WARM: Garment[] = ['woolhat', 'scarf', 'wintercoat', 'mittens', 'snowboots', 'jumper'], COOL: Garment[] = ['shorts', 'trunks', 'sandals', 'sunhat', 'armbands', 'tshirt']
/** What it does to somebody who would put it on. */
export const feels = (g: Garment, weather: Weather): 'hot' | 'cold' | 'no' => (weather === 'sun' || weather === 'beach') && WARM.includes(g) ? 'hot' : (weather === 'rain' || weather === 'snow' || weather === 'wind') && COOL.includes(g) ? 'cold' : 'no'

export interface Worn { name: Garment; /** One of eight; less than nothing: its own. */ colour: number }
export interface Hanging extends Worn { /** Whose it is; less than nothing: nobody's. */ for: number }
export interface Dressing { dolls: { who: Beast; weather: Weather }[]; hangs: Hanging[]; /** Hangs there, or turns over when one begins. */ photo: 'none' | 'hangs' | 'turns' }

const WEATHERS = Object.keys(SUITS) as Weather[], WET: Weather[] = ['rain', 'snow', 'wind']
/** Without what needs something else first. */
const alone = (w: Weather) => SUITS[w].filter(g => !['socks', 'trousers', 'jumper'].includes(g))
/** Two that have nothing in common. */
const PAIRS = WEATHERS.flatMap((a, i) => WEATHERS.slice(i + 1).filter(b => !SUITS[a].some(g => SUITS[b].includes(g))).map(b => [a, b] as const))

export function make(level: number, c: Chance): Dressing {
  const [who, other] = c.mix<Beast>(['bear', 'cat', 'mouse', 'dog']) as [Beast, Beast], own = (name: Garment, of = 0): Hanging => ({ name, colour: -1, for: of })
  if (level < 11) { const weather = c.pick(WEATHERS); return { dolls: [{ who, weather }], hangs: c.some(alone(weather), 2 + Math.floor((level - 1) / 3)).map(g => own(g)), photo: 'none' } }
  if (level < 21) {
    const weather = c.pick(WET), all = SUITS[weather], n = 4 + Math.floor((level - 11) / 3), must = all.filter(g => g === 'socks' || SLOT[g] === 'feet' || n > 4 && (g === 'jumper' || SLOT[g] === 'coat'))
    return { dolls: [{ who, weather }], hangs: c.mix([...must, ...c.some(all.filter(g => !must.includes(g)), n - must.length)]).map(g => own(g)), photo: 'none' }
  }
  if (level < 31) { const weather = c.pick(WEATHERS); return { dolls: [{ who, weather }], hangs: c.mix([...c.some(SUITS[weather], 3 + Math.floor((level - 21) / 4)).map(g => own(g)), ...c.some(NEVER[weather], 2 + Math.floor((level - 21) / 4)).map(g => own(g, -1))]), photo: 'none' } }
  if (level < 41) { const two = c.mix(c.pick(PAIRS)), n = 2 + Math.floor((level - 31) / 4); return { dolls: [{ who, weather: two[0]! }, { who: other, weather: two[1]! }], hangs: c.mix(two.flatMap((w, i) => c.some(SUITS[w], n).map(g => own(g, i)))), photo: 'none' } }
  const weather = c.pick(WEATHERS), on = inSight(SUITS[weather], level < 51 ? 3 + Math.floor((level - 41) / 4) : 4 + Math.floor((level - 51) / 4), c).map((name): Hanging => ({ name, colour: c.int(8), for: 0 }))
  // For everything there is one that is not it: in another colour, or something else for the same place.
  const others = on.map(({ name, colour }): Hanging => { const same = (Object.keys(SLOT) as Garment[]).filter(g => g !== name && SLOT[g] === SLOT[name]); return same.length && c.int(3) === 0 ? { name: c.pick(same), colour: c.int(8), for: -1 } : { name, colour: c.pick(FAR[colour]!), for: -1 } })
  return { dolls: [{ who, weather }], hangs: c.mix([...on, ...others]), photo: level < 51 ? 'hangs' : 'turns' }
}

/** How wide a doll is for its height, with room for what it holds. */
export const WIDE = 284 / 314
export function layDressing({ w, h }: Box, { dolls, hangs, photo }: Pick<Dressing, 'dolls' | 'hangs' | 'photo'>) {
  const wide = w > h, two = dolls.length > 1, gap = 8, stage: Area = wide ? { x: gap, y: gap, w: w * (two ? .62 : photo === 'none' ? .54 : .58) - gap, h: h - 2 * gap } : { x: gap, y: gap, w: w - 2 * gap, h: h * (two ? .5 : .55) - gap }
  const most = two ? stage.w / 2 : photo === 'none' ? stage.w : stage.w * .7, dh = Math.min(two && !wide ? stage.h - 76 : stage.h, most / WIDE, 640), dw = dh * WIDE, spare = two || photo !== 'none' ? 0 : (stage.w - dw) * .7, top = stage.y + (wide ? stage.h - dh : (stage.h - dh) / 2)
  /** With two, and room for it, the window is above the head. */
  const over = two && stage.h - dh > 74, y = over ? stage.y + stage.h - dh : top, places = dolls.map((_, i): Area => ({ x: stage.x + (two ? i * stage.w / 2 + (stage.w / 2 - dw) / 2 : spare), y, w: dw, h: dh })), pw = Math.min(stage.w * .3, 230)
  const shelves: Area = wide ? { x: stage.x + stage.w + gap, y: gap, w: w - stage.x - stage.w - 2 * gap, h: h - 2 * gap } : { x: gap, y: stage.y + stage.h + gap, w: w - 2 * gap, h: h - stage.y - stage.h - 2 * gap }, inner = { x: shelves.x + 6, y: shelves.y + 4, w: shelves.w - 12, h: shelves.h - 12 }, lies = grid(hangs.length, inner)
  return {
    dolls: places, windows: places.map((p): Area => { if (over) { const wh = Math.min(stage.h - dh - 6, p.w * .7), ow = wh * 1.25; return { x: p.x + (p.w - ow) / 2, y: p.y - wh + p.h * .02, w: ow, h: wh } } const ww = Math.max(p.w * .43, spare + p.w * .26); return { x: two ? p.x : stage.x, y: p.y + (wide && !two ? -Math.min(p.y - gap, 60) : 0), w: ww, h: ww * .8 } }), floor: y + dh * .86,
    photo: { x: stage.x + stage.w - pw, y: wide ? stage.y + stage.h * .1 : top, w: pw, h: pw / WIDE * 1.06 }, shelves, rows: Array.from({ length: lies.rows }, (_, r) => lies.at(Math.min(r * lies.cols, hangs.length - 1)).y), size: Math.min(lies.size * .84, 140), at: lies.at,
  }
}
