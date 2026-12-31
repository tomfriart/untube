/** In which order the rounds of a game come, so that a child does not get the same thing ten times in a row. */
import { describe, expect, it } from 'vitest'
import { make as baby } from '../src/games/baby'
import { make as caring } from '../src/games/caring'
import { chance, type Chance } from '../src/games/chance'
import { make as counting } from '../src/games/counting'
import { make as dentist } from '../src/games/dentist'
import { make as first } from '../src/games/first'
import { make as drawing } from '../src/games/drawing'
import type { About } from '../src/games/game'
import { make as hairdresser } from '../src/games/hairdresser'
import { make as hiding } from '../src/games/hiding'
import { make as music } from '../src/games/music'
import { make as next } from '../src/games/next'
import { make as pairs } from '../src/games/pairs'
import { make as racing } from '../src/games/racing'
import { make as shapes } from '../src/games/shapes'
import { make as sums, total } from '../src/games/sums'
import { make as train } from '../src/games/train'
import { BIN_OF, make as trash } from '../src/games/trash'
import { make as washing } from '../src/games/washing'
import { byTurns, KINDS, levelOf, ORDER, roundOf } from '../src/games/turns'

const ALL = Array.from({ length: 60 }, (_, i) => i + 1), ids = Object.keys(ORDER) as (keyof typeof ORDER)[]
const kindAt = (id: keyof typeof ORDER, level: number) => KINDS[id]!.findIndex(([first, last]) => roundOf(id, level) >= first && roundOf(id, level) <= last)
describe('the order', () => {
  it('every round comes once', () => { expect(ids.length).toBeGreaterThan(15); for (const id of ids) expect([...ORDER[id]!].sort((a, b) => a - b), id).toEqual(ALL) })
  it('of each kind the easy ones come first, and none before its time', () => {
    for (const id of ids) KINDS[id]!.forEach(([first, last, from], k) => { const at = Array.from({ length: last - first + 1 }, (_, i) => levelOf(id, first + i)); expect(at, `${id} ${k}`).toEqual([...at].sort((a, b) => a - b)); expect(at[0], `${id} ${k}`).toBeGreaterThanOrEqual(from); expect(at[0], `${id} ${k}`).toBeLessThan(from + 6) })
  })
  it('in the first twelve levels something else every time, of three kinds at least', () => { for (const id of ids) { const kinds = ALL.slice(0, 12).map(l => kindAt(id, l)); kinds.forEach((k, i) => expect(k, `${id} ${i + 1}`).not.toBe(kinds[i - 1])); expect(new Set(kinds).size, id).toBeGreaterThan(id === 'name' || id === 'building' ? 1 : 2) } })
  it('and hardly ever twice the same later on', () => { for (const id of ids) expect(ALL.slice(1).filter(l => kindAt(id, l) === kindAt(id, l - 1)).length, id).toBeLessThan(5) })
  it('there and back; a game without an order keeps its own', () => { for (const id of ids) for (const l of ALL) expect(levelOf(id, roundOf(id, l))).toBe(l); expect([roundOf('puzzle', 7), levelOf('puzzle', 7)]).toEqual([7, 7]) })
  it('the baby: six different things in the first eight levels', () => { expect(new Set(ALL.slice(0, 8).map(l => kindAt('baby', l))).size).toBe(6) })
  it('kinds that do not add up to all levels are a mistake', () => { expect(() => byTurns([1, 30, 1], [32, 60, 2])).toThrow() })
})

