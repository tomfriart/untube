/** Learning the dinosaurs: from under the sand, by their shadow, their little one, what they eat, what only they have, in halves, by their bones, and digging those up. */
import type { Chance } from './chance'
import type { About } from './game'
import { longAgo } from './lately'
import { grid, sides, stacked, type Box, type Point } from './lay'

export const DINOS = ['trex', 'tri', 'stego', 'brachio', 'ankylo', 'raptor', 'spino', 'iguano', 'diplo', 'carno', 'styraco', 'pachy', 'theri', 'dilo', 'compso'] as const
export type Dino = typeof DINOS[number]
export type Food = 'plants' | 'meat' | 'fish'
export const FOOD: Record<Dino, Food> = { trex: 'meat', tri: 'plants', stego: 'plants', brachio: 'plants', ankylo: 'plants', raptor: 'meat', spino: 'fish', iguano: 'plants', diplo: 'plants', carno: 'meat', styraco: 'plants', pachy: 'plants', theri: 'plants', dilo: 'meat', compso: 'meat' }
/** What only that one has, and what a child can put on it. */
export const PART = { tri: 'horns', stego: 'plates', ankylo: 'club', raptor: 'feathers', spino: 'sail', styraco: 'crown', pachy: 'dome', theri: 'claws', dilo: 'crest' } as const satisfies Partial<Record<Dino, string>>
export type Part = typeof PART[keyof typeof PART]
export const ALL_BONES = ['skull', 'ribs', 'tail', 'legs', 'arms', 'back'] as const
export type Bone = typeof ALL_BONES[number]
/** Those of which there is a skeleton. Only two of them have something on their back that is no part of the ribs. */
export const BONES = { trex: ['skull', 'ribs', 'tail', 'legs', 'arms'], tri: ['skull', 'ribs', 'tail', 'legs', 'arms'], stego: ['skull', 'ribs', 'tail', 'legs', 'arms', 'back'], raptor: ['skull', 'ribs', 'tail', 'legs', 'arms'], spino: ['skull', 'ribs', 'tail', 'legs', 'arms', 'back'], carno: ['skull', 'ribs', 'tail', 'legs'], compso: ['skull', 'ribs', 'tail', 'legs', 'arms'] } as const satisfies Partial<Record<Dino, readonly Bone[]>>
export type Boned = keyof typeof BONES
/** One after another, so that every level is something else; then they all come back, a step harder. */
export const KINDS = ['sand', 'shadow', 'eggs', 'eat', 'part', 'half', 'bones', 'build'] as const
export type Kind = typeof KINDS[number]
export interface Thing { id: string; of: Dino; what?: Food | Bone }
/** `bites`: so much each of them eats. `helps`: one sees what it is thinking of, or the half that is not there. `shut`: the eggs have to be opened. `grains`: so often one goes over the sand. `brings`: the half that is brought. */
export interface Dig { kind: Kind; shown: Dino[]; things: Thing[]; bites: number; helps: boolean; shut: boolean; grains: number; brings: 'head' | 'tail' }

/** After so many steps there are as many as there will be. */
const LAST = 6
export function make(level: number, c: Chance, { lately = [] }: Pick<About, 'lately'> = {}): Dig {
  const kind = KINDS[(level - 1) % KINDS.length]!, step = Math.floor((level - 1) / KINDS.length), from = (a: number, b: number) => Math.round(a + (b - a) * Math.min(step, LAST) / LAST), base: Dig = { kind, shown: [], things: [], bites: 1, helps: step < 3, shut: kind === 'eggs' && step >= 2, grains: step < 3 ? 1 : 2, brings: step % 2 ? 'head' : 'tail' }
  /** So many that the child did not meet for the longest time, not in that order. */
  const some = <D extends Dino>(all: readonly D[], n: number) => c.mix(longAgo(c.mix(all), lately, n))
  /** One for each, not lying in the same order. */
  const each = (shown: Dino[]): Dig => { const all = shown.map((d): Thing => ({ id: d, of: d })); let things = [...all].reverse(); for (let i = 0; i < 9; i++) { const m = c.mix(all); if (m.some((t, k) => t.of !== shown[k])) { things = m; break } } return { ...base, shown, things } }
  if (kind === 'sand') return { ...base, shown: some(DINOS, step < 1 ? 1 : step < 3 ? 2 : 3) }
  if (kind === 'eat') {
    const n = from(2, 4), [other, plant] = [DINOS.filter(d => FOOD[d] !== 'plants'), DINOS.filter(d => FOOD[d] === 'plants')].map(all => some(all, 1)[0]!) as [Dino, Dino], shown = c.mix([other, plant, ...some(DINOS.filter(d => d !== other && d !== plant), n - 2)]), bites = step < 2 ? 1 : 2
    return { ...base, shown, bites, things: c.mix(shown.flatMap(d => Array.from({ length: bites }, (_, i) => ({ id: `${d}${i}`, of: d, what: FOOD[d] })))) }
  }
  if (kind === 'build') {
    // First the head, the tail, the legs and what is between them; the rest stays with that.
    const of = some(Object.keys(BONES) as Boned[], 1)[0]!, parts: readonly Bone[] = step < 3 ? BONES[of].filter(b => b !== 'arms' && b !== 'back') : BONES[of]
    return { ...base, shown: [of], things: c.mix(parts).map(what => ({ id: what, of, what })) }
  }
  return each(some(kind === 'part' ? Object.keys(PART) as Dino[] : kind === 'bones' ? Object.keys(BONES) as Dino[] : DINOS, from(2, 5)))
}

/** The place of a dinosaur is so wide for its height; their pictures are from 1.5 to 4. */
export const WIDE = 2.4
/** What a child brings lies in a tile that is so wide for its height. */
const TILE: Record<Kind, number> = { sand: 1, shadow: 2, eggs: 1, eat: 1, part: 1.5, half: 1.6, bones: 2, build: 1.4 }
/** Where they stand, and below it, or beside it, what a child brings them. */
export function layDinos(box: Box, { kind, shown, things }: Pick<Dig, 'kind' | 'shown' | 'things'>) {
  const n = things.length, [above, below] = !n ? [{ x: 12, y: 12, w: box.w - 24, h: box.h - 24 }, null] : kind === 'build' && box.w > box.h ? sides(box, .62) : stacked(box, kind === 'build' ? .52 : kind === 'eggs' || kind === 'eat' ? .6 : .56)
  const field = grid(shown.length, above, WIDE), high = Math.min(field.size * .94, 400), tray = below ? grid(n, below, TILE[kind]) : null, lies = tray ? Math.min(tray.size * .92, TILE[kind] > 1 ? 150 : 170) : 0
  return { wide: high * WIDE, high, places: shown.map((_, i) => field.at(i)), lies, long: lies * TILE[kind], tray: (i: number): Point => tray?.at(i) ?? { x: 0, y: 0 } }
}
