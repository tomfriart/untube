/** What a game keeps of itself: only as it is when nothing is on its way, and never after the end. */
import { describe, expect, it, vi } from 'vitest'
import { keeper, settled } from '../src/games/keep'

const soon = () => new Promise<void>(go => queueMicrotask(() => queueMicrotask(go)))
describe('what a game keeps', () => {
  it('is told once for all that one tap changed', async () => {
    const told = vi.fn(), k = keeper({}, told); k.set('a', 1); k.set('b', [2]); k.set('a', 3); expect(told).not.toHaveBeenCalled(); await soon(); expect(told.mock.calls).toEqual([[{ a: 3, b: [2] }]])
    k.set('a', 3); await soon(); expect(told).toHaveBeenCalledTimes(1) // nothing new
  })
  it('begins with what there was', async () => { const told = vi.fn(), k = keeper({ a: 1 }, told); expect(k.had).toEqual({ a: 1 }); k.set('b', 2); await soon(); expect(told).toHaveBeenLastCalledWith({ a: 1, b: 2 }) })
  it('is not told while something is on its way, and then as it ended', async () => {
    const told = vi.fn(), k = keeper({}, told); k.set('a', 1); k.waits(1); await soon(); expect(told).not.toHaveBeenCalled()
    k.waits(1); k.set('a', 2); k.waits(-1); await soon(); expect(told).not.toHaveBeenCalled(); k.set('a', 3); k.waits(-1); await soon(); expect(told.mock.calls).toEqual([[{ a: 3 }]])
  })
  it('is not told any more once it is closed, also not when what was on its way goes', async () => { const told = vi.fn(), k = keeper({}, told); k.waits(1); k.set('a', 1); k.close(); k.waits(-1); k.set('b', 1); await soon(); expect(told).not.toHaveBeenCalled() })
  it('what was said since is told as well, but not when nothing was done yet', async () => { const told = vi.fn(), k = keeper({}, told); k.again(); await soon(); expect(told).not.toHaveBeenCalled(); k.set('a', 1); await soon(); k.again(); await soon(); expect(told).toHaveBeenCalledTimes(2); const last = vi.fn(), m = keeper({}, last); m.set('a', 2); m.close(); expect(last).toHaveBeenCalledWith({ a: 2 }); m.set('a', 3); await soon(); expect(last).toHaveBeenCalledTimes(1); const back = vi.fn(), l = keeper({ a: 1 }, back); l.again(); await soon(); expect(back).toHaveBeenCalledTimes(1) })
  it('numbers are written short', () => { expect(settled({ a: [1.23456789, .5, 12345678], b: { c: 1 / 3 } })).toEqual({ a: [1.23457, .5, 12345678], b: { c: .333333 } }) })
  it('looks at some things only when the rest is told', async () => { const told = vi.fn(), k = keeper({}, told); let run = 1; k.also('run', () => run); await soon(); expect(told).not.toHaveBeenCalled(); k.set('a', 1); await soon(); run = 7; expect(settled(told.mock.calls[0]![0])).toEqual({ a: 1, run: 7 }) })
})
