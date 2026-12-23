import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let lying: boolean, tell: Set<() => void>
beforeEach(() => {
  vi.useFakeTimers(); vi.resetModules(); lying = false; tell = new Set()
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)')
  window.matchMedia = (() => ({ get matches() { return lying }, addEventListener: (_: string, f: () => void) => tell.add(f), removeEventListener: (_: string, f: () => void) => tell.delete(f) })) as unknown as typeof matchMedia
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
/** `how`: iOS does not always tell of a turn in the same way. */
const turn = (to: boolean, how: 'media' | 'resize' = 'media') => { lying = to; if (how === 'media') tell.forEach(f => f()); else dispatchEvent(new Event('resize')); vi.advanceTimersByTime(500) }
async function player() {
  const { Fullscreen } = await import('../src/player/fullscreen'), full = new Fullscreen(), video = document.createElement('video'), stop = full.attach(document.createElement('div'), video)
  return { full, stop, play: () => { video.dispatchEvent(new Event('play')); vi.advanceTimersByTime(500) } }
}

it('covers the screen when the phone is turned, playing or not, and gives it back', async () => { const { full } = await player(); turn(true); expect(full.on.value).toBe(true); turn(false); expect(full.on.value).toBe(false); turn(true, 'resize'); expect(full.on.value).toBe(true); turn(false, 'resize'); expect(full.on.value).toBe(false) })
it('stays upright and full when a paused video goes on', async () => { const { full, play } = await player(); full.toggle(); expect(full.on.value).toBe(true); play(); expect(full.on.value).toBe(true); dispatchEvent(new Event('resize')); vi.advanceTimersByTime(500); expect(full.on.value).toBe(true) })
it('covers the screen when a video starts on a phone that already lies', async () => { lying = true; const { full, play } = await player(); play(); expect(full.on.value).toBe(true) })
it('does not come back after it was left by hand, until the next turn', async () => { const { full, play } = await player(); turn(true); full.toggle(); expect(full.on.value).toBe(false); play(); expect(full.on.value).toBe(false); turn(false); turn(true); expect(full.on.value).toBe(true) })
it('is over when the player goes away', async () => { const { full, stop } = await player(); turn(true); stop(); expect(full.on.value).toBe(false); expect(tell.size).toBe(0); turn(false); turn(true, 'resize'); expect(full.on.value).toBe(false) })
it('leaves computers alone', async () => { vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0)'); const { full } = await player(); turn(true); expect(full.on.value).toBe(false) })
it('knows what lies above an app on the home screen', async () => {
  const size = (w: number, h: number, inner: number) => { vi.spyOn(screen, 'width', 'get').mockReturnValue(w); vi.spyOn(screen, 'height', 'get').mockReturnValue(h); vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(inner) }
  // As an iPhone with iOS 27.2 gave them, upright and lying: the screen itself does not turn.
  const { full } = await player(); size(390, 844, 797); full.toggle(); expect(full.above.value).toBe(0); full.toggle()
  Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }); try { full.toggle(); expect(full.above.value).toBe(47); size(390, 844, 390); turn(true); expect(full.above.value).toBe(0); size(390, 844, 456); turn(false); full.toggle(); expect(full.above.value).toBe(0) } finally { Reflect.deleteProperty(navigator, 'standalone') }
})
it('is lifted above the whole page, and put back', async () => {
  const { Fullscreen } = await import('../src/player/fullscreen'), full = new Fullscreen(), box = document.createElement('div'); let open = false
  Object.assign(box, { showPopover: () => { if (!box.hasAttribute('popover')) throw new Error('not a popover'); open = true }, hidePopover: () => { open = false }, matches: (s: string) => s === ':popover-open' && open })
  full.attach(box, document.createElement('video')); turn(true); expect(open).toBe(true); turn(false); expect(open).toBe(false); expect(box.hasAttribute('popover')).toBe(false); full.toggle(); expect(open).toBe(true); full.toggle(); expect(open).toBe(false)
})
