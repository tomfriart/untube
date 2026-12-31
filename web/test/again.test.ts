import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { again } from '../src/lib/again'

let stop = () => {}
const picture = (src: string, done = true) => { const i = document.createElement('img'); i.setAttribute('src', src); Object.defineProperty(i, 'complete', { configurable: true, get: () => done }); i.getBoundingClientRect = () => ({ top: 10, bottom: 100, left: 0, right: 100, width: 100, height: 90 }) as DOMRect; document.body.append(i); return i }
const src = (i: HTMLImageElement) => i.getAttribute('src'), fails = (i: HTMLImageElement) => i.dispatchEvent(new Event('error')), comes = (i: HTMLImageElement) => i.dispatchEvent(new Event('load'))
const sleeps = (hidden: boolean) => { vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden); document.dispatchEvent(new Event('visibilitychange')) }
beforeEach(() => { vi.useFakeTimers(); stop = again() })
afterEach(() => { stop(); vi.useRealTimers(); document.body.innerHTML = ''; vi.restoreAllMocks() })

it('asks again for a picture that failed, at another address, and only then lets it be hidden', () => {
  const i = picture('/api/videos/a/thumb'), hidden = vi.fn(); i.onerror = hidden
  fails(i); expect(hidden).not.toHaveBeenCalled(); expect(src(i)).toBe('/api/videos/a/thumb'); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/a/thumb?again=1')
  fails(i); vi.advanceTimersByTime(8000); expect(src(i)).toBe('/api/videos/a/thumb?again=2'); fails(i); vi.advanceTimersByTime(30_000); expect(src(i)).toBe('/api/videos/a/thumb?again=3'); expect(hidden).not.toHaveBeenCalled(); fails(i); expect(hidden).toHaveBeenCalledTimes(1); vi.advanceTimersByTime(60_000); expect(src(i)).toBe('/api/videos/a/thumb?again=3')
})
it('keeps what the address already asks', () => { const i = picture('/api/thumb?url=x%2Fy'); fails(i); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/thumb?url=x%2Fy&again=1') })
it('leaves a picture alone that shows something else by then, or is gone', () => {
  const i = picture('/api/videos/a/thumb'), j = picture('/api/videos/c/thumb'); fails(i); fails(j); i.setAttribute('src', '/api/videos/b/thumb'); j.remove(); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/b/thumb'); expect(src(j)).toBe('/api/videos/c/thumb')
  fails(i); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/b/thumb?again=1')
})
it('also with the whole address', () => { const i = picture(`${location.origin}/assets/boat.svg`), hidden = vi.fn(); i.onerror = hidden; fails(i); vi.advanceTimersByTime(2000); expect(src(i)).toBe(`${location.origin}/assets/boat.svg?again=1`); expect(hidden).not.toHaveBeenCalled() })
it('only of UnTube itself', () => { const far = picture('https://i.example.com/x.jpg'), gone = vi.fn(); far.onerror = gone; fails(far); expect(gone).toHaveBeenCalled() })
it('nor of what is in the page', () => { const i = picture('data:image/png;base64,x'), hidden = vi.fn(); i.onerror = hidden; fails(i); expect(hidden).toHaveBeenCalled() })
it('without a connection it waits until there is one', () => {
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false), i = picture('/api/videos/a/thumb'); fails(i); vi.advanceTimersByTime(60_000); expect(src(i)).toBe('/api/videos/a/thumb')
  line.mockReturnValue(true); dispatchEvent(new Event('online')); vi.advanceTimersByTime(2000); expect(src(i)).toBe('/api/videos/a/thumb?again=1')
})
it('one that stays half loaded in view is asked for again, but a slow line gets its time', () => {
  const half = picture('/api/videos/a/thumb', false), whole = picture('/api/videos/b/thumb'), far = picture('/api/videos/c/thumb', false); far.getBoundingClientRect = () => ({ top: 9000, bottom: 9100, left: 0, right: 100, width: 100, height: 100 }) as DOMRect
  vi.advanceTimersByTime(40_000); expect(src(half)).toBe('/api/videos/a/thumb'); vi.advanceTimersByTime(20_000); expect(src(half)).toBe('/api/videos/a/thumb?again=1'); expect(src(whole)).toBe('/api/videos/b/thumb'); expect(src(far)).toBe('/api/videos/c/thumb')
})
it('as long as others come in it only waits for its turn', () => {
  const half = picture('/api/videos/a/thumb', false), other = picture('/api/videos/b/thumb'); for (let i = 0; i < 8; i++) { vi.advanceTimersByTime(20_000); comes(other) }
  expect(src(half)).toBe('/api/videos/a/thumb'); vi.advanceTimersByTime(60_000); expect(src(half)).toBe('/api/videos/a/thumb?again=1')
})
it('after the device slept nothing comes in any more: then it goes quicker', () => {
  const half = picture('/api/videos/a/thumb', false); vi.advanceTimersByTime(10_000); sleeps(true); vi.advanceTimersByTime(60_000); expect(src(half)).toBe('/api/videos/a/thumb')
  sleeps(false); vi.advanceTimersByTime(20_000); expect(src(half)).toBe('/api/videos/a/thumb?again=1')
})
it('what was given up is asked for once more when the device wakes up or is online again, and can be seen again', () => {
  const i = picture('/api/videos/a/thumb'); i.onerror = () => { i.style.visibility = 'hidden' }; for (const wait of [2000, 8000, 30_000]) { fails(i); vi.advanceTimersByTime(wait) } fails(i); expect(i.style.visibility).toBe('hidden')
  sleeps(true); sleeps(false); expect(src(i)).toBe('/api/videos/a/thumb?again=4'); expect(i.style.visibility).toBe(''); fails(i); expect(i.style.visibility).toBe('hidden') // still not there
  vi.advanceTimersByTime(60_000); expect(src(i)).toBe('/api/videos/a/thumb?again=4'); dispatchEvent(new Event('online')); expect(src(i)).toBe('/api/videos/a/thumb?again=5'); comes(i); expect(i.style.visibility).toBe('')
  sleeps(true); sleeps(false); expect(src(i)).toBe('/api/videos/a/thumb?again=5')
})
it('also one that was taken away with `hidden`', () => {
  const i = picture('/api/kids/videos/a/picture'); i.onerror = () => { i.hidden = true }; for (const wait of [2000, 8000, 30_000]) { fails(i); vi.advanceTimersByTime(wait) } fails(i); expect(i.hidden).toBe(true); sleeps(true); sleeps(false); expect(i.hidden).toBe(false)
})
it('says when a picture is whole, and until then its place shows only its colour', () => {
  const i = picture('/api/videos/a/thumb', false); expect(i.dataset.whole).toBeUndefined(); comes(i); expect(i.dataset.whole).toBe('')
  const css = readFileSync('src/styles/base.css', 'utf8'); expect(css).toMatch(/img:is\(\[src\^="\/api\/"\], \[src\^="\/together\/"\]\):not\(\[data-whole\]\) \{ opacity: 0 \}/)
})
it('one that was there before anybody listened is whole too', () => { const i = picture('/api/videos/a/thumb'); Object.defineProperty(i, 'naturalWidth', { value: 720 }); vi.advanceTimersByTime(10_000); expect(i.dataset.whole).toBe('') })
