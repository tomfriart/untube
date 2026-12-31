/** Sixty times washing: each kind of dirt has its own thing to wash with, it asks more and more, and a scrub takes away what lies under it and nothing else. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { ENDS, enough, FROM, make, points, scrub, seen, STEP, TAKES, timesOf, TOYS, WIDE, WITH, type Dirt, type Points, type Tool, type Washing } from '../src/games/washing'
import { WORDS } from '../src/games/words'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), all = (turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn)))
const grows = (of: number[]) => { for (let i = 1; i < of.length; i++) expect(of[i], `level ${i + 1}`).toBeGreaterThanOrEqual(of[i - 1]!) }
/** How long a calm finger is busy with it: 100 units a second, to and fro over one place until that is clean, on a toy as round as a ball. */
function seconds(r: Washing): number {
  const toy = (x: number, y: number) => Math.hypot(x - 50, y - 52) < 40, ball = points('all', toy); let far = 0
  const wash = (all: Points, tool: Tool) => {
    let left = all, at = { x: 50, y: 50 }, side = 1
    for (let n = 0; n < 4000 && !enough(left, all.length);) {
      const next = left.reduce((a, b) => Math.hypot(a.x - at.x, a.y - at.y) <= Math.hypot(b.x - at.x, b.y - at.y) ? a : b)
      while (n++ < 4000 && left.some(p => p.x === next.x && p.y === next.y) && !enough(left, all.length)) { const to = { x: next.x + side * 25, y: next.y + (n % 3 - 1) * 6 }; side = -side; far += Math.hypot(to.x - at.x, to.y - at.y); left = scrub(left, at, to, r.reach * (WIDE[tool] ?? 1), timesOf(r, tool)).left; at = to }
    }
  }
  for (const t of r.toys) { for (const [d, spots] of Object.entries(t.dirt)) wash(points(spots, toy), WITH[d as Dirt]); wash(ball, 'shower'); if (r.tools.includes('towel')) wash(ball.filter((_, i) => i * 29 % 9 === 0), 'towel') }
  return far / 100
}
const kinds = (r: Washing) => [...new Set(r.toys.flatMap(t => Object.keys(t.dirt)))] as Dirt[]

describe('what there is to wash', () => {
  it('the same number gives the same toys, another one others', () => { for (const l of [1, 17, 60]) expect(make(l, chance(5))).toEqual(make(l, chance(5))); expect(make(30, chance(1))).not.toEqual(make(30, chance(2))) })
  it('one kind of dirt at first, then two, then all; now and then two toys, and in the end three', () => {
    for (const turn of [0, 1, 2]) for (const [i, r] of all(turn).entries()) {
      const l = i + 1; expect(r.toys.length, `level ${l}`).toBe(l >= FROM.three ? 3 : l >= FROM.two || [6, 11, 16, 21].includes(l) ? 2 : 1)
      const n = l >= FROM.all ? 3 : l >= FROM.mixed ? 2 : 1; if (r.toys.length === 1) expect(kinds(r).length, `level ${l}`).toBe(n); else expect(kinds(r).length, `level ${l}`).toBeLessThanOrEqual(n)
    }
    expect([FROM.towel, FROM.mixed, FROM.all, FROM.two, FROM.three]).toEqual([4, 4, 8, 26, 46])
  })
  it('for each kind of dirt its thing lies there, then the shower, and from the fourth level a towel', () => {
    for (const turn of [0, 1, 2]) for (const [i, r] of all(turn).entries()) {
      for (const d of kinds(r)) expect(r.tools).toContain(WITH[d])
      expect(new Set(r.tools).size).toBe(r.tools.length); expect(r.tools.indexOf('shower')).toBe(r.tools.filter(t => ['mud', 'jam', 'chalk'].includes(TAKES[t])).length)
      expect(r.tools.includes('towel'), `level ${i + 1}`).toBe(i + 1 >= FROM.towel)
    }
  })
  it('every toy has something on it, and that lies where the toy is', () => {
    for (const turn of [0, 1, 2]) for (const r of all(turn)) for (const t of r.toys) {
      expect(Object.keys(t.dirt).length).toBeGreaterThan(0)
      for (const spots of Object.values(t.dirt)) for (const s of spots) { expect(Math.min(s.x, s.y)).toBeGreaterThan(20); expect(Math.max(s.x, s.y)).toBeLessThan(86) }
    }
  })
  it('only what goes in a bath, no toy twice, and each has a name in both languages and a place where it ends', () => {
    for (const t of TOYS) { expect(ENDS[t], t).toBeGreaterThan(70); for (const l of ['en', 'nl'] as const) expect(WORDS[l].thing[t], `${l} ${t}`).toMatch(/\S/) }
    for (const r of all()) { expect(new Set(r.toys.map(t => t.name)).size).toBe(r.toys.length); for (const t of r.toys) expect(TOYS).toContain(t.name) }
  })
  it('every fifth level one can not see what it is: mud all over it', () => {
    expect(all().flatMap((r, i) => r.toys.every(t => t.hidden) ? [i + 1] : [])).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60])
    for (const r of all()) for (const t of r.toys) if (t.hidden) expect(t.dirt.mud).toEqual([{ x: 50, y: 50, r: 54 }]); else expect(t.dirt.mud?.length ?? 9).toBeGreaterThan(2)
  })
})
describe('it asks more and more', () => {
  it('one goes over the same place several times from the first level on, also with water; less for each when there are more toys', () => {
    const one = all().filter(r => r.toys.length === 1); grows(one.map(r => r.times.soap)); expect(one[0]!.times).toEqual({ soap: 5, water: 4 }); expect(one.at(-1)!.times.soap).toBeGreaterThan(5)
    for (const r of all()) { expect(r.times.soap).toBeGreaterThan(2); expect(r.times.water).toBeGreaterThan(2); expect([timesOf(r, 'brush'), timesOf(r, 'cloth'), timesOf(r, 'shower'), timesOf(r, 'towel')]).toEqual([r.times.soap, r.times.soap, r.times.water, r.times.water]) }
  })
  it('it takes a while, and longer in later levels', () => {
    const took = (from: number, to: number) => { const some = all().slice(from - 1, to).map(seconds); return some.reduce((a, b) => a + b, 0) / some.length }
    const parts = [took(1, 5), took(7, 14), took(15, 25), took(26, 45), took(46, 60)]; grows(parts); expect(parts[0]).toBeGreaterThan(20); expect(parts[4]).toBeGreaterThan(90); for (const r of all()) { expect(seconds(r)).toBeGreaterThan(16); expect(seconds(r), 'nor for ever').toBeLessThan(190) }
  })
  it('a tool reaches less far', () => { const reach = all().map(r => r.reach); grows(reach.map(n => -n)); expect([reach[0], reach[59]]).toEqual([21, 12]) })
  it('until the twelfth level the next thing says at once that it wants to be taken, and until the thirty-first it shows what it is for', () => {
    expect(all().map(r => r.helps).lastIndexOf(true)).toBe(FROM.choose - 2); expect(all().map(r => r.shows).lastIndexOf(true)).toBe(FROM.heart - 2)
    grows(all().map(r => r.helps ? 0 : 1)); grows(all().map(r => r.shows ? 0 : 1))
  })
})

