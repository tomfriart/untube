/** Hide and seek: who hides where, and how one looks for them. */
import { count, type Chance } from './chance'
import type { About } from './game'
import type { Box } from './lay'
import type { ThingName } from './things'

export type Kind = 'bush' | 'crate' | 'chest' | 'barrel' | 'tent' | 'tree' | 'washing' | 'curtain' | 'wardrobe' | 'bed' | 'table' | 'chair'
/** Where its foot stands, in parts of the field, and how large it is: on a wide screen, and on a high one. */
type Stands = readonly [x: number, y: number, size: number]
export interface Spot { kind: Kind; wide: Stands; high: Stands }
export type Scene = 'garden' | 'room' | 'wood'
/** The first ones are there from level 1. */
const SCENES: Record<Scene, readonly Spot[]> = {
  garden: [
    { kind: 'tent', wide: [.6, .7, 1.12], high: [.7, .58, 1.12] }, { kind: 'bush', wide: [.2, .985, 1.12], high: [.26, .77, 1.12] }, { kind: 'crate', wide: [.45, .965, .92], high: [.72, .78, .95] }, { kind: 'washing', wide: [.36, .66, 1], high: [.27, .565, .98] },
    { kind: 'tree', wide: [.125, .69, 1.32], high: [.26, .37, 1.2] }, { kind: 'barrel', wide: [.88, .73, .86], high: [.78, .38, .85] }, { kind: 'bush', wide: [.77, .985, 1.12], high: [.5, .985, 1.12] },
  ],
  room: [
    { kind: 'curtain', wide: [.13, .68, 1.3], high: [.27, .4, 1.15] }, { kind: 'bed', wide: [.64, .72, 1.18], high: [.29, .61, 1.15] }, { kind: 'chair', wide: [.25, .975, 1.02], high: [.26, .81, 1] }, { kind: 'wardrobe', wide: [.37, .67, 1.22], high: [.74, .39, 1.12] },
    { kind: 'table', wide: [.62, .98, 1.1], high: [.73, .8, 1.08] }, { kind: 'chest', wide: [.88, .73, .85], high: [.77, .59, .88] }, { kind: 'crate', wide: [.86, .98, .8], high: [.5, .985, .86] },
  ],
  wood: [
    { kind: 'tree', wide: [.13, .69, 1.32], high: [.26, .37, 1.2] }, { kind: 'bush', wide: [.27, .985, 1.12], high: [.26, .79, 1.12] }, { kind: 'tent', wide: [.38, .68, 1.1], high: [.29, .575, 1.1] }, { kind: 'barrel', wide: [.63, .7, .86], high: [.77, .37, .85] },
    { kind: 'crate', wide: [.52, .965, .92], high: [.74, .79, .95] }, { kind: 'tree', wide: [.87, .68, 1.3], high: [.74, .585, 1.16] }, { kind: 'bush', wide: [.77, .985, 1.12], high: [.5, .985, 1.12] },
  ],
}
const ORDER: readonly Scene[] = ['garden', 'room', 'wood'], OTHERS: ThingName[] = ['duck', 'ball', 'cat', 'frog', 'owl', 'kite', 'sock', 'hat']

export interface Hiding {
  scene: Scene; spots: Spot[]; /** One of seven friends, and the place where it hides. */ friends: { look: number; spot: number }[]; /** What is there when nobody is. */ others: ThingName[]
  /** One does not see where they go; one looks for them one after another; somebody goes to another place; only a torch gives light. */
  closed: boolean; order: boolean; sneaks: boolean; night: boolean
  /** So far one counts, and so often somebody can not keep still, in milliseconds. */
  upTo: number; signs: number
}
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Hiding {
  const part = Math.floor((level - 1) / 10), last = part === 5, without = level % 3, scene = ORDER[(at - 1) % 3]!, n = count(at, 3, 5), spots = SCENES[scene].slice(0, count(at, 4, 7)), closed = part > 0
  const places = c.some(spots.map((_, i) => i), n)
  return {
    scene, spots, friends: c.some([0, 1, 2, 3, 4, 5, 6], n).map((look, i) => ({ look, spot: places[i]! })), others: c.some(OTHERS, spots.length), closed,
    order: part === 2 || (last && without !== 0), sneaks: part === 3 || (last && without !== 1), night: part === 4 || (last && without !== 2), upTo: !closed ? n : at < 31 ? 5 : 10, signs: 2300 + part * 300,
  }
}
/** Where they stand and how large: `y` is the foot. What stands lower stands in front. */
export function placesOf({ w, h }: Box, spots: Spot[]) {
  const unit = w > h ? Math.min(w * .2, h * .34) : Math.min(w * .43, h * .205)
  return spots.map(s => { const [x, y, size] = w > h ? s.wide : s.high; const S = size * unit; return { x: Math.min(w - S / 2, Math.max(S / 2, x * w)), y: Math.min(h - S * .05, y * h), size: S } })
}
