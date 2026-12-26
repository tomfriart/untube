/** Films and series of a child: under Films and TV, how they play, and what happens when the day ends in the middle of one. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { film as details } from './film'
import { film as video, hill, openKids, time } from './kids'
import { refuse, type Answer } from './library'
import { fakeMedia } from './media'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const cinema = (id: string, title: string, more: object = {}) => ({ id, title, channel: 'cinema-films', film: true, time: 0, duration: 5400, star: false, picture: '/api/kids/films/1/picture', ...more })
const series = (n: number, title: string, many: number) => ({ id: `cinema-tv-${n}`, title, channel: 'cinema-tv', series: true, many, time: 0, duration: 0, star: false, picture: `/api/kids/films/${n}/picture` })
const part = (id: string, title: string, more: object = {}) => cinema(id, title, { channel: 'cinema-tv', of: 'Tidewatch', duration: 1200, picture: `/api/kids/episodes/${id}/picture`, ...more })
const CHANNELS = [{ id: 'cinema-films', name: 'Films', picture: '', drawing: 'films', tint: 5, videos: 1 }, { id: 'cinema-tv', name: 'TV', picture: '', drawing: 'tv', tint: 1, videos: 2 }, { id: 'UCa', name: 'Slow Rails', picture: '', videos: 1 }]
const FOX = cinema('f1', 'The fox', { time: 600 }), VIDEO = video('train', 'The night train', 'UCa', { time: 120 })
const EPISODES = [part('f7', 'Storm'), part('f8', 'Harbour'), part('f6', 'Kelp')]

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); HTMLMediaElement.prototype.canPlayType = () => 'maybe' })
async function open({ more = {}, lists = {}, answers = {}, hash }: { more?: object; lists?: Record<string, object[]>; answers?: Record<string, Answer>; hash?: string } = {}) {
  const media = fakeMedia(5400), under: Record<string, object[]> = { 'cinema-films': [FOX], 'cinema-tv': [series(4, 'Boats', 3), series(3, 'Tidewatch', 3)], 'cinema-tv-3': EPISODES, ...lists }
  const s = await openKids(hill({ channels: CHANNELS, videos: [FOX, VIDEO], ...more }), { ...(hash && { hash }), answers: { 'GET /api/kids/videos': ({ query }) => under[query.channel!] ?? [], 'GET /api/films/f1': () => details({ time: 600, duration: 6000 }), 'GET /api/films/f7': () => details({ id: 'f7', duration: 1200 }), 'GET /api/films/f8': () => details({ id: 'f8', duration: 1200 }), ...answers } })
  return Object.assign(s, { media, under })
}
const src = (s: { media: ReturnType<typeof fakeMedia> }) => s.media.el()?.getAttribute('src') ?? ''
const middle = () => document.querySelector('.film .begin:not(.nearby)')?.getAttribute('aria-label')

describe('on the hill', () => {
  it('Films and TV each have a drawing', async () => { await open(); for (const name of ['Films', 'TV']) expect((await button(name)).querySelector('svg.drawing')).not.toBeNull() })
  it('a film shows how far it is, a video does not', async () => { await open(); await button('Watch The fox'); expect(document.querySelectorAll('.film .so-far')).toHaveLength(1); expect(document.querySelector<HTMLElement>('.film .so-far')!.style.getPropertyValue('--at')).toBe(String(600 / 5400)) })
  it('a series opens, and TV leads back to all of them with that one in the middle', async () => {
    const s = await open(); await press('TV', 'Next video', 'Tidewatch, 3 episodes'); await button('Watch Storm'); expect(await button('TV')).toHaveAttribute('aria-pressed', 'true'); expect(s.media.el()).toBeNull(); expect(location.hash).toBe('#feed')
    await press('TV'); await button('Tidewatch, 3 episodes'); expect(middle()).toBe('Tidewatch, 3 episodes'); await press('TV'); await button('Watch The fox')
  })
  it('after an episode the next one stands in the middle', async () => {
    const s = await open(); await press('TV', 'Next video', 'Tidewatch, 3 episodes', 'Watch Storm'); await waitFor(() => expect(src(s)).toContain('/api/films/f7/')); await act(() => s.media.ready())
    s.under['cinema-tv-3'] = [EPISODES[1]!, EPISODES[2]!, EPISODES[0]!]; await press('Back to all videos'); await waitFor(() => expect(middle()).toBe('Watch Harbour'))
  })
  it('a series that is taken away: back to the others', async () => {
    const s = await open(); await press('TV', 'Next video', 'Tidewatch, 3 episodes'); await button('Watch Storm'); s.under['cinema-tv-3'] = []; s.under['cinema-tv'] = [series(4, 'Boats', 3)]
    s.now.hill = { ...s.now.hill, sign: 'two' }; await act(() => { document.dispatchEvent(new Event('visibilitychange')) }); await button('Boats, 3 episodes')
  })
})

describe('playing', () => {
  const play = async (o: Parameters<typeof open>[0] = {}) => { const s = await open(o); await press('Watch The fox'); await waitFor(() => expect(src(s)).not.toBe('')); return s }
  it('comes in pieces, from where it was, and says how long it is', async () => {
    const s = await play(); expect(src(s)).toMatch(/^\/api\/films\/f1\/\w{8,}\/0-0\/index\.m3u8\?from=600$/); await act(() => s.media.ready()); expect(s.media.el().currentTime).toBe(600); await act(() => s.media.run(11))
    expect(s.sent('POST', '/api/kids/playing').map(c => c.body)).toEqual([{ video: 'f1', time: 600, seconds: 0, duration: 6000 }, { video: 'f1', time: 610, seconds: 10, duration: 6000 }]); expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '6000') // the pieces that are there already are not all of it
   ; expect(s.sent('GET', '/api/sponsorblock/f1')).toHaveLength(0)
  })
  it('as it is, when the browser plays it', async () => { HTMLMediaElement.prototype.canPlayType = () => 'probably'; const s = await play({ answers: { 'GET /api/films/f1': () => details({ box: 'mp4', sounds: [], time: 600 }) } }); expect(src(s)).toBe('/api/films/f1/file'); await act(() => s.media.ready()); expect(s.media.el().currentTime).toBe(600) })
  it('in the language of the child, when the film has it', async () => {
    const sounds = ['en', 'nl'].map((lang, n) => ({ n, codec: 'ac3', channels: 6, lang, title: '', says: '' })), s = await open({ more: { language: 'nl' }, answers: { 'GET /api/films/f1': () => details({ sounds }) } })
    await press('The fox kijken'); await waitFor(() => expect(src(s)).toMatch(/\/0-1\/index\.m3u8/))
  })
  it('one way does not work: the next, and in the end it says so', async () => {
    const s = await play(); for (const size of ['1080', '720', '480']) { await act(() => s.media.fail()); await waitFor(() => expect(src(s)).toContain(`/${size}-0/index.m3u8?from=600`)) }
    await act(() => s.media.fail()); await screen.findByText('This video does not work.'); await press('Try again'); await waitFor(() => expect(src(s)).toContain('/0-0/index.m3u8?from=600')); expect(screen.queryByText('This video does not work.')).toBeNull()
  })
  it('leaving ends it on the server too', async () => { const s = await play(), tab = src(s).split('/')[4]; await act(() => s.media.ready()); await press('Back to all videos'); await waitFor(() => expect(s.sent('POST', `/api/films/stop/${tab}`)).toHaveLength(1)) })
  it.each([['in pieces', 'maybe', {}], ['as it is', 'probably', { box: 'mp4', sounds: [] }]] as const)('left before it is there: nothing starts, %s', async (_, plays, how) => {
    HTMLMediaElement.prototype.canPlayType = () => plays; let give = (_: unknown) => {}; const s = await open({ answers: { 'GET /api/films/f1': () => new Promise(r => { give = r }) } }); await press('Watch The fox'); const el = s.media.el(); await press('Back to all videos'); await button('Films'); await act(async () => { give(details({ ...how, sounds: [] })); await new Promise(r => setTimeout(r, 30)) }); expect(el.getAttribute('src')).toBeNull(); expect(s.media.el()).toBeNull()
  })
  it('not for the child any more: back to the hill', async () => { const s = await open({ answers: { 'GET /api/films/f1': () => refuse(404, { error: 'Not found' }) } }); await press('Watch The fox'); await button('Films'); await waitFor(() => expect(location.hash).toBe('#feed')); expect(s.media.el()).toBeNull() })
  it('a star is for the whole series', async () => {
    const s = await open({ answers: { 'PUT /api/kids/videos/f7/star': () => ({ ok: true }) } }); await press('TV', 'Next video', 'Tidewatch, 3 episodes', 'Watch Storm', 'Favourite'); await waitFor(() => expect(s.sent('PUT', '/api/kids/videos/f7/star')).toHaveLength(1))
    s.under['cinema-tv-3'] = EPISODES.map(e => ({ ...e, star: true })); await press('Back to all videos', 'Next video', 'Watch Harbour'); expect(await button('Favourite')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('the day ends in the middle of one', () => {
  const night = (more: object) => open({ more: { time: time(0), videos: [], stays: { title: 'The fox', left: 24 }, ...more } })
  it('says that it waits', async () => { await night({}); await screen.findByText('“The fox” waits for you.') })
  it('says that who looks after it was asked', async () => { await night({ asks: { time: 'asked', subjects: [] } }); await screen.findByText('“The fox” waits for you.'); await screen.findByText('Robin knows that you’d like to see the end.') })
  it('in Dutch', async () => { await night({ language: 'nl', asks: { time: 'asked', subjects: [] } }); await screen.findByText('“The fox” wacht op je.'); await screen.findByText('Robin weet dat je het einde wilt zien.') })
  it('says nothing of films otherwise', async () => { await night({ stays: null, asks: { time: 'asked', subjects: [] } }); await screen.findByText('Robin knows that you asked.'); expect(screen.queryByText(/waits for you/)).toBeNull() })
})

describe('for who can read', () => {
  it('a series says how many episodes, opens, and leads back', async () => {
    const s = await open({ more: { look: 'older' } }); await press('Channels', 'TV'); const card = await button('Tidewatch, 3 episodes'); expect(within(card).getByText('3 episodes')).toBeInTheDocument(); await userEvent.click(card); await screen.findByRole('heading', { name: 'Tidewatch' }); await button('Watch Storm'); expect(s.media.el()).toBeNull()
    await press('Back'); await screen.findByRole('heading', { name: 'TV' }); await button('Boats, 3 episodes')
  })
})