describe('a scrub', () => {
  const line = (): Points => [10, 30, 50, 70, 90].map(x => ({ x, y: 50 })), xs = (p: { x: number }[]) => p.map(q => q.x)
  it('takes what it goes over, and leaves the rest', () => {
    const s = scrub(line(), { x: 0, y: 50 }, { x: 50, y: 50 }, 10); expect([xs(s.gone), xs(s.left), s.busy]).toEqual([[10, 30, 50], [70, 90], true])
    const far = scrub(line(), { x: 0, y: 80 }, { x: 100, y: 80 }, 10); expect([far.gone, xs(far.left), far.busy]).toEqual([[], [10, 30, 50, 70, 90], false])
  })
  it('also when it only stands on it', () => { expect(xs(scrub(line(), { x: 30, y: 52 }, { x: 30, y: 52 }, 8).gone)).toEqual([30]) })
  it('more often over the same place when it is stubborn; it gets thinner on the way', () => {
    let left: Points = [{ x: 50, y: 50 }]; const thin: number[] = []
    for (let i = 1; i <= 3; i++) {
      const s = scrub(left, i % 2 ? { x: 20, y: 50 } : { x: 80, y: 50 }, i % 2 ? { x: 80, y: 50 } : { x: 20, y: 50 }, 10, 4); expect(s.busy).toBe(true); thin.push(...s.thinner.map(t => t.to)); left = s.left
      expect(left.length, `after ${i}`).toBe(i < 3 ? 1 : 0)
    }
    expect(thin.length).toBeGreaterThan(1); grows(thin.map(n => -n)); expect(Math.min(...thin)).toBeGreaterThan(.15); expect(seen(0, 10, 4)).toBe(1)
  })
  it('in small steps it takes as much as in one go', () => {
    const go = (step: number) => { let left: Points = [{ x: 50, y: 50 }], at = 0; while (left.length && at < 400) { const p = (n: number) => ({ x: 30 + (Math.floor(n / 40) % 2 ? 40 - n % 40 : n % 40), y: 50 }); left = scrub(left, p(at), p(at + step), 10, 3).left; at += step } return at }
    expect(Math.abs(go(40) - go(1))).toBeLessThanOrEqual(40); expect(go(1)).toBeGreaterThan(40)
  })
  it('the last bit goes by itself', () => { const some = (n: number): Points => Array.from({ length: n }, () => ({ x: 0, y: 0 })); expect([enough(some(10), 100), enough(some(11), 100), enough([], 100)]).toEqual([true, false, true]) })
  it('there is only something to wash where the toy is', () => {
    const left = (x: number) => x < 50, on = points([{ x: 50, y: 50, r: 20 }], left), whole = points('all', () => true)
    expect(whole.length).toBe((100 / STEP) ** 2); expect(on.length).toBeGreaterThan(5); expect(on.every(p => p.x < 50 && Math.hypot(p.x - 50, p.y - 50) <= 20)).toBe(true)
  })
})
