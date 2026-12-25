import { afterEach, beforeEach, expect, it, vi } from 'vitest'
vi.mock('../src/lib/screen', () => ({ ios: true }))
import { startSettling } from '../src/lib/settle'

const eye = Object.assign(new EventTarget(), { offsetTop: 0, offsetLeft: 0, scale: 1, height: 797 }), went = vi.fn()
const at = (y: number, x = 0) => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); Object.defineProperty(window, 'scrollX', { value: x, configurable: true }) }
let stop: () => void
beforeEach(() => {
  vi.useFakeTimers(); went.mockReset(); at(0); Object.assign(eye, { offsetTop: 0, offsetLeft: 0, scale: 1 }); document.body.innerHTML = '<input><input type="checkbox">'
  vi.stubGlobal('visualViewport', eye); vi.stubGlobal('scrollTo', (...a: number[]) => { went(...a); if (a[1] === 0) { at(0); eye.offsetTop = 0 } }); stop = startSettling()
})
afterEach(() => { stop(); vi.unstubAllGlobals(); vi.useRealTimers() })

it('puts the page back that the keyboard left shifted', () => {
  at(180); document.querySelector('input')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); vi.advanceTimersByTime(1500); expect(went).toHaveBeenLastCalledWith(0, 0)
})
it('also when only what one sees of it is shifted, which going to where it already is does not change', () => {
  eye.offsetTop = 24; eye.dispatchEvent(new Event('resize')); vi.advanceTimersByTime(1500); expect(went.mock.calls.slice(0, 2)).toEqual([[0, 1], [0, 0]]); expect(document.documentElement.style.height).toBe('')
})
it.each(['orientationchange', 'pageshow'])('looks after %s, and once more when iOS is ready with it', name => {
  window.dispatchEvent(new Event(name)); vi.advanceTimersByTime(100); expect(went).not.toHaveBeenCalled(); at(47); vi.advanceTimersByTime(1500); expect(went).toHaveBeenLastCalledWith(0, 0)
})
it('leaves it alone while somebody types, and where nothing is wrong', () => {
  eye.dispatchEvent(new Event('resize')); vi.advanceTimersByTime(1500); expect(went).not.toHaveBeenCalled()
  document.querySelector('input')!.focus(); at(180); eye.dispatchEvent(new Event('resize')); vi.advanceTimersByTime(1500); expect(went).not.toHaveBeenCalled()
  document.querySelector<HTMLInputElement>('[type=checkbox]')!.focus(); vi.advanceTimersByTime(1500); expect(went).toHaveBeenLastCalledWith(0, 0)
})
