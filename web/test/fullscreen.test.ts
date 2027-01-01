import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

it('covers the screen when an iPhone is turned, playing or not, and stays when it is turned back, until it is left by hand', async () => {
  for (const how of ['media', 'resize'] as const) {
    const { full, play, stop } = await player(); turn(true, how); expect(full.on.value).toBe(true); turn(false, how); expect(full.on.value).toBe(true); play(); turn(true, how); turn(false, how); expect(full.on.value).toBe(true)
    full.toggle(); expect(full.on.value).toBe(false); play(); expect(full.on.value).toBe(false); turn(true, how); expect(full.on.value).toBe(true); stop(); lying = false
  }
})
it('an iPad gives it back at once, as before', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'); vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel'); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true })
  try { const { full } = await player(); lying = true; tell.forEach(f => f()); vi.advanceTimersByTime(0); expect(full.pseudo.value).toBe(true); lying = false; tell.forEach(f => f()); vi.advanceTimersByTime(0); expect(full.pseudo.value).toBe(false) } finally { Reflect.deleteProperty(navigator, 'maxTouchPoints') }
})
it('stays upright and full when a paused video goes on', async () => { const { full, play } = await player(); full.toggle(); expect(full.on.value).toBe(true); play(); expect(full.on.value).toBe(true); dispatchEvent(new Event('resize')); vi.advanceTimersByTime(500); expect(full.on.value).toBe(true) })
it('covers the screen when a video starts on a phone that already lies', async () => { lying = true; const { full, play } = await player(); play(); expect(full.on.value).toBe(true) })
it('does not come back after it was left by hand, until the next turn', async () => { const { full, play } = await player(); turn(true); full.toggle(); expect(full.on.value).toBe(false); play(); expect(full.on.value).toBe(false); turn(false); turn(true); expect(full.on.value).toBe(true) })
it('is over when the player goes away', async () => { await import('../src/player/fullscreen'); const others = tell.size, { full, stop } = await player(); expect(tell.size).toBeGreaterThan(others); turn(true); stop(); expect(full.on.value).toBe(false); expect(tell.size).toBe(others); turn(false); turn(true, 'resize'); expect(full.on.value).toBe(false) })
it('an iPhone keeps the player of UnTube over the page, also when it says it can do more, and never opens the one of Apple', async () => {
  const { Fullscreen } = await import('../src/player/fullscreen'), full = new Fullscreen(), box = document.createElement('div'), video = document.createElement('video'), asked = vi.fn(() => Promise.resolve()); Object.assign(box, { requestFullscreen: asked, webkitRequestFullscreen: asked }); Object.assign(video, { webkitEnterFullscreen: asked, requestFullscreen: asked })
  const stop = full.attach(box, video); full.toggle(); expect([full.pseudo.value, full.real.value]).toEqual([true, false]); box.dispatchEvent(new MouseEvent('click')); box.dispatchEvent(new Event('touchend')); full.toggle(); turn(true); box.dispatchEvent(new MouseEvent('click')); expect(full.pseudo.value).toBe(true); expect(asked).not.toHaveBeenCalled(); stop()
})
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
  full.attach(box, document.createElement('video')); turn(true); expect(open).toBe(true); turn(false); expect(open).toBe(true); full.toggle(); expect(open).toBe(false); expect(box.hasAttribute('popover')).toBe(false); full.toggle(); expect(open).toBe(true); full.toggle(); expect(open).toBe(false)
})

