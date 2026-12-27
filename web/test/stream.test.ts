import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openStream } from '../src/player/stream'

type On = (event: string, data: unknown) => void
let on: Record<string, On>, gone: number
class Hls {
  static isSupported = () => true
  static Events = { ERROR: 'error', MANIFEST_PARSED: 'list', FRAG_BUFFERED: 'piece', DESTROYING: 'ends' }
  static ErrorDetails = { MANIFEST_LOAD_ERROR: 'manifestLoadError' }
  static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' }
  on(event: string, does: On) { on[event] = does }
  destroy() { gone++; on.ends?.('ends', undefined) }
  loadSource() {} attachMedia() {} startLoad() {} recoverMediaError() {}
}
let has: [number, number][], at: number, wanted: boolean
const el = Object.defineProperties(new EventTarget(), { currentTime: { get: () => at }, buffered: { get: () => ({ length: has.length, start: (i: number) => has[i]![0], end: (i: number) => has[i]![1] }) } }) as HTMLVideoElement
const happens = (what: string) => el.dispatchEvent(new Event(what))
const open = async () => { const fails = vi.fn(); await openStream(el, '/x/index.m3u8', { from: 1100, film: true, wanted: () => wanted, opened: () => {}, ready: () => {}, fails }); return fails }
/** Piece `n`, of six seconds, was handed to the browser. */
const piece = (n: number) => on.piece!('piece', { frag: { sn: n, start: n * 6, duration: 6 } })
beforeEach(() => { on = {}; gone = 0; has = []; at = 0; wanted = true; vi.doMock('hls.js/light', () => ({ default: Hls })) })
afterEach(() => { vi.doUnmock('hls.js/light') })

// Firefox on a Mac, 154 to 163, with HEVC that begins at a CRA picture: https://bugzilla.mozilla.org/show_bug.cgi?id=2065822
describe('a browser that takes the pieces and keeps nothing of them', () => {
  it('does not play it, and that is said once', async () => {
    const fails = await open(); piece(183); expect(fails).not.toHaveBeenCalled(); piece(184); expect(fails.mock.calls).toEqual([[]]); expect(gone).toBe(1); piece(185); expect(fails).toHaveBeenCalledTimes(1)
  })
  it('goes on with what it did keep, and says it where that ends', async () => {
    const fails = await open(); has = [[0, 4]]; at = 1; for (const n of [0, 1, 2, 3]) piece(n); expect(fails).not.toHaveBeenCalled(); at = 3.95; happens('waiting'); expect(fails.mock.calls).toEqual([[]]); happens('waiting'); expect(fails).toHaveBeenCalledTimes(1)
  })
  it('waiting for a slow server is something else', async () => { const fails = await open(); has = [[0, 6]]; piece(0); at = 5.9; happens('waiting'); piece(1); happens('waiting'); expect(fails).not.toHaveBeenCalled() })
  it('what was lost before a jump does not count after it', async () => { const fails = await open(); has = [[1080, 1110]]; at = 1100; piece(185); piece(186); at = 60; happens('seeking'); happens('waiting'); expect(fails).not.toHaveBeenCalled() })
  it('nothing is heard any more of a stream that has ended', async () => { const fails = await open(); has = [[1080, 1110]]; at = 1100; piece(185); piece(186); on.ends!('ends', undefined); at = 1110; happens('waiting'); expect(fails).not.toHaveBeenCalled() })
  it('also after a jump, when what came before it did play', async () => { const fails = await open(); has = [[0, 30]]; at = 8; for (const n of [0, 1, 2, 3, 4]) piece(n); at = 900; piece(150); piece(151); expect(fails).toHaveBeenCalledTimes(1) })
  it('is not one that keeps them', async () => { const fails = await open(); for (let n = 183; n < 190; n++) { has = [[1098, (n + 1) * 6]]; piece(n) } expect(fails).not.toHaveBeenCalled() })
  it('is not one that misses a single piece', async () => { const fails = await open(); piece(183); has = [[1104, 1110]]; piece(184); has = []; piece(185); expect(fails).not.toHaveBeenCalled() })
  it('is not one that still plays, such as where a film ends with sound only', async () => { const fails = await open(); has = [[1080, 1110]]; at = 1100; piece(185); piece(186); piece(187); expect(fails).not.toHaveBeenCalled() })
  it('does not matter once something else plays', async () => { const fails = await open(); wanted = false; piece(183); piece(184); expect(fails).not.toHaveBeenCalled() })
  it('the beginning, which has no picture yet, does not count', async () => { const fails = await open(), first = { frag: { sn: 'initSegment', start: 0, duration: 0 } }; on.piece!('piece', first); on.piece!('piece', first); piece(183); expect(fails).not.toHaveBeenCalled() })
})
