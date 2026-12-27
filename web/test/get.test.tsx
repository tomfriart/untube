import { act, render, screen, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetGets, useGet } from '../src/data/get'

let answers: ((v: unknown) => void)[], asked: string[], hidden = false
const show = async (on: boolean) => { hidden = !on; await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }) }
beforeEach(() => {
  forgetGets(); answers = []; asked = []; hidden = false
  vi.useFakeTimers({ shouldAdvanceTime: true }); vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => hidden ? 'hidden' : 'visible')
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => new Promise((ok, no) => {
    asked.push(url); init?.signal?.addEventListener('abort', () => no(new DOMException('stopped', 'AbortError')))
    answers.push(v => v instanceof Error ? no(v) : ok(new Response(JSON.stringify(v))))
  })))
})
afterEach(() => { vi.restoreAllMocks() })
let got: ReturnType<typeof useGet<{ n: number }>>
const Show = ({ path, every }: { path: string | null; every?: number | ((now: { n: number }) => number) }) => { got = useGet<{ n: number }>(path, { ...(every && { every }) }); return <p>{got.state.value} {got.data.value?.n}</p> }
const reply = (v: unknown, i = answers.length - 1) => act(async () => { answers[i]!(v); await vi.advanceTimersByTimeAsync(5) })
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('useGet', () => {
  it('loads once and shows the last answer at once the next time', async () => {
    const { unmount } = render(<Show path="/a" />); expect(screen.getByText('loading')).toBeInTheDocument(); await reply({ n: 1 }); expect(screen.getByText('ready 1')).toBeInTheDocument()
    await wait(60000); expect(asked).toEqual(['/a']); unmount()
    render(<Show path="/a" />); expect(screen.getByText('ready 1')).toBeInTheDocument(); await reply({ n: 2 }); expect(screen.getByText('ready 2')).toBeInTheDocument()
  })
  it('never lets an older answer replace a newer one', async () => {
    render(<Show path="/a" />); await act(async () => { void got.reload() }); await reply({ n: 2 }, 1); await reply({ n: 1 }, 0); expect(screen.getByText('ready 2')).toBeInTheDocument()
  })
  it('asks again for as long as the answer says so', async () => {
    const every = ({ n }: { n: number }) => n < 3 ? 1000 : 0; render(<Show path="/a" every={every} />); await reply({ n: 1 }); await wait(1100); expect(asked).toHaveLength(2); await wait(5000); expect(asked).toHaveLength(2); await reply({ n: 2 }); await wait(1100); expect(asked).toHaveLength(3); await reply({ n: 3 }); await wait(9000); expect(asked).toHaveLength(3)
  })
  it('goes on after an answer that did not come, and when one looks again', async () => {
    const every = ({ n }: { n: number }) => n < 3 ? 1000 : 0; render(<Show path="/a" every={every} />); await reply({ n: 1 }); await wait(1100); await reply(new Error('x')); await wait(1100); expect(asked).toHaveLength(3); await reply({ n: 2 }); await show(false); await wait(3000); expect(asked).toHaveLength(3); await show(true); expect(asked).toHaveLength(4)
  })
  it('takes an answer that came another way, and goes on from there', async () => {
    const every = ({ n }: { n: number }) => n < 3 ? 1000 : 0; render(<Show path="/a" every={every} />); await reply({ n: 9 }); await wait(5000); expect(asked).toHaveLength(1); await act(async () => { void got.reload() }); await act(async () => { got.take({ n: 1 }) }); expect(screen.getByText('ready 1')).toBeInTheDocument()
    await reply({ n: 8 }); expect(screen.getByText('ready 1')).toBeInTheDocument(); await wait(1100); expect(asked).toHaveLength(3); await reply({ n: 3 }); expect(screen.getByText('ready 3')).toBeInTheDocument()
  })
  it('asks again on a timer, one at a time, and not while hidden', async () => {
    render(<Show path="/a" every={10000} />); await wait(30000); expect(asked).toHaveLength(1)
    await reply({ n: 1 }); await wait(10100); expect(asked).toHaveLength(2); await reply({ n: 2 })
    await show(false); await wait(60000); expect(asked).toHaveLength(2); await show(true); expect(asked).toHaveLength(3)
  })
  it('keeps what it has when asking again fails, and tries again', async () => {
    render(<Show path="/a" every={20000} />); await reply({ n: 1 }); await wait(20100); await reply(new TypeError('offline')); expect(screen.getByText('ready 1')).toBeInTheDocument()
    await wait(20100); await reply({ n: 3 }); expect(screen.getByText('ready 3')).toBeInTheDocument()
  })
  it('says when nothing could be loaded, and tries again by itself', async () => {
    render(<Show path="/a" />); await reply(new TypeError('offline')); expect(screen.getByText('failed')).toBeInTheDocument(); await wait(5100); await reply({ n: 1 }); expect(screen.getByText('ready 1')).toBeInTheDocument()
  })
  it('stops when the page is left', async () => {
    const { unmount } = render(<Show path="/a" every={5000} />); await reply({ n: 1 }); unmount(); await wait(30000); await show(true); expect(asked).toHaveLength(1)
  })
  it('asks for nothing without an address, and for the new one when it changes', async () => {
    const { rerender } = render(<Show path={null} />); expect(asked).toEqual([]); rerender(<Show path="/a" />); rerender(<Show path="/b" />); await waitFor(() => expect(asked).toEqual(['/a', '/b'])); await reply({ n: 5 }); expect(screen.getByText('ready 5')).toBeInTheDocument()
  })
})
