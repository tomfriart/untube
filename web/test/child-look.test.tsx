/** Watching what a child has, asked for or watched: in a window, and nothing of it counts. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { time } from './kids'
import { video, type Answer } from './library'
import { openApp } from './open'

const FINN = { id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0 }
const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [FINN], children: [FINN] }
const CHILD = { ...FINN, time: time(0), school: 60, weekend: 90, opens: '07:00', closes: '19:00', finish: true, language: 'en', aloud: true, may_ask: true, leave_digits: 0, look: 'younger', space: { used: 0, most: 0, full: false }, guardians: [ROBIN], could: [], channels: [] as object[], wishes: [], waiting: [], singles: 1, own: [] }
const one = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 2300, channel: 'Slow Rails', state: 'active', watched: false, file: `Slow Rails/${title} [${id}].mp4`, ...more })
const AT = 'GET /api/children/4', FILE = '/media/Slow%20Rails/Night%20train%20%5Ba1%5D.mp4'
const film = () => document.querySelector<HTMLVideoElement>('dialog video')
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

async function openChild(hash: string, { child = {}, answers = {}, me = ROBIN as object }: { child?: object; answers?: Record<string, Answer>; me?: object } = {}) {
  localStorage.setItem('untube_me', JSON.stringify(me))
  return openApp([video('x')], hash, { answers: { 'GET /api/me': () => me, [AT]: () => ({ ...CHILD, ...child }), [`${AT}/watched`]: () => [], [`${AT}/videos`]: () => ({ videos: [] }), ...answers } })
}

describe('watching what a child has', () => {
  it('a single video plays in a window, and nobody is told', async () => {
    const s = await openChild('#child/4/videos', { answers: { [`${AT}/videos`]: () => ({ videos: [one('a1', 'Night train'), one('b2', 'Slow boat', { state: 'wanted', file: '' })] }) } })
    await press('Watch Night train'); const box = await screen.findByRole('dialog', { name: 'Night train' }); expect(film()).toHaveAttribute('src', FILE)
    expect(screen.queryByRole('button', { name: 'Watch Slow boat' })).toBeNull(); screen.getByText('Slow boat')
    await userEvent.click(within(box).getByRole('button', { name: 'Close' })); await waitFor(() => expect(film()).toBeNull())
    expect(s.calls.filter(c => c.method !== 'GET' && !c.path.startsWith('/api/activity'))).toEqual([])
  })
  it('says so when it can not be played here', async () => {
    await openChild('#child/4/videos', { answers: { [`${AT}/videos`]: () => ({ videos: [one('a1', 'Night train')] }) } }); await press('Watch Night train'); await screen.findByRole('dialog', { name: 'Night train' })
    film()!.dispatchEvent(new Event('error')); await screen.findByText('This video can not be played here.')
  })
  it('one that was found can be sent from the window', async () => {
    const found = { id: 'a1', title: 'Night train', channel: 'Slow Rails', duration: 2300, thumbnail: '', there: false, file: 'Slow Rails/Night train [a1].mp4' }, s = await openChild('#child/4/videos', { answers: { [`${AT}/find`]: () => [found], [`${AT}/find/youtube`]: () => [], 'POST /api/children/4/videos': () => ({}) } })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Finn' }), 'train'); await press('Watch Night train'); const box = await screen.findByRole('dialog', { name: 'Night train' }); expect(film()).toHaveAttribute('src', FILE)
    await userEvent.click(within(box).getByRole('button', { name: 'Send' })); await waitFor(() => expect(s.sent('POST', '/api/children/4/videos').map(c => c.body)).toEqual([{ video: 'a1', title: 'Night train', duration: 2300 }])); await waitFor(() => expect(film()).toBeNull())
  })
  it('one that the child has already only closes', async () => {
    const found = { id: 'a1', title: 'Night train', channel: 'Slow Rails', duration: 2300, thumbnail: '', there: true, file: 'Slow Rails/Night train [a1].mp4' }; await openChild('#child/4/videos', { answers: { [`${AT}/find`]: () => [found], [`${AT}/find/youtube`]: () => [] } })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Finn' }), 'train'); await press('Watch Night train'); expect(within(await screen.findByRole('dialog', { name: 'Night train' })).queryByRole('button', { name: 'Send' })).toBeNull()
  })
  const seen = (more: object) => ({ id: 'a1', title: 'Night train', at: new Date().toISOString(), time: 1200, duration: 2300, ...more })
  it('what it watched this week, when it is still there', async () => {
    await openChild('#child/4', { answers: { [`${AT}/watched`]: () => [seen({ file: 'Slow Rails/Night train [a1].mp4' }), seen({ id: 'gone', title: 'Long gone', file: '' })] } })
    await press('Watch Night train'); await screen.findByRole('dialog', { name: 'Night train' }); expect(film()).toHaveAttribute('src', FILE); expect(screen.queryByRole('button', { name: 'Watch Long gone' })).toBeNull(); screen.getByText('Long gone')
  })
  const FILM = { id: 'f1', of: 9, title: 'The night train', text: '', season: null, part: '', episode: 0, until: 0, still: '', backdrop: '', time: 900, next: null, series: '', number: '', duration: 5400, box: 'mp4', picture: { codec: 'h264', width: 1920, height: 1080, depth: 8, hdr: false, dolby: 0, says: 'avc1.640028' }, sounds: [], subtitles: [], chapters: [], sizes: [720], copies: true, chip: false }
  it('a film of Cinema plays from its beginning and keeps nothing of who looks', async () => {
    const s = await openChild('#child/4', { me: { ...ROBIN, films: true }, answers: { [`${AT}/watched`]: () => [seen({ id: 'f1', title: 'The night train', film: true })], 'GET /api/films/f1': () => FILM } })
    await press('Watch The night train'); await screen.findByRole('dialog', { name: 'The night train' }); await waitFor(() => expect(film()).not.toBeNull())
    const v = film()!; Object.defineProperty(v, 'duration', { value: 5400, configurable: true }); v.dispatchEvent(new Event('loadedmetadata')); expect(v.currentTime).toBe(0); v.currentTime = 60; v.dispatchEvent(new Event('timeupdate')); v.dispatchEvent(new Event('pause'))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'The night train' })).getByRole('button', { name: 'Close' })); await waitFor(() => expect(film()).toBeNull())
    expect(s.calls.filter(c => c.method === 'PUT' || c.path.includes('/progress'))).toEqual([])
  })
  it('not for who has no films', async () => { await openChild('#child/4', { answers: { [`${AT}/watched`]: () => [seen({ id: 'f1', title: 'The night train', film: true })] } }); await screen.findByText('The night train'); expect(screen.queryByRole('button', { name: 'Watch The night train' })).toBeNull() })
  it('among the ticks of a channel a small button plays, and a tap on the row still ticks', async () => {
    const pick = (id: string, title: string, file: string) => ({ id, title, duration: 2300, thumbnail: '', adult: false, there: false, waits: false, file })
    await openChild('#child/4', { child: { channels: [{ id: 'UCa', name: 'Slow Rails', how: 'first', videos: 1, kids: false, whole: false, picture: '' }] }, answers: { [`${AT}/channels/UCa/videos`]: () => [pick('a1', 'Night train', 'Slow Rails/Night train [a1].mp4'), pick('c3', 'No file', '')] } })
    await press('Options for Slow Rails'); await press('Choose videos'); const list = await screen.findByRole('dialog', { name: 'Choose from Slow Rails' }), box = within(list).getByRole('checkbox', { name: /Night train/ })
    await userEvent.click(within(list).getByRole('button', { name: 'Watch Night train' })); await screen.findByRole('dialog', { name: 'Night train' }); expect(film()).toHaveAttribute('src', FILE); expect(box).not.toBeChecked()
    expect(within(list).queryByRole('button', { name: 'Watch No file' })).toBeNull(); await userEvent.click(box); expect(box).toBeChecked()
  })
})
