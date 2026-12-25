import { count, type Chance } from './chance'
import { ALIKE, FORMS, TURNS, type Form } from './forms'

export interface Piece { id: string; form: Form; /** 1, or a small one. */ size: number; /** One of eight. */ colour: number }
export interface Hole extends Piece { /** In degrees. */ turn: number }
export interface Shapes { holes: Hole[]; pieces: Piece[]; /** The holes have the colours of what goes in. */ hues: boolean }
export const SMALL = .62
const PLAIN = 11, SIZES = 18, TURNED = 28, LIKE = 42

export function make(level: number, c: Chance): Shapes {
  const n = count(level, 4, 30), sizes = level >= SIZES ? [1, SMALL] : [1], pool = level >= LIKE ? ALIKE.slice(0, 15) : FORMS.slice(0, Math.max(n, 2 + level)), one = c.int(8), hues = c.mix([0, 1, 2, 3, 4, 5, 6, 7])
  const forms = c.some(pool, Math.min(pool.length, Math.ceil(n / sizes.length))), found = forms.flatMap(form => sizes.map(size => ({ form, size }))).slice(0, n)
  const holes = c.mix(found).map(({ form, size }, i): Hole => ({ id: `h${i}`, form, size, colour: level < PLAIN ? hues[i % 8]! : one, turn: level >= TURNED && TURNS.includes(form) ? c.pick([60, 120, 180, 240, 300]) : 0 }))
  return { holes, pieces: c.mix(holes).map(({ form, size, colour }, i) => ({ id: `p${i}`, form, size, colour })), hues: level < PLAIN }
}
export const fits = (p: Piece, h: Hole) => p.form === h.form && p.size === h.size
