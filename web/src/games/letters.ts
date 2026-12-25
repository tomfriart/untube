/** Letters and digits as one learns to write them: every stroke in its order and in its direction. The line above is at 0, the one below at 1; tails go down to 1.4. */
import { DIGITS, drawn, type Road } from './roads'

export interface Glyph { /** With the same measure as the height. */ wide: number; strokes: Road[] }
export type Hand = 'print' | 'joined'
/** How high the small letters are: from here down to 1. */
export const MIDDLE: Record<Hand, number> = { print: .4, joined: .5 }

/** Drawn in a box of 100 by 100, then made as wide as they should be. */
const CAPITALS: Record<string, [number, string]> = {
  A: [84, 'l 50 0 4 100|l 50 0 96 100|l 20 66 80 66'], B: [70, 'l 8 0 8 100|l 8 0 52 0 + e 52 24 -34 24 0 180 + l 52 48 8 48|l 8 48 56 48 + e 56 74 -38 26 0 180 + l 56 100 8 100'], C: [82, 'e 56 50 52 50 -48 228'], D: [78, 'l 8 0 8 100|l 8 0 44 0 + e 44 50 -50 50 0 180 + l 44 100 8 100'],
  E: [66, 'l 8 0 8 100|l 8 0 94 0|l 8 48 82 48|l 8 100 94 100'], F: [64, 'l 8 0 8 100|l 8 0 94 0|l 8 48 82 48'], G: [84, 'e 54 50 50 50 -48 228 + l 93 54 56 54'], H: [76, 'l 8 0 8 100|l 92 0 92 100|l 8 50 92 50'], I: [16, 'l 50 0 50 100'], J: [56, 'l 90 0 90 66 + e 49 66 -41 34 90 250'],
  K: [72, 'l 8 0 8 100|l 90 0 8 58|l 34 40 94 100'], L: [62, 'l 10 0 10 100 94 100'], M: [96, 'l 8 0 8 100|l 8 0 50 68 92 0 92 100'], N: [78, 'l 8 0 8 100|l 8 0 92 100 92 0'], O: [90, 'e 50 50 47 50 0 360'], P: [68, 'l 8 0 8 100|l 8 0 54 0 + e 54 28 -38 28 0 180 + l 54 56 8 56'],
  Q: [90, 'e 50 50 47 50 0 360|l 62 68 98 100'], R: [70, 'l 8 0 8 100|l 8 0 54 0 + e 54 28 -38 28 0 180 + l 54 56 8 56|l 46 56 94 100'], S: [66, 'e 49 25 40 25 -60 180 + e 49 75 -43 25 0 242'], T: [74, 'l 50 0 50 100|l 4 0 96 0'], U: [76, 'l 8 0 8 58 + e 50 58 42 42 90 270 + l 92 58 92 0'],
  V: [80, 'l 4 0 50 100 96 0'], W: [108, 'l 3 0 26 100 50 26 74 100 97 0'], X: [76, 'l 6 0 94 100|l 94 0 6 100'], Y: [76, 'l 4 0 50 50|l 96 0 50 50 50 100'], Z: [74, 'l 6 0 94 0 6 100 94 100'],
}
/** In hundredths, with the small letters from 50 to 100. */
const BOWL = 'e 24 75 23 25 -62 242', BELLY = 'e 26 75 -23 25 -62 242', DOT = '26 6 30'
const SMALL: Record<string, [number, string]> = {
  a: [50, `${BOWL}|l 46 50 46 100`], b: [50, `l 4 0 4 100|${BELLY}`], c: [44, 'e 25 75 24 25 -52 232'], d: [50, `${BOWL}|l 46 0 46 100`], e: [48, 'l 2 75 48 75|e 25 75 23 25 -90 228'],
  f: [40, 'e 28 14 11 13 -60 90 + l 17 14 17 100|l 1 50 36 50'], g: [50, `${BOWL}|l 46 50 46 118 + e 26 118 -20 22 90 235`], h: [48, 'l 4 0 4 100|e 24 70 -20 20 -80 90 + l 44 70 44 100'], i: [12, `l 6 50 6 100|l 6 ${DOT}`], j: [24, 'l 19 50 19 124 + e 6 124 -13 15 90 190|l 19 26 19 30'],
  k: [44, 'l 4 0 4 100|l 40 50 4 80|l 15 71 42 100'], l: [12, 'l 6 0 6 100'], m: [76, 'l 4 50 4 100|e 21 68 -17 18 -80 90 + l 38 68 38 100|e 55 68 -17 18 -80 90 + l 72 68 72 100'], n: [48, 'l 4 50 4 100|e 24 70 -20 20 -80 90 + l 44 70 44 100'], o: [50, 'e 25 75 24 25 0 360'],
  p: [50, `l 4 50 4 140|${BELLY}`], q: [50, `${BOWL}|l 46 50 46 140`], r: [34, 'l 4 50 4 100|e 24 72 -20 21 -75 20'], s: [40, 'e 21 62 17 12 -60 180 + e 21 87 -19 13 0 238'], t: [38, 'l 17 12 17 86 + e 29 86 12 14 90 215|l 1 50 35 50'], u: [48, 'l 4 50 4 78 + e 24 78 20 22 90 262|l 44 50 44 100'],
  v: [44, 'l 2 50 22 100 42 50'], w: [68, 'l 2 50 18 100 34 56 50 100 66 50'], x: [44, 'l 3 50 41 100|l 41 50 3 100'], y: [46, 'l 3 50 23 99|l 43 50 12 140'], z: [44, 'l 3 50 41 50 3 100 41 100'], '-': [40, 'l 6 74 34 74'],
}
/** The loops of letters that go up, and of those that go down. */
const UP = 's 0 84 16 66 32 34 37 10 30 0 20 12 13 50', AWAY = '98 50 99 64 82', ROUND = 's 40 57 28 50 10 58 3 80 11 98 25 96 41 52!'
const JOINED: Record<string, [number, string]> = {
  a: [64, `${ROUND} 36 84 40 ${AWAY}`], b: [58, `${UP} 10 84 16 98 30 98 40 78 38 52! 46 62 58 58`], c: [46, 's 38 60 28 50 12 57 4 78 12 97 28 99 46 82'], d: [66, 's 40 57 28 50 10 58 3 80 11 98 25 96 42 50 54 0! 40 80 42 98 52 99 66 82'], e: [46, 's 0 84 18 78 31 64 28 51 16 52 7 70 8 90 19 100 32 97 46 82'],
  f: [48, 's 4 84 20 66 36 34 41 10 34 0 24 12 16 60 9 120 10 144 18 140 22 116 19 97! 34 95 48 82'], g: [62, `${ROUND} 36 100 28 134 14 145 7 134 20 114 42 98 62 82`], h: [64, `${UP} 6 100! 14 72 28 52 38 55 38 72 35 92 43 100 54 96 64 82`], i: [46, 's 0 84 12 70 23 50! 16 82 19 98 30 99 46 82|l 27 26 27 30'], j: [50, 's 8 84 20 70 31 50! 26 100 18 134 7 145 3 133 14 114 32 98 50 82|l 35 26 35 30'],
  k: [62, `${UP} 6 100! 12 76 26 54 38 52 40 64 28 76 13 79! 26 84 34 97 46 99 62 82`], l: [46, `${UP} 11 82 17 99 30 98 46 82`], m: [86, 's 0 84 8 62 16 51 20 58 12 100! 20 72 32 52 41 55 32 100! 40 72 52 52 61 55 60 72 57 92 65 100 76 96 86 82'], n: [66, 's 0 84 8 62 16 51 20 58 12 100! 20 72 32 52 41 55 40 72 37 92 45 100 56 96 66 82'], o: [56, 's 34 52 22 50 7 60 3 82 12 99 27 96 38 78 37 58 30 52 40 60 56 56'],
  p: [66, 's 0 84 12 68 23 50! 8 142! 18 84 32 54 42 54 42 72 38 92 46 100 56 96 66 82'], q: [62, `${ROUND} 30 142! 38 108 48 96 62 82`], r: [58, 's 0 84 12 70 20 45! 27 54 38 54! 32 82 34 98 44 99 58 82'], s: [54, 's 0 84 14 70 26 49! 32 68 34 86 24 99 9 94! 26 100 40 95 54 82'], t: [46, 's 0 84 16 50 28 10! 16 72 17 96 28 99 46 82|l 8 42 40 42'],
  u: [72, 's 0 84 12 70 21 50! 14 82 18 98 30 96 48 50! 42 82 45 98 55 99 72 82'], v: [58, 's 0 84 6 60 14 51 20 62 19 84 25 99 36 92 43 70 42 52! 48 60 58 56'], w: [78, 's 0 84 6 60 14 51 20 62 17 84 23 99 34 92 42 52! 38 84 44 99 56 92 63 70 62 52! 68 60 78 56'], x: [52, 's 0 62 9 51 18 56 25 76 32 96 41 99 52 84|l 44 51 6 99'],
  y: [68, 's 0 84 10 70 19 50! 13 82 18 98 30 96 46 50! 40 100 32 134 18 145 11 134 24 114 46 98 68 82'], z: [56, 's 2 60 12 50 22 56 38 51! 4 99! 14 92 28 98 42 99 56 82'],
}
const sized = ([wide, how]: [number, string], x: number, y = (n: number) => n): Glyph => ({ wide: wide / 100, strokes: drawn(how).map(r => r.map(([a, b]) => [a * x, y(b)])) })
/** Small letters of print are a little higher than half. */
const higher = (y: number) => y >= .5 && y <= 1 ? 1 - (1 - y) * 1.2 : y < .5 ? y * .8 : y
/** A digit is as high as a capital and a little narrower than it is drawn. */
const digit = (roads: Road[]): Glyph => { const x = roads.flat().map(p => p[0]), low = Math.min(...x), k = .74, edge = .04; return { wide: (Math.max(...x) - low) * k + 2 * edge, strokes: roads.map(r => r.map(([a, b]) => [(a - low) * k + edge, b])) } }
const PRINT: Record<string, Glyph> = {
  ...Object.fromEntries(Object.entries(DIGITS).map(([d, roads]) => [d, digit(roads)])),
  ...Object.fromEntries(Object.entries(CAPITALS).map(([l, how]) => [l, sized(how, how[0] / 100)])),
  ...Object.fromEntries(Object.entries(SMALL).map(([l, how]) => [l, { ...sized(how, 1.15, higher), wide: how[0] * 1.15 / 100 }])),
}
const SCRIPT = Object.fromEntries(Object.entries(JOINED).map(([l, how]) => [l, sized(how, 1)]))
/** One as large as its sheet, for the roads of the bee. */
export const capital = (letter: string) => drawn(CAPITALS[letter]![1])
const NOTHING: Glyph = { wide: .3, strokes: [] }
export const glyph = (letter: string, hand: Hand = 'print'): Glyph => (hand === 'print' ? PRINT : SCRIPT)[letter] ?? NOTHING
export const known = (letter: string, hand: Hand = 'print') => letter in (hand === 'print' ? PRINT : SCRIPT)

