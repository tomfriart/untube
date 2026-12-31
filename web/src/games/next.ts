import { count, type Chance } from './chance'
import type { About } from './game'
import type { Form } from './forms'

export type Tile = { colour: number; form: Form } | { n: number }
export interface Next { row: Tile[]; /** After so many it begins again. */ cycle: number; gaps: number[]; choices: Tile[] }
export const same = (a: Tile, b: Tile) => 'n' in a ? 'n' in b && a.n === b.n : !('n' in b) && a.colour === b.colour && a.form === b.form

/** Of each level: letters that stand for a tile, a pattern of colours over one of shapes, or numbers with a start and a step. */
const HOW: (string | [string, string] | [number, number])[] = ['ab', 'abb', 'aab', 'abc', 'aabb', 'abcb', 'abc', 'abac', 'aabc', 'abcc', 'abcd', 'abcad', 'aabbc', 'abcde', 'abcbd',
  [1, 1], [4, 1], [8, 1], [12, 1], [2, 2], [1, 2], [0, -1], [5, 5], [10, 10], [0, -2], [3, 3], [0, -3], [20, 5], [0, -5], [4, 4], [0, -4],
  ['ab', 'abc'], ['abc', 'ab'], ['aab', 'ab'], ['ab', 'abb'], ['abb', 'ab'], ['abc', 'ab'], ['ab', 'aab'], ['abc', 'ab'], ['abc', 'aabbcc'], ['aabbcc', 'abc'], ['ab', 'abc'], ['abbcca', 'ab'], ['abc', 'aabbab'], ['aabbcc', 'abcabc'], ['abcacb', 'aabbcc'], 'abcdef', ['abcabd', 'ab'], ['ab', 'abcacb'], ['aabccb', 'abc'], ['abcdab', 'aab'], ['abcdef', 'ab'], ['abccba', 'aab'], ['abcdef', 'aabbcc'], ['abcadb', 'abb'], ['aabcbc', 'abcacb'], ['abcdef', 'abc'], ['abcdea', 'aabbab'], ['abcdfe', 'abcabd'], ['abcdef', 'abcdbc']]
const nth = (l: string) => l.charCodeAt(0) - 97, SHAPES: Form[] = ['circle', 'star', 'heart', 'square', 'triangle', 'flower']

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Next {
  const how = HOW[level - 1]!, most = count(at, 6, 15), hues = c.mix([0, 1, 2, 4, 5, 6, 7]), forms = c.mix(SHAPES), away = 1 + Math.floor((at - 1) / 10), wanted = Math.min(6, 3 + Math.floor((at - 1) / 12))
  let row: Tile[], cycle = 2, others: Tile[], long = most
  if (typeof how[0] === 'number') {
    const [start, step] = how as [number, number], from = step < 0 ? 1 - step * long + c.int(3) : start
    row = Array.from({ length: long }, (_, i) => ({ n: from + i * step }))
    others = row.flatMap(t => 'n' in t ? [t.n + 1, t.n - 1, t.n + 2] : []).filter(n => n >= 0).map(n => ({ n }))
  } else {
    const [by, on] = typeof how === 'string' ? [how, how] : how as [string, string], colours = by.length, shapes = on.length
    cycle = [6, 5, 4, 3, 2].reduce((best, n) => n % colours || n % shapes ? best : n, 6)
    // One sees the whole pattern once, and how it begins again.
    long = Math.max(most, cycle + 1 + away)
    row = Array.from({ length: long }, (_, i) => ({ colour: hues[nth(by[i % colours]!)]!, form: forms[nth(on[i % shapes]!)]! }))
    others = [...row, ...row.flatMap(t => 'n' in t ? [] : hues.slice(0, 4).map(colour => ({ colour, form: t.form }))), ...row.flatMap(t => 'n' in t ? [] : forms.slice(0, 3).map(form => ({ colour: t.colour, form })))]
  }
  // At first only the end is missing.
  const places = row.map((_, i) => i).filter(i => i >= cycle), gaps = (at < 10 ? places.slice(-away) : c.some(places, away)).sort((a, b) => a - b), choices: Tile[] = []
  for (const t of [...gaps.map(i => row[i]!), ...(at < 6 ? others : c.mix(others))]) if (choices.length < wanted && !choices.some(x => same(x, t))) choices.push(t)
  return { row, cycle, gaps, choices: c.mix(choices) }
}
