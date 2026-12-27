/** The sixty roads, and the car on them. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { begin, go, honk, LEAD, lies, make, road, type Racing, type Trip } from '../src/games/racing'

const SCREENS = { pad: [1180, 716], 'pad-up': [820, 1076], phone: [390, 744], 'phone with bars': [390, 600], sideways: [844, 322], small: [360, 556], 'small, sideways': [640, 290] } as const
const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), all = (turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn)))
const grows = (of: number[]) => { for (let i = 1; i < of.length; i++) expect(of[i], `level ${i + 1}`).toBeGreaterThanOrEqual(of[i - 1]!) }
/** Drives it until the finish, or for so many seconds. `steer` says the lane. */
function drive(r: Racing, steer: (t: Trip) => number, seconds = 180, horn = true, dt = 1 / 60) {
  let t = begin(); const seen: string[] = []; let time = 0
  for (; time < seconds; time += dt) { const [now, what] = go(horn ? honk(t, r) : t, dt, steer(t), r); t = now; if (what) seen.push(what); if (what === 'finish') break }
  return { t, seen, time }
}
const well = (r: Racing) => (t: Trip) => { const row = r.rows[t.next % r.rows.length]!; return row.gates ? row.right! : row.star ?? 1 }

describe('the road', () => {
  it('stars, puddles, and gates by colour, shape, number and sum', () => {
    const kinds = all().map(r => `${r.rows.some(w => w.puddles.length)} ${r.asks}`), at = (l: number) => kinds[l - 1]
    expect([at(1), at(6), at(7), at(14), at(15), at(26), at(27), at(38), at(39), at(50), at(51), at(60)]).toEqual(['false null', 'false null', 'true null', 'true null', 'true colour', 'true colour', 'true shape', 'true shape', 'true number', 'true number', 'true sum', 'true sum'])
  })
  it('faster, with more to catch', () => { const r = all(); grows(r.map(x => x.need)); grows(r.map(x => -x.gap)); grows(r.map(x => -x.ahead)); expect([r[0]!.need, r[59]!.need]).toEqual([12, 40]); expect(r[59]!.ahead).toBeGreaterThan(1.6) })
  it('ducks walk over the road now and then, from the first level, never where a gate or a star is; and bumps come where nothing else lies', () => {
    for (const r of all()) { const ducks = r.rows.filter(w => w.ducks); expect(ducks.length).toBe(4); for (const w of ducks) expect([w.star, w.gates, w.puddles, w.bump]).toEqual([null, null, [], null]) }
    const bumps = all().map(r => r.rows.filter(w => w.bump !== null)); expect(bumps.slice(0, 3).flat().length).toBe(0); for (const [i, b] of bumps.entries()) { if (i > 2) expect(b.length, `level ${i + 1}`).toBeGreaterThan(3); for (const w of b) { expect(w.bump).not.toBe(w.star); expect(w.puddles).not.toContain(w.bump); expect(w.gates).toBeNull() } }
  })
  it('each row has one star, or three gates of which one is right', () => {
    for (const turn of [0, 1]) for (const r of all(turn)) for (const [i, w] of r.rows.entries()) {
      if (w.gates) { expect(w.star).toBeNull(); expect(w.puddles).toEqual([]); expect(new Set(w.gates).size, `row ${i}`).toBe(3); expect([0, 1, 2].filter(l => w.gates![l] === w.asks)).toEqual([w.right]) }
      else if (!w.ducks) { expect([0, 1, 2]).toContain(w.star); expect(w.puddles).not.toContain(w.star) }
    }
  })
  it('a sum is right, and stays below eleven', () => { for (const r of all().slice(50)) for (const w of r.rows) if (w.gates) { const [a, b] = w.says!.split(' + ').map(Number); expect(a! + b!).toBe(w.asks); expect(w.asks).toBeLessThan(11) } })
  it('no lane has most of the stars', () => { for (const turn of [0, 1, 2]) for (const r of all(turn)) for (const l of [0, 1, 2]) { const s = r.rows.filter(w => w.star !== null); expect(s.filter(w => w.star === l).length / s.length).toBeLessThan(.45) } })
})
describe('driving', () => {
  it('who does it well is there in twenty seconds to a minute, at every level', () => { for (const r of all()) { const { t, seen, time } = drive(r, well(r)); expect(seen.at(-1)).toBe('finish'); expect(t.stars).toBeGreaterThanOrEqual(r.need); expect(time).toBeGreaterThan(15); expect(time).toBeLessThan(60); expect(seen).not.toContain('puddle'); expect(seen).not.toContain('shut') } })
  it('who does nothing takes much longer, and with gates never comes there', () => { for (const l of [1, 5, 12]) { const r = make(l, chance(l)); expect(drive(r, () => 1).time).toBeGreaterThan(drive(r, well(r)).time * 1.6) } for (const l of [20, 40, 60]) { const r = make(l, chance(l)); expect(drive(r, () => 1).seen).not.toContain('finish') } })
  it('a star counts once, only in its lane', () => {
    const r = make(1, chance(1)), row = r.rows[0]!, there = (lane: number) => { let t = begin(), n = 0; while (t.next === 0) { const [now, what] = go(t, .01, lane, r); t = now; if (what === 'star') n++ } return [n, t.stars] }
    expect(there(row.star!)).toEqual([1, 1]); expect(there((row.star! + 1) % 3)).toEqual([0, 0])
  })
  it('a puddle makes it slow for a moment', () => {
    const r = make(9, chance(1)), i = r.rows.findIndex(w => w.puddles.length), lane = r.rows[i]!.puddles[0]!; let t: Trip = { ...begin(), next: i, p: i + LEAD - .01 }
    const [wet, what] = go(t, .05, lane, r); expect(what).toBe('puddle'); expect(wet.slow).toBeGreaterThan(.5); t = go(wet, .1, lane, r)[0]; expect(t.p - wet.p).toBeLessThan(.1 / r.gap * .6); for (let i = 0; i < 20; i++) t = go(t, .05, 3, r)[0]; expect(t.slow).toBe(0)
  })
  it('a gate that is not right stays shut until one goes to another lane; the right one gives three stars', () => {
    const r = make(16, chance(1)), i = r.rows.findIndex(w => w.gates), right = r.rows[i]!.right!; let t: Trip = { ...begin(), next: i, p: i + LEAD - .5 }; const seen: string[] = []
    for (let n = 0; n < 90; n++) { const [now, what] = go(t, .05, (right + 1) % 3, r); t = now; if (what) seen.push(what) }
    expect(seen).toEqual(['shut']); expect(t.next).toBe(i); expect(t.p).toBeLessThan(i + LEAD)
    for (let n = 0; n < 40 && t.next === i; n++) { const [now, what] = go(t, .05, right, r); t = now; if (what) seen.push(what) }
    expect(seen).toEqual(['shut', 'gate']); expect(t.stars).toBe(3)
  })
  it('it waits for the ducks until the horn; without it they go by themselves after a while', () => {
    const r = make(1, chance(1)), i = r.rows.findIndex(w => w.ducks), near: Trip = { ...begin(), next: i, p: i + LEAD - .5 }, until = (horn: boolean) => { let t = near, time = 0; const seen: string[] = []; for (; t.next === i && time < 30; time += .05) { const [now, what] = go(horn && time > 1.5 ? honk(t, r) : t, .05, 1, r); t = now; if (what) seen.push(what) } return { time, seen } }
    expect(until(true).seen).toEqual(['ducks']); expect(until(true).time).toBeLessThan(2.5); expect(until(false).seen).toEqual(['ducks']); expect(until(false).time).toBeGreaterThan(5); expect(until(false).time).toBeLessThan(12)
    expect(honk({ ...begin(), next: i, p: i - 20 }, r).away, 'too far to hear it').not.toBe(i); expect(honk(near, r).away).toBe(i); const other = { ...begin(), next: 0, p: 0 }; expect(honk(other, r)).toEqual(other)
  })
  it('a bump lifts it, and does not make it slow', () => { const r = make(9, chance(1)), i = r.rows.findIndex(w => w.bump !== null), [t, what] = go({ ...begin(), next: i, p: i + LEAD - .01 }, .05, r.rows[i]!.bump!, r); expect(what).toBe('bump'); expect(t.slow).toBe(0) })
  it('after a long pause it goes on where it was', () => { const r = make(3, chance(1)); const [t] = go(begin(), 20, 1, r); expect(t.p).toBeLessThan(.2) })
  it('the finish comes in sight once there are enough stars, and nothing lies behind it', () => {
    const r = make(1, chance(2)), { t } = drive(r, well(r)); expect(t.end).not.toBeNull(); let early = begin(); while (early.end === null) early = go(early, .02, well(r)(early), r)[0]
    expect(early.end! - early.p).toBeGreaterThan(r.ahead / r.gap - .1); expect(early.end! - early.p).toBeLessThan(r.ahead / r.gap + 1.6)
  })
})
describe('on the screen', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`${name}: three lanes a finger can hit, and one sees far enough ahead`, () => {
    const o = road({ w, h }); expect(o.up).toBe(h > w); expect(o.lane).toBeGreaterThanOrEqual(58); expect(o.side + 3 * o.lane).toBeLessThanOrEqual(o.up ? w : h); expect(o.side).toBeGreaterThanOrEqual(o.up ? 0 : 52); expect(o.far).toBeGreaterThan(330)
    for (const r of all()) { const each = lies(r, o); expect(each, 'things do not lie over each other').toBeGreaterThan(o.thing * 1.05) }
  })
})
