/** Skipping the intro and the ending of an episode, in the player. */
import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { heading, open, part } from './cinema'
import { film } from './film'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const KELP = (more = {}) => film({ id: 'f2', of: 3, title: 'Kelp', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1, duration: 1500, next: part('f3', 1, 2, 'Storm'), skips: [{ kind: 'intro', from: 10, to: 55 }, { kind: 'ending', from: 1380, to: 1500 }], ...more })
const STORM = film({ id: 'f3', of: 3, title: 'Storm', series: 'Tidewatch', number: 'S1 E2', season: 1, episode: 2, until: 2 })
const play = async (settings = {}, more = {}) => {
  const s = await open('#series/f2', { answers: { 'GET /api/films/f2': () => KELP(more), 'GET /api/films/f3': () => STORM } }); await heading('Kelp'); s.lib.settings.value = { ...s.lib.settings.value, ...settings }; await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('index.m3u8')); s.media.ready(); act(() => { void s.media.el().play() })
  return { ...s, run: (n: number) => act(() => s.media.run(n)), at: () => s.media.el().currentTime }
}
const button = (name: string | RegExp) => screen.queryByRole('button', { name })

describe('the intro', () => {
  it('says how long one has, and is skipped after five seconds', async () => {
    const s = await play(); s.run(9); expect(button(/Skip intro/)).toBeNull(); s.run(1.25); expect(button('Skip intro')).toHaveTextContent('Skip intro5'); s.run(2); expect(button('Skip intro')).toHaveTextContent('Skip intro3'); s.run(3)
    await waitFor(() => expect(s.at()).toBeGreaterThanOrEqual(55)); expect(button('Skip intro')).toBeNull(); expect(screen.getByText('Skipped: intro')).toBeInTheDocument()
  })
  it('with a tap at once', async () => { const s = await play(); s.run(10.5); await userEvent.click(button('Skip intro')!); expect(s.at()).toBe(55); expect(button('Skip intro')).toBeNull() })
  it('with a key', async () => { const s = await play({ intro_skip: 'button' }); s.run(12); await userEvent.keyboard('s'); expect(s.at()).toBe(55) })
  it('or one watches it', async () => { const s = await play(); s.run(11); await userEvent.click(button('Watch it')!); expect(button('Skip intro')).toBeNull(); s.run(20); expect(s.at()).toBe(31) })
  it('comes back with Undo', async () => { const s = await play({ intro_skip: 'now' }); s.run(10); expect(s.at()).toBe(55); await userEvent.click(button('Undo')!); expect(s.at()).toBe(10); s.run(20); expect(s.at()).toBe(30); expect(button('Skip intro')).not.toBeNull(); expect(button('Watch it')).toBeNull() })
  it('only a button, or nothing', async () => { const s = await play({ intro_skip: 'button' }); s.run(20); expect(button('Skip intro')).toHaveTextContent(/^Skip intro$/); expect(button('Watch it')).toBeNull(); s.lib.settings.value = { ...s.lib.settings.value, intro_skip: 'off' }; s.run(1); expect(button('Skip intro')).toBeNull(); expect(s.at()).toBe(21) })
  it('waits while the film stands still', async () => { const s = await play(); s.run(11); act(() => s.media.el().pause()); const now = button('Skip intro')!.textContent; await new Promise(r => setTimeout(r, 1200)); expect(button('Skip intro')).toHaveTextContent(now) })
})

describe('the ending', () => {
  it('goes to the next episode, and this one is seen', async () => {
    const s = await play({ playlist_countdown: 5 }); act(() => { s.media.el().currentTime = 1375 }); s.run(6); expect(button('Skip ending')).toHaveTextContent('Skip ending'); await userEvent.click(button('Skip ending')!)
    expect(await screen.findByRole('alertdialog', { name: 'Next video' })).toBeInTheDocument(); expect(s.media.el().paused).toBe(true); await waitFor(() => expect(s.sent('PUT', '/api/films/f2/progress').at(-1)?.body).toEqual({ time: 1500, duration: 1500 }))
    expect(screen.queryByText('Skipped: ending')).toBeNull(); await userEvent.click(button('Play now')!); await heading('Storm')
  })
  it('what comes after the names is played', async () => { const s = await play({ ending_skip: 'now' }, { skips: [{ kind: 'ending', from: 1380, to: 1420 }] }); act(() => { s.media.el().currentTime = 1379 }); s.run(2); expect(s.at()).toBeGreaterThanOrEqual(1420); expect(s.media.el().paused).toBe(false); expect(screen.getByText('Skipped: ending')).toBeInTheDocument() })
  it('has its own setting', async () => { const s = await play({ intro_skip: 'off', ending_skip: 'button' }); s.run(20); expect(button(/^Skip (intro|ending)/)).toBeNull(); act(() => { s.media.el().currentTime = 1390 }); s.run(1); expect(button('Skip ending')).not.toBeNull() })
})

it('nothing where nothing was found', async () => { const s = await play({}, { skips: [] }); s.run(30); expect(button(/^Skip (intro|ending)/)).toBeNull(); expect(s.at()).toBe(30) })
it('and with a server that does not know it yet', async () => { const s = await play({}, { skips: undefined }); s.run(30); expect(s.at()).toBe(30) })
