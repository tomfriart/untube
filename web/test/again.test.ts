import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { again } from '../src/lib/again'

let stop = () => {}
const picture = (src: string, done = true) => { const i = document.createElement('img'); i.setAttribute('src', src); Object.defineProperty(i, 'complete', { configurable: true, get: () => done }); i.getBoundingClientRect = () => ({ top: 10, bottom: 100, left: 0, right: 100, width: 100, height: 90 }) as DOMRect; document.body.append(i); return i }
const src = (i: HTMLImageElement) => i.getAttribute('src'), fails = (i: HTMLImageElement) => i.dispatchEvent(new Event('error'))
beforeEach(() => { vi.useFakeTimers(); stop = again() })
afterEach(() => { stop(); vi.useRealTimers(); document.body.innerHTML = ''; vi.restoreAllMocks() })

it('asks again for a picture that failed, at another address, and only then lets it be hidden', () => {
  const i = picture('/api/videos/a/thumb'), hidden = vi.fn(); i.onerror = hidden
  fails(i); expect(hidden).not.toHaveBeenCalled(); expect(src(i)).toBe('/api/videos/a/thumb'); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/a/thumb?again=1')
  fails(i); vi.advanceTimersByTime(8000); expect(src(i)).toBe('/api/videos/a/thumb?again=2'); expect(hidden).not.toHaveBeenCalled(); fails(i); expect(hidden).toHaveBeenCalledTimes(1); vi.advanceTimersByTime(60_000); expect(src(i)).toBe('/api/videos/a/thumb?again=2')
})
it('keeps what the address already asks', () => { const i = picture('/api/thumb?url=x%2Fy'); fails(i); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/thumb?url=x%2Fy&again=1') })
it('leaves a picture alone that shows something else by then, or is gone', () => {
  const i = picture('/api/videos/a/thumb'), j = picture('/api/videos/c/thumb'); fails(i); fails(j); i.setAttribute('src', '/api/videos/b/thumb'); j.remove(); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/b/thumb'); expect(src(j)).toBe('/api/videos/c/thumb')
  fails(i); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/b/thumb?again=1')
})
it('only of UnTube itself', () => { const i = picture('data:image/png;base64,x'), hidden = vi.fn(); i.onerror = hidden; fails(i); expect(hidden).toHaveBeenCalled() })
it('without a connection it waits until there is one', () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false), i = picture('/api/videos/a/thumb'); fails(i); vi.advanceTimersByTime(60_000); expect(src(i)).toBe('/api/videos/a/thumb')
  line.mockReturnValue(true); dispatchEvent(new Event('online')); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/a/thumb?again=1')
})
it('one that stays half loaded in view is asked for again', () => {
  const half = picture('/api/videos/a/thumb', false), whole = picture('/api/videos/b/thumb'), far = picture('/api/videos/c/thumb', false); far.getBoundingClientRect = () => ({ top: 9000, bottom: 9100, left: 0, right: 100, width: 100, height: 100 }) as DOMRect
  vi.advanceTimersByTime(10_000); expect(src(half)).toBe('/api/videos/a/thumb'); vi.advanceTimersByTime(10_000); expect(src(half)).toBe('/api/videos/a/thumb?again=1'); expect(src(whole)).toBe('/api/videos/b/thumb'); expect(src(far)).toBe('/api/videos/c/thumb')
})
