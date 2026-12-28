/** Learning the planets: what they look like, their row from the sun, what is special about each, flying to them, and how large they are. */
import { count, type Chance } from './chance'
import { crawl, grid, type Area, type Box, type Point } from './lay'

/** From the sun outwards. */
export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
export type Planet = typeof PLANETS[number]
/** In kilometres. */
export const ACROSS: Record<Planet, number> = { mercury: 4_879, venus: 12_104, earth: 12_742, mars: 6_779, jupiter: 139_820, saturn: 116_460, uranus: 50_724, neptune: 49_244 }
/** As they are drawn: in the same order, but so that the smallest can still be seen beside the largest. */
export const SCALE: Record<Planet, number> = { mercury: .3, mars: .41, venus: .52, earth: .53, neptune: .68, uranus: .69, saturn: .84, jupiter: 1 }
/** From small to large; those together are nearly as large as each other, so only one of them is asked for. */
export const GROUPS: readonly (readonly Planet[])[] = [['mercury'], ['mars'], ['venus', 'earth'], ['neptune', 'uranus'], ['saturn'], ['jupiter']]

/** What is asked can be seen: the picture shows it. */
export const ANSWER = { rings: 'saturn', largest: 'jupiter', smallest: 'mercury', home: 'earth', red: 'mars', near: 'mercury', far: 'neptune', spot: 'jupiter', side: 'uranus' } as const satisfies Record<string, Planet>
export type Ask = keyof typeof ANSWER
export type Kind = 'match' | 'row' | 'who' | 'flight' | 'size' | 'all'
/** `shown`: those that have a place, in the order of their places. `tray`: those that still have to go there. `away`: after so many seconds the poster turns over; 0 is never. `even`: the places do not tell how large it is. */
export interface Sky { kind: Kind; shown: Planet[]; tray: Planet[]; asks: Ask[]; list: Planet[]; away: number; even: boolean }

const KINDS: readonly Kind[] = ['match', 'row', 'who', 'flight', 'size', 'all'], inRow = (all: readonly Planet[]) => [...all].sort((a, b) => PLANETS.indexOf(a) - PLANETS.indexOf(b))
/** Not lying in the order in which they have to go. */
const mixed = (c: Chance, all: readonly Planet[]) => { for (let i = 0; i < 9; i++) { const m = c.mix(all); if (m.some((p, k) => p !== all[k])) return m } return [...all].reverse() }
export function make(level: number, c: Chance): Sky {
  const kind = KINDS[Math.ceil(level / 10) - 1]!, step = (level - 1) % 10, from = (a: number, b: number) => Math.round(a + (b - a) * step / 9), base: Sky = { kind, shown: [...PLANETS], tray: [], asks: [], list: [], away: 0, even: false }
  if (kind === 'match') { const shown = c.some(PLANETS, from(3, 7)); return { ...base, shown, tray: mixed(c, shown) } }
  if (kind === 'row') return { ...base, tray: mixed(c, inRow(c.some(PLANETS, from(2, 6)))) }
  if (kind === 'who') {
    // The first levels ask for what one sees at once.
    const easy: Ask[] = ['rings', 'largest', 'home', 'red', 'smallest'], asks: Ask[] = [], n = from(3, 6)
    for (const a of c.mix(step < 3 ? easy : Object.keys(ANSWER) as Ask[])) if (asks.length < n && !asks.some(b => ANSWER[b] === ANSWER[a])) asks.push(a)
    const right = asks.map(a => ANSWER[a]), more = c.some(PLANETS.filter(p => !right.includes(p as never)), Math.max(0, from(5, 8) - right.length))
    return { ...base, asks, shown: inRow([...right, ...more]) }
  }
  if (kind === 'flight') { const shown = c.some(PLANETS, from(4, 8)); return { ...base, shown, list: c.some(shown, from(3, 6)) } }
  if (kind === 'size') { const shown = c.some(GROUPS, from(4, 6)).sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b)).map(g => c.pick(g)); return { ...base, shown, tray: mixed(c, shown), even: step >= 5 } }
  return { ...base, tray: mixed(c, PLANETS), away: count(level, 60, 4) }
}

const GAP = 10
/** Above what helps, then the places, and below what has to go there. */
export function laySky({ w, h }: Box, { kind, shown, tray }: Pick<Sky, 'kind' | 'shown' | 'tray'>) {
  const helps = kind !== 'match' && kind !== 'size', top = !helps ? 0 : kind === 'who' ? Math.max(64, Math.min(150, h * .25)) : Math.max(44, Math.min(96, h * .13)), strip: Area = { x: GAP, y: 6, w: w - 2 * GAP, h: top }, from = top + (helps ? 14 : 8), room = h - from - 8
  const lying = w > h, half = tray.length ? Math.round((room - GAP) * (kind === 'match' ? .5 : kind === 'size' ? .5 : lying ? .52 : .58)) : room, all: Area = { x: GAP, y: from, w: w - 2 * GAP, h: half }, below: Area = { x: GAP, y: from + half + GAP, w: w - 2 * GAP, h: room - half - GAP }
  const lies = grid(tray.length || 1, below), small = Math.min(lies.size * .94, 150)
  if (kind === 'row' || kind === 'who' || kind === 'all') { const row = crawl(9, all, 64, 1.1), size = Math.min(row.size * .96, 170); return { size, places: shown.map(p => row.at(PLANETS.indexOf(p) + 1)), sun: row.at(0), start: row.at(0), path: Array.from({ length: 9 }, (_, i) => row.at(i)), lies: small, tray: lies.at, strip } }
  if (kind === 'size') { const row = grid(shown.length, all, 1, 1); return { size: Math.min(row.size * .94, 190), places: shown.map((_, i) => row.at(i)), sun: null, start: row.at(0), path: [], lies: small, tray: lies.at, strip } }
  // One place more, from where the rocket leaves.
  const flies = kind === 'flight', n = shown.length + (flies ? 1 : 0), field = grid(n, all), size = Math.min(field.size * (flies ? .8 : .94), 170), at = (i: number): Point => { const p = field.at(i), off = flies ? field.size * .07 : 0; return { x: p.x + Math.sin(i * 2.4) * off, y: p.y + Math.cos(i * 1.7) * off } }
  return { size, places: shown.map((_, i) => at(flies ? i + 1 : i)), sun: null, start: at(0), path: [], lies: small, tray: lies.at, strip }
}
/** All of them on their way round the sun, after so many seconds; the inner ones are faster. */
export const orbit = ({ w, h }: Box, i: number, seconds: number) => { const far = .24 + i * .106, rx = (w / 2 - 34) * far, ry = (h / 2 - 34) * far, turn = i * 2.2 + seconds * 2.5 / (1 + i * .45); return { rx, ry, x: w / 2 + rx * Math.cos(turn), y: h / 2 + ry * Math.sin(turn) } }
