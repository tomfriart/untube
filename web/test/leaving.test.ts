/** What belongs to leaving is fetched when it is needed: whoever leaves never waits long for it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Card } from '../src/data/me'

const FINN = { id: 5, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0 } as unknown as Card
const load = () => import('../src/shell/leaving')
beforeEach(() => { vi.resetModules() })
afterEach(() => { vi.doUnmock('../src/shell/away') })

describe('leaving', () => {
  it('goes the way of the curtain', async () => { const away = vi.fn((then: () => unknown) => { then(); return Promise.resolve() }), then = vi.fn(); vi.doMock('../src/shell/away', () => ({ away })); await (await load()).leaving(then); expect(away).toHaveBeenCalledTimes(1); expect(then).toHaveBeenCalledTimes(1) })
  it('without it when it cannot be fetched', async () => { vi.doMock('../src/shell/away', () => { throw new Error('no connection') }); const then = vi.fn(); await (await load()).leaving(then); expect(then).toHaveBeenCalledTimes(1) })
  it('without it when that takes too long', async () => { vi.doMock('../src/shell/away', () => new Promise(() => {})); const then = vi.fn(), l = await load(); await l.leaving(then); expect(then).toHaveBeenCalledTimes(1); await expect(l.crossing(FINN, null)).resolves.toBeUndefined() }, 3000)
})