/** A whole word in one go; dots and bars come at the end. */
function joined(word: Sign[]): Glyph {
  const way: Road = [], later: Road[] = []
  let x = 0
  for (const letter of word) {
    const { strokes: [first, ...rest] } = marked(letter, 'joined'), end = way.at(-1), enters = first![0]![0] < .1 || !end, dx = !end ? 0 : enters ? end[0] - first![0]![0] : end[0] - .05
    way.push(...first!.slice(end && enters ? 1 : 0).map(([a, b]): [number, number] => [a + dx, b])); later.push(...rest.map(r => r.map(([a, b]): [number, number] => [a + dx, b])))
    x = Math.max(...way.map(p => p[0]))
  }
  return { wide: x, strokes: [way, ...later] }
}

/** One letter of a name, and what stands on it. */
export interface Sign { sign: string; mark: string }
export const isDigit = ({ sign }: Sign) => /\d/.test(sign)
const OTHER: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', þ: 'th', ı: 'i' }, FRIEND = { en: 'Friend', nl: 'Vriend' }, MOST = 12
/** Marks around the middle of a letter, from their own middle. */
const MARKS: Record<string, string> = { '\u0308': 'l -15 0 -15 5|l 15 0 15 5', '\u0301': 'l 10 -8 -6 8', '\u0300': 'l -10 -8 6 8', '\u0302': 'l -13 8 0 -8 13 8', '\u030c': 'l -13 -8 0 8 13 -8', '\u0303': 's -16 4 -8 -6 6 5 16 -5', '\u030a': 's 0 -9 -9 0 0 9 9 0 0 -9', '\u0304': 'l -13 0 13 0', '\u0327': 's 3 0 9 10 0 18 -8 16' }
/** A name as one writes it: with a capital for each part, and small letters after it. In a script that is not here it is a friend's. */
export function signsOf(name: string, language: 'en' | 'nl'): Sign[] {
  const found: Sign[] = []
  for (const l of name.trim().normalize('NFC').split('').map(l => OTHER[l] ?? (OTHER[l.toLowerCase()] ? OTHER[l.toLowerCase()]!.toUpperCase() : l)).join('').normalize('NFD')) {
    if (/[a-z-]/i.test(l)) found.push({ sign: l, mark: '' })
    else if (l in MARKS && found.length) found.at(-1)!.mark = l
    else if (l === ' ' && found.length && found.at(-1)!.sign !== ' ') found.push({ sign: ' ', mark: '' })
  }
  const all = found.slice(0, MOST); while (all.length && /[ -]/.test(all.at(-1)!.sign)) all.pop()
  if (!all.length) return signsOf(FRIEND[language], language)
  const text = all.map(s => s.sign).join(''), plain = text === text.toLowerCase() || text === text.toUpperCase()
  return plain ? all.map((s, i) => ({ ...s, sign: !i || /[ -]/.test(all[i - 1]!.sign) ? s.sign.toUpperCase() : s.sign.toLowerCase() })) : all
}
/** The letter with its mark. */
function marked({ sign, mark }: Sign, hand: Hand): Glyph {
  const g = glyph(sign, hand)
  if (!mark) return g
  const strokes = 'ij'.includes(sign) && mark !== '\u0327' ? g.strokes.slice(0, 1) : g.strokes, on = strokes.flat(), x = (Math.min(...on.map(p => p[0])) + Math.max(...on.map(p => p[0]))) / 2, y = mark === '\u0327' ? 1.03 : Math.min(...on.map(p => p[1])) - .2
  return { ...g, strokes: [...strokes, ...drawn(MARKS[mark]!).map(r => r.map(([a, b]): [number, number] => [a + x, b + y]))] }
}

