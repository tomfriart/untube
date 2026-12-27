/** Films and series outside of Cinema: in the search of the feed, in the window with commands, and in playlists. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { card, heading, open, part, ROBIN, SHELF, TIDE, title, WATCH } from './cinema'
import { film } from './film'
import { video } from './library'
import { titles } from './open'
import { details } from './watching'
import type { Playlist } from '../src/data/types'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const E1 = `f${'a'.repeat(20)}`, FOX = `f${'b'.repeat(20)}`, ISA = { ...ROBIN, id: 2, name: 'Isa', role: 'member', films: undefined }
const FOUND = { titles: [TIDE, { ...title(7, 'A tide of light'), plays: [FOX] }], videos: [card('f9', 'Songs', { kind: 'series', of: 9, folder: 'children', title: '01 Tide', episode: 1 })] }, find = { 'GET /api/films/find': () => FOUND }
const cinema = () => screen.findByRole('region', { name: 'In Cinema' })
/** What is only loaded when it is needed has had its time. */
const rest = () => act(async () => { await new Promise(r => setTimeout(r, 50)) })
const look = (words: string) => userEvent.type(screen.getByRole('textbox', { name: 'Search your videos' }), words)

describe('the search of the feed', () => {
  it('finds films and series as well', async () => {
    const s = await open('#feed', { answers: find, videos: [video('x', { title: 'Tide tables' }), video('y')], shelves: SHELF }), links = (e: HTMLElement) => within(e).getAllByRole('link').map(a => a.getAttribute('href')); expect(s.sent('GET', '/api/films/find')).toEqual([]); await look('tide')
    expect(links(await cinema())).toEqual(['#series/3', '#films/7']); expect(links(screen.getByRole('region', { name: 'Videos in Cinema' }))).toEqual(['#folder/children/f9', '#folder/children/9']); expect(s.sent('GET', '/api/films/find').at(-1)!.query).toEqual({ q: 'tide' }); expect(titles()).toEqual(['Tide tables'])
    expect((await cinema()).compareDocumentPosition(screen.getByRole('list', { name: 'Videos' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('also when there is no such video', async () => { await open('#feed', { answers: find }); await look('tide'); await cinema(); expect(await screen.findByText('No videos match')).toBeInTheDocument() })
  it('nothing in Cinema: no row', async () => { const s = await open('#feed', { answers: { 'GET /api/films/find': () => ({ titles: [], videos: [] }) } }); await look('title'); await waitFor(() => expect(s.sent('GET', '/api/films/find').length).toBeGreaterThan(0)); await rest(); expect(screen.queryByRole('region', { name: 'In Cinema' })).toBeNull() })
  it('not beside a filter, which is about videos', async () => {
    await open('#feed', { answers: find }); await look('tide'); await cinema(); await userEvent.click(screen.getByRole('radio', { name: 'Unwatched' })); await waitFor(() => expect(screen.queryByRole('region', { name: 'In Cinema' })).toBeNull())
  })
  it('goes away with the words', async () => { await open('#feed', { answers: find }); await look('tide'); await cinema(); await userEvent.clear(screen.getByRole('textbox', { name: 'Search your videos' })); await waitFor(() => expect(screen.queryByRole('region', { name: 'In Cinema' })).toBeNull()) })
  it('not on the page of a channel, and not without Cinema', async () => {
    const s = await open('#feed/a', { answers: find }); await userEvent.type(await screen.findByRole('textbox', { name: 'Search this channel' }), 'title'); await waitFor(() => expect(s.feeds().at(-1)!.query.q).toBe('title')); await rest(); expect(s.sent('GET', '/api/films/find')).toEqual([])
  })
  it('not for who has no Cinema', async () => { const s = await open('#feed', { answers: find, who: ISA }); await look('title'); await waitFor(() => expect(s.feeds().at(-1)!.query.q).toBe('title')); await rest(); expect(s.sent('GET', '/api/films/find')).toEqual([]) })
})

describe('the window with commands', () => {
  const type = async (words: string) => { fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true }); await screen.findByRole('dialog', { name: 'Search and commands' }); await userEvent.type(screen.getByRole('combobox'), words) }
  const options = () => screen.queryAllByRole('option').map(o => o.textContent)
  it('finds them too, and opens them', async () => {
    await open('#rejected', { answers: find, videos: [video('x', { title: 'Tide tables' })], shelves: SHELF }); await type('tide'); await waitFor(() => expect(options()).toEqual(['TTidewatchChannel', 'TidewatchSeries', 'A tide of lightFilm, 2019', '01 TideSongs', 'Tide tables10:00']))
    await userEvent.keyboard('{ArrowDown}'); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(location.hash).toBe('#series/3'))
  })
  it('not without Cinema', async () => { const s = await open('#rejected', { answers: find, who: ISA }); await type('tide'); await waitFor(() => expect(options()).toEqual(['TTidewatchChannel'])); await waitFor(() => expect(s.feeds().at(-1)!.query.q).toBe('tide')); await rest(); expect(s.sent('GET', '/api/films/find')).toEqual([]) })
})

const kelp = video(E1, { title: 'Tidewatch: Kelp', channel_id: '', channel_name: 'Tidewatch', duration: 2640, time: 660, upload_date: '', downloaded_at: '', film: card(E1, 'Tidewatch', { kind: 'series', of: 3, folder: 'series', season: 1, episode: 1, until: 1, title: 'Kelp', backdrop: 'w1280-3.jpg' }) })
const fox = video(FOX, { title: 'The fox', channel_id: '', channel_name: '', duration: 5400, upload_date: '', downloaded_at: '', film: card(FOX, 'The fox', { of: 7, year: 2001, backdrop: 'w1280-7.jpg' }) })
const LIST = { id: 'p1', name: 'Evenings', description: '', video_count: 3 } as Playlist
const playlist = (hash = '#playlist/p1', more = {}) => open(hash, { playlists: [LIST], videos: [kelp, video('x'), fox], ...more })
const choose = async (of: string, item: string) => { await userEvent.click(screen.getByRole('button', { name: `Options for ${of}` })); await userEvent.click(screen.getByRole('menuitem', { name: item })) }

describe('a playlist with films', () => {
  it('shows them among the videos, and plays from the first', async () => {
    await playlist(); expect(screen.getByRole('link', { name: 'Play all' })).toHaveAttribute('href', `#watch/${E1}?list=p1`); const [one, , three] = [...document.querySelectorAll('.card')] as HTMLElement[]
    expect(within(one!).getByRole('link', { name: 'Tidewatch' })).toHaveAttribute('href', `#watch/${E1}?list=p1`); expect(one).toHaveTextContent('Season 1, episode 1'); expect(one!.querySelector('.th img')).toHaveAttribute('src', `/api/films/stills/${E1}.1`); expect(within(one!).getByRole('progressbar', { name: 'Watched' })).toHaveAttribute('aria-valuenow', '25')
    expect(within(three!).getByRole('link', { name: 'The fox' })).toBeInTheDocument(); expect(three).toHaveTextContent('2001'); expect(three!.querySelector('.th img')).toHaveAttribute('src', '/api/films/pictures/small/w1280-7.jpg'); expect(three).not.toHaveTextContent('1970')
  })
  it('offers what one can do with a film', async () => {
    await playlist(); await userEvent.click(screen.getByRole('button', { name: 'Options for Tidewatch: Kelp' })); expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual(['Add to playlist', 'Mark as seen', 'All episodes', 'Remove from this playlist']); await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Options for The fox' })); expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toContain('About this film'); await userEvent.click(screen.getByRole('menuitem', { name: 'About this film' })); await waitFor(() => expect(location.hash).toBe('#films/7'))
  })
  it('seen, and not seen', async () => {
    const s = await playlist(); await choose('The fox', 'Mark as seen'); await waitFor(() => expect(s.sent('PUT', '/api/films/seen').map(c => c.body)).toEqual([{ videos: [FOX], on: true }])); expect(within(document.querySelector<HTMLElement>(`[data-video-id=${FOX}]`)!).getByText('Watched')).toBeInTheDocument()
    await choose('The fox', 'Mark as not seen'); await waitFor(() => expect(s.sent('PUT', '/api/films/seen').at(-1)!.body).toEqual({ videos: [FOX], on: false })); expect(s.calls.filter(c => c.path.startsWith('/api/progress'))).toEqual([])
  })
  it('one goes out of it, and comes back', async () => {
    const s = await playlist(); await choose('Tidewatch: Kelp', 'Remove from this playlist'); await waitFor(() => expect(titles()).toEqual(['Title of x', 'The fox'])); expect(s.sent('DELETE', `/api/playlists/p1/videos/${E1}`)).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Undo' })); await waitFor(() => expect(s.sent('PUT', '/api/playlists/p1/reorder').at(-1)!.body).toEqual({ order: [E1, 'x', FOX] })); expect(s.sent('POST', '/api/playlists/p1/videos')[0]!.body).toEqual({ video_ids: [E1] })
  })
  it('in another order', async () => { const s = await playlist(); await userEvent.click(screen.getByRole('button', { name: 'Change the order' })); await userEvent.click(screen.getByRole('button', { name: 'Move down: Tidewatch: Kelp' })); await waitFor(() => expect(s.sent('PUT', '/api/playlists/p1/reorder')[0]!.body).toEqual({ order: ['x', E1, FOX] })); expect(document.querySelector('.order')).toHaveTextContent('Season 1, episode 1') })
  it('says so when nothing has that name, and not when only a film does', async () => {
    await playlist('#playlist/p1', { answers: { 'GET /api/films/find': ({ query }: { query: { q: string } }) => ({ titles: query.q === 'halves' ? [{ ...title(8, 'Two halves'), plays: ['f1'] }] : [], videos: [] }) } }); await userEvent.click(screen.getByRole('button', { name: 'Add videos' })); const d = within(await screen.findByRole('dialog', { name: 'Add to Evenings' }))
    await userEvent.type(d.getByRole('textbox'), 'halves'); await d.findByRole('button', { name: 'Add Two halves' }); await rest(); expect(d.queryByText('No videos match.')).toBeNull(); await userEvent.type(d.getByRole('textbox'), 'x'); await d.findByText('No videos match.')
  })
  it('without Cinema only videos', async () => {
    const s = await playlist('#playlist/p1', { who: ISA, videos: [video('x')] }); await userEvent.click(screen.getByRole('button', { name: 'Add videos' })); const d = within(await screen.findByRole('dialog', { name: 'Add to Evenings' })); await userEvent.type(d.getByRole('textbox'), 'title'); await waitFor(() => expect(s.feeds().at(-1)!.query.q).toBe('title')); await rest(); expect(s.sent('GET', '/api/films/find')).toEqual([])
  })
  it('gets films by searching', async () => {
    const s = await playlist('#playlist/p1', { answers: { 'GET /api/films/find': () => ({ titles: [TIDE, { ...title(8, 'Two halves'), plays: ['f1', 'f2'] }], videos: [card('f9', 'Songs', { kind: 'series', of: 9, folder: 'children', title: '01 Tide', episode: 1 })] }) } }); await userEvent.click(screen.getByRole('button', { name: 'Add videos' })); const d = within(await screen.findByRole('dialog', { name: 'Add to Evenings' })); expect(s.sent('GET', '/api/films/find')).toEqual([])
    await userEvent.type(d.getByRole('textbox'), 'tide'); await userEvent.click(await d.findByRole('button', { name: 'Add Two halves' })); expect(await d.findByRole('button', { name: 'Already in the playlist: Two halves' })).toBeDisabled(); expect(s.sent('POST', '/api/playlists/p1/videos').at(-1)!.body).toEqual({ video_ids: ['f1', 'f2'] })
    await userEvent.click(d.getByRole('button', { name: 'Add 01 Tide' })); await waitFor(() => expect(s.sent('POST', '/api/playlists/p1/videos').at(-1)!.body).toEqual({ video_ids: ['f9'] })); expect(d.queryByRole('button', { name: 'Add Tidewatch' })).toBeNull(); expect(d.queryByText('No videos match.')).toBeNull()
  })
})

const KELP = film({ id: E1, of: 3, title: 'Kelp', text: 'Low tide.', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1, still: `${E1}.1`, duration: 5400, next: part('f3', 1, 2, 'Storm') })
const plays = { [`GET /api/films/${E1}`]: () => KELP, [`GET /api/films/${FOX}`]: () => film({ id: FOX, of: 7, title: 'The fox' }), 'GET /api/watch/x': () => details(video('x')) }, src = () => document.querySelector('video')?.getAttribute('src') ?? ''
const next = () => userEvent.click(screen.getByRole('button', { name: 'Next video' }))

describe('playing a playlist with films', () => {
  it('an episode, with the playlist beside it', async () => {
    const s = await playlist(`#watch/${E1}?list=p1`, { answers: plays }); await heading('Kelp'); await waitFor(() => expect(src()).toContain(`/api/films/${E1}/`)); expect(screen.getByRole('link', { name: 'Tidewatch, season 1, episode 1' })).toHaveAttribute('href', '#series/3'); expect(screen.getByText('Low tide.')).toBeInTheDocument(); expect(screen.getByText('How it plays')).toBeInTheDocument()
    const queue = screen.getByRole('region', { name: 'Evenings' }); expect(queue).toHaveTextContent(', 1 of 3'); expect(within(queue).getByRole('link', { current: true })).toHaveTextContent('Tidewatch'); expect(screen.queryByRole('group', { name: 'This video' })).toBeNull(); await rest(); expect(screen.queryByRole('region', { name: 'You may like' })).toBeNull()
    expect(s.calls.filter(c => /^\/api\/(watch\/|seen|dearrow|sponsor|videos\/f)/.test(c.path))).toEqual([])
  })
  it('goes on to a video and to a film in the same player', async () => {
    const s = await playlist(`#watch/${E1}?list=p1`, { answers: plays }); await heading('Kelp'); await waitFor(() => expect(src()).toContain(E1)); const el = s.media.el(); s.media.ready(); await next(); await heading('Title of x'); await waitFor(() => expect(src()).toContain('/media/')); expect(location.hash).toBe('#watch/x?list=p1'); expect(screen.getByRole('group', { name: 'This video' })).toBeInTheDocument()
    s.media.ready(); await next(); await heading('The fox'); await waitFor(() => expect(src()).toContain(FOX)); expect(s.media.el()).toBe(el); expect(location.hash).toBe(`#watch/${FOX}?list=p1`)
  })
  it('says which one follows', async () => { const s = await playlist('#watch/x?list=p1', { answers: plays }); await heading('Title of x'); await waitFor(() => expect(src()).toContain('/media/')); s.media.ready(); act(() => { s.media.end() }); expect(await screen.findByText('Next: The fox')).toBeInTheDocument() })
  it('keeps where one is as a film, and is not begun again when the library changes', async () => {
    const s = await playlist(`#watch/${E1}?list=p1`, { answers: plays }); await heading('Kelp'); await waitFor(() => expect(src()).toContain(E1)); s.media.ready(); act(() => { s.media.run(30); s.media.el().pause() }); await waitFor(() => expect(s.sent('PUT', `/api/films/${E1}/progress`)).toHaveLength(1)); expect(s.sent('PUT', `/api/progress/${E1}`)).toEqual([])
    const was = src(), asked = () => s.sent('GET', `/api/films/${E1}`).length; const before = asked(); await act(async () => { s.lib.topics.value = { ...s.lib.topics.value, videos: 'other' }; await new Promise(r => setTimeout(r, 30)) }); expect(src()).toBe(was); expect(asked()).toBe(before)
  })
  it('the list knows how far one is', async () => { const s = await playlist(`#watch/${FOX}?list=p1`, { answers: plays }); await heading('The fox'); await waitFor(() => expect(src()).toContain(FOX)); s.media.ready(); act(() => { s.media.run(540); s.media.el().pause() }); const row = within(screen.getByRole('region', { name: 'Evenings' })).getByRole('link', { current: true }).closest('li')!; await waitFor(() => expect(within(row).getByRole('progressbar', { name: 'Watched' })).toHaveAttribute('aria-valuenow', '10')) })
  it('one that is not there', async () => { let there = false; await playlist(`#watch/${E1}?list=p1`, { answers: { ...plays, [`GET /api/films/${E1}`]: () => there ? KELP : new Error('gone') } }); await screen.findByText('This video could not be loaded'); there = true; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); await heading('Kelp') })
  it('on a phone what it is about stands behind About', async () => { await playlist(`#watch/${E1}?list=p1`, { answers: plays, phone: true }); await heading('Kelp'); expect(screen.queryByText('Low tide.')).toBeNull(); await userEvent.click(screen.getByRole('radio', { name: 'About' })); expect(screen.getByText('Low tide.')).toBeInTheDocument() })
})

describe('into a playlist from Cinema', () => {
  const lists = (more = {}) => ({ playlists: [LIST], answers: { [`GET /api/playlists/for-video/f1`]: () => [], [`GET /api/playlists/for-video/f2`]: () => [{ id: 'p1' }], ...more } })
  const box = async () => { const d = await screen.findByRole('dialog', { name: 'Add to playlist' }); const b = within(d).getByRole('checkbox', { name: 'Evenings' }); await waitFor(() => expect(b).toBeEnabled()); return b }
  const put = (s: Awaited<ReturnType<typeof open>>) => s.sent('POST', '/api/playlists/p1/videos').map(c => c.body)
  it('a film from its page', async () => { const s = await open('#films/1', lists()); await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Add to playlist' })); await userEvent.click(await box()); await waitFor(() => expect(put(s)).toEqual([{ video_ids: ['f1'] }])); expect(screen.getByRole('dialog')).toHaveTextContent('The night train') })
  it('all parts of a film, in and out', async () => {
    const s = await open('#films/1', lists({ 'GET /api/films/title/1': () => ({ ...WATCH, id: 1, kind: 'film', title: 'Two halves', videos: [part('f1', null, 1, ''), part('f2', null, 2, '')], go: { id: 'f1', time: 0 } }) })); await heading('Two halves'); await userEvent.click(screen.getByRole('button', { name: 'Add to playlist' })); await userEvent.click(await box()); await waitFor(() => expect(put(s)).toEqual([{ video_ids: ['f1', 'f2'] }]))
    await userEvent.click(await box()); await waitFor(() => expect(s.calls.filter(c => c.method === 'DELETE').map(c => c.path)).toEqual(['/api/playlists/p1/videos/f1', '/api/playlists/p1/videos/f2']))
  })
  it('an episode from the page of its series', async () => { const s = await open('#series/3', lists()); await heading('Tidewatch'); await userEvent.click(screen.getByRole('button', { name: 'More for 1. Kelp' })); await userEvent.click(screen.getByRole('menuitem', { name: 'Add to playlist' })); const b = await box(); expect(b).toBeChecked(); expect(screen.getByRole('dialog')).toHaveTextContent('Tidewatch: Kelp'); await userEvent.click(b); await waitFor(() => expect(s.sent('DELETE', '/api/playlists/p1/videos/f2')).toHaveLength(1)) })
  it('what plays, and a card', async () => {
    const s = await open('#films/f1', lists()); await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Add to playlist' })); await userEvent.click(await box()); await waitFor(() => expect(put(s)).toEqual([{ video_ids: ['f1'] }]))
  })
  it('a card', async () => { await open('#cinema', lists()); await screen.findByRole('region', { name: 'Continue watching' }); await userEvent.click(screen.getByRole('button', { name: 'More for Tidewatch' })); await userEvent.click(screen.getByRole('menuitem', { name: 'Add to playlist' })); expect(await box()).toBeChecked() })
})
