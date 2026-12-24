import { describe, expect, it } from 'vitest'
import { far, scatter, soft, type Box, type Thing } from '../src/door/scatter'

/** Always the same numbers for a seed. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const PHONE = { w: 390, h: 844 }, DESK = { w: 1440, h: 900 }
/** About where the keys of a PIN are on a phone, and the people on a computer. */
const KEYS: Box[] = [{ x: 120, y: 90, w: 150, h: 160 }, { x: 53, y: 300, w: 284, h: 440 }], FACES: Box[] = [{ x: 420, y: 180, w: 600, h: 70 }, { x: 300, y: 330, w: 840, h: 260 }]
const clear = (t: Thing, keep: Box[]) => keep.every(b => far(t, b) >= t.size / 2)

describe('where things lie', () => {
  it.each([['phone', PHONE, KEYS], ['computer', DESK, FACES]] as const)('never on what one reads or taps: %s', (_, { w, h }, keep) => {
    for (let seed = 1; seed <= 60; seed++) for (const t of scatter(w, h, keep, dice(seed))) expect(clear(t, keep), `seed ${seed}`).toBe(true)
  })
  it('not on each other', () => {
    for (let seed = 1; seed <= 60; seed++) { const all = scatter(DESK.w, DESK.h, FACES, dice(seed)); for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.size + b.size) / 2) }
  })
  it('of many sizes, and enough of them', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const small = scatter(PHONE.w, PHONE.h, KEYS, dice(seed)), large = scatter(DESK.w, DESK.h, FACES, dice(seed)), sizes = large.map(t => t.size)
      expect(small.length, `phone, seed ${seed}`).toBeGreaterThanOrEqual(6); expect(large.length, `computer, seed ${seed}`).toBeGreaterThanOrEqual(10); expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(4)
    }
  })
  it('to be seen: at least half of each is on the screen', () => { for (let seed = 1; seed <= 60; seed++) for (const t of scatter(PHONE.w, PHONE.h, KEYS, dice(seed))) { expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x).toBeLessThanOrEqual(PHONE.w); expect(t.y).toBeGreaterThanOrEqual(0); expect(t.y).toBeLessThanOrEqual(PHONE.h) } })
  it('another time somewhere else', () => { expect(scatter(DESK.w, DESK.h, FACES, dice(1))).not.toEqual(scatter(DESK.w, DESK.h, FACES, dice(2))) })
  it('another page: only what is in the way moves', () => {
    const before = scatter(PHONE.w, PHONE.h, KEYS.slice(0, 1), dice(5)), after = scatter(PHONE.w, PHONE.h, KEYS, dice(6), before)
    for (const t of after) { const was = before.find(b => b.id === t.id)!; expect([t.kind, t.colour]).toEqual([was.kind, was.colour]); if (clear({ ...was, size: was.size + 24 }, KEYS)) expect(t).toEqual(was) }
    expect(after.some(t => { const was = before.find(b => b.id === t.id)!; return was.x !== t.x || was.y !== t.y })).toBe(true)
  })
  it('stays under the clock of an iPhone', () => { for (let seed = 1; seed <= 40; seed++) for (const t of [...scatter(PHONE.w, PHONE.h, KEYS, dice(seed), [], 59), ...soft(PHONE.w, PHONE.h, dice(seed), 59)]) expect(t.y - t.size / 2).toBeGreaterThanOrEqual(59 - 1e-6) })
  it('no room at all: nothing', () => { expect(scatter(320, 480, [{ x: -10, y: -10, w: 340, h: 500 }], dice(1))).toEqual([]) })
})
