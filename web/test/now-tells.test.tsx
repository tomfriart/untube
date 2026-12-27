/** What a player tells the server while it plays, so that the admins see it: only when somebody signed in, and never in Incognito. */
import { act, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { open as openCinema, ROBIN } from './cinema'
import { film } from './film'
import { openKids } from './kids'
import { server, video, type Call } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import { settle, watch } from './watching'

const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', films: false }, TAB = /^\/api\/now\/[0-9a-z]{8,12}$/
/** What was told, in order: what plays, or 'over'. */
const told = (s: { calls: Call[] }) => s.calls.filter(c => TAB.test(c.path)).map(c => c.method === 'DELETE' ? 'over' : c.body as Record<string, unknown>)
const last = (s: { calls: Call[] }) => told(s).at(-1), some = (more: object) => expect.objectContaining(more) as unknown
const says = (s: { calls: Call[] }, more: object) => waitFor(() => expect(last(s)).toEqual(some(more)))
const SOON = 380
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
const signedIn = async (setup: Parameters<typeof watch>[0] = {}, who: object = NOOR) => { localStorage.setItem('untube_me', JSON.stringify(who)); const s = await watch({ ...setup, answers: { 'GET /api/me': () => who, ...setup.answers } }); s.media.ready(); return s }

describe('telling the server what plays', () => {
  const start = async (what: () => object | null) => { vi.resetModules(); localStorage.setItem('untube_me', JSON.stringify(NOOR)); const s = server([]), { Telling } = await import('../src/player/telling'); vi.useFakeTimers(); return { s, t: new Telling(what as never) } }
  const NOW = { video: 'x', time: 12, duration: 600, paused: false, made: 0 }
  it('once for several changes together, and again every fifteen seconds while it plays', async () => {
    const { s, t } = await start(() => NOW); t.changed(); t.changed(); expect(told(s)).toEqual([]); await vi.advanceTimersByTimeAsync(400); expect(told(s)).toEqual([NOW])
    await vi.advanceTimersByTimeAsync(31_000); expect(told(s)).toHaveLength(3); expect(new Set(s.calls.map(c => c.path)).size).toBe(1)
  })
  it('one that is paused is told once', async () => { const { s, t } = await start(() => ({ ...NOW, paused: true })); t.changed(); await vi.advanceTimersByTimeAsync(60_000); expect(told(s)).toHaveLength(1) })
  it('that it is over is told once, and only when something was told', async () => {
    let now: object | null = null; const { s, t } = await start(() => now); t.over(); t.changed(); await vi.advanceTimersByTimeAsync(1000); expect(told(s)).toEqual([])
    now = NOW; t.changed(); await vi.advanceTimersByTimeAsync(400); t.over(); t.over(); await vi.advanceTimersByTimeAsync(60_000); expect(told(s)).toEqual([NOW, 'over'])
  })
  it('nothing plays any more: that is told too', async () => { let now: object | null = NOW; const { s, t } = await start(() => now); t.changed(); await vi.advanceTimersByTimeAsync(400); now = null; t.changed(); await vi.advanceTimersByTimeAsync(400); expect(told(s)).toEqual([NOW, 'over']) })
  it('a server that does not answer changes nothing here', async () => { const { s, t } = await start(() => NOW); s.down = true; t.changed(); await vi.advanceTimersByTimeAsync(400); s.down = false; await vi.advanceTimersByTimeAsync(15_000); expect(told(s)).toHaveLength(1) })
})

describe('the player', () => {
  it('tells what plays, where it is, and when it rests', async () => {
    const s = await signedIn(); await says(s, { video: 'x', duration: 600, paused: false, made: 0 })
    act(() => s.media.run(30)); act(() => s.media.el().pause()); await says(s, { video: 'x', time: 30, paused: true }); act(() => { s.media.el().currentTime = 200 }); await says(s, { time: 200, paused: true })
    await act(() => s.media.el().play()); await says(s, { time: 200, paused: false })
  })
  it('one that did not begin is not told', async () => { const s = await signedIn({ settings: { autoplay: false } }); await settle(SOON); expect(told(s)).toEqual([]); await act(() => s.media.el().play()); await says(s, { video: 'x', paused: false }) })
  it('at its end, and when one leaves the page, it is over', async () => {
    const s = await signedIn(); await says(s, { video: 'x' }); act(() => s.media.end()); await waitFor(() => expect(last(s)).toBe('over')); await act(() => s.media.el().play()); await says(s, { video: 'x' })
    act(() => { location.hash = '#feed' }); await waitFor(() => expect(last(s)).toBe('over')); const n = told(s).length; await settle(SOON); expect(told(s)).toHaveLength(n)
  })
  it('the next video takes its place, from the same tab', async () => {
    const s = await signedIn(); await says(s, { video: 'x' }); act(() => { location.hash = '#watch/y' }); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('y')); s.media.ready(); await says(s, { video: 'y', paused: false })
    expect(new Set(s.calls.filter(c => TAB.test(c.path)).map(c => c.path)).size).toBe(1)
  })
  it('one that the server makes smaller', async () => { HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const s = await signedIn({ settings: { playback_quality: '480' }, more: { height: 1080 } }); await says(s, { video: 'x', made: 480 }) })
  it('nothing in Incognito, also when that is turned on while it plays', async () => {
    const s = await signedIn(), { settings } = await import('../src/data/library'); await says(s, { video: 'x' })
    act(() => { settings.value = { ...settings.value, incognito: true } }); await waitFor(() => expect(last(s)).toBe('over')); const n = told(s).length; act(() => s.media.el().pause()); await settle(SOON); expect(told(s)).toHaveLength(n)
    act(() => { settings.value = { ...settings.value, incognito: false } }); await says(s, { video: 'x', paused: true })
  })
  it('nothing while nobody signs in', async () => { const s = await watch(); s.media.ready(); act(() => s.media.run(5)); await settle(SOON); expect(told(s)).toEqual([]) })
  it('a film, and the height it is converted to', async () => {
    const s = await openCinema('#films/f1', { answers: { 'GET /api/films/f1': () => film({ picture: { says: '' } }) } }); await waitFor(() => expect(s.media.el()?.getAttribute('src')).toContain('/1080-0/')); s.media.ready(); await says(s, { video: 'f1', duration: 5400, made: 1080 })
  })
  it('a film that comes as it is', async () => { const s = await openCinema('#films/f1'); await waitFor(() => expect(s.media.el()?.getAttribute('src')).toBeTruthy()); s.media.ready(); await says(s, { video: 'f1', made: 0 }) })
  it('a video directly from YouTube', async () => {
    const ID = 'KelpTrain_1', about = { id: ID, title: 'Kelp', channel_id: 'UCkelp', channel_name: 'Steam', duration: 600, view_count: 1, like_count: 1, upload_date: '20261201', description: '', thumbnail: '', sizes: [720], sounds: [{ lang: 'en', original: true }], subtitles: [] }
    localStorage.setItem('untube_me', JSON.stringify(NOOR)); HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const media = fakeMedia(), s = await openApp([video('x')], `#youtube/${ID}`, { settings: { player_mode: 'custom', autoplay: true }, answers: { 'GET /api/me': () => NOOR, [`GET /api/direct/${ID}`]: () => about } })
    await waitFor(() => expect(media.el()?.getAttribute('src')).toBeTruthy()); media.ready(); await says(s, { video: ID, made: 0 })
  })
})

describe('a child', () => {
  it('what it watches is told too, and that it is over', async () => {
    const media = fakeMedia(), s = await openKids(undefined, { hash: '#watch/kelp' }); await waitFor(() => expect(media.el()?.getAttribute('src')).toBeTruthy()); act(() => media.ready()); await says(s, { video: 'kelp', paused: false, made: 0 })
    act(() => media.run(20)); act(() => media.el().pause()); await says(s, { video: 'kelp', time: 20, paused: true }); act(() => { location.hash = '#feed' }); await waitFor(() => expect(last(s)).toBe('over'))
  })
})
