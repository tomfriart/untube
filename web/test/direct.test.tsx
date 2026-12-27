/** Watching a video directly from YouTube: its page, and keeping it. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { video, type Answer } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import { details, settle } from './watching'
import type { Download, Settings } from '../src/data/types'

const ID = 'KelpTrain_1', AT = `/api/direct/${ID}`, WATCH = `/api/watch/${ID}`
const ABOUT = {
  id: ID, title: 'The train through the kelp', channel_id: 'UCkelp', channel_name: 'Kelp and Steam', duration: 600, view_count: 1234, like_count: 56, upload_date: '20261201', description: '', thumbnail: 'https://i.ytimg.com/vi/KelpTrain_1/maxresdefault.jpg',
  sizes: [1080, 720, 360], sounds: [{ lang: 'en-US', original: true }], subtitles: [] as object[],
}
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
const press = async (name: string | RegExp) => userEvent.click((await screen.findAllByRole('button', { name }))[0]!)
const pick = async (menu: string | RegExp, item: string) => { await press(menu); await userEvent.click(within(screen.getByRole('menu')).getByText(item)) }
const film = () => document.querySelector('video'), src = () => film()?.getAttribute('src')
const PLAYS = (size = 1080, sound = 0) => `${AT}/${size}-${sound}/index.m3u8`

interface Setup { about?: object; answers?: Record<string, Answer>; settings?: Partial<Settings>; phone?: boolean; hash?: string }
async function open({ about = {}, answers = {}, settings = {}, phone = false, hash = `#youtube/${ID}` }: Setup = {}) {
  const media = fakeMedia(), s = await openApp([video('x')], hash, { phone, settings: { player_mode: 'custom', autoplay: true, ...settings }, answers: { [`GET ${AT}`]: () => ({ ...ABOUT, ...about }), ...answers } })
  return Object.assign(s, { media, asked: () => s.sent('GET', AT).length })
}
const playing = async (setup?: Setup) => { const s = await open(setup); await waitFor(() => expect(src()).toBeTruthy()); s.media.ready(); return s }
beforeEach(() => { sessionStorage.clear(); HTMLMediaElement.prototype.canPlayType = () => 'maybe' })
afterEach(() => { vi.restoreAllMocks(); vi.doUnmock('hls.js/light') })

describe('a video directly from YouTube', () => {
  it('plays in the player of UnTube, with all that YouTube says of it', async () => {
    await playing({ about: { description: 'Steam below the waves.' } }); expect(src()).toBe(PLAYS()); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('The train through the kelp'); await waitFor(() => expect(document.title).toBe('The train through the kelp - UnTube'))
    screen.getByText('Kelp and Steam'); screen.getByText(/1.2K views.*56 likes/); screen.getByText('Steam below the waves.'); expect(screen.getByRole('link', { name: 'Open on YouTube' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${ID}`)
    expect(film()).toHaveAttribute('poster', `/api/thumb?url=${encodeURIComponent(ABOUT.thumbnail)}`); expect(screen.queryByRole('link', { name: /Kelp and Steam/ })).toBeNull()
  })
  it('its channel can be opened when one has it', async () => { await playing({ about: { channel_id: 'b', channel_name: 'Tidewatch' } }); expect(within(screen.getByRole('main')).getByRole('link', { name: /Tidewatch/ })).toHaveAttribute('href', '#feed/b') })
  it('says that YouTube is being asked, which lasts a while', async () => {
    let answer = (_: unknown) => {}; const s = await open({ answers: { [`GET ${AT}`]: () => new Promise(ok => { answer = ok }) } }); await screen.findByText('Asking YouTube for this video. This can take a few seconds.'); await waitFor(() => expect(s.asked()).toBe(1)); expect(film()).toBeNull(); expect(screen.queryByRole('button', { name: 'Keep it' })).toBeNull()
    answer(ABOUT); await waitFor(() => expect(src()).toBe(PLAYS())); expect(screen.queryByText(/^Asking YouTube/)).toBeNull()
  })
  it('one that is here already opens as always, and Back does not come here again', async () => {
    const before = history.length, s = await open({ answers: { [`GET ${AT}`]: () => ({ there: true, file: 'x.mp4' }), [`GET ${WATCH}`]: () => details(video(ID)) } }); await waitFor(() => expect(location.hash).toBe(`#watch/${ID}`)); await waitFor(() => expect(src()).toMatch(/^\/media\//))
    expect(history.length).toBe(before); expect(s.asked()).toBe(1)
  })
  it('says why it can not be watched, and asks again only when somebody wants that', async () => {
    let gone = true; const why = 'YouTube does not show this video to everybody. It may be private, for members, or gone.', s = await open({ answers: { [`GET ${AT}`]: () => gone ? Object.assign(new Error(why), { name: '404' }) : ABOUT } })
    await screen.findByText(why); screen.getByRole('heading', { name: 'This video can not be watched here' }); expect(screen.getByRole('link', { name: 'Open on YouTube' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${ID}`); await settle(60); expect(s.asked()).toBe(1); expect(film()).toBeNull()
    gone = false; await press('Try again'); await waitFor(() => expect(src()).toBe(PLAYS())); expect(s.asked()).toBe(2)
  })
  it('without a picture that every browser plays one can still keep it', async () => {
    await open({ about: { sizes: [], sounds: [] } }); await screen.findByText('YouTube has no picture of this video that every browser can play. Keep it, and UnTube downloads it.'); expect(film()).toBeNull(); expect(button('Keep it')).toBeEnabled()
  })
  it.each([['original', 1080], ['1080', 1080], ['720', 720], ['480', 360], ['240', 360]])('with %s as playback quality it starts in %s', async (playback_quality, size) => { await playing({ settings: { playback_quality } }); expect(src()).toBe(PLAYS(size)) })
  it('another quality goes on at the same moment, and changes nothing for other videos', async () => {
    const s = await playing({ settings: { playback_quality: '720' } }); s.media.run(61); await press('Quality: 720p'); expect(within(screen.getByRole('menu')).getAllByRole('menuitemradio').map(i => i.textContent)).toEqual(['1080p', '720p', '360p'])
    await userEvent.click(within(screen.getByRole('menu')).getByText('1080p')); await waitFor(() => expect(src()).toBe(PLAYS(1080))); s.media.ready(); expect(s.media.el().currentTime).toBe(61); expect(s.lib.settings.value.playback_quality).toBe('720')
  })
  it('the original sound first, and others to choose from', async () => {
    await playing({ about: { sounds: [{ lang: 'en-US', original: true }, { lang: 'nl', original: false }] } }); await pick('Sound: American English (original)', 'Dutch'); await waitFor(() => expect(src()).toBe(PLAYS(1080, 1)))
  })
  it('one sound: nothing to choose', async () => { await playing(); expect(screen.queryByRole('button', { name: /^Sound/ })).toBeNull() })
  it('subtitles only when somebody wants them, and one try', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:text', revokeObjectURL: vi.fn() })); const words = `${AT}/subtitles/nl`, subtitles = [{ lang: 'nl', url: words }]
    const s = await playing({ about: { subtitles }, answers: { [`GET ${words}`]: () => new Response('WEBVTT\n\n00:01.000 --> 00:02.000\nHallo\n') } }); expect(s.sent('GET', words)).toEqual([]); await press('Subtitles'); await waitFor(() => expect(film()!.querySelector('track')?.getAttribute('src')).toBe('blob:text'))
    screen.getAllByRole('button', { name: 'Subtitles' }); expect(s.sent('GET', words)).toHaveLength(1)
  })
  it('says so when there are none after all', async () => {
    const words = `${AT}/subtitles/nl`, s = await playing({ about: { subtitles: [{ lang: 'nl', url: words }] }, settings: { show_subtitles: true }, answers: { [`GET ${words}`]: () => Object.assign(new Error('YouTube lets this server wait, because it was asked too often. Try again later.'), { name: '429' }) } })
    await screen.findByText('These subtitles could not be read.'); expect(s.sent('GET', words)).toHaveLength(1)
  })
  it('its chapters', async () => { const s = await playing({ about: { description: '0:00 Cast off\n1:00 Open water' } }); await userEvent.click(within(await screen.findByRole('region', { name: 'Chapters' })).getByRole('button', { name: /Open water/ })); expect(s.media.el().currentTime).toBe(60) })
  it('on a phone what stands beside it is behind buttons', async () => {
    await playing({ phone: true, about: { description: '0:00 Cast off\n1:00 Open water' } }); expect(screen.queryByRole('region', { name: 'Chapters' })).toBeNull(); await userEvent.click(screen.getByRole('radio', { name: 'Chapters' })); await screen.findByRole('region', { name: 'Chapters' })
    await userEvent.click(screen.getByRole('radio', { name: 'About' })); await screen.findByRole('region', { name: 'About this video' }); expect(screen.queryByRole('region', { name: 'Chapters' })).toBeNull()
  })
  it('the lock screen shows its name, its channel and its picture', async () => {
    const s = { metadata: null as { title: string; artist: string; artwork: { src: string }[] } | null, playbackState: 'none', setActionHandler: () => {} }; vi.stubGlobal('MediaMetadata', class { constructor(d: object) { Object.assign(this, d) } }); Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: s })
    try { await playing(); expect(s.metadata).toMatchObject({ title: 'The train through the kelp', artist: 'Kelp and Steam' }); expect(s.metadata!.artwork[0]!.src).toMatch(/^http.*\/api\/thumb\?url=/) } finally { vi.unstubAllGlobals(); delete (navigator as { mediaSession?: unknown }).mediaSession }
  })
  it('the menu is small beside it, as beside every video', async () => { await playing(); expect(screen.getByRole('navigation', { name: 'Main' })).toHaveClass('mini') })
  it('a newer UnTube waits until it is over', async () => {
    await playing(); const { startUpdates, page } = await import('../src/data/update'); page.reload = vi.fn(); const other = vi.fn(async () => new Response('<script src="/assets/index-new.js"></script>')); vi.stubGlobal('fetch', other)
    const stop = startUpdates('/assets/index-old.js'); document.dispatchEvent(new Event('visibilitychange')); await waitFor(() => expect(other).toHaveBeenCalled()); await settle(30); expect(page.reload).not.toHaveBeenCalled(); stop()
  })
})

describe('what stays of it', () => {
  const pause = (s: Awaited<ReturnType<typeof playing>>) => act(() => s.media.el().pause()), leave = async () => { act(() => { location.hash = '#rejected' }); await waitFor(() => expect(film()).toBeNull()); await screen.findByRole('heading', { level: 1, name: 'Rejected' }) }
  const back = async () => { act(() => { location.hash = `#youtube/${ID}` }); await waitFor(() => expect(src()).toBeTruthy()) }
  it('the time counts, and nothing else goes to the server', async () => {
    const s = await playing(); s.media.run(11); pause(s); expect(s.sent('POST', '/api/watch-stats').map(c => c.body)).toEqual([{ seconds: 10 }, { seconds: 1 }]); expect(s.calls.filter(c => c.method === 'PUT' && c.path !== '/api/settings')).toEqual([])
  })
  it('it goes on where one was, which this browser knows', async () => { const s = await playing(); s.media.run(90); await leave(); await back(); s.media.ready(); expect(s.media.el().currentTime).toBe(90) })
  it('after the end it begins anew', async () => { const s = await playing(); s.media.run(90); pause(s); act(() => s.media.end()); expect(localStorage.getItem('untube_direct')).toBe('[]'); await leave(); await back(); s.media.ready(); expect(s.media.el().currentTime).toBe(0) })
  it('nothing of it in Incognito', async () => {
    const s = await playing({ settings: { incognito: true } }); s.media.run(90); pause(s); await leave(); expect(s.sent('POST', '/api/watch-stats')).toEqual([]); expect(localStorage.getItem('untube_direct')).toBeNull()
  })
  it('of fifty videos, not of all there ever were', async () => {
    const { placeOf, setPlace } = await import('../src/direct/place'); for (let i = 0; i < 60; i++) setPlace(`v${i}`, 100 + i, 600); expect([placeOf('v59'), placeOf('v10'), placeOf('v9')]).toEqual([159, 110, 0])
    setPlace('v10', 300, 600); setPlace('new', 50, 600); expect([placeOf('v10'), placeOf('v11'), placeOf('v12')]).toEqual([300, 0, 112])
  })
  it('it is forgotten when somebody else signs in here', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90]])); localStorage.setItem('untube_me', JSON.stringify({ id: 1, name: 'Robin', role: 'admin', others: [] })); vi.resetModules()
    const { change } = await import('../src/data/me'), { page } = await import('../src/data/update'); page.reload = vi.fn(); change({ id: 2 }); expect(page.reload).toHaveBeenCalled(); expect(localStorage.getItem('untube_direct')).toBeNull()
  })
  it('one that is kept by now goes on there too, and from then on the server knows', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90], ['other', 30]])); const s = await open({ hash: `#watch/${ID}`, answers: { [`GET ${WATCH}`]: () => details(video(ID)) } }); await waitFor(() => expect(src()).toMatch(/^\/media\//)); s.media.ready(); expect(s.media.el().currentTime).toBe(90)
    expect(s.sent('PUT', `/api/progress/${ID}`).map(c => c.body)).toEqual([{ time: 90 }]); expect(localStorage.getItem('untube_direct')).toBe('[["other",30]]')
  })
  it('unless the server knows better', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90]])); const s = await open({ hash: `#watch/${ID}`, answers: { [`GET ${WATCH}`]: () => details(video(ID, { time: 200 })) } }); await waitFor(() => expect(src()).toMatch(/^\/media\//)); s.media.ready(); expect(s.media.el().currentTime).toBe(200)
    expect(s.sent('PUT', `/api/progress/${ID}`)).toEqual([])
  })
  it('in Incognito a kept one starts there, and tells nobody', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90]])); const s = await open({ hash: `#watch/${ID}`, settings: { incognito: true }, answers: { [`GET ${WATCH}`]: () => details(video(ID)) } }); await waitFor(() => expect(src()).toMatch(/^\/media\//)); s.media.ready(); expect(s.media.el().currentTime).toBe(90)
    expect(s.sent('PUT', `/api/progress/${ID}`)).toEqual([]); expect(localStorage.getItem('untube_direct')).toBe(`[["${ID}",90]]`)
  })
  it('what others marked in it is skipped, as in every video', async () => {
    const s = await playing({ settings: { sponsorblock_enabled: true }, answers: { [`GET /api/sponsorblock/${ID}`]: () => [{ category: 'sponsor', segment: [10, 40] }] } }); await screen.findByRole('region', { name: 'Sponsor segments' }); s.media.run(10.5); expect(s.media.el().currentTime).toBeGreaterThanOrEqual(40)
    expect(await screen.findByText('Skipped: sponsor')).toBeInTheDocument()
  })
})

describe('when it does not come', () => {
  /** Stands in for the part that fetches the pieces: a test says what goes wrong. */
  async function broken(setup?: Setup) {
    const made: { url: string; error: (e: object) => void }[] = []
    class Hls {
      static isSupported = () => true
      static Events = { MANIFEST_PARSED: 'parsed', ERROR: 'error' }
      static ErrorDetails = { MANIFEST_LOAD_ERROR: 'manifestLoadError' }
      static ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' }
      #on: Record<string, (name: string, e: object) => void> = {}
      on(name: string, does: (name: string, e: object) => void) { this.#on[name] = does }
      loadSource(url: string) { made.push({ url, error: e => act(() => this.#on.error!('error', { fatal: true, ...e })) }) }
      attachMedia() {} destroy() {} startLoad() {} recoverMediaError() {}
    }
    vi.doMock('hls.js/light', () => ({ default: Hls })); const s = await open(setup); await waitFor(() => expect(made).toHaveLength(1)); return { s, made, urls: () => made.map(m => m.url) }
  }
  const LIST = { type: 'networkError', details: 'manifestLoadError' }, PIECE = { type: 'networkError', details: 'fragLoadError' }
  it('the list: it says so at once, and does not try all the other sizes', async () => {
    const { made, urls } = await broken(); made[0]!.error({ ...LIST, response: { code: 502 } }); expect(await screen.findByRole('alert')).toHaveTextContent('YouTube did not answer. Try again in a moment.'); expect(urls()).toEqual([PLAYS()])
    await press('Try again'); await waitFor(() => expect(urls()).toEqual([PLAYS(), PLAYS()])); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('a piece in the middle: after a few tries', async () => {
    const { made, urls } = await broken(); for (let i = 0; i < 3; i++) { made[0]!.error({ ...PIECE, response: { code: 502 } }); expect(screen.queryByRole('alert')).toBeNull() }
    made[0]!.error({ ...PIECE, response: { code: 502 } }); expect(await screen.findByRole('alert')).toHaveTextContent('YouTube did not answer'); expect(urls()).toEqual([PLAYS()])
  })
  it('one\'s own connection: YouTube is not to blame', async () => {
    const { made, urls } = await broken(); made[0]!.error(LIST); const alert = await screen.findByRole('alert'); expect(alert).toHaveTextContent('This video could not be played.'); expect(alert).not.toHaveTextContent('YouTube'); expect(urls()).toEqual([PLAYS()])
  })
  it('a picture that this browser can not show: a smaller one, and then it says so', async () => {
    const { made, urls } = await broken({ about: { sizes: [1080, 720] } }), wrong = () => { for (let i = 0; i < 4; i++) made.at(-1)!.error({ type: 'mediaError', details: 'bufferAppendError' }) }
    wrong(); await waitFor(() => expect(urls()).toEqual([PLAYS(), PLAYS(720)])); expect(screen.queryByRole('alert')).toBeNull(); wrong(); expect(await screen.findByRole('alert')).toHaveTextContent('This video could not be played.')
  })
})

describe('keeping it', () => {
  const ONE = '/api/downloads/oneoff', KEEPS = '/api/videos/download', going = (more: Partial<Download>) => [{ id: ID, title: '', status: 'downloading', progress: 43, ...more } as Download]
  const start = async (setup: Setup = {}) => { const s = await playing({ ...setup, answers: { [`POST ${ONE}`]: () => ({ ok: true, video_id: ID, title: 'x' }), ...setup.answers } }); return s }
  it('downloads it while it plays, says how far that is, and then where it is', async () => {
    let here = false; const s = await start({ answers: { [`GET ${WATCH}`]: () => here ? details(video(ID)) : Object.assign(new Error('Not found'), { name: '404' }) } }); await press('Keep it'); await screen.findByText('On its way to your videos')
    expect(s.sent('POST', ONE).map(c => c.body)).toEqual([{ url: `https://www.youtube.com/watch?v=${ID}` }]); expect(screen.queryByRole('button', { name: 'Keep it' })).toBeNull(); expect(src()).toBe(PLAYS())
    await act(async () => { s.lib.downloads.value = going({}) }); screen.getByText('Downloading, 43%'); expect(screen.getByRole('progressbar', { name: 'Download of The train through the kelp' })).toHaveAttribute('aria-valuenow', '43')
    here = true; await act(async () => { s.lib.downloads.value = []; s.lib.topics.value = { ...s.lib.topics.value, videos: 'more' } }); expect(await screen.findByRole('link', { name: 'In your videos' })).toHaveAttribute('href', `#watch/${ID}`); expect(src()).toBe(PLAYS()); expect(screen.queryByRole('progressbar', { name: /^Download/ })).toBeNull()
  })
  it('of a channel one has: it goes there', async () => {
    const s = await start({ about: { channel_id: 'b', channel_name: 'Tidewatch' }, answers: { [`POST ${KEEPS}`]: () => ({ ok: true, queued: 1 }) } }); await press('Keep it'); await screen.findByText('On its way to your videos'); expect(s.sent('POST', KEEPS).map(c => c.body)).toEqual([{ video_ids: [ID], channel_id: 'b' }]); expect(s.sent('POST', ONE)).toEqual([])
  })
  it('one that UnTube left out before stays out, and it says where one sees why', async () => {
    await start({ about: { channel_id: 'b' }, answers: { [`POST ${KEEPS}`]: () => ({ ok: true, queued: 0 }), [`GET ${WATCH}`]: () => Object.assign(new Error('Not found'), { name: '404' }) } }); await press('Keep it')
    await screen.findByText('Not kept: UnTube left this video out before. The list of skipped videos says why.', { selector: '.toast span' }); expect(button('Keep it')).toBeEnabled(); await press('Look'); await waitFor(() => expect(location.hash).toBe('#settings/channels?at=skipped'))
  })
  it('one that somebody else here has is there at once', async () => { await start({ answers: { [`POST ${ONE}`]: () => ({ ok: true, video_id: ID, there: true }), [`GET ${WATCH}`]: () => details(video(ID)) } }); await press('Keep it'); await screen.findByRole('link', { name: 'In your videos' }) })
  it('says why not, and one can try again', async () => {
    await start({ answers: { [`POST ${ONE}`]: () => new Error('Video is 90 min long; the limit is 60 min') } }); await press('Keep it'); await screen.findByText('Not kept: Video is 90 min long; the limit is 60 min', { selector: '.toast span' }); expect(button('Keep it')).toBeEnabled()
  })
  it('one that is being downloaded already says so from the start, and where it is when it is there', async () => {
    let here = false; const s = await start({ answers: { [`GET ${WATCH}`]: () => here ? details(video(ID)) : Object.assign(new Error('Not found'), { name: '404' }) } }); await act(async () => { s.lib.downloads.value = going({ status: 'queued', progress: 0 }) }); screen.getByText('On its way to your videos'); expect(screen.queryByRole('button', { name: 'Keep it' })).toBeNull(); expect(s.sent('POST', ONE)).toEqual([])
    here = true; await act(async () => { s.lib.downloads.value = [] }); await screen.findByRole('link', { name: 'In your videos' })
  })
  it('one whose file is gone is not there before it is downloaded again', async () => {
    let ghost = true; const s = await start({ answers: { [`GET ${WATCH}`]: () => details(video(ID, { ghost })) } }); await press('Keep it'); await screen.findByText('On its way to your videos'); await waitFor(() => expect(s.sent('GET', WATCH)).toHaveLength(1)); await settle(50); expect(screen.queryByRole('link', { name: 'In your videos' })).toBeNull()
    ghost = false; await act(async () => { s.lib.topics.value = { ...s.lib.topics.value, videos: 'more' } }); await screen.findByRole('link', { name: 'In your videos' })
  })
  it('of a channel one has, a video that is here already is there at once', async () => {
    await start({ about: { channel_id: 'b' }, answers: { [`POST ${KEEPS}`]: () => ({ queued: 0 }), [`GET ${WATCH}`]: () => details(video(ID)) } }); await press('Keep it'); await screen.findByRole('link', { name: 'In your videos' }); expect(screen.queryByText(/^Not kept/)).toBeNull()
  })
  it('what is on its way is asked at once, not at the next look', async () => {
    const s = await start(), { startSync } = await import('../src/data/sync'), stop = startSync(), asked = () => s.sent('GET', '/api/changes').length; await settle(50); const before = asked(); await press('Keep it'); await waitFor(() => expect(asked()).toBe(before + 1), { timeout: 400 }); stop()
  })
  it('nobody asks whether it is there while nobody wants it', async () => { const s = await start(); await act(async () => { s.lib.topics.value = { ...s.lib.topics.value, videos: 'more' } }); await settle(50); expect(s.sent('GET', WATCH)).toEqual([]) })
})
