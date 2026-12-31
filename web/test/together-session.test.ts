import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Playback } from '../src/player/playback'
import { party } from '../src/together/now'
import { Session, share, type Seat } from '../src/together/session'
import type { State } from '../src/together/talk'
import { messages } from '../src/ui/Toast'

type Sent = { path: string; body: Record<string, unknown>; keepalive?: boolean | undefined; answer: (status: number, body?: unknown) => void }
let sent: Sent[], now: number, session: Session
const state = (more: Partial<State> = {}): State => ({ t: 1, n: 1, video: { id: 'boat', kind: 'video', title: 'The boat', duration: 600 }, at: 0, paused: true, waits: false, rate: 1, looking: false, quiet: 0, may: true, you: 2, host: 1, people: [], said: null, ...more })
const begin = (how: Seat['how'] = 'guest') => { session = new Session({ code: 'CODE', seat: 'SEAT', how, link: '' }); return session }
const wait = (ms: number) => { now += ms; return vi.advanceTimersByTimeAsync(ms) }
/** A player with a video in it, as far as the session looks at it. */
const player = (id = 'boat') => {
  const el = { paused: true, currentTime: 0, playbackRate: 1, play: vi.fn(() => { el.paused = false; return Promise.resolve() }), pause: vi.fn(() => { el.paused = true }) }, p = new Playback()
  p.el = el as unknown as HTMLVideoElement; p.video.value = { id } as never; p.duration.value = 600; vi.spyOn(p, 'ready', 'get').mockReturnValue(true)
  return { p, el }
}
beforeEach(() => {
  vi.useFakeTimers(); messages.value = []; sent = []; now = 1000; vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => new Promise((yes, no) => { sent.push({ path, body: how.body ? JSON.parse(how.body as string) : {}, keepalive: how.keepalive, answer: (status, body) => status ? yes({ status, json: () => body === undefined ? Promise.reject(new Error('no json')) : Promise.resolve(body) }) : no(new Error('no connection')) }) }))
})
afterEach(() => { session.leave(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('a party on a page', () => {
  it('asks at once how it is, and again a second after the answer', async () => {
    begin(); expect(sent.map(s => [s.path, s.body])).toEqual([['/together/CODE/SEAT/now', {}]]); await wait(3000); expect(sent).toHaveLength(1)
    sent[0]!.answer(200, state({ paused: false })); await wait(0); expect(session.state.value?.n).toBe(1); await wait(999); expect(sent).toHaveLength(1); await wait(1); expect(sent).toHaveLength(2)
  })
  it.each([['rests', { paused: true }], ['waits', { paused: false, waits: true }]])('asks twice as often while it %s, so that all begin at about the same moment', async (_, how) => { begin(); sent[0]!.answer(200, state(how)); await wait(499); expect(sent).toHaveLength(1); await wait(1); expect(sent).toHaveLength(2) })
  it('counts the time that the answer was on its way', async () => {
    begin(); const { p, el } = player(); session.tie(p); await wait(400); sent[0]!.answer(200, state({ at: 100, paused: false })); await wait(0); expect(el.currentTime).toBeCloseTo(100.2, 5); expect(el.play).toHaveBeenCalledOnce()
  })
  it('tells at once what somebody does, and does not listen to what was asked before that', async () => {
    begin(); const { p, el } = player(); session.tie(p); sent[0]!.answer(200, state({ paused: false })); await wait(0); await wait(1000); expect(sent).toHaveLength(2)
    el.paused = true; el.currentTime = 1; p.tied!.paused(); await wait(200); expect(sent[2]!.body).toEqual({ did: { what: 'pause', at: 1, video: 'boat' } })
    sent[1]!.answer(200, state({ t: 2, paused: false, at: 1 })); await wait(0); expect(el.play, 'it is not undone').toHaveBeenCalledOnce()
    sent[2]!.answer(200, state({ t: 3, n: 2, paused: true, at: 1 })); await wait(0); expect(session.state.value?.n).toBe(2)
  })
  it('does not go back to an answer that was given earlier', async () => { begin(); session.did({ what: 'may', may: false }); await wait(0); sent[1]!.answer(200, state({ t: 5, n: 7 })); await wait(0); sent[0]!.answer(200, state({ t: 4 })); await wait(0); expect(session.state.value?.n).toBe(7) })
  it('tells what somebody does in the order they did it', async () => {
    begin(); session.did({ what: 'may', may: false }); session.did({ what: 'may', may: true }); await wait(0); expect(sent.map(s => s.body.did)).toEqual([undefined, { what: 'may', may: false }])
    sent[1]!.answer(200, state({ t: 2, may: false })); await wait(0); expect(session.state.value).toBeNull(); expect(sent[2]!.body.did).toEqual({ what: 'may', may: true }); sent[2]!.answer(200, state({ t: 3 })); await wait(0); expect(session.state.value?.may).toBe(true)
  })
  it('the host says how it is with the player, and without one that there is none', async () => {
    begin('host'); await wait(999); expect(sent, 'the player is on its way').toHaveLength(0); await wait(1); expect(sent[0]!.body).toEqual({ video: null, away: false }); sent[0]!.answer(200, state()); await wait(0)
    const { p, el } = player(); el.currentTime = 42; const untie = session.tie(p); await wait(0); expect(sent[1]!.body, 'at once').toEqual({ n: 1, video: 'boat', at: 42, paused: true, waits: false, rate: 1, size: 0, away: false })
    sent[1]!.answer(200, state()); await wait(0); untie(); await wait(0); expect(sent[2]!.body).toEqual({ video: null, away: false })
  })
  it('says so when nobody looks at the page of the host', async () => {
    begin('host'); await wait(1000); sent[0]!.answer(200, state()); await wait(0); const seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); document.dispatchEvent(new Event('visibilitychange')); await wait(0)
    expect([sent[1]!.body, sent[1]!.keepalive]).toEqual([{ video: null, away: true }, true]); seen.mockRestore(); document.dispatchEvent(new Event('visibilitychange')); await wait(0); expect(sent[2]!.body).toEqual({ video: null, away: false })
  })
  it('says after three times without an answer that there is no connection, and goes on asking', async () => {
    begin(); for (let i = 0; i < 3; i++) { expect(session.lost.value).toBe(false); sent[i]!.answer(i === 1 ? 502 : 0); await wait(0); await wait(1000) }
    expect(session.lost.value).toBe(true); sent[3]!.answer(200, state()); await wait(0); expect(session.lost.value).toBe(false)
  })
  it.each([[404, { over: true }, 'over'], [403, { out: true }, 'out'], [409, { full: true }, 'full']] as const)('ends when the answer is %i', async (status, body, why) => {
    begin(); const { p } = player(); session.tie(p); sent[0]!.answer(status, body); await wait(0); expect(session.end.value).toBe(why); await wait(5000); expect(sent).toHaveLength(1); expect(p.tied).toBeUndefined()
  })
  it('leaves when the page is closed, once', async () => { begin(); dispatchEvent(new Event('pagehide')); expect([sent[1]!.path, sent[1]!.keepalive]).toEqual(['/together/CODE/SEAT/out', true]); session.leave(); await wait(5000); expect(sent).toHaveLength(2); expect(session.end.value).toBe('left') })
  it('who may not pause hears so, and may when the host says so', async () => {
    begin(); const { p, el } = player(); session.tie(p); sent[0]!.answer(200, state({ may: false })); await wait(0); p.play(); expect([el.play.mock.calls.length, session.refused.value]).toEqual([0, 1]); p.seek(30); expect([el.currentTime, session.refused.value]).toEqual([0, 2])
    await wait(1000); sent[1]!.answer(200, state({ t: 2, may: true })); await wait(0); p.play(); expect([el.play.mock.calls.length, session.refused.value]).toEqual([1, 2])
  })
  it('a tap may always start what the browser did not want to play', async () => {
    begin(); const { p, el } = player(); el.play.mockImplementationOnce(() => Promise.reject(new Error('no tap'))); session.tie(p); sent[0]!.answer(200, state({ may: false, paused: false })); await wait(0); expect([session.blocked, el.play.mock.calls.length]).toEqual([true, 1])
    p.play(); expect([el.play.mock.calls.length, session.refused.value]).toEqual([2, 0]); p.tied!.played(); expect(session.blocked).toBe(false); p.pause(); expect([el.pause.mock.calls.length, session.refused.value]).toEqual([0, 1])
  })
  it('the host may everything, and nobody asks a player that is not tied any more', async () => {
    begin('host'); const { p } = player(); const untie = session.tie(p); sent.at(-1)!.answer(200, state({ may: false })); await wait(0); expect(p.may).toBeUndefined(); untie(); session.leave()
    begin(); const other = player().p, loose = session.tie(other); expect(other.may).toBeTypeOf('function'); loose(); expect(other.may).toBeUndefined()
  })
  it('knows whether a player goes along', () => { begin('host'); expect(session.tied).toBe(false); const untie = session.tie(player().p); expect(session.tied).toBe(true); untie(); expect(session.tied).toBe(false) })
})

describe('sharing from a page', () => {
  const SEAT: Seat = { code: 'CODE', seat: 'SEAT', how: 'host', link: '' }
  it('goes on wherever one goes, until it is over', async () => {
    share(SEAT); session = party.value!; expect(session.host).toBe(true); await wait(1000); sent[0]!.answer(404, { over: true }); await wait(0); expect(party.value).toBeNull(); expect(messages.value.map(m => m.text)).toEqual(['Watching together is over'])
  })
  it('says nothing about it when one stops it oneself', () => { share(SEAT); session = party.value!; session.leave(); expect(party.value).toBeNull(); expect(session.end.value).toBe('left'); expect(messages.value).toEqual([]) })
  it('another one takes its place', () => { share(SEAT); const first = party.value!; share({ ...SEAT, code: 'NEXT' }); session = party.value!; expect(first.end.value).toBe('left'); expect(session.at.code).toBe('NEXT') })
})
