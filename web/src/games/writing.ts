/** Writing: its own name, letters, words and numbers. How much help there is, and how the letters lie on the screen. */
import { LEVELS, type Chance } from './chance'
import type { About } from './game'
import type { Area } from './lay'
import { isDigit, itemsOf, signsOf, type Hand, type Item, type Sign } from './letters'

/** Each a little less than the one before it: a road for the pen; writing by oneself, first without a way to leave the letter; the letter behind it, and fainter; dots; only where a stroke begins; only the lines, with the word above them; and that goes too. */
export const HELP = ['road', 'inside', 'over', 'faint', 'dots', 'starts', 'lines', 'memory'] as const
export type Help = typeof HELP[number]
/** What helps when it does not work out. */
export const LESS: Record<Help, Help> = { memory: 'starts', lines: 'starts', starts: 'dots', dots: 'over', faint: 'over', over: 'inside', inside: 'road', road: 'road' }
export interface Writing { signs: Sign[]; hand: 'capitals' | Hand; help: Help; /** Within one kind of help: 1 is all of it, 0 almost nothing. */ shows: number; /** How wide the letter is, 1 for the first. */ wide: number }

const plain = (text: string): Sign[] => [...text].map(sign => ({ sign, mark: '' }))
/** The k-th of so many levels, when each kind of help gets this many of them. */
function helped(k: number, plan: [Help, number][]) {
  let from = 0
  for (const [help, n] of plan) { if (k < from + n) return { help, shows: n > 1 ? 1 - (k - from) / (n - 1) : .5, wide: 1 - .3 * k / plan.reduce((all, [, n]) => all + n, 0) }; from += n }
  throw new RangeError(`${k}`)
}

const HANDS = ['capitals', 'print', 'joined'] as const, ROUND = LEVELS / HANDS.length
const NAME: [Help, number][] = [['road', 3], ['inside', 3], ['over', 3], ['faint', 3], ['dots', 3], ['starts', 2], ['lines', 2], ['memory', 1]]
export function makeName(level: number, _: Chance, { name, language }: About): Writing {
  return { signs: signsOf(name, language), hand: HANDS[Math.floor((level - 1) / ROUND)]!, ...helped((level - 1) % ROUND, NAME) }
}

/** From straight lines to round ones, then those that are easily mixed up, then the joined ones that go the same way. */
const LETTERS = [...'LITEFHVXAOCNUDPBMWZYKJRSGQ'].map(l => l + l.toLowerCase()), TWO = ['lt', 'mn', 'uv', 'bd', 'pq', 'ij', 'ao', 'ce', 'hk', 'fr', 'gy', 'sz', 'wx'], JOINED = ['e l', 'i t', 'u w', 'a d', 'c o', 'n m', 'r s', 'h k', 'b f', 'g j', 'p q', 'v x', 'y z']
const WORDS = { en: ['sun', 'cat', 'moon', 'fish', 'tree', 'star', 'house', 'flower'], nl: ['zon', 'kat', 'maan', 'vis', 'boom', 'ster', 'huis', 'bloem'] }
export function makeWriting(level: number, _: Chance, { language }: About): Writing {
  const parts: [string[], Hand, [Help, number][]][] = [[LETTERS, 'print', [['road', 9], ['inside', 9], ['over', 8]]], [TWO, 'print', [['over', 2], ['faint', 4], ['dots', 4], ['starts', 3]]], [JOINED, 'joined', [['road', 5], ['inside', 4], ['over', 4]]], [WORDS[language], 'joined', [['road', 1], ['inside', 1], ['over', 1], ['faint', 1], ['dots', 2], ['starts', 1], ['lines', 1]]]]
  let k = level - 1
  for (const [texts, hand, plan] of parts) { if (k < texts.length) return { signs: plain(texts[k]!), hand, ...helped(k, plan) }; k -= texts.length }
  throw new RangeError(`${level}`)
}

/** From 1 to 100: one in a level, and from the 21st on two. */
const NUMBERS: [Help, number][] = [['road', 10], ['inside', 6], ['over', 8], ['faint', 9], ['dots', 9], ['starts', 8], ['lines', 7], ['memory', 3]]
export const makeNumbers = (level: number): Writing => ({ signs: plain(level > 20 ? `${level * 2 - 21} ${level * 2 - 20}` : `${level}`), hand: 'print', ...helped(level - 1, NUMBERS) })

/** A sheet with some of the letters: `unit` pixels is the height of a capital, and (x, y) is where the first one begins, at the upper line. */
export interface Sheet { items: Item[]; unit: number; x: number; y: number; /** From here to there there are lines. */ wide: number }
/** Around a letter, for how wide it is itself. */
export const THICK = { capitals: .17, print: .16, joined: .13 }
/** One large enough to write in with a finger; joined ones have to stay together. */
const GOOD = { capitals: 150, print: 160, joined: 140 }
export function sheetsOf({ signs, hand }: Pick<Writing, 'signs' | 'hand'>, area: Area): Sheet[] {
  const edge = THICK[hand] * 1.5, all = itemsOf(signs, hand).flatMap(i => i.glyph.strokes.flat()), up = Math.min(0, ...all.map(p => p[1])), down = Math.max(1, ...all.map(p => p[1])), high = area.h / (down - up + edge)
  const letters = signs.filter(s => s.sign !== ' ').length, spaces = signs.length - letters, numbers = signs.some(isDigit)
  let best: Sheet[] = []
  // Every number has a sheet of its own.
  for (let n = numbers ? spaces + 1 : 1; n <= (numbers ? spaces + 1 : letters); n++) {
    // About as many letters on each.
    const parts: Item[][] = [], cuts = Array.from({ length: n + 1 }, (_, i) => Math.round(signs.length * i / n))
    for (let i = 0; i < n; i++) { const from = cuts[i]!; parts.push(itemsOf(signs.slice(from, cuts[i + 1]!), hand).map(x => ({ ...x, from: x.from + from, to: x.to + from }))) }
    const some = parts.filter(p => p.length), widths = some.map(p => { const last = p.at(-1)!, x = p.flatMap(i => i.glyph.strokes.flat().map(q => q[0] + i.x)); return { from: Math.min(...x), to: Math.max(...x, last.x + last.glyph.wide) } }), unit = Math.min(high, ...widths.map(w => area.w / (w.to - w.from + edge)))
    const sheets = some.map((items, i): Sheet => { const { from, to } = widths[i]!, wide = (to - from) * unit; return { items, unit, x: area.x + (area.w - wide) / 2 - from * unit, y: area.y + (area.h - (down - up) * unit) / 2 - up * unit, wide } })
    if (!best.length || unit > best[0]!.unit * 1.01) best = sheets
    if (unit >= Math.min(GOOD[hand], high * .98)) break
  }
  return best
}
