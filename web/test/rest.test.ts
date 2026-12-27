import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Page } from '../src/shell/pages'

let loaded: string[], shown: 'visible' | 'hidden'
beforeEach(() => { vi.useFakeTimers(); loaded = []; shown = 'visible'; vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => shown) })
afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'connection') })
async function start(fail = '') {
  vi.resetModules(); const { PAGES } = await import('../src/shell/pages'), { loadRest } = await import('../src/shell/rest')
  for (const name of Object.keys(PAGES) as (keyof typeof PAGES)[]) PAGES[name] = async () => { loaded.push(name); if (name === fail) throw new Error('offline'); return (() => null) as Page }
  return loadRest()
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

it('fetches the other pages one after the other, the video first', async () => { await start(); expect(loaded).toEqual([]); await pass(2000); expect(loaded[0]).toBe('watch'); await pass(10_000); expect([...loaded].sort()).toEqual(['browse', 'dashboard', 'feed', 'later', 'library', 'playlist', 'rejected', 'settings', 'watch', 'youtube']); expect(new Set(loaded).size).toBe(loaded.length) })
it('waits while the app is hidden', async () => { shown = 'hidden'; await start(); await pass(20_000); expect(loaded).toEqual([]); shown = 'visible'; document.dispatchEvent(new Event('visibilitychange')); await pass(12_000); expect(loaded).toHaveLength(10) })
it('leaves it when data should be saved', async () => { Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); await start(); await pass(20_000); expect(loaded).toEqual([]) })
it('stops when there is no connection, and when it is told to', async () => { await start('dashboard'); await pass(20_000); expect(loaded.at(-1)).toBe('dashboard'); loaded = []; const stop = await start(); await pass(1600); stop(); const n = loaded.length; await pass(20_000); expect(loaded).toHaveLength(n) })
