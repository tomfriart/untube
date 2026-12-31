/** Being asked to watch along, and the page on which one does. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film } from './film'
import { refuse, video, type Answer } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import { party, ROBIN, SAM, said } from './together'
import type { OfFilm, OfVideo } from '../src/together/source'

const CARD = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, ME = { ...CARD, id: 3, name: 'Sam', role: 'member', pin: 0, asks: false, password_at: '', shared: false, others: [CARD] }
const BOAT: OfVideo = { id: 'boat', kind: 'video', title: 'Restoring a rowing boat', duration: 600, mine: false, of: 'Harbour Workshop', height: 1080, codec: 'h264', subtitles: [] }, KITE: OfVideo = { ...BOAT, id: 'kite', title: 'How to sew a kite' }
const ASKED = { code: 'CODE', from: CARD, video: { id: 'boat', kind: 'video', title: 'Restoring a rowing boat', duration: 600 }, since: 300 }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name })), title = (name: string) => screen.findByRole('heading', { level: 1, name }), strip = () => screen.findByRole('region', { name: 'Watching together' })
let room: ReturnType<typeof party>, media: ReturnType<typeof fakeMedia>
const open = async (hash = '#feed', answers: Record<string, Answer> = {}, more: { phone?: boolean } = {}) => {
  localStorage.setItem('untube_me', JSON.stringify(ME)); media = fakeMedia(); room ??= party({ you: 2, people: [ROBIN, SAM] })
  return openApp([video('x')], hash, { ...more, settings: { player_mode: 'custom' }, answers: { 'GET /api/me': () => ME, ...room.answers, 'POST /api/together/CODE/in': () => ({ seat: 'SEAT' }), 'GET /together/CODE/SEAT/video': () => room.now.video.id === 'kite' ? KITE : BOAT, ...answers } })
}
const ask = async (invites: unknown[] = [ASKED]) => { const { invites: all } = await import('../src/data/library'); act(() => { all.value = invites as never }) }
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); room = party({ you: 2, people: [ROBIN, SAM] }) })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('asked', () => {
  const invite = () => screen.findByRole('region', { name: 'Robin asks you to watch along' })
  it('stands on top of the feed, and leads there', async () => {
    await open(); await ask(); const box = within(await invite()); expect(box.getByText('Restoring a rowing boat')).toBeTruthy(); expect(box.getByText('Started 5 min ago')).toBeTruthy(); expect(document.querySelector('.tog-ask img')!.getAttribute('src')).toBe('/api/together/CODE/picture?w=720')
    await userEvent.click(box.getByRole('button', { name: 'Watch along' })); expect(location.hash).toBe('#together/CODE'); expect(await title('Restoring a rowing boat')).toBeTruthy()
  })
  it('not now', async () => { const s = await open(); await ask(); await userEvent.click(within(await invite()).getByRole('button', { name: 'Not now' })); await waitFor(() => expect(screen.queryByRole('region', { name: 'Robin asks you to watch along' })).toBeNull()); expect(s.sent('DELETE', '/api/together/CODE')).toHaveLength(1) })
  it('is told once on another page', async () => {
    const changes = { topics: {}, counts: { new: {}, later: 0, rejected: 0 }, downloads: [], together: [ASKED] }, s = await open('#watch-later', { 'GET /api/changes': () => changes }), { startSync, refreshNow } = await import('../src/data/sync'), stop = startSync()
    const text = await screen.findByText('Robin asks you to watch along', { selector: '.toast span' }); const asked = () => s.sent('GET', '/api/changes').length, before = asked(); refreshNow(); await waitFor(() => expect(asked()).toBeGreaterThan(before)); expect(screen.getAllByText('Robin asks you to watch along', { selector: '.toast span' })).toHaveLength(1)
    await userEvent.click(within(text.parentElement!).getByRole('button', { name: 'Watch along' })); expect(location.hash).toBe('#together/CODE'); stop()
  })
  it('is not told where it stands', async () => { await open('#feed', { 'GET /api/changes': () => ({ topics: {}, counts: { new: {}, later: 0, rejected: 0 }, downloads: [], together: [ASKED] }) }); const { startSync } = await import('../src/data/sync'), stop = startSync(); await invite(); expect(document.querySelector('.toast')).toBeNull(); stop() })
})

describe('watching along', () => {
  const start = async (answers: Record<string, Answer> = {}) => { const s = await open('#together/CODE', answers); await title('Restoring a rowing boat'); await waitFor(() => expect(media.el().getAttribute('src')).toBeTruthy()); media.ready(); await strip(); return s }
  it('plays what plays there, at the same moment', async () => {
    room.now = { ...room.now, at: 120, paused: false }; await start(); expect(media.el().getAttribute('src')).toBe('/together/CODE/SEAT/boat/file'); await waitFor(() => expect([Math.round(media.el().currentTime), media.el().paused]).toEqual([120, false])); expect(within(await strip()).getByText('Watching with Robin')).toBeTruthy(); expect(screen.getByText('Harbour Workshop')).toBeTruthy()
    act(() => { room.hear({ n: 2, paused: true, at: 130, said: said(ROBIN, 'pause') }) }); await waitFor(() => expect([media.el().currentTime, media.el().paused]).toEqual([130, true])); expect(await screen.findByText('Robin pressed pause', { selector: '.tog-said span' })).toBeTruthy()
  })
  it('comes along to another video', async () => {
    await start(); act(() => { room.hear({ n: 2, video: { ...room.now.video, id: 'kite', title: 'How to sew a kite' }, said: said(ROBIN, 'video') }) }); await title('How to sew a kite'); await waitFor(() => expect(media.el().getAttribute('src')).toBe('/together/CODE/SEAT/kite/file')); expect(screen.getAllByRole('region', { name: 'Watching together' })).toHaveLength(1)
  })
  it('asks again when the next one is not there yet', async () => {
    let there = false; await start({ 'GET /together/CODE/SEAT/video': () => room.now.video.id === 'boat' ? BOAT : there ? KITE : refuse(404, { error: 'Not found' }) }); vi.useFakeTimers({ shouldAdvanceTime: true }); act(() => { room.hear({ n: 2, video: { ...room.now.video, id: 'kite', title: 'How to sew a kite' } }) }); await title('How to sew a kite'); expect(media.el().getAttribute('src')).toContain('boat')
    there = true; await act(async () => { await vi.advanceTimersByTimeAsync(2500) }); expect(media.el().getAttribute('src')).toContain('kite')
  })
  it('was taken out', async () => { await start(); act(() => { room.end = [403, { out: true }]; room.hear({}) }); expect(await screen.findByText('You were taken out')).toBeTruthy(); expect(screen.getByText('Robin did that. The others go on.')).toBeTruthy() })
  it('leaves by the button, and by going elsewhere', async () => { await start(); await userEvent.click(within(await strip()).getByRole('button', { name: 'Leave' })); expect(location.hash).toBe('#feed'); expect(room.left).toBe(1); await waitFor(() => expect(screen.queryByRole('region', { name: 'Watching together' })).toBeNull()); await title('Feed'); const { go } = await import('../src/shell/router'); act(() => go({ page: 'together', id: 'CODE' })); await strip(); act(() => go({ page: 'later' })); await title('Watch Later'); await waitFor(() => expect(room.left).toBe(2)) })
  it('is over', async () => {
    await start({ 'GET /together/CODE/SEAT/video': () => ({ ...BOAT, mine: true }) }); act(() => { room.end = [404, { over: true }]; room.hear({}) }); expect(await screen.findByText('It is over')).toBeTruthy(); expect(screen.getByText('Robin stopped, or closed the page.')).toBeTruthy(); expect(document.querySelector('video')).toBeNull()
    expect(screen.getByRole('link', { name: 'Go to the feed' })).toHaveAttribute('href', '#feed'); expect(screen.getByRole('link', { name: 'Watch the rest alone' })).toHaveAttribute('href', '#watch/boat')
  })
  it('one that is not there any more', async () => { await open('#together/CODE', { 'POST /api/together/CODE/in': () => refuse(404, { error: 'It is over.', over: true }) }); expect(await screen.findByText('It is over')).toBeTruthy(); expect(screen.queryByRole('link', { name: 'Watch the rest alone' })).toBeNull() })
  it('no room, and no answer', async () => {
    let answer: () => unknown = () => refuse(409, { error: 'There is no room any more.', full: true }); await open('#together/CODE', { 'POST /api/together/CODE/in': () => answer() }); expect(await screen.findByText('There is no room any more.')).toBeTruthy(); answer = () => ({ seat: 'SEAT' }); await press('Try again'); expect(await title('Restoring a rowing boat')).toBeTruthy()
  })
  it('what is up to the host is dim, and a try says so', async () => {
    room.now = { ...room.now, may: false }; await start(); expect(document.querySelector('.stage')!.classList.contains('tog-shut')).toBe(true); act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true })) }); expect(await screen.findByText('Only Robin can pause and jump', { selector: '.tog-said span' })).toBeTruthy(); expect(media.el().paused).toBe(true)
  })
  it('a film', async () => {
    const f = film(), got = { ...f, kind: 'film', mine: false } as unknown as OfFilm; room.now = { ...room.now, video: { id: 'f1', kind: 'film', title: 'The night train', duration: 5400 } }; HTMLMediaElement.prototype.canPlayType = () => 'maybe'
    await open('#together/CODE', { 'GET /together/CODE/SEAT/video': () => got }); await title('The night train'); await waitFor(() => expect(media.el().getAttribute('src')).toContain('/together/CODE/SEAT/f1/'))
  })
  it('ends what one shares oneself', async () => {
    await open('#watch-later'); const { share } = await import('../src/together/session'), { party: mine } = await import('../src/together/now'); act(() => share({ code: 'OWN', seat: 'S', how: 'host', link: '' })); const own = mine.value!, { go } = await import('../src/shell/router'); act(() => go({ page: 'together', id: 'CODE' })); await strip(); expect(own.end.value).toBe('left'); expect(mine.value).toBeNull()
  })
})