/** An Android phone in a browser. It allows a full screen only for a tap, or while it tells that the phone is turned. */
describe('on Android', () => {
  let allowed: boolean, box: HTMLElement, spin: EventTarget & { type: string; lock: ReturnType<typeof vi.fn>; unlock: () => void }, asks: ReturnType<typeof vi.fn>, asked: number, full: import('../src/player/fullscreen').Fullscreen, video: HTMLVideoElement, stop: () => void
  const told = () => document.dispatchEvent(new Event('fullscreenchange')), calm = () => vi.advanceTimersByTimeAsync(500)
  /** As a phone does it: first the event of the screen, in which it is allowed, and then the page gets its new size. */
  const spun = async (to: boolean, may = true) => { spin.type = to ? 'landscape-primary' : 'portrait-primary'; allowed = may; spin.dispatchEvent(new Event('change')); allowed = false; lying = to; tell.forEach(f => f()); dispatchEvent(new Event('resize')); await calm() }
  const tap = async () => { allowed = true; box.dispatchEvent(new MouseEvent('click', { bubbles: true })); allowed = false; await calm() }
  beforeEach(async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/143.0 Mobile'); allowed = false; asked = 0; spin = Object.assign(new EventTarget(), { type: 'portrait-primary', lock: vi.fn(() => Promise.resolve()), unlock: () => {} }); vi.stubGlobal('screen', { width: 412, height: 915, orientation: spin })
    let now: Element | null = null; Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => now }); Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: () => { now = null; told(); return Promise.resolve() } })
    box = document.createElement('div'); asks = vi.fn(() => { asked++; if (!allowed) return Promise.reject(new TypeError('Permissions check failed')); now = box; told(); return Promise.resolve() }); Object.assign(box, { requestFullscreen: asks }); video = document.createElement('video')
    const { Fullscreen } = await import('../src/player/fullscreen'); full = new Fullscreen(); stop = full.attach(box, video)
  })
  afterEach(() => { stop(); vi.unstubAllGlobals(); Reflect.deleteProperty(document, 'fullscreenElement'); Reflect.deleteProperty(document, 'exitFullscreen') })

  it('a turn gives the real one, without the bar of the browser, and turning back ends it', async () => { await spun(true); expect([full.real.value, full.pseudo.value, asked]).toEqual([true, false, 1]); expect(spin.lock).not.toHaveBeenCalled(); await spun(false); expect(full.on.value).toBe(false) })
  it('the button gives it lying, and then the phone may be held upright', async () => { allowed = true; full.toggle(); allowed = false; await calm(); expect(full.real.value).toBe(true); expect(spin.lock).toHaveBeenCalledWith('landscape'); await spun(true); expect([full.real.value, asked]).toEqual([true, 1]) })
  it('a browser that does not allow it: only the page is covered, until the first tap on the video', async () => { await spun(true, false); expect([full.real.value, full.pseudo.value]).toEqual([false, true]); await tap(); expect([full.real.value, full.pseudo.value]).toEqual([true, false]); await spun(false); expect(full.on.value).toBe(false) })
  it('also with a finger on the picture, after which there is no click; not with one that slides, or on a button', async () => {
    await spun(true, false); const finger = async (may: boolean, on: Element = box) => { vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { userActivation: { isActive: may } })); allowed = may; on.dispatchEvent(new Event('touchend', { bubbles: true })); allowed = false; await calm() }, button = document.createElement('button'); box.append(button)
    await finger(false); expect(asked).toBe(1); await finger(true, button); expect(asked).toBe(1); await finger(true); expect([full.real.value, full.pseudo.value]).toEqual([true, false])
  })
  it('and when even that is refused the page stays covered', async () => { await spun(true, false); box.dispatchEvent(new MouseEvent('click')); await calm(); expect([full.real.value, full.pseudo.value]).toEqual([false, true]); await spun(false); expect(full.on.value).toBe(false) })
  it('left by hand it does not come back with a tap', async () => { await spun(true); full.toggle(); expect(full.on.value).toBe(false); await tap(); video.dispatchEvent(new Event('play')); await calm(); expect(full.on.value).toBe(false); await spun(false); await spun(true); expect(full.real.value).toBe(true) })
  describe('while UnTube itself fills the screen', () => {
    const root = document.documentElement
    /** The browser keeps them on a pile: what goes away shows what was there before. */
    beforeEach(() => { let pile: Element[] = [root]; Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => pile.at(-1) ?? null }); Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: () => { pile = pile.slice(0, -1); told(); return Promise.resolve() } }); asks.mockImplementation(() => { asked++; if (!allowed) return Promise.reject(new TypeError('no')); pile = [...pile, box]; told(); return Promise.resolve() }) })
    it('turning the phone gives the player, and turning back gives the page again', async () => { await spun(true); expect([full.real.value, asked]).toEqual([true, 1]); await spun(false); expect(full.on.value).toBe(false); expect(document.fullscreenElement).toBe(root) })
    it('after the button the phone may turn again, and the page stays full', async () => { const free = vi.spyOn(spin, 'unlock'); allowed = true; full.toggle(); allowed = false; await calm(); expect(spin.lock).toHaveBeenCalledWith('landscape'); free.mockClear(); full.toggle(); await calm(); expect(full.on.value).toBe(false); expect(free).toHaveBeenCalled(); expect(document.fullscreenElement).toBe(root) })
    it('a video that starts on a phone that lies fills it', async () => { lying = true; allowed = true; video.dispatchEvent(new Event('play')); await calm(); expect(full.real.value).toBe(true) })
    it('a player that goes away takes nothing of the page along', async () => { stop(); expect(document.fullscreenElement).toBe(root) })
  })
  it('a tap on an ordinary page does nothing', async () => { await tap(); expect(asked).toBe(0) })
})