describe('the games that began with one kind', () => {
  const T = [0, 1, 2, 3, 4], many = <R,>(make: (l: number, c: Chance, a: About) => R, level: number) => T.map(t => make(level, chance(level * 50 + t), { name: 'Finn', language: 'en', pictures: [] }))
  it('washing: other dirt in each of the first levels, sometimes two toys, and one that one can not see', () => {
    const dirt = (l: number) => many(washing, l).map(r => [...new Set(r.toys.flatMap(t => Object.keys(t.dirt)))].sort().join(' ')), toys = (l: number) => many(washing, l).map(r => r.toys.length)
    expect([1, 2, 3, 4, 5].map(l => new Set(dirt(l)))).toEqual(['mud', 'jam', 'chalk', 'chalk mud', 'jam mud'].map(d => new Set([d]))); for (const l of [6, 11, 16, 21]) expect(toys(l)).toEqual([2, 2, 2, 2, 2]); for (const l of [5, 7, 12]) expect(toys(l)).toEqual([1, 1, 1, 1, 1]); expect(many(washing, 5).every(r => r.toys[0]!.hidden)).toBe(true)
  })
  it('waste: a belt at every fourth level, and something that comes apart, with a bin for each part', () => {
    const is = (l: number) => many(trash, l).map(r => `${r.belt ? 'belt ' : ''}${r.wholes.length}`); for (let l = 1; l < 21; l++) expect(new Set(is(l)), `level ${l}`).toEqual(new Set([l % 4 === 0 ? 'belt 0' : l > 6 && l % 4 === 3 ? '1' : '0']))
    for (const l of [7, 11, 15, 19]) for (const r of many(trash, l)) for (const p of r.pieces) expect(r.bins).toContain(BIN_OF[p.what])
  })
  it('shapes: one colour, two sizes and turned holes by turns; and the rocket now and then looks for one shape', () => {
    const is = (l: number) => many(shapes, l).map(r => [new Set(r.holes.map(h => h.colour)).size === 1 && 'plain', new Set(r.holes.map(h => h.size)).size > 1 && 'sizes', r.holes.some(h => h.turn) && 'turned'].filter(Boolean).join(' '))
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(l => new Set(is(l)))).toEqual(['', 'plain', 'sizes', 'turned', '', 'plain', 'sizes', 'turned', '', 'plain'].map(k => new Set([k])))
    expect([1, 2, 3, 4, 5, 6, 9].map(l => many(shapes, l)[0]!.flight.only)).toEqual([false, false, true, false, false, true, true])
  })
  it('counting: something else to pick at every level; red and green are always apples', () => {
    const at = (l: number) => many((r, c, a) => counting(r, c, { ...a, at: l }), roundOf('counting', l)); expect([1, 2, 3, 4, 5, 6, 7, 8].map(l => at(l)[0]!.of)).toEqual(['apples', 'apples', 'berries', 'cookies', 'apples', 'carrots', 'apples', 'cookies'])
    for (const l of ALL) for (const r of at(l)) if (r.asks[0]!.how === 'both') expect(r.of, `level ${l}`).toBe('apples')
  })
  it('racing and the rocket: another land and another paint at every level', () => {
    const land = (l: number) => racing(l, chance(l), { at: l }).land, paint = (l: number) => shapes(l, chance(l), { at: l }).paint; for (const l of ALL.slice(1)) expect([land(l), paint(l)].filter((x, i) => x === [land(l - 1), paint(l - 1)][i]), `level ${l}`).toEqual([])
    expect([1, 2, 3, 4].map(land)).toEqual(['meadow', 'desert', 'snow', 'evening']); expect(new Set(ALL.map(paint)).size).toBe(4)
  })
  it('drawing: as the dots say at the third and the sixth level', () => { expect([1, 2, 3, 4, 5, 6, 7, 8].map(l => many(drawing, l)[0]!.how)).toEqual(['free', 'free', 'dots', 'free', 'free', 'dots', 'free', 'dots']); for (const l of [3, 6]) for (const r of many(drawing, l)) { expect(r.colours.length).toBe(3); expect(r.areas.every(a => r.colours.includes(a.colour!))).toBe(true) } })
})

