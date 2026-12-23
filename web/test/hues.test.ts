/** The colours of the page in Glass: whatever is in a picture, letters stay readable and nothing turns wine red. */
import { describe, expect, it } from 'vitest'
import { blur, N, tone } from '../src/skins/hues'

const lum = (r: number, g: number, b: number) => { const f = (x: number) => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) }
const contrast = (a: number, b: number) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
/** A cut through all colours there are. */
const ALL = [0, 51, 102, 153, 204, 255].flatMap(r => [0, 51, 102, 153, 204, 255].flatMap(g => [0, 51, 102, 153, 204, 255].map(b => [r, g, b] as const)))
const toned = (dark: boolean, much: number) => { const p = new Float32Array(ALL.flat()); tone(p, dark, much); return ALL.map((from, i) => ({ from, to: [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!] as const })) }

describe('the colours of the page in Glass', () => {
  it.each([0, .6, 1])('are real colours, dark in the dark and light in the light, at strength %s', much => {
    for (const { from, to } of toned(true, much)) { expect(to.every(c => c >= 0 && c <= 255), `${from}`).toBe(true); expect(contrast(lum(...to), lum(163, 163, 171)), `grey letters on ${from}`).toBeGreaterThanOrEqual(4.5) }
    for (const { from, to } of toned(false, much)) { expect(to.every(c => c >= 0 && c <= 255.01), `${from}`).toBe(true); expect(contrast(lum(...to), lum(76, 76, 84)), `grey letters on ${from}`).toBeGreaterThanOrEqual(4.5) }
  })
  it('are never wine red', () => {
    for (const much of [.6, 1]) for (const { from, to: [r, g, b] } of toned(true, much)) {
      const max = Math.max(r, g, b), min = Math.min(r, g, b), full = max ? (max - min) / max : 0, hue = max === min ? 0 : max === r ? ((g - b) / (max - min) * 60 + 360) % 360 : max === g ? (b - r) / (max - min) * 60 + 120 : (r - g) / (max - min) * 60 + 240
      expect(full > .55 && max > 40 && (hue > 325 || hue < 10), `${from} became ${[r, g, b].map(Math.round)}`).toBe(false)
    }
  })
  it('are stronger with a higher strength', () => { const spread = (much: number) => toned(true, much).reduce((s, { to }) => s + Math.max(...to) - Math.min(...to), 0); expect(spread(1)).toBeGreaterThan(spread(.6)); expect(spread(.6)).toBeGreaterThan(spread(0)) })
  it('are mixed without getting darker or lighter as a whole', () => {
    const p = new Float32Array(N * N * 3); for (let y = 0; y < N; y++) for (let x = N / 2; x < N; x++) p[(y * N + x) * 3] = 200
    blur(p, 6); const row = Array.from({ length: N }, (_, x) => p[(20 * N + x) * 3]!)
    expect(row[0]!).toBeLessThan(5); expect(row[N - 1]!).toBeGreaterThan(195); for (let x = 1; x < N; x++) { expect(row[x]! - row[x - 1]!).toBeGreaterThanOrEqual(-.01); expect(row[x]! - row[x - 1]!).toBeLessThan(20) }
    expect(row.reduce((a, b) => a + b) / N).toBeCloseTo(100, 0)
  })
})