/** An iPad has the real one, in which the system takes away its bar with the clock; an iPhone does not. */
describe('on an iPad', () => {
  let allowed: boolean, box: HTMLElement, now: Element | null, asked: number, full: import('../src/player/fullscreen').Fullscreen, video: HTMLVideoElement, stop: () => void
  const told = () => document.dispatchEvent(new Event('fullscreenchange')), calm = () => vi.advanceTimersByTimeAsync(500), tilt = async (to: boolean) => { lying = to; tell.forEach(f => f()); dispatchEvent(new Event('resize')); await calm() }
  const tap = async () => { allowed = true; box.dispatchEvent(new MouseEvent('click', { bubbles: true })); allowed = false; await calm() }, button = async () => { allowed = true; full.toggle(); allowed = false; await calm() }
  /** With the cross of the system, or by swiping down. */
  const left = async () => { now = null; told(); await calm() }
  beforeEach(async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15'); vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel'); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true }); allowed = false; asked = 0; now = null
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => now }); Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: () => { now = null; told(); return Promise.resolve() } })
    box = document.createElement('div'); Object.assign(box, { requestFullscreen: () => { asked++; if (!allowed) return Promise.reject(new TypeError('not now')); now = box; told(); return Promise.resolve() } }); video = document.createElement('video')
    const { Fullscreen } = await import('../src/player/fullscreen'); full = new Fullscreen(); stop = full.attach(box, video)
  })
  afterEach(() => { stop(); Reflect.deleteProperty(document, 'fullscreenElement'); Reflect.deleteProperty(document, 'exitFullscreen'); Reflect.deleteProperty(navigator, 'maxTouchPoints') })

  it('the button gives the real one, and takes it away', async () => { await button(); expect([full.real.value, full.pseudo.value]).toEqual([true, false]); await button(); expect(full.on.value).toBe(false) })
  it('a video that starts by itself covers the page, and the first tap on it gives the real one', async () => { lying = true; video.dispatchEvent(new Event('play')); await calm(); expect([full.real.value, full.pseudo.value]).toEqual([false, true]); await tap(); expect([full.real.value, full.pseudo.value]).toEqual([true, false]) })
  it('turned it covers the page, and turning it back ends that, also when it became the real one', async () => { await tilt(true); expect(full.pseudo.value).toBe(true); await tilt(false); expect(full.on.value).toBe(false); await tilt(true); await tap(); expect(full.real.value).toBe(true); await tilt(false); expect(full.on.value).toBe(false) })
  it('with the button it stays, however one holds it, and nothing turns the picture', async () => { const lock = vi.fn(() => Promise.resolve()); vi.stubGlobal('screen', { width: 820, height: 1180, orientation: { lock, unlock: () => {} } }); await button(); vi.unstubAllGlobals(); expect(lock).not.toHaveBeenCalled(); await tilt(true); expect(full.real.value).toBe(true); await tilt(false); expect(full.real.value).toBe(true) })
  it('left with a swipe or with the cross of the system it does not come back by itself', async () => { lying = true; await button(); await left(); expect(full.on.value).toBe(false); video.dispatchEvent(new Event('play')); await calm(); await tap(); expect(full.on.value).toBe(false); await tilt(false); await tilt(true); expect(full.pseudo.value).toBe(true) })
  it('refused, as an app may be, the page is covered as before', async () => { full.toggle(); await calm(); expect([full.real.value, full.pseudo.value, asked]).toEqual([false, true, 1]) })
})
