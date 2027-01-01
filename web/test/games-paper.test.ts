import { afterEach, expect, it, vi } from 'vitest'
import { look } from '../src/games/paper'

/** Here a path is a rectangle: left, top, right and bottom. */
const pen = { isPointInPath: (p: { d: string }, x: number, y: number) => { const [l, t, r, b] = p.d.split(' ').map(Number); return x > l! && x < r! && y > t! && y < b! } }
const draws = () => { vi.stubGlobal('Path2D', class { constructor(public d: string) {} }); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never) }
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('the middle of a field is where one sees it, also when another picture lies over a part of it', () => {
  draws(); const field = '0 0 390 260', over = (p: { x: number }) => p.x < 260
  expect(look([field])!.middle[0]!.x).toBeLessThan(260)
  const seen = look([field], over)!; expect(seen.middle[0]!.x).toBeGreaterThan(260); expect(seen.middle[0]!.room).toBeGreaterThan(50); expect(seen.at({ x: 100, y: 100 })).toBe(0)
  expect(seen.near({ x: 100, y: 130 }, 60, () => true)).toBe(-1); expect(seen.near({ x: 240, y: 130 }, 60, () => true)).toBe(0)
})
it('a field that is covered as a whole has none', () => { draws(); expect(look(['0 0 390 260'], () => true)!.middle).toEqual([null]) })
