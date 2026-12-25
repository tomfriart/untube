import { act, cleanup, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { film, FILMS, hill, openKids, time } from './kids'
import { refuse } from './library'
import { fakeMedia } from './media'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
beforeEach(() => { sessionStorage.clear() })

const OK = () => ({ ok: true, sign: 'two' })
const STARS = { 'PUT /api/kids/videos/train/star': OK, 'DELETE /api/kids/videos/train/star': OK }

describe('the star while watching', () => {
  const watch = async (answers: Parameters<typeof openKids>[1] = {}) => { const m = fakeMedia(), k = await openKids(hill(), { answers: STARS, ...answers }); await press('Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); return k }

  it('is on at once, and off again', async () => {
    const k = await watch(); expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'false')
    await press('Favourite'); expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'true'); await press('Favourite'); expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(k.calls.filter(c => c.path.endsWith('/star')).map(c => c.method)).toEqual(['PUT', 'DELETE']))
  })
  it('goes back when it did not work', async () => {
    await watch({ answers: { 'PUT /api/kids/videos/train/star': () => refuse(502, {}) } }); await press('Favourite'); await waitFor(async () => expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'false'))
  })
  it('is still on after going home and back', async () => {
    const k = await watch(); await press('Favourite'); k.now.hill = hill({ sign: 'two', videos: [{ ...FILMS[0]!, star: true }, ...FILMS.slice(1)] }); await press('Back to all videos', 'Watch The night train')
    expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'true')
  })
  it('in Dutch', async () => { fakeMedia(); await openKids(hill({ language: 'nl' })); await press('The night train kijken'); await button('Lievelingsfilmpje') })
})

describe('the star on the hill', () => {
  const depot = film('depot', 'The last steam depot', 'UCa', { star: true })
  const open = (stars: object[] = [depot], more: object = {}) => openKids(hill({ videos: [FILMS[0], FILMS[1], depot], ...more }), { answers: { 'GET /api/kids/videos': ({ query }) => query.stars ? stars : [FILMS[1]] } })

  it('shows only the favourites, and then everything again', async () => {
    const s = await open(); await press('My favourites'); await button('Watch The last steam depot'); expect(await button('My favourites')).toHaveAttribute('aria-pressed', 'true'); expect(screen.queryByRole('button', { name: 'Next video' })).toBeNull()
    expect(s.sent('GET', '/api/kids/videos').map(c => c.query)).toEqual([{ stars: '1' }]); await press('My favourites'); await button('Watch The night train')
  })
  it('a figure instead of the star', async () => { await open(); await press('My favourites', 'Tidewatch'); await button(/^Watch What lives/); expect(await button('My favourites')).toHaveAttribute('aria-pressed', 'false') })
  it('without one it says how', async () => { await open([]); await press('My favourites'); await screen.findByText('No favourites yet. Tap the star while you watch.') })
  it('in the evening none may be short enough', async () => { await open([], { time: time(5) }); await press('My favourites'); await screen.findByText('No short favourites. Pick another one!') })
  it('stays on the favourites when something changes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await open(); await press('My favourites'); await button('Watch The last steam depot'); s.now.hill = { ...s.now.hill, sign: 'three' }; await later(16_000)
    await waitFor(() => expect(s.sent('GET', '/api/kids/videos')).toHaveLength(2)); expect(await button('My favourites')).toHaveAttribute('aria-pressed', 'true'); await button('Watch The last steam depot')
  })
})

describe('what a grown-up sent', () => {
  it('says from whom it is', async () => {
    await openKids(hill({ videos: [film('kite', 'Kites over the dunes', 'uncategorized', { sent: { name: 'Robin', shape: '', tint: 0 } }), ...FILMS] })); await button('Watch Kites over the dunes')
    expect(screen.getByText('From Robin')).toBeInTheDocument(); expect(document.querySelectorAll('.gift')).toHaveLength(1); expect(document.querySelector('.gift b')).toHaveTextContent('R')
    cleanup(); await openKids(hill({ called: { Robin: 'dad' }, videos: [film('kite', 'Kites over the dunes', 'uncategorized', { sent: { name: 'Robin', shape: '', tint: 0 } })] })); await screen.findByText('From Dad'); expect(document.querySelector('.gift b')).toHaveTextContent('D')
  })
})
