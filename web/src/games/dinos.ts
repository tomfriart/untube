/** Learning the dinosaurs: from under the sand, what each has, what it eats, its little one, its bones, and digging those up. */
import type { Chance } from './chance'
import { grid, sides, stacked, type Box, type Point } from './lay'

export const DINOS = ['trex', 'tri', 'stego', 'brachio', 'ankylo', 'raptor', 'spino'] as const
export type Dino = typeof DINOS[number]
/** What a grown-up calls it, where a child knows it by another name. */
export const REAL: Partial<Record<Dino, string>> = { tri: 'Triceratops', brachio: 'Brachiosaurus', ankylo: 'Ankylosaurus', raptor: 'Velociraptor', spino: 'Spinosaurus' }
export type Food = 'plants' | 'meat' | 'fish'
export const FOOD: Record<Dino, Food> = { trex: 'meat', tri: 'plants', stego: 'plants', brachio: 'plants', ankylo: 'plants', raptor: 'meat', spino: 'fish' }
/** What only that one has, and what a child can put on it. */
export const PART = { tri: 'horns', stego: 'plates', ankylo: 'club', raptor: 'feathers', spino: 'sail' } as const satisfies Partial<Record<Dino, string>>
export type Part = typeof PART[keyof typeof PART]
export type Bone = 'skull' | 'ribs' | 'tail' | 'legs' | 'arms' | 'back'
/** Only these have something on their back that is no part of the ribs. */
export const BONES: Record<Dino, Bone[]> = { ...Object.fromEntries(DINOS.map(d => [d, ['skull', 'ribs', 'tail', 'legs', 'arms']])) as Record<Dino, Bone[]>, stego: ['skull', 'ribs', 'tail', 'legs', 'arms', 'back'], spino: ['skull', 'ribs', 'tail', 'legs', 'arms', 'back'] }
export type Kind = 'sand' | 'part' | 'eat' | 'eggs' | 'bones' | 'build'
export interface Thing { id: string; of: Dino; what?: Food | Bone }
/** `bites`: so much each of them eats. `tells`: one sees what it is thinking of. `shut`: the eggs have to be opened. `grains`: so often one goes over the sand. */
export interface Dig { kind: Kind; shown: Dino[]; things: Thing[]; bites: number; tells: boolean; shut: boolean; grains: number }

const KINDS: readonly Kind[] = ['sand', 'part', 'eat', 'eggs', 'bones', 'build']
export function make(level: number, c: Chance): Dig {
  const kind = KINDS[Math.ceil(level / 10) - 1]!, step = (level - 1) % 10, from = (a: number, b: number) => Math.round(a + (b - a) * step / 9), base: Dig = { kind, shown: [], things: [], bites: 1, tells: false, shut: false, grains: 1 }
  /** One for each, not lying in the same order. */
  const each = (shown: Dino[]): Thing[] => { const all = shown.map(d => ({ id: d, of: d })); for (let i = 0; i < 9; i++) { const m = c.mix(all); if (m.some((t, k) => t.of !== shown[k])) return m } return all.reverse() }
  if (kind === 'sand') return { ...base, shown: c.some(DINOS, step < 3 ? 1 : step < 7 ? 2 : 3), grains: step < 5 ? 1 : 2 }
  if (kind === 'part') { const shown = c.some(Object.keys(PART) as Dino[], from(2, 5)); return { ...base, shown, things: each(shown) } }
  if (kind === 'eat') {
    const n = from(2, 4), other = c.pick(['trex', 'raptor', 'spino'] as const), plant = c.pick(DINOS.filter(d => FOOD[d] === 'plants')), shown = c.mix([other, plant, ...c.some(DINOS.filter(d => d !== other && d !== plant), n - 2)]), bites = step < 3 ? 1 : 2
    return { ...base, shown, bites, tells: step < 5, things: c.mix(shown.flatMap(d => Array.from({ length: bites }, (_, i) => ({ id: `${d}${i}`, of: d, what: FOOD[d] })))) }
  }
  if (kind === 'eggs') { const shown = c.some(DINOS, from(2, 5)); return { ...base, shown, things: each(shown), shut: step >= 5 } }
  if (kind === 'bones') { const shown = c.some(DINOS, from(3, 6)); return { ...base, shown, things: each(shown) } }
  // First the head, the tail and what is between them; the arms belong to the legs then.
  const of = c.pick(step < 5 ? DINOS : ['stego', 'spino'] as const), parts = step < 3 ? BONES[of].filter(b => b !== 'arms' && b !== 'back') : BONES[of]
  return { ...base, shown: [of], things: c.mix(parts).map(what => ({ id: what, of, what })), grains: step < 5 ? 1 : 2 }
}

/** A dinosaur is so wide for its height. */
export const WIDE = 4 / 3
/** Where they stand, and below it, or beside it, what a child brings them. */
export function layDinos(box: Box, { kind, shown, things }: Pick<Dig, 'kind' | 'shown' | 'things'>) {
  const n = things.length, [above, below] = !n ? [{ x: 12, y: 12, w: box.w - 24, h: box.h - 24 }, null] : kind === 'build' && box.w > box.h ? sides(box, .62) : stacked(box, kind === 'build' ? .52 : kind === 'bones' || kind === 'eggs' || kind === 'part' ? .56 : .6)
  const field = grid(shown.length, above, WIDE), high = Math.min(field.size * .94, 460), tray = below ? grid(n, below) : null, lies = tray ? Math.min(tray.size * .92, kind === 'build' ? 190 : 170) : 0
  return { wide: high * WIDE, high, places: shown.map((_, i) => field.at(i)), lies, tray: (i: number): Point => tray?.at(i) ?? { x: 0, y: 0 } }
}
