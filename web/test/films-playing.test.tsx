/** The page on which a film or an episode plays. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GOING, heading, HOME, open, part } from './cinema'
import { film } from './film'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const HEVC = { codec: 'hevc', says: '', width: 3840, height: 1608, depth: 10, hdr: true }, notThere = () => new Response('{"error":"Not found"}', { status: 404 })
const KELP = (more = {}) => film({ id: 'f2', of: 3, title: 'Kelp', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1, next: part('f3', 1, 2, 'Storm'), ...more }), STORM = film({ id: 'f3', of: 3, title: 'Storm', series: 'Tidewatch', number: 'S1 E2', season: 1, episode: 2, until: 2 })
const said = (s: Awaited<ReturnType<typeof open>>, id: string) => s.sent('PUT', `/api/films/${id}/progress`).map(c => c.body)

describe('where one was', () => {
  it('goes on there, and the server hears how far one is', async () => {
    const s = await open('#films/f1', { answers: { 'GET /api/films/f1': () => film({ time: 1200 }) } }); await heading('The night train'); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('from=1200')); s.media.ready(); expect(s.media.el().currentTime).toBe(1200)
    act(() => { s.media.run(30); s.media.el().pause() }); await waitFor(() => expect(said(s, 'f1').at(-1)).toEqual({ time: 1230, duration: 5400 })); expect(s.sent('PUT', '/api/watch/f1')).toEqual([]); expect(s.calls.filter(c => c.path.includes('watch-stats'))).toEqual([])
  })
  it('from the beginning when asked', async () => { const s = await open('#films/f1?start', { answers: { 'GET /api/films/f1': () => film({ time: 1200 }) } }); await heading('The night train'); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('from=0')) })
  it('nothing is kept in incognito', async () => { const s = await open('#films/f1'); await heading('The night train'); s.lib.settings.value = { ...s.lib.settings.value, incognito: true }; s.media.ready(); act(() => { s.media.run(30); s.media.el().pause() }); expect(said(s, 'f1')).toEqual([]) })
  it('and asks again once the server has it, however late', async () => {
    let has = false; const told: boolean[] = [], s = await open('#cinema', { answers: { 'GET /api/films/home': () => { told.push(has); return HOME }, 'PUT /api/films/f1/progress': async () => { await new Promise(r => setTimeout(r, 80)); has = true; return { ok: true } } } }); await userEvent.click(await screen.findByRole('link', { name: /Play The night train/ })); await heading('The night train'); s.media.ready(); act(() => { s.media.run(30) })
    await userEvent.click(screen.getByRole('button', { name: 'Back' })); await heading('Cinema'); await waitFor(() => expect(told.at(-1)).toBe(true))
  })
  it('home knows it when one comes back', async () => {
    const s = await open(); await screen.findByRole('region', { name: 'Continue watching' }); await userEvent.click(screen.getByRole('link', { name: /Play The night train/ })); await heading('The night train'); s.media.ready(); act(() => { s.media.run(30) })
    await userEvent.click(screen.getByRole('button', { name: 'Back' })); await heading('Cinema'); await waitFor(() => expect(said(s, 'f1')).toHaveLength(1)); await waitFor(() => expect(s.sent('GET', '/api/films/home').length).toBeGreaterThan(1)); expect(location.hash).toBe('#cinema')
  })
})

describe('the next one', () => {
  const answers = { 'GET /api/films/f2': () => KELP(), 'GET /api/films/f3': () => STORM }
  it('stands under what plays, and takes its place', async () => {
    await open('#series/f2', { answers }); await heading('Kelp'); expect(screen.getByRole('link', { name: 'Tidewatch, season 1, episode 1' })).toHaveAttribute('href', '#series/3'); const long = history.length, player = document.querySelector('video'), next = within(screen.getByRole('region', { name: 'Next' })).getByRole('link')
    expect(next).toHaveAttribute('href', '#series/f3'); expect(next).toHaveTextContent('Storm Season 1, episode 2'); await userEvent.click(next); await heading('Storm'); expect(location.hash).toBe('#series/f3'); expect(history.length).toBe(long); expect(document.querySelector('video')).toBe(player); expect(screen.queryByRole('region', { name: 'Next' })).toBeNull()
  })
  it('comes by itself at the end, after a count one can stop', async () => {
    const s = await open('#series/f2', { answers }); await heading('Kelp'); s.media.ready(); act(() => s.media.end()); expect(await screen.findByText(/Season 1, episode 2: Storm/)).toBeInTheDocument(); await waitFor(() => expect(said(s, 'f2').at(-1)).toEqual({ time: 5400, duration: 5400 })); await userEvent.click(screen.getByRole('button', { name: /Cancel/ })); expect(location.hash).toBe('#series/f2')
  })
  it('comes at once with a tap, in place of what played, and Back leaves out both', async () => {
    const s = await open('#series', { answers: { ...answers, 'GET /api/films/home': () => ({ ...HOME, going: [{ ...GOING[0]!, id: 'f2' }] }) } }); await userEvent.click(await screen.findByRole('link', { name: /Play Tidewatch/ })); await heading('Kelp'); const long = history.length; s.media.ready(); act(() => s.media.end())
    await userEvent.click(await screen.findByRole('button', { name: 'Play now' })); await heading('Storm'); expect(history.length).toBe(long); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#series'))
  })
  it('what plays stops while the next one is on its way, and stays on screen', async () => {
    let come = () => {}; const s = await open('#series/f2', { answers: { ...answers, 'GET /api/films/f3': () => new Promise(done => { come = () => done(STORM) }) } }); await heading('Kelp'); s.media.ready(); act(() => { void s.media.el().play() }); expect(s.media.el().paused).toBe(false)
    await userEvent.click(within(screen.getByRole('region', { name: 'Next' })).getByRole('link')); await waitFor(() => expect(s.media.el().paused).toBe(true)); await heading('Kelp'); come(); await heading('Storm')
  })
  it('of a film in parts', async () => { await open('#films/f1', { answers: { 'GET /api/films/f1': () => film({ episode: 1, until: 1, next: { ...part('f8', null, 2, 'The night train'), season: null } }) } }); await heading('The night train'); expect(within(screen.getByRole('region', { name: 'Next' })).getByRole('link')).toHaveAttribute('href', '#films/f8') })
})

describe('around it', () => {
  it('Back goes to the page one came from', async () => { await open('#films/1'); await heading('The night train'); await userEvent.click(screen.getByRole('link', { name: 'Play' })); await waitFor(() => expect(location.hash).toBe('#films/f1')); await waitFor(() => expect(document.querySelector('video')).not.toBeNull()); await waitFor(() => expect(screen.getAllByRole('button', { name: 'Back' })).toHaveLength(1)); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#films/1')) })
  it('from the page of a series not into what played', async () => { await open('#series/f2', { answers: { 'GET /api/films/f2': () => KELP() } }); await heading('Kelp'); await userEvent.click(screen.getByRole('link', { name: 'Tidewatch, season 1, episode 1' })); await heading('Tidewatch'); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#series')) })
  it('and otherwise to its film', async () => { await open('#films/f1'); await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#films/1')) })
  it('says what happens to it for who wants to know', async () => {
    const s = await open('#films/f1', { answers: { 'GET /api/films/f1': () => film({ picture: HEVC }) } }); await heading('The night train'); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('/1080-0/index.m3u8')); expect(s.media.el().getAttribute('poster')).toBeNull(); expect(document.querySelector('details')).not.toHaveAttribute('open')
    screen.getByText('The graphics chip of the server converts the picture, as this browser or screen can not show it.'); screen.getByText('MKV, H.265 in 10 bit, 4K, HDR, sound in Dolby Digital 5.1')
  })
  it('and when it is only made smaller', async () => { await open('#films/f1'); await screen.findByText(/The picture comes as it is, in pieces/); await userEvent.click(screen.getByRole('button', { name: /^Quality/ })); await userEvent.click(await screen.findByRole('menuitemradio', { name: '480p' })); await screen.findByText('The graphics chip of the server makes the picture smaller.') })
  it('the lock screen gets its title, and no picture that is not there', async () => {
    const s = { metadata: null as Record<string, unknown> | null, playbackState: 'none', setActionHandler: () => {}, setPositionState: () => {} }
    vi.stubGlobal('MediaMetadata', class { constructor(d: object) { Object.assign(this, d) } }); Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: s })
    try { await open('#films/f1'); await waitFor(() => expect(s.metadata?.title).toBe('The night train')); expect(s.metadata!.artwork).toBeUndefined() } finally { vi.unstubAllGlobals(); delete (navigator as { mediaSession?: unknown }).mediaSession }
  })
  it('one that is not there, and once more', async () => {
    let there = false, go: (() => void) | undefined; await open('#films/f7', { answers: { 'GET /api/films/f7': () => there ? new Promise(done => { go = () => done(film({ id: 'f7' })) }) : notThere() } }); await screen.findByText(/This film is not there/); there = true; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); await waitFor(() => expect(document.querySelector('.wait')).toHaveTextContent('Loading')); go!(); await heading('The night train')
  })
})
