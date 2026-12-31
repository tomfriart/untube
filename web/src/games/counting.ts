import { count, type Chance } from './chance'
import type { About } from './game'

/** How somebody asks: as a number with so many dots, a number alone, so many red ones and so many green ones, a sum, or a sum with something missing (a and how many are b?). */
export interface Asked { want: number; how: 'dots' | 'number' | 'both' | 'plus' | 'minus' | 'missing'; a?: number; b?: number }
/** What is picked: something else at every level. */
export const PICKED = ['apples', 'carrots', 'berries', 'cookies'] as const
export type Picked = typeof PICKED[number]
export interface Counting { of: Picked; asks: Asked[]; /** On the tree, for each of them: red ones and green ones. */ tree: [number, number]; /** One hears it as soon as there are enough. */ easy: boolean }
const between = (c: Chance, from: number, to: number) => from + c.int(to - from + 1)

/** So many at most, however somebody asks: as far as a child counts at this level. */
const mostAt = (at: number) => at < 13 ? 2 + Math.ceil(at * .6) : at < 23 ? Math.round(9 + (at - 12) * .9) : Math.min(26, 18 + Math.ceil((at - 22) * .22))
/** With more dots than this one does not see how many there are. */
const DOTS = 12
function one(level: number, at: number, c: Chance): Asked {
  const most = mostAt(at), few = Math.max(Math.ceil(most / 2), most - 4), apart = (want: number) => { const a = between(c, 1, want - 1); return { want, a, b: want - a } }
  if (level < 16) { const n = Math.min(DOTS, most); return { how: 'dots', want: between(c, Math.max(Math.ceil(n / 2), n - 4), n) } }
  if (level < 23) return { how: 'number', want: between(c, few, most) }
  if (level < 29) { const n = Math.min(DOTS, most); return { how: 'both', ...apart(between(c, Math.max(2, n - 2), n)) } }
  if (level < 35) return { how: 'plus', ...apart(between(c, Math.max(2, most - 3), most)) }
  if (level < 47) { const a = between(c, Math.max(3, most - 3), most), b = between(c, 1, a - 2); return { how: 'minus', want: a - b, a, b } }
  const want = between(c, 2, Math.min(most - 2, 14)); return { how: 'missing', want, a: most - want, b: most }
}
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Counting {
  const n = at < 4 ? 1 : at < 14 ? 2 : at < 36 ? 3 : 4, asks: Asked[] = []
  // Not the same number twice after each other.
  for (let tries = 0; asks.length < n; tries++) { const next = one(level, at, c); if (tries > 20 || next.want !== asks.at(-1)?.want) asks.push(next) }
  const more = count(at, 2, 5), most = (of: (a: Asked) => number) => Math.max(...asks.map(of)), two = asks[0]!.how === 'both'
  return { of: two ? 'apples' : PICKED[(at - 1) % PICKED.length]!, asks, tree: two ? [most(a => a.a!) + Math.min(3, more), most(a => a.b!) + Math.min(3, more)] : [Math.min(28, most(a => a.want) + more), 0], easy: at < 7 }
}
