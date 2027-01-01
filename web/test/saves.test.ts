/** Games that were left: on the server, and with what it does not know yet on top of that. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server, type Answer } from './library'

const S = '/api/kids/games/saved', of = (g: string) => `/api/kids/games/${g}/saved`, wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
async function at(saved: object = {}, answers: Record<string, Answer> = {}) { vi.resetModules(); const s = server([], { [`GET ${S}`]: () => ({ saved }), ...answers }), saves = await import('../src/games/saves'); return { s, ...saves } }
beforeEach(() => { vi.useFakeTimers(); return () => { vi.useRealTimers() } })

describe('games that were left', () => {
  it('come from the server, and are ready then', async () => { const { s, load, ready, saved } = await at({ puzzle: { level: 3, state: { a: 1 } } }); expect(ready.value).toBe(false); const on = load(4); await on; expect(ready.value).toBe(true); expect(saved('puzzle')).toEqual({ level: 3, state: { a: 1 } }); expect(saved('pairs')).toBeUndefined(); expect(s.sent('GET', S)).toHaveLength(1) })
  it('nobody waits long for a server that is slow', async () => { const { load, ready } = await at({}, { [`GET ${S}`]: () => new Promise(() => {}) }); void load(4); await wait(2000); expect(ready.value).toBe(false); await wait(600); expect(ready.value).toBe(true) })
  it('are told a little later, once for all that happened', async () => {
    const { s, load, put, saved } = await at(); await load(4); put('pairs', 2, () => ({ n: 1 })); put('pairs', 2, () => ({ n: 2 })); expect(saved('pairs')).toEqual({ level: 2, state: { n: 2 } }); await wait(1000); expect(s.sent('PUT', of('pairs'))).toHaveLength(0)
    await wait(5000); expect(s.sent('PUT', of('pairs')).map(c => c.body)).toEqual([{ level: 2, state: { n: 2 } }]); await wait(60_000); expect(s.sent('PUT', of('pairs'))).toHaveLength(1)
  })
  it('are told at once when the game is left', async () => { const { s, load, put, flush } = await at(); await load(4); put('pairs', 2, () => ({ n: 1 })); flush(); await wait(); expect(s.sent('PUT', of('pairs'))).toHaveLength(1); flush(); await wait(6000); expect(s.sent('PUT', of('pairs'))).toHaveLength(1) })
  it('are forgotten, here and there', async () => { const { s, load, forget, saved, flush } = await at({ pairs: { level: 2, state: {} } }); await load(4); forget('pairs'); expect(saved('pairs')).toBeUndefined(); flush(); await wait(); expect(s.sent('DELETE', of('pairs'))).toHaveLength(1); forget('puzzle'); flush(); await wait(); expect(s.sent('DELETE', of('puzzle'))).toHaveLength(0) })
  it('what could not be told is told later, and counts for more than what the server says', async () => {
    let there: unknown = { level: 1, state: { old: 1 } }, ill = true
    const { s, load, put, saved, flush } = await at({}, { [`GET ${S}`]: () => ({ saved: { pairs: there } }), [`PUT ${of('pairs')}`]: ({ body }) => { if (ill) return new Response('{}', { status: 500 }); there = body; return { ok: true } } }); await load(4)
    s.down = true; put('pairs', 2, () => ({ n: 1 })); flush(); await wait(); expect(saved('pairs')!.level).toBe(2)
    s.down = false; await load(4); expect(saved('pairs')).toEqual({ level: 2, state: { n: 1 } }); expect(there).toEqual({ level: 1, state: { old: 1 } })
    ill = false; await load(4); expect(there).toEqual({ level: 2, state: { n: 1 } }); expect(saved('pairs')).toEqual({ level: 2, state: { n: 1 } })
  })
  it('is tried again by itself after a while', async () => { const { s, load, put } = await at(); await load(4); s.down = true; put('pairs', 2, () => ({ n: 1 })); await wait(6000); expect(s.sent('PUT', of('pairs'))).toHaveLength(0); s.down = false; await wait(40_000); expect(s.sent('PUT', of('pairs'))).toHaveLength(1) })
  it('what the server refuses is not sent again and again', async () => { const { s, load, put, flush } = await at({}, { [`PUT ${of('pairs')}`]: () => new Error('too much') }); await load(4); put('pairs', 2, () => ({ n: 1 })); flush(); await wait(120_000); expect(s.sent('PUT', of('pairs'))).toHaveLength(1) })
  it('another child has its own', async () => { const { s, load, saved, put } = await at({ pairs: { level: 1, state: {} } }); await load(4); put('puzzle', 1, () => ({})); await load(5); expect(saved('puzzle')).toBeUndefined(); expect(s.sent('GET', S)).toHaveLength(2) })
  it('nothing is shared with the game that goes on', async () => { const { load, put, saved } = await at(); await load(4); const list = [1, 2, 3]; put('pairs', 1, () => ({ list })); const a = saved('pairs')!.state as { list: number[] }; a.list.push(1); expect((saved('pairs')!.state as { list: number[] }).list).toHaveLength(3) })
  it('a page that closes finishes sending, unless it is too much for that', async () => {
    const { load, put, flush } = await at(); await load(4); const sent = vi.mocked(fetch); put('pairs', 1, () => ({ a: 'x' })); flush(); await wait(); expect(sent.mock.lastCall![1]!.keepalive).toBe(true)
    put('pairs', 1, () => ({ a: 'x'.repeat(70_000) })); flush(); await wait(); expect(sent.mock.lastCall![1]!.keepalive).toBeUndefined()
  })
})
