/** The curtain of Dot: a board of lamps. */
import { describe, expect, it } from 'vitest'
import { lamp, LIT, paint, PITCH, STEPS } from '../src/shell/lamps'

const ALL = 900
/** What is drawn: the size of each dot, those that are lit and those that are holes. */
const board = (t: number, r = 44) => {
  const lit: number[] = [], holes: number[] = []; let how = 'source-over', now: number[] = []
  const pen = { set globalCompositeOperation(v: string) { how = v }, fillStyle: '', clearRect() {}, fillRect() {}, beginPath() { now = [] }, moveTo() {}, arc(_x: number, _y: number, size: number) { now.push(size) }, fill() { (how === 'destination-out' ? holes : lit).push(...now) } }
  paint(pen as unknown as CanvasRenderingContext2D, { w: 390, h: 844, x: 195, y: 300, r, all: ALL, back: '#000', light: '#fff' }, t); return { lit, holes }
}

describe('a lamp', () => {
  it('begins with only the face alight, and ends with everything gone', () => { expect(lamp(0, 0, ALL, 44)).toBeCloseTo(LIT, 1); expect(lamp(400, 0, ALL, 44)).toBe(0); for (const d of [0, 300, ALL]) expect(lamp(d, 1, ALL, 44)).toBe(1) })
  it('without a face nothing is alight at first', () => expect(lamp(0, 0, ALL, 0)).toBe(0))
  it('the near ones go first, and never back', () => { let was = 0; for (let t = 0; t <= 1; t += .05) { const near = lamp(100, t, ALL, 44); expect(near).toBeGreaterThanOrEqual(lamp(600, t, ALL, 44)); expect(near).toBeGreaterThanOrEqual(was); was = near } })
  it('goes in steps, as on a board', () => { const seen = new Set(Array.from({ length: 400 }, (_, i) => lamp(300, i / 400, ALL, 44))); expect(seen.size).toBeLessThanOrEqual(STEPS + 1); expect(seen.size).toBeGreaterThan(4) })
})
describe('the board', () => {
  it('at first closed, at the end nothing is left between the holes', () => { const first = board(0), last = board(1); expect(first.holes).toHaveLength(0); expect(first.lit.length).toBeGreaterThan(5); expect(last.lit).toHaveLength(0); expect(Math.min(...last.holes)).toBeGreaterThan(PITCH * Math.SQRT1_2); expect(last.holes).toHaveLength(Math.ceil(390 / PITCH) * Math.ceil(844 / PITCH)) })
  it('halfway there is some of both', () => { const half = board(.5); expect(half.lit.length).toBeGreaterThan(10); expect(half.holes.length).toBeGreaterThan(10) })
})
