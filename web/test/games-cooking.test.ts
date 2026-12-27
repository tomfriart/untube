/** The sixty recipes: they can be made, they ask more and more, and there is room for them on every screen. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { cutAt, groups, heaps, kitchen, LIES, make, partsFor, TOPS, VEG, NOT, spotOn, type Cooking } from '../src/games/cooking'

export const SCREENS = { pad: [1180, 716], 'pad-up': [820, 1076], phone: [390, 744], 'phone with bars': [390, 600], sideways: [844, 322], small: [360, 556], 'small, sideways': [640, 290] } as const
const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), all = (turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn)))
const total = (r: Cooking) => r.want.reduce((n, a) => n + a.n, 0), grows = (of: number[]) => { for (let i = 1; i < of.length; i++) expect(of[i], `number ${i + 1}`).toBeGreaterThanOrEqual(of[i - 1]!) }

describe('cooking', () => {
  it('soup and pizza take turns', () => { expect(all().map(r => r.dish).slice(0, 4)).toEqual(['soup', 'pizza', 'soup', 'pizza']) })
  it('the same number gives the same recipe', () => { for (const l of [1, 8, 45, 60]) expect(make(l, chance(3))).toEqual(make(l, chance(3))); expect(make(9, chance(1))).not.toEqual(make(9, chance(2))) })
  it('what is asked is there, and each thing is asked once for a pizza or a half', () => {
    for (const turn of [0, 1, 2]) for (const r of all(turn)) {
      for (const a of r.want) { expect(r.shelf).toContain(a.food); expect(a.n).toBeGreaterThan(0) }
      expect(new Set(r.want.map(a => `${a.half}${a.food}`)).size).toBe(r.want.length); expect(new Set(r.shelf).size).toBe(r.shelf.length)
    }
  })
  it('nobody has to cook a boot', () => {
    for (const r of all()) { if (r.dish === 'pizza') { expect(r.shelf.every(f => (TOPS as readonly string[]).includes(f))).toBe(true); continue } expect(r.want.every(a => (VEG as readonly string[]).includes(a.food))).toBe(true); expect(r.shelf.some(f => (NOT as readonly string[]).includes(f))).toBe(true) }
  })
  it('there is always something on the shelf that is not asked', () => { for (const r of all()) expect(r.shelf.length).toBeGreaterThan(new Set(r.want.map(a => a.food)).size) })
  it('soup: pictures, then numbers, then a recipe that turns over; each time from less to more', () => {
    const soups = all().filter(r => r.dish === 'soup'), parts = [soups.slice(0, 10), soups.slice(10, 20), soups.slice(20)]
    expect(parts.map(p => [...new Set(p.map(r => `${r.shows} ${r.hides > 0}`))])).toEqual([['pictures false'], ['numbers false'], ['pictures true']])
    for (const p of parts) { grows(p.map(total)); grows(p.map(r => r.shelf.length)) }
    expect(parts.map(p => [total(p[0]!), total(p.at(-1)!)])).toEqual([[2, 5], [4, 8], [3, 6]]); for (const r of parts[0]!) expect(Math.max(...r.want.map(a => a.n))).toBeLessThanOrEqual(3)
    expect([soups[0]!.shelf.length, soups.at(-1)!.shelf.length]).toEqual([4, 8]); expect(parts[2]![0]!.hides).toBeGreaterThan(parts[2]!.at(-1)!.hides)
  })
  it('pizza: with help, counting oneself, in halves, and both', () => {
    const pizzas = all().filter(r => r.dish === 'pizza'), parts = [pizzas.slice(0, 8), pizzas.slice(8, 16), pizzas.slice(16, 24), pizzas.slice(24)]
    expect(parts.map(p => [...new Set(p.map(r => `${r.alone} ${r.want.every(a => a.half === undefined)}`))])).toEqual([['false true'], ['true true'], ['false false'], ['true false']])
    for (const p of parts) grows(p.map(total)); expect(parts.map(p => [total(p[0]!), total(p.at(-1)!)])).toEqual([[6, 11], [8, 13], [6, 12], [9, 13]])
    for (const r of [...parts[2]!, ...parts[3]!]) { expect(r.want.some(a => a.half === 0) && r.want.some(a => a.half === 1)).toBe(true); const of = (h: number) => JSON.stringify(r.want.filter(a => a.half === h).map(a => [a.food, a.n]).sort()); expect(of(0)).not.toBe(of(1)) }
  })
})
describe('cutting', () => {
  it('everything is cut into at least three pieces, and into more of them later', () => {
    const soups = all().filter(r => r.dish === 'soup'), parts = soups.map(r => partsFor(r, 1)); grows(parts); expect([parts[0], parts.at(-1)]).toEqual([3, 5])
    for (const r of all()) for (let n = 1; n <= 12; n++) { const p = partsFor(r, n); expect(p).toBeGreaterThanOrEqual(3); expect(p).toBeLessThanOrEqual(5) }
  })
  it('for a pizza as many as are missing, over more than one when that is too many', () => { const r = make(2, chance(1)); expect([1, 3, 4, 5, 6, 7, 10, 11].map(n => partsFor(r, n))).toEqual([3, 3, 4, 5, 3, 4, 5, 4]) })
  it('who counts itself gets four of each, however many are asked', () => { const r = make(20, chance(1)); expect(r.alone).toBe(true); expect([1, 4, 6].map(n => partsFor(r, n))).toEqual([4, 4, 4]) })
  it('the first pizzas ask at least three of each, so that nothing is left over', () => { for (const turn of [0, 1, 2]) for (const r of all(turn).filter(r => r.dish === 'pizza' && !r.alone && r.want[0]!.half === undefined)) for (const a of r.want) { expect(a.n).toBeGreaterThanOrEqual(3); expect(partsFor(r, a.n)).toBe(a.n) } })
  it('the knife cuts at the nearest line that is not cut yet', () => {
    expect(cutAt(4, [], .2)).toBe(1); expect(cutAt(4, [], .55)).toBe(2); expect(cutAt(4, [2], .55)).toBe(3); expect(cutAt(4, [1, 2, 3], .5)).toBe(0); expect(cutAt(3, [], -2)).toBe(1); expect(cutAt(3, [], 9)).toBe(2)
  })
  it('what is not cut apart yet stays together', () => { expect(groups(4, [])).toEqual([[0, 4]]); expect(groups(4, [3, 1])).toEqual([[0, 1], [1, 3], [3, 4]]) })
  it('each thing lies so that all pieces have something of it', () => { for (const f of [...VEG, ...TOPS]) { const { from, to } = LIES[f]!; expect(from, f).toBeGreaterThanOrEqual(0); expect(to, f).toBeLessThanOrEqual(100); expect(to - from, f).toBeGreaterThan(55) } })
})
describe('the kitchen', () => {
  it('pictures on the card are as large as there is room for, up to a hundred', () => { const soup = all().find(r => r.shows === 'pictures')!; expect(kitchen({ w: 1180, h: 740 }, soup).row.size).toBeGreaterThan(90); expect(kitchen({ w: 1180, h: 740 }, all().find(r => r.shows !== 'pictures')!).row.size).toBeLessThanOrEqual(84) })
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`has a place for all of it on a ${name}`, () => {
    for (const r of all()) {
      const k = kitchen({ w, h }, r), parts = [k.card, k.work, k.board, k.shelf]
      for (const a of parts) { expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(w); expect(a.y + a.h).toBeLessThanOrEqual(h) }
      for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) { const a = parts[i]!, b = parts[j]!; expect(a.x >= b.x + b.w - 1 || b.x >= a.x + a.w - 1 || a.y >= b.y + b.h - 1 || b.y >= a.y + a.h - 1, `${i} over ${j}`).toBe(true) }
      expect(k.lies.size, 'on the shelf').toBeGreaterThanOrEqual(44); expect(k.whole, 'on the board').toBeGreaterThanOrEqual(88); expect(k.bits(5).size, 'a piece on the board').toBeGreaterThanOrEqual(44); expect(Math.min(k.work.w, k.work.h), 'the pan or pizza').toBeGreaterThan(150)
      expect(k.topping, 'a slice on the pizza').toBeGreaterThanOrEqual(40)
    }
  })
  it('the recipe is as large as it can be, in one row or below each other', () => {
    const wide = heaps([2, 3, 1], { w: 300, h: 60 }), high = heaps([2, 3, 1], { w: 120, h: 240 }); expect([wide.cols, high.cols]).toEqual([3, 1]); expect(wide.size).toBeGreaterThan(38); expect(high.size).toBeCloseTo(40, 0)
    for (const [w, h] of Object.values(SCREENS)) for (const r of all()) { const k = kitchen({ w, h }, r); expect(k.row.size, `${w} ${r.dish} ${r.shows}`).toBeGreaterThanOrEqual(22) }
  })
  it('nothing of the recipe falls off its card: a column is as wide as the widest in it', () => {
    const fits = (wide: number[], box: { w: number; h: number }, { cols, size }: ReturnType<typeof heaps>) => { const all = Array.from({ length: cols }, (_, c) => Math.max(...wide.filter((_, i) => i % cols === c))), rows = Math.ceil(wide.length / cols); return (all.reduce((a, b) => a + b, 0) + (cols - 1) * .4) * size <= box.w + .5 && rows * size + (rows - 1) * .1 * size <= box.h + .5 }
    for (const box of [{ w: 240, h: 200 }, { w: 300, h: 80 }, { w: 200, h: 320 }]) for (const wide of [[1, 1, 3], [1, 3, 1], [2, 1, 1, 3], [1, 1, 1, 3], [3, 1, 2]]) expect(fits(wide, box, heaps(wide, box)), `${wide} in ${box.w} by ${box.h}`).toBe(true)
  })
  it('both halves fit on the card, each with its half moon above or beside it', () => {
    for (const [w, h] of Object.values(SCREENS)) for (const turn of [0, 1, 2]) for (const r of all(turn).filter(r => r.want[0]!.half !== undefined)) {
      const k = kitchen({ w, h }, r), { size, cols } = k.row, moon = Math.max(18, Math.min(52, size * .8)), of = [0, 1].map(half => { const n = r.want.filter(a => a.half === half).length, rows = Math.ceil(n / cols); return { w: Math.min(n, cols) * 2.1 * size + (Math.min(n, cols) - 1) * .4 * size, h: rows * size + (rows - 1) * .1 * size } }), high = Math.max(...of.map(o => o.h)), wide = Math.max(...of.map(o => o.w)), room = { w: k.card.w - 20, h: k.card.h - 20 }
      expect(k.below ? of[0]!.h + of[1]!.h : high + 6 + moon, `${w} by ${h}, ${r.want.length}: the height`).toBeLessThanOrEqual(room.h); expect(k.below ? wide + 10 + moon : of[0]!.w + of[1]!.w, `${w} by ${h}, ${r.want.length}: the width`).toBeLessThanOrEqual(room.w)
    }
  })
  it('what lies on the pizza stays on it, on its own half', () => {
    for (const half of [undefined, 0, 1] as const) for (let n = 1; n <= 16; n++) for (let i = 0; i < n; i++) { const [x, y] = spotOn(i, half); expect(Math.hypot(x, y), `${half} ${i}`).toBeLessThan(.78); if (half === 0) expect(x).toBeLessThan(-.1); if (half === 1) expect(x).toBeGreaterThan(.1) }
    const all = Array.from({ length: 12 }, (_, i) => spotOn(i, undefined)); for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) expect(Math.hypot(all[i]![0] - all[j]![0], all[i]![1] - all[j]![1])).toBeGreaterThan(.24)
  })
})