describe('what makes a round hard follows the child, not the number of the round', () => {
  const T = [0, 1, 2, 3, 4, 5], about = (at: number) => ({ name: 'Finn', language: 'en' as const, pictures: [], at }), at = <R,>(make: (l: number, c: Chance, a: About) => R, round: number, level: number) => T.map(t => make(round, chance(round * 100 + t), about(level)))
  it('a late round is easy for who has just begun', () => {
    for (const [make, round] of [[baby, 55], [caring, 55], [dentist, 45], [hairdresser, 45]] as const) { expect(at<{ helps: boolean }>(make, round, 6).every(r => r.helps), `${round}`).toBe(true); expect(at<{ helps: boolean }>(make, round, 50).some(r => r.helps)).toBe(false) }
    for (const r of at(pairs, 11, 2)) expect([r.cards.length, r.swaps, r.peek > 0]).toEqual([6, false, true]); for (const r of at(pairs, 41, 12)) expect([r.cards.length <= 12, r.swaps]).toEqual([true, false])
    for (const r of at(hiding, 41, 4)) expect([r.night, r.friends.length, r.spots.length, r.upTo]).toEqual([true, 3, 4, 5]); for (const r of at(racing, 27, 4)) { expect([r.asks, r.need <= 14]).toEqual(['shape', true]); expect(r.rows.every(x => !x.puddles.length)).toBe(true) }
    for (const r of at(train, 28, 5)) expect([r.by, r.cargo.length <= 8]).toEqual(['size', true]); for (const r of at(first, 21, 4)) expect([r.what, r.asks.length]).toEqual(['sound', 2]); for (const r of at(music, 21, 4)) expect([r.voices, r.song.length, r.shows]).toEqual([5, 3, true])
  })
  it('without the level of a child a round is as hard as its number says', () => { for (const [make, round] of [[pairs, 45], [racing, 30], [baby, 45]] as const) expect(JSON.stringify((make as (l: number, c: Chance) => unknown)(round, chance(7)))).toBe(JSON.stringify((make as (l: number, c: Chance, a: About) => unknown)(round, chance(7), about(round)))) })
  it('counting: how many it is about grows with the child alone', () => {
    for (let level = 1; level < 61; level++) { const most = level < 13 ? 2 + Math.ceil(level * .6) : level < 23 ? Math.round(9 + (level - 12) * .9) : Math.min(26, 18 + Math.ceil((level - 22) * .22)); for (const r of at(counting, roundOf('counting', level), level)) for (const a of r.asks) { expect(Math.max(a.want, a.how === 'minus' ? a.a! : a.how === 'missing' ? a.b! : 0), `level ${level}, ${a.how}`).toBeLessThanOrEqual(most); expect(a.want, `level ${level}`).toBeGreaterThan(0); if (a.a !== undefined) { expect(a.a, `level ${level}`).toBeGreaterThan(0); expect(a.b, `level ${level}`).toBeGreaterThan(0) } } }
    expect(new Set([1, 2, 3].flatMap(l => at(counting, roundOf('counting', l), l).map(r => r.asks[0]!.how)))).toEqual(new Set(['dots', 'both', 'number']))
  })
  it('adding up: a box at a low level has as little in it as the rest there', () => {
    for (let level = 1; level < 30; level++) for (const r of at(sums, roundOf('sums', level), level)) for (const s of r.sums) { const all = total(s); expect(all, `level ${level}`).toBeLessThanOrEqual(level < 4 ? 3 : level < 8 ? 5 : level < 11 ? 6 : 10); expect(s.parts.every(p => p > 0)).toBe(true) }
    expect(at(sums, roundOf('sums', 4), 4).every(r => r.sums.some(s => s.box >= 0))).toBe(true)
  })
  it('what’s next: one sees the whole pattern, and how it begins again', () => { for (let level = 1; level < 61; level++) for (const r of at(next, roundOf('next', level), level)) { expect(r.row.length, `level ${level}`).toBeGreaterThan(r.cycle + 1); expect(r.gaps.length).toBeGreaterThan(0); expect(Math.min(...r.gaps)).toBeGreaterThanOrEqual(r.cycle); expect(r.choices.length).toBeGreaterThan(1) } })
})
