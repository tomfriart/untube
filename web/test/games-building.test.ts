/** The sixty buildings: they stand, they can be made in the order in which the blocks come, and a finger can take each. */
import { describe, expect, it } from 'vitest'
import { make, reach, site, sort, stands, type Building } from '../src/games/building'
import { chance } from '../src/games/chance'
import { drops, KINDS, room, settle, type Loose } from '../src/games/free'

const SCREENS = { pad: [1180, 716], 'pad-up': [820, 1076], phone: [390, 744], 'phone with bars': [390, 600], sideways: [844, 322], small: [360, 556], 'small, sideways': [640, 290] } as const
const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), all = (turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn)))
const grows = (of: number[]) => { for (let i = 1; i < of.length; i++) expect(of[i], `level ${i + 1}`).toBeGreaterThanOrEqual(of[i - 1]!) }

describe('the buildings', () => {
  it('more blocks: with the places drawn, without, and with some that do not belong', () => {
    const r = all(), parts = [r.slice(0, 20), r.slice(20, 40), r.slice(40)]; expect(parts.map(p => [...new Set(p.map(b => `${b.help} ${b.extra.length > 0}`))])).toEqual([['true false'], ['false false'], ['false true']])
    for (const p of parts) { grows(p.map(b => b.stones.length)); grows(p.map(b => b.extra.length)) } grows(r.map(b => b.choice))
    expect(parts.map(p => [p[0]!.stones.length, p.at(-1)!.stones.length])).toEqual([[4, 10], [6, 13], [8, 16]]); expect([r[0]!.choice, r[59]!.choice]).toEqual([4, 8])
  })
  it('no more than eight wide and seven high', () => { for (const turn of [0, 1, 2]) for (const b of all(turn)) { expect(b.wide).toBeLessThanOrEqual(8); expect(b.high).toBeLessThanOrEqual(7); for (const s of b.stones) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.y).toBeGreaterThanOrEqual(0); expect(s.x + s.w).toBeLessThanOrEqual(b.wide); expect(s.y + s.h).toBeLessThanOrEqual(b.high) } } })
  it('no block lies in another, and each rests on the ground or on what is below its middle', () => {
    for (const turn of [0, 1, 2]) for (const b of all(turn)) for (const s of b.stones) {
      for (const o of b.stones) if (o !== s) expect(s.x >= o.x + o.w || o.x >= s.x + s.w || s.y >= o.y + o.h || o.y >= s.y + s.h, `${s.kind} ${o.kind}`).toBe(true)
      const m = s.x + s.w / 2; if (s.y) expect(b.stones.some(o => o.y + o.h === s.y && o.x <= m && o.x + o.w >= m), `${s.kind} hangs`).toBe(true)
      if (['roof', 'dome', 'flag'].includes(s.kind)) for (const o of b.stones) if (o.kind !== 'flag') expect(o.y === s.y + s.h && o.x < s.x + s.w && o.x + o.w > s.x, `${o.kind} on a ${s.kind}`).toBe(false)
      if (s.kind === 'door') expect(s.y).toBe(0)
    }
  })
  it('a level has another building when it is played again', () => { let n = 0; for (const l of LEVELS) if (JSON.stringify(make(l, chance(1)).stones) !== JSON.stringify(make(l, chance(2)).stones)) n++; expect(n).toBeGreaterThan(50) })
  it('one of the blocks that lie there can always be used', () => {
    for (const turn of [0, 1, 2]) for (const b of all(turn)) { const there: string[] = [], left = [...b.stones]; while (left.length) { const now = left.slice(0, b.choice - b.extra.length), can = now.filter(s => stands(b, s.id, there)); expect(can.length, `${there.length} of ${b.stones.length}`).toBeGreaterThan(0); const next = can.at(-1)!; there.push(next.id); left.splice(left.indexOf(next), 1) } }
  })
  it('what does not belong is like nothing in it', () => { for (const b of all()) for (const e of b.extra) expect(b.stones.map(sort)).not.toContain(sort(e)) })
  it('nothing stands on air, and everything on the ground', () => { const b = make(30, chance(1)), up = b.stones.find(s => s.y > 0)!, low = b.stones.find(s => !s.y)!; expect([stands(b, up.id, []), stands(b, low.id, []), stands(b, up.id, b.stones.filter(s => s !== up).map(s => s.id))]).toEqual([false, true, true]) })
})
describe('the site', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`has room for it on a ${name}`, () => {
    for (const b of all() as Building[]) {
      const s = site({ w, h }, b); for (const a of [s.card, s.board, s.tray]) { expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(w + .1); expect(a.y + a.h).toBeLessThanOrEqual(h + .1) }
      const parts = [s.card, s.board, s.tray]; for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) { const a = parts[i]!, b = parts[j]!; expect(a.x >= b.x + b.w - 1 || b.x >= a.x + a.w - 1 || a.y >= b.y + b.h - 1 || b.y >= a.y + a.h - 1, `${i} over ${j}`).toBe(true) }
      if (!name.startsWith('small,')) expect(s.unit, 'the smallest block').toBeGreaterThanOrEqual(40); expect(s.lies.size, 'where the blocks lie').toBeGreaterThanOrEqual(44)
      expect(s.unit * b.wide).toBeLessThanOrEqual(s.board.w + .1); expect(s.unit * b.high).toBeLessThanOrEqual(s.board.h + .1)
      for (const t of b.stones) { const p = s.at(t); expect(p.x - t.w * s.unit / 2).toBeGreaterThanOrEqual(s.board.x - .1); expect(p.y + t.h * s.unit / 2).toBeLessThanOrEqual(s.board.y + s.board.h + .1) }
      expect(Math.min((s.card.w - 28) / b.wide, (s.card.h - 28) / b.high) / s.unit, 'how it should look, beside what is built').toBeGreaterThanOrEqual(.33)
      expect(reach(b.stones[0]!, s.unit)).toBeGreaterThan(s.unit * .7)
    }
  })
})
describe('building freely', () => {
  const at = (all: Loose[]) => all.map(b => [b.col, b.row]), put = (kind: number, col: number, row = 0, id = col * 100 + row): Loose => ({ id, kind, hue: 0, col, row }), WIDE = KINDS.findIndex(([k, w]) => k === 'block' && w === 3), ONE = KINDS.findIndex(([k, w]) => k === 'block' && w === 1)
  it('a block falls until it stands on something', () => { expect(at(settle([put(ONE, 2, 5), put(ONE, 2, 9)], 10))).toEqual([[2, 0], [2, 1]]); expect(at(settle([put(ONE, 1), put(WIDE, 0, 4)], 10))).toEqual([[1, 0], [0, 1]]) })
  it('takes away what was below, and the rest comes down', () => { const [, b] = settle([put(ONE, 2), put(ONE, 2, 1, 7)], 10); expect(at(settle([b!], 10))).toEqual([[2, 0]]) })
  it('on a narrower screen nothing lies beside it', () => { for (const cols of [7, 8, 9]) for (const b of settle([put(WIDE, 12), put(ONE, 14), put(ONE, 3)], cols)) expect(b.col + KINDS[b.kind]![1]).toBeLessThanOrEqual(cols) })
  it('a new one is put where it is lowest', () => { const all = settle([put(WIDE, 0), put(WIDE, 3)], 7); expect(drops(all, ONE, 7)).toBe(6); expect(drops(settle([...all, put(ONE, 6)], 7), ONE, 7)).toBe(3) })
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`${name}: colours, blocks and the ball can be hit, and there is room to build`, () => {
    const r = room({ w, h }); expect(r.hues.size).toBeGreaterThanOrEqual(40); expect(r.lies.size).toBeGreaterThanOrEqual(44); expect(r.unit).toBeGreaterThanOrEqual(38); expect(r.cols).toBeGreaterThanOrEqual(7); expect(r.rows).toBeGreaterThanOrEqual(5); expect(r.ground).toBeLessThan(h)
  })
})
