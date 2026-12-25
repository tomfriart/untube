/** The letters one writes, and whether what was written looks like them. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { keep, long, rather, spent, written } from '../src/games/ink'
import { glyph, itemsOf, known, MIDDLE, signsOf, type Hand } from '../src/games/letters'
import type { Road } from '../src/games/roads'

const SMALL = [...'abcdefghijklmnopqrstuvwxyz'], DIGITS = [...'0123456789'], ALL: [string, Hand][] = [...DIGITS.map((d): [string, Hand] => [d, 'print']), ...SMALL.map((l): [string, Hand] => [l.toUpperCase(), 'print']), ...SMALL.map((l): [string, Hand] => [l, 'print']), ...SMALL.map((l): [string, Hand] => [l, 'joined'])]
/** As a child writes it: a little crooked, a little too large or too small, a little beside it. */
const byHand = (strokes: Road[], seed: number, much = 1): Road[] => { const c = chance(seed), k = 1 + (c() - .5) * .14 * much, dx = (c() - .5) * .09 * much, dy = (c() - .5) * .09 * much, bend = c() * 6; return strokes.map(s => s.filter((_, i) => i % 3 === 0 || i === s.length - 1).map(([x, y], i) => [x * k + dx + Math.sin(i / 3 + bend) * .025 * much, y * k + dy + Math.cos(i / 4 + bend) * .025 * much])) }
const away = (strokes: Road[], k: number, dx: number, dy: number): Road[] => strokes.map(s => s.map(([x, y]) => [x * k + dx, y * k + dy]))

describe('letters', () => {
  it('there are all of them, in three hands, on their lines', () => {
    for (const [l, hand] of ALL) { const g = glyph(l, hand), all = g.strokes.flat(), low = Math.max(...all.map(p => p[1])), top = Math.min(...all.map(p => p[1])); expect(known(l, hand), l).toBe(true)
      expect(low, `${l} ${hand}`).toBeGreaterThan(.96); expect(low, `${l} ${hand}`).toBeLessThan('fgjpqy'.includes(l) ? 1.5 : 1.03); expect(top, `${l} ${hand}`).toBeGreaterThan(-.02); if ('acemnorsuvwxz'.includes(l)) expect(top, `${l} ${hand}`).toBeGreaterThan(MIDDLE[hand] - .08)
      expect(Math.max(...all.map(p => p[0])), `${l} ${hand}`).toBeLessThanOrEqual(g.wide + .02) }
  })
  it('E and F go down first, then from top to bottom, as at school; e begins with its bar', () => { const starts = (l: string) => glyph(l).strokes.map(s => [s[0]!, s.at(-1)!].flat().map(n => Math.round(n * 10) / 10)); expect(starts('E').map(s => s[1])).toEqual([0, 0, .5, 1]); expect(starts('E')[0]).toEqual([.1, 0, .1, 1]); expect(starts('F').length).toBe(3); expect(glyph('e').strokes.length).toBe(2); expect(glyph('k', 'joined').strokes.length).toBe(1) })
  it('a name is written as its people write it', () => {
    const say = (name: string, language: 'en' | 'nl' = 'en') => signsOf(name, language).map(s => s.sign + (s.mark ? '*' : '')).join('')
    expect([say('Finn'), say('finn'), say('FINN'), say('anne-sofie'), say('Jan Willem'), say('Zoë'), say('Weiß'), say('Kim 2')]).toEqual(['Finn', 'Finn', 'Finn', 'Anne-Sofie', 'Jan Willem', 'Zoe*', 'Weiss', 'Kim'])
    expect([say('李'), say('李', 'nl'), say(''), say('Maximiliaan-Alexander')]).toEqual(['Friend', 'Vriend', 'Friend', 'Maximiliaan'])
  })
  it('marks belong to their letter: two dots, a stroke, and no dot on an i that has one', () => {
    const [z, o, e] = signsOf('Zoë', 'en'); expect([z!.mark, o!.mark]).toEqual(['', '']); const items = itemsOf([z!, o!, e!], 'print'); expect(items.map(i => i.signs)).toEqual(['Z', 'o', 'ë']); expect(items[2]!.glyph.strokes.length).toBe(4)
    expect(itemsOf(signsOf('Loïs', 'en'), 'print')[2]!.glyph.strokes.length).toBe(3); expect(itemsOf(signsOf('René', 'en'), 'print')[3]!.glyph.strokes.length).toBe(3)
    expect(Math.min(...itemsOf(signsOf('ÉLISE', 'en'), 'capitals')[0]!.glyph.strokes.flat().map(p => p[1]))).toBeLessThan(-.1)
  })
  it('capitals, a capital with small letters, and joined-up after the capital', () => {
    const of = (hand: 'capitals' | 'print' | 'joined', name = 'Finn') => itemsOf(signsOf(name, 'en'), hand)
    expect(of('capitals').map(i => i.signs)).toEqual(['F', 'I', 'N', 'N']); expect(of('print').map(i => i.signs)).toEqual(['F', 'i', 'n', 'n']); expect(of('joined').map(i => [i.signs, i.from])).toEqual([['F', 0], ['inn', 1]]); expect(of('joined', 'Anne-Sofie').map(i => i.signs)).toEqual(['A', 'nne', '-', 'S', 'ofie'])
    for (const hand of ['capitals', 'print', 'joined'] as const) { const all = of(hand); for (const [i, item] of all.entries()) if (i) expect(item.x).toBeGreaterThanOrEqual(all[i - 1]!.x + all[i - 1]!.glyph.wide) }
  })
  it('two numbers do not look like one', () => { const x = itemsOf([...'51 52'].map(sign => ({ sign, mark: '' })), 'print').map(i => i.x), wide = (i: number) => glyph('51 52'.replace(' ', '')[i]!).wide; expect(x[2]! - x[1]! - wide(1)).toBeGreaterThan(3 * (x[1]! - x[0]! - wide(0))) })
  it('a joined-up word is one line that goes on', () => { const [word] = itemsOf(signsOf('milk', 'en').map(s => ({ ...s, sign: s.sign.toLowerCase() })), 'joined'); expect(word!.glyph.strokes.length).toBe(2); const way = word!.glyph.strokes[0]!; for (let i = 1; i < way.length; i++) expect(Math.hypot(way[i]![0] - way[i - 1]![0], way[i]![1] - way[i - 1]![1])).toBeLessThan(.16) })
})

