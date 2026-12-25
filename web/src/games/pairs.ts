import { count, type Chance } from './chance'
import type { Form } from './forms'
import { THINGS, type ThingName } from './things'

/** What is on a card. */
export type Face = { figure: number } | { thing: ThingName } | { form: Form; colour: number } | { number: number } | { dots: number } | { letter: string }
export interface Card { id: string; pair: number; face: Face }
export interface Pairs { cards: Card[]; /** The two are not the same but belong together. */ together: boolean }
/** From here on a number goes with its dots, and a letter with its small one. */
const TOGETHER = 42
/** Letters of which the small one looks different. */
const LETTERS = [...'ABDEFGHIJLMNQRT']

function two(level: number, n: number, c: Chance): Face[][] {
  const twice = (faces: Face[]) => c.some(faces, n).map(f => [f, f])
  if (level < 14) return twice(Array.from({ length: 8 }, (_, figure) => ({ figure })))
  if (level < 28) return twice(THINGS.map(thing => ({ thing })))
  if (level < TOGETHER) { const forms = c.some<Form>(['circle', 'square', 'triangle', 'star', 'heart', 'flower', 'moon', 'hexagon'], 5), hues = c.some([0, 1, 2, 4, 5, 6, 7], 4); return twice(forms.flatMap(form => hues.map(colour => ({ form, colour })))) }
  return c.some([...Array.from({ length: 12 }, (_, i): Face[] => [{ number: i + 1 }, { dots: i + 1 }]), ...LETTERS.map((l): Face[] => [{ letter: l }, { letter: l.toLowerCase() }])], n)
}
export function make(level: number, c: Chance): Pairs {
  const all = two(level, count(level, 3, 24, 1.2), c)
  return { cards: c.mix(all.flatMap((faces, pair) => faces.map(face => ({ pair, face })))).map((x, i) => ({ ...x, id: `k${i}` })), together: level >= TOGETHER }
}
