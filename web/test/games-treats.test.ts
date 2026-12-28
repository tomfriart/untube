/** Eight dishes take turns; the six besides soup and pizza can be made, ask more each time, and fit on every screen. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { make, partsFor, type Cooking } from '../src/games/cooking'
import { counter, DISHES, TAPS, twice, type Burger, type Cookies, type IceCream, type Pancakes, type Skewer, type Treat } from '../src/games/treats'
import { SCREENS } from './games-cooking.test'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), all = (turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn))), of = <T extends Cooking | Treat>(dish: string, turn = 0) => all(turn).filter(r => r.dish === dish) as T[]
const grows = (n: number[]) => { n.forEach((x, i) => { if (i) expect(x, `time ${i + 1}`).toBeGreaterThanOrEqual(n[i - 1]!) }); expect(n.at(-1)).toBeGreaterThan(n[0]!) }, sum = (w: { n: number }[]) => w.reduce((s, a) => s + a.n, 0), TURNS = [0, 1, 2, 3]

describe('eight dishes', () => {
  it('take turns, so that the same one comes back after eight levels', () => { all().forEach((r, i) => expect(r.dish, `level ${i + 1}`).toBe(DISHES[i % 8])); expect(new Set(DISHES).size).toBe(8) })
  it('in the first ten levels a tap will do, after that the hands do the work', () => { all().forEach((r, i) => expect(r.hands, `level ${i + 1}`).toBe(i + 1 > TAPS)); expect(TAPS).toBe(10) })
  it('the same number gives the same recipe', () => { for (const l of LEVELS) expect(make(l, chance(3))).toEqual(make(l, chance(3))) })
})
describe('what is asked can be made, and asks more later', () => {
  it('ice cream', () => {
    for (const t of TURNS) for (const r of of<IceCream>('icecream', t)) { for (const s of r.scoops) expect(r.tubs).toContain(s); expect(new Set(r.tubs).size).toBe(r.tubs.length); expect(r.tubs.length).toBeGreaterThan(new Set(r.scoops).size - 1); expect(r.jars).toContain(r.strew); expect(new Set(r.jars).size).toBe(r.jars.length); r.scoops.forEach((s, i) => { if (i) expect(s).not.toBe(r.scoops[i - 1]) }) }
    grows(of<IceCream>('icecream').map(r => r.scoops.length))
  })
  it('burger: always meat, low down', () => { for (const t of TURNS) for (const r of of<Burger>('burger', t)) { for (const l of r.layers) expect(r.shelf).toContain(l); expect(new Set(r.shelf).size).toBe(r.shelf.length); expect(r.layers.filter(l => l === 'patty')).toHaveLength(1); expect(r.layers.indexOf('patty')).toBeLessThan(2) } grows(of<Burger>('burger').map(r => r.layers.length)) })
  it('cookies: as many of each shape as there is room for, each with its icing', () => { for (const t of TURNS) for (const r of of<Cookies>('cookies', t)) { for (const b of r.want) { expect(r.cutters).toContain(b.shape); expect(r.icings).toContain(b.icing); expect(b.n).toBeGreaterThan(0) } expect(new Set(r.want.map(b => b.shape)).size).toBe(r.want.length); expect(new Set(r.want.map(b => b.icing)).size).toBe(r.want.length); expect(r.cutters.length).toBeGreaterThan(r.want.length) } grows(of<Cookies>('cookies').map(r => sum(r.want))) })
  it('pancakes', () => { for (const t of TURNS) for (const r of of<Pancakes>('pancakes', t)) { for (const a of r.want) expect(r.shelf).toContain(a.food); expect(r.shelf.length).toBeGreaterThan(r.want.length) } grows(of<Pancakes>('pancakes').map(r => r.stack)); grows(of<Pancakes>('pancakes').map(r => sum(r.want))) })
  it('skewer: what is shown says how it goes on', () => { for (const t of TURNS) for (const r of of<Skewer>('skewer', t)) { for (const f of r.want) expect(r.shelf).toContain(f); expect(r.shown).toBeLessThanOrEqual(r.want.length); expect(r.shelf.length).toBeGreaterThan(new Set(r.want).size) } grows(of<Skewer>('skewer').map(r => r.want.length)) })
  it('smoothie: only fruit goes in, and there is something else on the shelf', () => { for (const t of TURNS) for (const r of of<Cooking>('smoothie', t)) { for (const a of r.want) { expect(r.shelf).toContain(a.food); expect(['boot', 'sock', 'duck', 'ball']).not.toContain(a.food) } expect(r.shelf.some(f => ['boot', 'sock', 'duck', 'ball'].includes(f))).toBe(true); expect(partsFor(r, 1)).toBe(r.parts) } grows(of<Cooking>('smoothie').map(r => sum(r.want))) })
})
describe('the counter', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`has a place for all of it on a ${name}`, () => {
    for (const tall of [true, false]) {
      const c = counter({ w, h }, tall), parts = [c.card, c.work, c.side], [one, two] = twice(c.work)
      for (const a of parts) { expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(w); expect(a.y + a.h).toBeLessThanOrEqual(h); expect(Math.min(a.w, a.h), 'large enough').toBeGreaterThan(70) }
      parts.forEach((a, i) => parts.slice(0, i).forEach(b => expect(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, `${i} lies over another`).toBe(true)))
      expect(Math.min(one.w, one.h, two.w, two.h), 'the pan and the plate').toBeGreaterThan(120)
      if (c.guest) { const g = c.guest, r = g.size / 2; expect(g.x - r).toBeGreaterThanOrEqual(0); expect(g.y - r).toBeGreaterThanOrEqual(0); expect(g.x + r).toBeLessThanOrEqual(w); expect(g.size).toBeGreaterThan(36); for (const a of [c.work, c.side]) expect(g.x + r <= a.x || g.x - r >= a.x + a.w || g.y + r <= a.y || g.y - r >= a.y + a.h, 'somebody stands in the way').toBe(true) }
    }
  })
})
