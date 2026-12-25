import { count, type Chance } from './chance'

/** How somebody asks: as a number with so many dots, a number alone, a sum, or a sum with something missing (a and how many are b?). */
export interface Asked { want: number; how: 'dots' | 'number' | 'plus' | 'minus' | 'missing'; a?: number; b?: number }
export interface Counting { asks: Asked[]; /** On the tree, for each of them. */ apples: number; /** It is right as soon as there are enough. */ easy: boolean }
const between = (c: Chance, from: number, to: number) => from + c.int(to - from + 1)

function one(level: number, c: Chance): Asked {
  if (level < 13) { const most = 2 + Math.ceil(level * .6); return { how: 'dots', want: between(c, Math.ceil(most / 2), most) } }
  if (level < 23) { const most = Math.round(9 + (level - 12) * .9); return { how: level < 16 ? 'dots' : 'number', want: between(c, most - 4, most) } }
  if (level < 35) { const want = between(c, level - 16, level - 13), a = between(c, 1, want - 1); return { how: 'plus', want, a, b: want - a } }
  if (level < 47) { const a = between(c, level - 27, level - 24), b = between(c, 1, a - 2); return { how: 'minus', want: a - b, a, b } }
  const b = Math.round(12 + (level - 47) * 14 / 13), want = between(c, 2, Math.min(b - 2, 14))
  return { how: 'missing', want, a: b - want, b }
}
export function make(level: number, c: Chance): Counting {
  const n = level < 4 ? 1 : level < 14 ? 2 : level < 36 ? 3 : 4, asks: Asked[] = []
  // Not the same number twice after each other.
  for (let tries = 0; asks.length < n; tries++) { const next = one(level, c); if (tries > 20 || next.want !== asks.at(-1)?.want) asks.push(next) }
  return { asks, apples: Math.min(28, Math.max(...asks.map(a => a.want)) + count(level, 2, 5)), easy: level < 3 }
}