/** What is written in one go: a letter, or several that are joined. */
export interface Item { /** Its first letter, counted from the start, and the one after its last. */ from: number; to: number; signs: string; glyph: Glyph; x: number }
/** Between two letters, for a space, and for one between two numbers, which would look like one otherwise. */
const APART = .26, SPACE = .5, NUMBERS = .95
export function itemsOf(all: Sign[], hand: 'capitals' | Hand): Item[] {
  const items: Item[] = []
  let x = 0
  const add = (from: number, to: number, signs: string, g: Glyph) => { items.push({ from, to, signs, glyph: g, x }); x += g.wide + APART }
  for (let i = 0; i < all.length; i++) {
    const s = all[i]!
    if (s.sign === ' ') { x += (i && isDigit(all[i - 1]!) ? NUMBERS : SPACE) - APART; continue }
    if (hand === 'capitals') { const big = { ...s, sign: s.sign.toUpperCase() }; add(i, i + 1, big.sign + s.mark, marked(big, 'print')) }
    else if (hand === 'print' || !known(s.sign, 'joined')) add(i, i + 1, s.sign + s.mark, marked(s, 'print'))
    else { let to = i; while (to + 1 < all.length && known(all[to + 1]!.sign, 'joined')) to++; const run = all.slice(i, to + 1); add(i, to + 1, run.map(r => r.sign + r.mark).join(''), joined(run)); i = to }
  }
  return items.map(i => ({ ...i, signs: i.signs.normalize('NFC') }))
}
