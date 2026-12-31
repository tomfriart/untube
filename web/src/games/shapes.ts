import { count, rise, type Chance } from './chance'
import { ALIKE, FORMS, TURNS, type Form } from './forms'
import type { About } from './game'

export interface Piece { id: string; form: Form; /** 1, or a small one. */ size: number; /** One of eight. */ colour: number }
export interface Hole extends Piece { /** In degrees. */ turn: number }
/** What one catches on the way with the finished rocket. */
export interface Flight { form: Form; /** Null: any colour. */ colour: number | null; /** Only these, and not the others that come down. */ only: boolean; others: { form: Form; colour: number }[]; need: number; /** Parts of the height in a second. */ speed: number; /** One counts down from here. */ from: number; /** One of four places. */ to: number }
export interface Shapes { flight: Flight; /** Which colours the rocket has. */ paint: number; holes: Hole[]; pieces: Piece[]; /** The holes have the colours of what goes in. */ hues: boolean }
export const SMALL = .62
const PLAIN = 11, SIZES = 18, TURNED = 28, LIKE = 42, EACH = 4
/** From these levels on always; before that by turns, one of them at a time. */
const plainAt = (level: number) => level >= PLAIN || level % EACH === 2, sizesAt = (level: number) => level >= SIZES || level % EACH === 3, turnedAt = (level: number) => level >= TURNED || level % EACH === 0

const KNOWN: Form[] = ['heart', 'circle', 'square', 'triangle', 'moon', 'flower']
function flightAt(level: number, c: Chance): Flight {
  const only = level > 20 || level % 3 === 0, exact = level > 40, form: Form = only ? c.pick(KNOWN) : 'star', colour = exact ? c.pick([1, 4, 5, 6]) : null, rest = c.some<Form>([...KNOWN.filter(f => f !== form), 'star'], 3)
  const others = !only ? [] : exact ? [{ form, colour: c.pick([0, 2, 3, 7]) }, { form: rest[0]!, colour: colour! }, { form: rest[1]!, colour: 7 }] : rest.map((f, i) => ({ form: f, colour: [7, 2, 0][i]! }))
  return { form, colour, only, others, need: count(level, 5, 10), speed: rise(level, .3, .52), from: level < 21 ? 3 : level < 41 ? 5 : 10, to: (level - 1) % 4 }
}
export const PAINTS = 4
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Shapes {
  const n = count(level, 4, 30), sizes = sizesAt(level) ? [1, SMALL] : [1], pool = level >= LIKE ? ALIKE.slice(0, 15) : FORMS.slice(0, Math.max(n, 2 + level)), turns = turnedAt(level), one = c.int(8), hues = c.mix([0, 1, 2, 3, 4, 5, 6, 7])
  const some = c.some(pool, Math.min(pool.length, Math.ceil(n / sizes.length))), turning = pool.filter(f => TURNS.includes(f))
  // Where it is about turning, one of them at least can be seen to be turned.
  const forms = !turns || some.some(f => TURNS.includes(f)) ? some : [c.pick(turning), ...some.slice(1)], found = forms.flatMap(form => sizes.map(size => ({ form, size }))).slice(0, n)
  const holes = c.mix(found).map(({ form, size }, i): Hole => ({ id: `h${i}`, form, size, colour: plainAt(level) ? one : hues[i % 8]!, turn: turns && TURNS.includes(form) ? c.pick([60, 120, 180, 240, 300]) : 0 }))
  return { flight: flightAt(level, c), paint: (at - 1) % PAINTS, holes, pieces: c.mix(holes).map(({ form, size, colour }, i) => ({ id: `p${i}`, form, size, colour })), hues: !plainAt(level) }
}
export const fits = (p: Piece, h: Hole) => p.form === h.form && p.size === h.size
