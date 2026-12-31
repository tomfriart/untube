import { count, type Chance } from './chance'
import type { Form } from './forms'
import type { About } from './game'
import { ANY, KINDS, type Kind, type ThingName } from './things'

export type By = 'colour' | 'kind' | 'form' | 'size' | 'both'
/** What it is: a thing, or a flat shape; and what of it counts. */
interface What { thing?: ThingName; form?: Form; kind?: Kind; /** One of eight. */ colour?: number; /** 1 is large. */ size?: number }
export interface Cargo extends What { id: string; wagon: string }
export interface Wagon { id: string; /** On its side: what goes in. */ sign: What }
export interface Train { by: By; wagons: Wagon[]; cargo: Cargo[] }

const BY: [number, By][] = [[10, 'colour'], [20, 'kind'], [28, 'form'], [36, 'size'], [45, 'both'], [52, 'kind'], [61, 'both']]
const SIZES = [1, .66, .4]
const wagonsAt = (level: number, by: By) => by === 'colour' ? level < 6 ? 3 : 4 : by === 'form' ? level < 24 ? 4 : 5 : by === 'size' ? 3 : by === 'both' ? level < 45 ? 4 : 6 : level < 14 ? 3 : level < 20 ? 4 : 6

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Train {
  const by = BY.find(([below]) => level < below)![1], n = count(at, 6, 24), w = wagonsAt(level, by), hues = c.mix([0, 1, 2, 4, 5, 6, 7]), forms = c.mix<Form>(['circle', 'square', 'triangle', 'star', 'heart', 'moon']), kinds = c.mix(Object.keys(KINDS) as Kind[])
  const one = c.pick(ANY), hue = hues[0]!
  const signs: What[] = by === 'colour' ? hues.slice(0, w).map(colour => ({ colour, form: 'circle' })) : by === 'kind' ? kinds.slice(0, w).map(kind => ({ kind, thing: KINDS[kind][0] })) : by === 'form' ? forms.slice(0, w).map(form => ({ form }))
    : by === 'size' ? SIZES.map(size => ({ size, thing: one, colour: hue })) : [0, 1].flatMap(f => hues.slice(0, w / 2).map((_, h) => ({ form: forms[f]!, colour: hues[h]! })))
  const of: Record<number, ThingName[]> = {}
  const what = (i: number): What => {
    const k = i % w, sign = signs[k]!, nth = Math.floor(i / w)
    switch (by) {
      case 'colour': return { thing: c.pick(ANY), colour: sign.colour! }
      case 'kind': of[k] ??= c.mix<ThingName>(KINDS[sign.kind!]); return { thing: of[k][nth % 4]!, kind: sign.kind! }
      case 'form': return { form: sign.form!, colour: hues[c.int(hues.length)]! }
      default: return sign
    }
  }
  return { by, wagons: signs.map((sign, i) => ({ id: `w${i}`, sign })), cargo: c.mix(Array.from({ length: n }, (_, i) => ({ ...what(i), wagon: `w${i % w}` }))).map((x, i) => ({ ...x, id: `c${i}` })) }
}