describe('what was written', () => {
  it.each(ALL)('%s (%s) by the hand of a child is right, also elsewhere and smaller', (l, hand) => {
    const { strokes } = glyph(l, hand)
    for (let seed = 1; seed < 9; seed++) { expect(written(byHand(strokes, seed), strokes, false), `in its place ${seed}`).toBe(true); expect(written(away(byHand(strokes, seed), .75, .5, .2), strokes, true), `elsewhere ${seed}`).toBe(true) }
  })
  it.each(ALL.filter(([l, hand]) => glyph(l, hand).strokes.length > 1))('%s (%s) is not ready while a stroke is missing', (l, hand) => {
    const { strokes } = glyph(l, hand)
    for (let i = 1; i < strokes.length; i++) for (const free of [false, true]) expect(written(byHand(strokes.slice(0, i), i, .5), strokes, free), `${i} strokes`).toBe(false)
  })
  it('strokes may come in another order, from the other side, and in one go', () => { const { strokes } = glyph('E'); expect(written(byHand([...strokes].reverse().map(s => [...s].reverse()), 3), strokes, false)).toBe(true); expect(written([[[.9, 0], [.08, 0], [.08, .48], [.7, .48], [.08, .48], [.08, 1], [.6, 1]]], strokes, false)).toBe(true) })
  it('something else is not right, nor a scribble, a dot or nothing', () => {
    const right = (ink: string, want: string) => written(glyph(ink).strokes, glyph(want).strokes, true)
    for (const [a, b] of ['LO', 'OX', 'SA', 'TU', 'XE', 'MO', 'VH', 'CK'].map(x => [...x] as [string, string])) expect(right(a, b), `${a} for ${b}`).toBe(false)
    const mess: Road = Array.from({ length: 80 }, (_, i) => [i % 2, i / 80]); expect(written([mess], glyph('O').strokes, true)).toBe(false); expect(written([[[.3, .3]]], glyph('L').strokes, true)).toBe(false); expect(written([], glyph('L').strokes, true)).toBe(false)
  })
  it.each(DIGITS)('%s by the hand of a child is that digit, and never another one', d => {
    const all = DIGITS.map(x => glyph(x).strokes), want = glyph(d).strokes
    for (let seed = 1; seed < 6; seed++) { const ink = byHand(want, seed, 1.6); expect(written(ink, want, true) && !rather(ink, want, all), `${seed}`).toBe(true); for (const other of DIGITS) if (other !== d) { const to = glyph(other).strokes; expect(written(byHand(want, seed), to, true) && !rather(byHand(want, seed), to, all), `${d} for ${other}`).toBe(false) } }
  })
  it('it is time for more help after many strokes, or a very long one', () => { const { strokes } = glyph('L'); expect(spent([[[0, 0], [0, 1]]], strokes)).toBe(false); expect(spent([1, 2, 3, 4].map(x => [[x / 5, 0], [x / 5, .3]] as Road), strokes)).toBe(true); expect(spent([Array.from({ length: 30 }, (_, i) => [i % 2, 0] as [number, number])], strokes)).toBe(true) })
  it('ink that may not leave the letter stays on its road', () => {
    const { strokes } = glyph('L'); expect(keep([.12, .5], strokes, .1)).toEqual([.12, .5]); const [x, y] = keep([.5, .5], strokes, .08)!; expect(Math.min(...strokes.flat().map(p => Math.hypot(p[0] - x, p[1] - y)))).toBeCloseTo(.08, 1); expect(keep([2, .1], strokes, .08)).toBeNull()
  })
  it('knows how long a way is', () => { expect(long([[0, 0], [0, 1], [1, 1]])).toBeCloseTo(2) })
})
