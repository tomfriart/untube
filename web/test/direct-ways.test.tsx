/** The ways to watching a video directly from YouTube: from lists, by its link, and in the window for who looks after a child. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dialog, gone, openFinn, press, ROBIN } from './finn'
import { video, type Answer } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import { details, settle } from './watching'

const ID = 'KelpTrain_1', AT = `/api/direct/${ID}`, TITLE = 'The train through the kelp', PICTURE = 'https://i.ytimg.com/vi/KelpTrain_1/hq.jpg'
const ABOUT = {
  id: ID, title: TITLE, channel_id: 'UCkelp', channel_name: 'Kelp and Steam', duration: 600, view_count: 1234, like_count: 56, upload_date: '20261201', description: '', thumbnail: PICTURE, sizes: [1080, 720], sounds: [{ lang: 'en', original: true }], subtitles: [],
}
const member = (more: object) => ({ id: 1, name: 'Robin', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [], ...more })
const missing = () => Object.assign(new Error('Not found'), { name: '404' }), says = (code: string, text: string) => () => Object.assign(new Error(text), { name: code })
const film = () => document.querySelector('video'), src = () => film()?.getAttribute('src')
const arrives = async () => { await waitFor(() => expect(location.hash).toBe(`#youtube/${ID}`)); await waitFor(() => expect(src()).toBe(`${AT}/1080-0/index.m3u8`)) }
let media: ReturnType<typeof fakeMedia>
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); HTMLMediaElement.prototype.canPlayType = () => 'maybe'; media = fakeMedia() })
afterEach(() => { vi.restoreAllMocks() })
function open(hash: string, answers: Record<string, Answer> = {}, me?: object) {
  if (me) localStorage.setItem('untube_me', JSON.stringify(me))
  return openApp([video('x')], hash, { settings: { player_mode: 'custom', autoplay: true }, answers: { [`GET ${AT}`]: () => ABOUT, ...(me && { 'GET /api/me': () => me }), ...answers } })
}

describe('in the list of what a channel has on YouTube', () => {
  const one = (id: string, title: string, status = 'available') => ({ id, title, duration: 65, thumbnail: PICTURE, status }), LIST = [one(ID, TITLE), one('old', 'An old one', 'downloaded'), one('was', 'Deleted before', 'deleted')]
  const list = async (me?: object) => { const s = await open('#browse/a', { 'GET /api/channels/a/browse': ({ query }) => query.shorts ? [] : LIST, 'GET /api/watch/old': () => details(video('old')) }, me); await screen.findByText(TITLE); return s }
  it('one tap plays it, and nothing is ticked', async () => {
    let answer = (_: unknown) => {}; const s = await open('#browse/a', { 'GET /api/channels/a/browse': ({ query }) => query.shorts ? [] : LIST, [`GET ${AT}`]: () => new Promise(ok => { answer = ok }) }); await press(`Watch ${TITLE}`); await waitFor(() => expect(s.sent('GET', AT)).toHaveLength(1))
    // Its name and picture are known already.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(TITLE); expect(document.querySelector<HTMLElement>('.stage')!.style.backgroundImage).toContain('/api/thumb?url='); answer(ABOUT); await arrives()
  })
  it('one that is downloaded opens as always', async () => { const s = await list(); await press('Watch An old one'); await waitFor(() => expect(location.hash).toBe('#watch/old')); expect(s.sent('GET', '/api/direct/old')).toEqual([]) })
  it('one that was deleted can be watched too', async () => { await list(); await screen.findByRole('button', { name: 'Watch Deleted before' }) })
  it('for who has to ask first only what is there', async () => { await list(member({ asks: true })); await screen.findByRole('button', { name: 'Watch An old one' }); expect(screen.queryByRole('button', { name: `Watch ${TITLE}` })).toBeNull() })
})

describe('by its link', () => {
  const paste = async (me?: object) => {
    const s = await open('#later', {}, me); const { adding } = await import('../src/add/AddButton'); act(() => { adding.value = 'video' }); const d = await dialog('Download a video'); return { s, d, type: (text: string) => userEvent.type(d.getByRole('textbox'), text) }
  }
  it('plays it at once, without downloading', async () => {
    const { s, d, type } = await paste(); const now = d.getByRole('button', { name: 'Watch now' }); expect(now).toBeDisabled(); await type(`https://youtu.be/${ID}?t=30`); expect(d.getByText('Download it, or watch it directly from YouTube.')).toBeInTheDocument()
    await userEvent.click(now); await arrives(); await gone('Download a video'); expect(s.sent('POST', '/api/downloads/oneoff')).toEqual([])
  })
  it('Enter still downloads', async () => { const { s, type } = await paste(); await type(`https://youtu.be/${ID}{Enter}`); await waitFor(() => expect(s.sent('POST', '/api/downloads/oneoff')).toHaveLength(1)); expect(location.hash).toBe('#later') })
  it('not for who has to ask first', async () => { const { d } = await paste(member({ asks: true })); expect(d.queryByRole('button', { name: 'Watch now' })).toBeNull() })
  it('not for a channel', async () => { await open('#later'); const { adding } = await import('../src/add/AddButton'); act(() => { adding.value = 'channel' }); expect((await dialog('Add a channel')).queryByRole('button', { name: 'Watch now' })).toBeNull() })
})

describe('of a video that is not here', () => {
  const watch = (answer: Answer, me?: object, id = ID) => open(`#watch/${id}`, { [`GET /api/watch/${id}`]: answer }, me)
  it('one that never was', async () => { await watch(missing); await screen.findByText('This video is not in your library'); await press('Watch now'); await arrives() })
  it('one whose file is gone goes on where one was, and the server hears nothing of it', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90]])); const s = await watch(() => details(video(ID, { ghost: true, title: TITLE }))); await press('Watch now'); await arrives(); media.ready(); expect(media.el().currentTime).toBe(90); expect(s.calls.filter(c => c.path.startsWith('/api/progress'))).toEqual([])
  })
  it('not when its file is still there: that is back at once', async () => { await watch(() => ({ ...details(video(ID, { ghost: true, title: TITLE })), there: true }), member({})); await screen.findByText('You removed this video'); expect(screen.queryByRole('button', { name: 'Watch now' })).toBeNull() })
  it.each(['nope', 'f0123456789abcdef0123'])('not for %s, which is no video of YouTube', async id => { await watch(missing, undefined, id); await screen.findByText(/not in your library|This video/); await settle(30); expect(screen.queryByRole('button', { name: 'Watch now' })).toBeNull() })
  it('not for who has to ask first', async () => { await watch(missing, member({ asks: true })); await screen.findByText('This video is not in your library'); expect(screen.queryByRole('button', { name: 'Watch now' })).toBeNull() })
})

describe('in the window for who looks after a child', () => {
  const C = '/api/children/4', FOUND = { id: ID, title: TITLE, channel: 'Kelp and Steam', channel_id: 'UCkelp', duration: 600, thumbnail: PICTURE, there: false }
  const find = async (answers: Record<string, Answer> = {}, me: object = ROBIN) => {
    const s = await openFinn({ me, hash: '#child/4/videos', answers: { [`GET ${C}/find`]: () => [], [`GET ${C}/find/youtube`]: () => [FOUND], [`GET ${AT}`]: () => ABOUT, ...answers } }); await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Finn' }), 'kelp'); return s
  }
  // The player fills whatever it stands in, so it needs a frame of its own: without one it lies over the title and the buttons.
  const plays = async () => { await waitFor(() => expect(document.querySelector('dialog .stage[data-in=window] > .player video')?.getAttribute('src')).toBe(`${AT}/1080-0/index.m3u8`)) }
  it('what was found on YouTube plays before one sends it, and nothing of it counts', async () => {
    localStorage.setItem('untube_direct', JSON.stringify([[ID, 90]])); const s = await find(); await press(`Watch ${TITLE}`); const box = await dialog(TITLE); await plays(); media.ready(); expect(media.el().currentTime).toBe(0); media.run(120); act(() => media.el().pause())
    await userEvent.click(box.getByRole('button', { name: 'Send' })); await waitFor(() => expect(s.sent('POST', `${C}/videos`)).toHaveLength(1)); await waitFor(() => expect(film()).toBeNull())
    expect(s.sent('POST', '/api/watch-stats')).toEqual([]); expect(s.calls.filter(c => c.path.startsWith('/api/sponsorblock'))).toEqual([]); expect(localStorage.getItem('untube_direct')).toBe(`[["${ID}",90]]`)
  })
  it('says why when YouTube does not give it', async () => {
    const why = 'YouTube does not show this video to everybody. It may be private, for members, or gone.'; await find({ [`GET ${AT}`]: says('404', why) }); await press(`Watch ${TITLE}`); const box = await dialog(TITLE); expect(await box.findByRole('alert')).toHaveTextContent(why); box.getByRole('button', { name: 'Send' })
  })
  it('without a picture that every browser plays it can not be watched', async () => { await find({ [`GET ${AT}`]: () => ({ ...ABOUT, sizes: [], sounds: [] }) }); await press(`Watch ${TITLE}`); expect(await (await dialog(TITLE)).findByRole('alert')).toHaveTextContent('This video can not be played here.') })
  it('one that whoever looks has already comes from its file', async () => {
    await find({ [`GET ${AT}`]: () => ({ there: true, file: 'Kelp and Steam/The train.mp4' }) }); await press(`Watch ${TITLE}`); await dialog(TITLE); await waitFor(() => expect(document.querySelector('dialog video')?.getAttribute('src')).toBe('/media/Kelp%20and%20Steam/The%20train.mp4'))
  })
  it('one that is on its way waits until it is there', async () => {
    await openFinn({ hash: '#child/4/videos', answers: { [`GET ${C}/videos`]: () => ({ videos: [{ id: ID, title: TITLE, file: '', thumbnail: '', duration: 600, channel: '', state: 'wanted', watched: false }] }) } }); await screen.findByText(TITLE); expect(screen.queryByRole('button', { name: `Watch ${TITLE}` })).toBeNull()
  })
  const CHANNEL = { [`GET ${C}/channels/UCc/browse`]: ({ query }: { query: Record<string, string> }) => query.shorts ? [] : [{ id: ID, title: TITLE, duration: 600, thumbnail: PICTURE, status: 'available' }], [`GET ${C}/channels/UCc/videos`]: () => [], [`GET ${AT}`]: () => ABOUT }
  const child = { channels: [{ id: 'UCc', name: 'Low Orbit', thumbnail: '', how: 'picked', videos: 0, keep_last_n: 0, max_storage_gb: 0 }] }
  it('of a channel one picks from, everything can be seen first', async () => {
    await openFinn({ child, hash: '#child/4/channel/UCc', answers: CHANNEL }); await press(`Watch ${TITLE}`); await dialog(TITLE); await plays(); expect(screen.getByRole('checkbox', { name: new RegExp(TITLE), hidden: true })).not.toBeChecked()
  })
  it('for who has to ask first only what is here', async () => {
    await openFinn({ me: { ...ROBIN, role: 'member', asks: true }, child, hash: '#child/4/channel/UCc', answers: CHANNEL }); await screen.findByText(TITLE); expect(screen.queryByRole('button', { name: `Watch ${TITLE}` })).toBeNull()
  })
})

describe('for an admin who is asked for a video', () => {
  const ASKED = { id: 7, kind: 'video', subject: ID, name: TITLE, picture: PICTURE, url: `https://www.youtube.com/watch?v=${ID}`, older: false, made: '2026-12-26T10:00:00+00:00', who: { id: 3, name: 'Sam', role: 'member', shape: '', tint: 0, photo: 0 } }
  it('it can be seen before one says yes', async () => {
    const s = await open('#admin/requests', { 'GET /api/admin/requests': () => ({ waiting: [ASKED, { ...ASKED, id: 8, kind: 'channel', subject: 'UCkelp', name: 'Kelp and Steam', url: '' }], answered: [] }) }, { ...ROBIN, others: [], children: [] })
    await press(`Watch ${TITLE}`); const box = await dialog(TITLE); await waitFor(() => expect(document.querySelector('dialog video')?.getAttribute('src')).toBe(`${AT}/1080-0/index.m3u8`)); expect(screen.queryByRole('button', { name: 'Watch Kelp and Steam', hidden: true })).toBeNull()
    await userEvent.click(box.getByRole('button', { name: 'Close' })); await waitFor(() => expect(film()).toBeNull()); expect(within(screen.getByRole('main')).getByRole('button', { name: 'Yes' })).toBeEnabled(); expect(s.calls.filter(c => c.method === 'POST' && c.path.startsWith('/api/admin'))).toEqual([])
  })
})
