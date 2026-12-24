import { describe, expect, it } from 'vitest'
import { ago, count, duration, views } from '../src/lib/format'
import { SHAPES, shapeFor, tintFor, type ShapeName } from '../src/lib/shapes'
import { spring } from '../src/lib/spring'

describe('shapes', () => {
  it('all have 96 points, so one can morph into another', () => {
    for (const [name, css] of Object.entries(SHAPES)) expect(css.split(',').length, name).toBe(96)
  })
  it('stay inside their box', () => {
    for (const css of Object.values(SHAPES)) for (const n of css.match(/-?[\d.]+(?=%)/g)!) { expect(+n).toBeGreaterThanOrEqual(0); expect(+n).toBeLessThanOrEqual(100) }
  })
  it('a channel keeps its shape and all shapes are used', () => {
    const used = new Set<ShapeName>()
    for (let i = 0; i < 200; i++) { const id = `UC${i * 7919}`; expect(shapeFor(id)).toBe(shapeFor(id)); used.add(shapeFor(id)) }
    expect(used.size).toBe(Object.keys(SHAPES).length)
    expect(SHAPES[shapeFor('')]).toBeTruthy()
  })
  it('shapes and tints are spread evenly, also over ids that look alike', () => {
    for (const make of [(i: number) => `UC${i.toString(36).padStart(2, 'a')}`, (i: number) => `demo-${i}`, (i: number) => `UC${(i * 2654435761 >>> 0).toString(36)}xYz_-Q`]) {
      const pairs = new Map<string, number>(), tints = Array(8).fill(0), n = 640
      for (let i = 0; i < n; i++) { const id = make(i), t = tintFor(id); tints[t]++; const k = `${shapeFor(id)}${t}`; pairs.set(k, (pairs.get(k) ?? 0) + 1) }
      expect(Math.min(...tints)).toBeGreaterThan(n / 8 * 0.6); expect(Math.max(...tints)).toBeLessThan(n / 8 * 1.5)
      expect(pairs.size).toBeGreaterThan(55) // of the 64 looks
    }
  })
})

it('springs start at 0, end at 1 and overshoot when loose', () => {
  const values = (d: number, k: number) => spring(d, k).ease.match(/-?[\d.]+/g)!.map(Number)
  for (const [d, k] of [[0.6, 800], [0.8, 380], [0.8, 200]] as const) {
    const v = values(d, k); expect(v[0]).toBe(0); expect(v.at(-1)).toBe(1)
    expect(spring(d, k).ms).toBeGreaterThan(200); expect(spring(d, k).ms).toBeLessThan(700)
  }
  expect(Math.max(...values(0.6, 800))).toBeGreaterThan(1.05)
})

describe('text', () => {
  it('duration', () => expect([0, null, 59, 60, 3661, 36000].map(duration)).toEqual(['', '', '0:59', '1:00', '1:01:01', '10:00:00']))
  it('views', () => expect([0, null, 1, 999, 1234, 999999, 2100000].map(views)).toEqual(['', '', '1 view', '999 views', '1.2K views', '1M views', '2.1M views']))
  it('count', () => expect([0, 1, 1204].map(n => count(n, 'video', 'videos'))).toEqual(['0 videos', '1 video', '1,204 videos']))
  it('ago', () => {
    const now = new Date(2026, 11, 22, 15)
    const day = (n: number) => { const d = new Date(2026, 11, 22 - n); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` }
    expect([0, 1, 6, 7, 13, 14, 60, 400, 800, -3].map(n => ago(day(n), now)))
      .toEqual(['today', 'yesterday', '6 days ago', '1 week ago', '1 week ago', '2 weeks ago', '2 months ago', '1 year ago', '2 years ago', 'today'])
    expect(ago(new Date(2026, 11, 21, 23, 59).toISOString(), now)).toBe('yesterday')
    expect([ago('', now), ago('garbage', now), ago(null, now)]).toEqual(['', '', ''])
  })
})

it('the generated motion css is up to date', async () => {
  const { readFileSync } = await import('node:fs'); const { motionCss } = await import('../src/lib/spring')
  expect(readFileSync('src/styles/motion.generated.css', 'utf8')).toBe(motionCss())
})

describe('sizes and moments', () => {
  it('writes how much of their space somebody uses', async () => {
    const { ofSpace } = await import('../src/lib/format'), GB = 1024 ** 3
    expect([ofSpace(12.5 * GB, 50), ofSpace(0, 25), ofSpace(640 * 1024 ** 2, 50), ofSpace(14 * GB, 0), ofSpace(0, 0), ofSpace(1200 * GB, 2000)]).toEqual(['12.5 of 50 GB', '0 of 25 GB', '640 MB of 50 GB', '14 GB', '0 GB', '1.2 TB of 2,000 GB'])
  })
  it('writes sizes', async () => { const { bytes } = await import('../src/lib/format'); expect([0, 900, 2048, 5.5 * 1024 ** 2, 1.234 * 1024 ** 3, 3 * 1024 ** 4].map(bytes)).toEqual(['0 B', '900 B', '2 KB', '5.5 MB', '1.2 GB', '3 TB']) })
  it('writes watch time', async () => { const { watchTime } = await import('../src/lib/format'); expect([0, 59, 60, 3600, 3700, 360000].map(watchTime)).toEqual(['0 min', '0 min', '1 min', '1 h', '1 h 1 min', '100 h']) })
  it('writes moments', async () => {
    const { moment } = await import('../src/lib/format'), now = new Date(2026, 11, 22, 15, 0)
    expect([new Date(2026, 11, 22, 9, 5), new Date(2026, 11, 21, 23, 59), new Date(2026, 11, 23, 7, 30), new Date(2026, 5, 3, 12, 0), new Date(2025, 5, 3, 12, 0)].map(d => moment(d.toISOString(), now)))
      .toEqual(['today at 09:05', 'yesterday at 23:59', 'tomorrow at 07:30', '3 June at 12:00', '3 June 2025 at 12:00'])
    expect([moment('', now), moment('nonsense', now), moment(undefined, now)]).toEqual(['', '', ''])
  })
})
