import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/preact'
import { afterAll, afterEach, vi } from 'vitest'

// The first test of a file also loads the whole app, on a machine that may be busy.
configure({ asyncUtilTimeout: 3000 })
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers() })
// Preact ends effects a moment later, with a timer. On a slow machine that came after the page of the test was gone.
afterAll(() => new Promise(r => setTimeout(r, 100)))

/** A device whose colour preference and screen tests can choose. */
export function fakeDevice(dark: boolean, phone = false) {
  const listeners = new Set<() => void>()
  const query = { matches: dark, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) }
  window.matchMedia = ((q: string) => q.includes('color-scheme') ? query : { matches: q.includes('max-width') && phone, addEventListener() {}, removeEventListener() {} }) as unknown as typeof window.matchMedia
  return { set(d: boolean) { query.matches = d; listeners.forEach(f => f()) } }
}
fakeDevice(false)
/** Nothing can be drawn here; jsdom writes a line about it each time. */
HTMLCanvasElement.prototype.getContext = () => null
/** The browser itself, with something else in it: it can still be asked everything it knows, which an object made after it refuses. */
export const navigatorWith = (more: Record<string, unknown>) => new Proxy(navigator, { has: (is, k) => k in more || k in is, get: (is, k) => { if (k in more) return more[k as string]; const v: unknown = Reflect.get(is, k, is); return typeof v === 'function' ? (v.bind(is) as unknown) : v } })
