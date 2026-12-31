import { count, type Chance } from './chance'
import type { Form } from './forms'
import type { About } from './game'
import { THINGS, type ThingName } from './things'

/** What is behind a door. */
export type Face = { figure: number } | { thing: ThingName } | { form: Form; colour: number } | { number: number } | { dots: number } | { letter: string }
export interface Card { id: string; pair: number; face: Face }
export interface Pairs { cards: Card[]; /** The two are not the same but belong together. */ together: boolean; /** So long all doors stand open first, in milliseconds; 0 for not at all. */ peek: number; /** After each pair two doors change places. */ swaps: boolean }
/** What belongs together. */
const TWO: [ThingName, ThingName][] = [['sock', 'shoe'], ['jug', 'cup'], ['duck', 'egg'], ['moon', 'sun'], ['tree', 'apple'], ['pan', 'spoon'], ['shirt', 'hat'], ['whale', 'fish'], ['bus', 'car'], ['ball', 'balloon'], ['house', 'lamp'], ['banana', 'grapes']]
/** Letters of which the small one looks different. */
const LETTERS = [...'ABDEFGHIJLMNQRT']

function two(level: number, n: number, c: Chance): Face[][] {
  const twice = (faces: Face[]) => c.some(faces, n).map(f => [f, f])
  const friends = Array.from({ length: 8 }, (_, figure): Face => ({ figure })), things = THINGS.map((thing): Face => ({ thing }))
  if (level < 11) return twice(friends)
  if (level < 21) return twice(things)
  if (level < 31) return c.some(TWO, n).map(two => two.map(thing => ({ thing })))
  if (level < 41) { const forms = c.some<Form>(['circle', 'square', 'triangle', 'star', 'heart', 'flower', 'moon', 'hexagon'], 5), hues = c.some([0, 1, 2, 4, 5, 6, 7], 4); return twice(forms.flatMap(form => hues.map(colour => ({ form, colour })))) }
  if (level < 51) return twice([...friends, ...things])
  return c.some([...Array.from({ length: 12 }, (_, i): Face[] => [{ number: i + 1 }, { dots: i + 1 }]), ...LETTERS.map((l): Face[] => [{ letter: l }, { letter: l.toLowerCase() }])], n)
}
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Pairs {
  const all = two(level, count(at, 3, 12, 1.1), c)
  return { cards: c.mix(all.flatMap((faces, pair) => faces.map(face => ({ pair, face })))).map((x, i) => ({ ...x, id: `k${i}` })), together: (level > 20 && level < 31) || level > 50, peek: at < 11 ? 2500 - at * 130 : 0, swaps: at > 40 }
}
