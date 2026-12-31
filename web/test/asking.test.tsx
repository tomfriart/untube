/** Who asks an admin first, and the questions that admins answer. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { sameDay } from './clock'
import { refuse, video, type Answer } from './library'
import { channel, openApp } from './open'
import { ANSWERS, DEFAULTS, row } from './settingsServer'
import type { Settings } from '../src/data/types'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, NOOR = { ...ROBIN, id: 2, name: 'Noor' }, SAM = { ...ROBIN, id: 3, name: 'Sam', role: 'member' }
const as = (who: object, asks = false) => ({ ...who, pin: 0, asks, password_at: '', shared: false, others: [NOOR] })
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const open = (who: object, hash: string, answers: Record<string, Answer> = {}, videos = [video('x')], settings: object = {}) => {
  localStorage.setItem('untube_me', JSON.stringify(who)); return openApp(videos, hash, { settings: { ...DEFAULTS, ...settings } as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => who, ...answers } })
}
sameDay()
const TOLD = 'Asked. You see the answer under Channels.', ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString()
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('all videos are for admins', () => {
  const add = async (who: object, here: object) => { const s = await open(who, '#rejected', { 'GET /api/channels/look': () => here, 'POST /api/channels': () => ({ id: 'UCrails', name: 'Slow Rails' }) }); await press('Add a channel or a video'); await press(/^Channel/); const d = within(await screen.findByRole('dialog')); await userEvent.type(d.getByRole('textbox'), '@slowrails'); return Object.assign(s, { d }) }
  const HERE = { id: 'UCrails', name: 'Slow Rails', thumbnail: '', there: 38, mine: false }, choices = (d: { getAllByRole: (role: string) => HTMLElement[] }) => d.getAllByRole('radio').map(r => r.textContent)
  it('a member gets the latest, without a choice', async () => {
    const s = await add(as(SAM), {}); expect(s.d.queryByRole('radiogroup')).toBeNull(); expect(s.d.queryByRole('spinbutton')).toBeNull(); expect(s.d.getByText('Its new videos are downloaded by themselves from now on.')).toBeInTheDocument()
    await userEvent.click(s.d.getByRole('button', { name: 'Add' })); await toast('Slow Rails added'); expect(s.sent('POST', '/api/channels')[0]!.body).toEqual({ url: '@slowrails', download_mode: 'latest', max_days_old: 0 })
  })
  it('of a channel that is here a member can have what is there', async () => { const s = await add(as(SAM), HERE); await s.d.findByText('Already on this server'); expect(choices(s.d)).toEqual(['All 38', 'Only new ones']) })
  it('an admin chooses', async () => { const s = await add(as(ROBIN), {}); expect(choices(s.d)).toEqual(['Only the latest', 'All videos']) })
  const fields = async (who: object, mode: 'all' | 'latest') => { const s = await open(who, '#settings/channels'); act(() => { s.lib.channels.value = [channel('a', 'Slow Rails', { download_mode: mode })] }); await userEvent.click(await screen.findByRole('button', { name: /^Slow Rails/ })); return within(row('a').closest('.chan') as HTMLElement) }
  it('afterwards too: only who has them still sees the choice', async () => {
    const c = await fields(as(SAM), 'latest'); expect(c.getByRole('switch', { name: 'Look for new videos' })).toBeInTheDocument(); expect(c.queryByRole('radiogroup', { name: 'Download' })).toBeNull(); expect(c.queryByRole('spinbutton', { name: 'Not older than' })).toBeNull()
  })
  it('and is told that there is no way back', async () => { const c = await fields(as(SAM), 'all'); expect(c.getByRole('radio', { name: 'All' })).toBeChecked(); expect(c.getByText('Only an admin can choose all videos again.')).toBeInTheDocument() })
  it.each([['an admin', as(ROBIN)], ['who asks first', as(SAM, true)]])('%s always sees it', async (_, who) => { const c = await fields(who, 'latest'); expect(c.getByRole('radio', { name: 'Newest' })).toBeChecked(); expect(c.queryByText('Only an admin can choose all videos again.')).toBeNull() })
})

describe('who asks first', () => {
  const sam = as(SAM, true), asked = (body: object = { asked: true, name: 'Two Wheels North' }) => () => refuse(202, body)
  const add = async (what: 'Channel' | 'Video', answers: Record<string, Answer> = {}) => {
    const s = await open(sam, '#rejected', { 'GET /api/channels/look': () => ({}), ...answers }); await press('Add a channel or a video'); await press(what === 'Video' ? /^Video by URL/ : /^Channel/); const d = within(await screen.findByRole('dialog')); return Object.assign(s, { d, field: d.getByRole('textbox') })
  }
  it('asks for a channel, and the admin chooses which videos', async () => {
    const s = await add('Channel', { 'POST /api/channels': asked() }); expect(s.d.queryByRole('radiogroup')).toBeNull(); expect(s.d.queryByRole('button', { name: 'Add' })).toBeNull(); await userEvent.type(s.field, '@twowheels')
    expect(s.d.getByText('An admin says whether it comes, and whether with all its videos or only new ones.')).toBeInTheDocument(); await userEvent.click(s.d.getByRole('button', { name: 'Ask' })); await toast(TOLD); expect(screen.queryByRole('dialog')).toBeNull()
    await press('Look'); await waitFor(() => expect(location.hash).toBe('#settings/channels?at=asked'))
  })
  it('adds a channel that is here, and asks for its older videos', async () => {
    const s = await add('Channel', { 'GET /api/channels/look': () => ({ id: 'UCrails', name: 'Slow Rails', thumbnail: '', there: 38, mine: false }), 'POST /api/channels': () => refuse(201, { ...channel('UCrails', 'Slow Rails'), taken: 38, asked: true }) })
    await userEvent.type(s.field, '@slowrails'); await s.d.findByText('Already on this server'); expect(s.d.queryByText(/An admin/)).toBeNull(); await userEvent.click(s.d.getByRole('radio', { name: 'Older too' }))
    expect(s.d.getByText('An admin looks at the older ones first.')).toBeInTheDocument(); expect(s.d.queryByRole('spinbutton')).toBeNull(); await userEvent.click(s.d.getByRole('button', { name: 'Add' })); await toast('Slow Rails added, with 38 videos. Asked for the older ones.')
  })
  it('asks for one video, unless it is here', async () => {
    const s = await add('Video', { 'POST /api/downloads/oneoff': asked() }); await userEvent.type(s.field, 'https://youtu.be/abcdefghijk'); expect(s.d.getByText('An admin looks at it first, unless it is on the server already.')).toBeInTheDocument()
    await userEvent.click(s.d.getByRole('button', { name: 'Ask' })); await toast(TOLD)
  })
  it('asks for a video that was removed and is gone', async () => {
    const s = await open(sam, '#feed', { 'POST /api/videos/x/restore': asked() }, [video('x', { ghost: true })]); await press('Ask for it'); await toast(TOLD); expect(s.sent('POST', '/api/videos/x/restore')).toHaveLength(1)
  })
  it('takes back one that is still there', async () => { await open(sam, '#feed', {}, [video('x', { ghost: true, there: true })]); expect(await screen.findByRole('button', { name: 'Take back' })).toBeInTheDocument() })
  const stub = (n: number, status = 'available') => ({ id: `n${n}`, title: `Film ${n}.`, duration: 65, thumbnail: '', status })
  it('asks for at most ten in Browse', async () => {
    const s = await open(sam, '#browse/a', { 'GET /api/channels/a/browse': ({ query }) => query.shorts ? [] : [...Array.from({ length: 12 }, (_, i) => stub(i)), stub(12, 'asked')], 'POST /api/videos/download': ({ body }) => ({ ok: true, queued: 2, asked: (body as { video_ids: string[] }).video_ids.length - 2 }) })
    await screen.findByText('Film 0.'); expect(screen.getAllByText('Asked')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Select all' })).toBeNull(); for (const b of screen.getAllByRole('checkbox').slice(0, 11)) await userEvent.click(b)
    expect(screen.getByRole('button', { name: '11 chosen, at most 10 at a time' })).toBeDisabled(); await userEvent.click(screen.getAllByRole('checkbox')[0]!); await press('Ask for 10 videos')
    await toast('Asked for 8 videos, 2 are waiting to be downloaded. You see the answers under Channels.'); expect(s.sent('POST', '/api/videos/download').map(c => (c.body as { video_ids: string[] }).video_ids.length)).toEqual([10])
  })
  it('asks for the older videos of a channel, which stays as it is until then', async () => {
    const s = await open(sam, '#settings/channels', { 'PUT /api/channels/a': () => refuse(202, { ...channel('a', 'Slow Rails'), download_mode: 'latest', asked: true }) }); act(() => { s.lib.channels.value = s.lib.channels.value.map(c => ({ ...c, download_mode: 'latest', max_days_old: 0 } as typeof c)) })
    await userEvent.click(within(row('a')).getByRole('button', { name: /^Slow Rails/ })); const all = await within(row('a')).findByRole('radio', { name: 'All' }); await userEvent.click(all); await toast(TOLD); expect(all).not.toBeChecked()
  })
  it('imports no lists', async () => {
    await open(sam, '#settings/channels'); await waitFor(() => row('get')); expect(document.querySelector('[data-at=elsewhere], [data-at=import_list], [data-at=import_opml]')).toBeNull(); expect(within(screen.getByRole('navigation', { name: 'On this page' })).queryByText(/elsewhere/)).toBeNull()
    await userEvent.type(screen.getByRole('textbox', { name: 'Find a setting' }), 'takeout'); await waitFor(() => expect(screen.getByText('No setting matches')).toBeInTheDocument())
  })
  it('sees what became of it', async () => {
    const q = (id: number, more: object) => ({ id, who: SAM, kind: 'channel', subject: `UC${id}`, name: `Channel ${id}`, url: '', picture: '', older: false, duration: 0, videos: null, newest: false, space: null, monthly: null, made: ago(1), answer: '', answered: '', by: null, ...more })
    await open(sam, '#settings/channels', { 'GET /api/me/requests': () => [q(1, {}), q(2, { answer: 'no', by: ROBIN, answered: ago(24) }), q(3, { answer: 'new', by: ROBIN, answered: ago(0) }), q(4, { answer: 'late', answered: ago(24) }), q(5, { older: true }), q(6, { kind: 'video', answer: 'yes', by: null, answered: ago(0) })] })
    await waitFor(() => row('asked')); expect([...row('asked').querySelectorAll('.opt-text')].map(e => [...e.children].map(c => c.textContent))).toEqual([['Channel 1', 'Waiting for an answer'], ['Channel 2', 'Robin said no, yesterday'], ['Channel 3', 'Robin said only new ones, today'], ['Channel 4', 'Nobody answered'], ['Channel 5, all videos', 'Waiting for an answer'], ['Channel 6', 'Somebody said yes, today']])
  })
  it('nothing asked: no section', async () => { const s = await open(sam, '#settings/channels', { 'GET /api/me/requests': () => [] }); await waitFor(() => expect(s.sent('GET', '/api/me/requests').length).toBeGreaterThan(0)); expect(document.querySelector('[data-at=asked]')).toBeNull() })
  it('for everybody else everything stays', async () => {
    const s = await open(as(SAM), '#settings/channels'); await waitFor(() => row('elsewhere')); expect(s.sent('GET', '/api/me/requests')).toHaveLength(0); expect(row('import_list')).toBeInTheDocument()
  })
  it('an admin with that mark asks nobody', async () => { await open(as(ROBIN, true), '#rejected'); await press('Add a channel or a video'); await press(/^Video by URL/); expect(await screen.findByRole('button', { name: 'Download' })).toBeInTheDocument() })
})

describe('the questions', () => {
  const GB = 1024 ** 3
  const q = (id: number, more: object = {}) => ({ id, who: SAM, kind: 'channel', subject: `UC${id}`, name: 'Two Wheels North', url: 'https://www.youtube.com/@twowheels', picture: '', older: false, duration: 0, videos: 212, newest: false, space: 36 * GB, monthly: GB, made: ago(0.2), answer: '', answered: '', by: null, ...more })
  const server = (waiting: object[], answered: object[] = []) => { const now = { waiting, answered }; return Object.assign(now, { answers: { 'GET /api/admin/requests': () => ({ waiting: now.waiting, answered: now.answered }) } as Record<string, Answer> }) }
  const cards = () => [...document.querySelectorAll('.ask')].map(c => within(c as HTMLElement))
  it('say who wants what, and what it takes', async () => {
    await open(as(ROBIN), '#admin/requests', server([q(1)]).answers); const [one] = await waitFor(() => { expect(cards()).toHaveLength(1); return cards() })
    expect(one!.getByText('Sam wants to add a channel')).toBeInTheDocument(); expect(one!.getByText('12 min ago')).toBeInTheDocument(); expect(one!.getByRole('link', { name: /^Two Wheels North/ })).toHaveAttribute('href', 'https://www.youtube.com/@twowheels')
    expect(one!.getByText('All 212 videos take about 36 GB. New ones take about 1 GB a month.')).toBeInTheDocument(); expect(one!.getAllByRole('button').map(b => b.textContent)).toEqual(['No', 'All', 'Only new'])
    expect(screen.getByRole('link', { name: 'Requests' })).toHaveAttribute('aria-current', 'page')
  })
  it.each<[string, object, string]>([
    ['more than a check takes', { newest: true, videos: 100 }, 'The newest 100 videos take about 36 GB. New ones take about 1 GB a month.'], ['no size known', { space: null, monthly: null }, 'It has 212 videos.'], ['no size known, and more', { space: null, monthly: null, newest: true, videos: 100 }, 'It has more than 100 videos.'],
    ['one video', { videos: 1, monthly: null }, 'Its only video takes about 36 GB.'], ['nothing that fits', { videos: 0, space: 0, monthly: null }, 'It has no videos that fit the limits here.'], ['hardly any new ones', { monthly: 1024 }, 'All 212 videos take about 36 GB. New ones are rare.'], ['nothing known', { videos: null, space: null, monthly: null }, ''],
    ['a video', { kind: 'video', duration: 1100, videos: null, space: 0.3 * GB, monthly: null }, '18:20, about 307.2 MB'], ['a video of unknown size', { kind: 'video', duration: 1100, videos: null, space: null, monthly: null }, '18:20'],
  ])('what it takes: %s', async (_, more, text) => { await open(as(ROBIN), '#admin/requests', server([q(1, more)]).answers); await waitFor(() => expect(cards()).toHaveLength(1)); expect(document.querySelector('.ask .takes')?.textContent ?? '').toBe(text) })
  it('one video: no or yes; older ones: no or all', async () => {
    await open(as(ROBIN), '#admin/requests', server([q(1, { kind: 'video', name: 'The last steam depot' }), q(2, { older: true })]).answers); const [film, older] = await waitFor(() => { expect(cards()).toHaveLength(2); return cards() })
    expect(film!.getByText('Sam wants to add a video')).toBeInTheDocument(); expect(film!.getAllByRole('button').map(b => b.textContent || b.getAttribute('aria-label'))).toEqual(['Watch The last steam depot', 'No', 'Yes']); expect(older!.getByText('Sam wants the older videos of a channel')).toBeInTheDocument(); expect(older!.getAllByRole('button').map(b => b.textContent)).toEqual(['No', 'All']); expect(older!.getByText('All 212 videos take about 36 GB.')).toBeInTheDocument()
  })
  it.each([['No', 'no'], ['All', 'all'], ['Only new', 'new']])('"%s"', async (name, answer) => {
    const s = server([q(1)]), a = await open(as(ROBIN), '#admin/requests', { ...s.answers, 'POST /api/admin/requests/1': () => { s.waiting = []; s.answered = [q(1, { answer, by: ROBIN, answered: ago(0) })]; return { ok: true } } }); await press(name)
    await waitFor(() => expect(a.sent('POST', '/api/admin/requests/1')[0]?.body).toEqual({ answer })); await waitFor(() => expect(cards()).toHaveLength(0)); expect(await screen.findByRole('heading', { name: 'Answered' })).toBeInTheDocument(); expect(screen.getByText('Nothing to answer')).toBeInTheDocument()
  })
  it('somebody was first', async () => {
    const s = server([q(1)]); await open(as(ROBIN), '#admin/requests', { ...s.answers, 'POST /api/admin/requests/1': () => { s.waiting = []; s.answered = [q(1, { answer: 'new', by: NOOR, answered: ago(0) })]; return refuse(409, { error: 'Somebody answered this already.', by: NOOR, answer: 'new' }) } })
    await press('No'); await toast('Not answered: Somebody answered this already.'); expect(await screen.findByText('Noor said only new ones, today')).toBeInTheDocument()
  })
  it('what was answered, by whom and for whom', async () => {
    const all = [q(1, { answer: 'all', by: ROBIN, answered: ago(24) }), q(2, { answer: 'no', by: NOOR, answered: '2026-12-03T10:00:00+00:00' }), q(3, { kind: 'video', name: 'A film', answer: 'yes', by: null, answered: ago(0) }), q(4, { answer: 'late', answered: ago(0) }), q(5, { older: true, answer: 'all', by: ROBIN, answered: ago(0) })]
    await open(as(ROBIN), '#admin/requests', server([], all).answers); await waitFor(() => row('answered')); expect([...row('answered').querySelectorAll('.opt-text')].map(e => [...e.children].map(c => c.textContent))).toEqual([
      ['Two Wheels North, for Sam', 'You said all, yesterday'], ['Two Wheels North, for Sam', 'Noor said no, on 3 December'], ['A film, for Sam', 'Somebody said yes, today'], ['Two Wheels North, for Sam', 'Nobody answered'], ['All videos of Two Wheels North, for Sam', 'You said all, today']])
  })
  it('nothing yet', async () => { await open(as(ROBIN), '#admin/requests', server([]).answers); expect(await screen.findByText('Nothing to answer')).toBeInTheDocument(); expect(screen.getByText('Whoever has to ask first gets an answer here. You choose who that is under People.')).toBeInTheDocument(); expect(document.querySelector('[data-at=answered]')).toBeNull() })
  it('the number stands on my picture and leads there; a new one appears by itself', async () => {
    const s = server([]), a = await open(as(ROBIN), '#library', s.answers), count = (n: number) => act(() => { a.lib.requestCount.value = n; a.lib.topics.value = { ...a.lib.topics.value, asked: `a${n}` } as typeof a.lib.topics.value })
    s.waiting = [q(1), q(2)]; count(2); act(() => { a.lib.sentCount.value = 1 }); await press('Robin, your menu, 3 waiting'); expect(screen.getByRole('menuitem', { name: 'Sent to you 1' })).toBeInTheDocument(); await userEvent.click(screen.getByRole('menuitem', { name: 'Admin 2' }))
    await waitFor(() => expect(location.hash).toBe('#admin/requests')); await waitFor(() => expect(cards()).toHaveLength(2)); s.waiting = [q(1), q(2), q(3)]; count(3); await waitFor(() => expect(cards()).toHaveLength(3))
  })
  it('nothing waiting: Admin opens People', async () => { await open(as(ROBIN), '#library'); await press('Robin, your menu'); await userEvent.click(screen.getByRole('menuitem', { name: 'Admin' })); await waitFor(() => expect(location.hash).toBe('#admin/people')) })
  it('children: for who looks after them, before the others', async () => {
    const FINN = { ...SAM, id: 4, name: 'Finn', role: 'child' }, robin = { ...as(ROBIN), children: [FINN] }, wish = { id: 7, who: FINN, kind: 'subject', subject: 'trains', made: ago(0.2) }, more = { ...wish, id: 8, kind: 'time', subject: '2026-12-24', watched: 3600, most: 3600, closes: '19:00' }
    const said = (id: number, what: object) => ({ ...wish, id, by: ROBIN, ...what }), now = { waiting: [wish, more], answered: [said(3, { answer: 'sent', answered: ago(1) }), said(4, { kind: 'time', subject: '2026-12-24', answer: 'more', minutes: 30, by: NOOR, answered: ago(0) }), said(5, { subject: 'sea', answer: 'no', answered: '2026-12-03T10:00:00+00:00' }), said(6, { answer: 'late', by: null, answered: ago(2) })] }
    const s = await open(robin, '#admin/requests', { ...server([q(1)], [q(2, { answer: 'no', by: ROBIN, answered: ago(0.5) })]).answers, 'GET /api/children/wishes': () => now, 'POST /api/children/wishes/8': () => { now.waiting = [wish]; return { done: true } } })
    await waitFor(() => expect([...document.querySelectorAll('.ask')].map(c => c.getAttribute('aria-label'))).toEqual(['Finn would like: Trains', 'Finn asks for more time', 'Sam wants to add a channel'])); expect(screen.queryByText('Nothing to answer')).toBeNull()
    await waitFor(() => row('answered')); expect([...row('answered').querySelectorAll('.opt-text')].map(e => [...e.children].map(c => c.textContent))).toEqual([['More time, for Finn', 'Noor gave 30 minutes, today'], ['Two Wheels North, for Sam', 'You said no, today'], ['Trains, for Finn', 'You sent something, today'], ['Trains, for Finn', 'Nobody answered'], ['The sea, for Finn', 'You said not now, on 3 December']])
    await press('15 minutes'); await waitFor(() => expect(cards()).toHaveLength(2)); expect(s.sent('POST', '/api/children/wishes/8')[0]!.body).toEqual({ answer: 'more', minutes: 15 })
  })
  it('without children nobody asks for their questions', async () => { const s = await open(as(ROBIN), '#admin/requests', server([]).answers); await screen.findByText('Nothing to answer'); expect(s.sent('GET', '/api/children/wishes')).toHaveLength(0) })
  it('is no page for a member', async () => { await open(as(SAM), '#admin/requests'); await waitFor(() => expect(location.hash).toBe('#feed')) })
  it('its words lead there', async () => { await open(as(ROBIN), '#settings/channels'); await userEvent.type(await screen.findByRole('textbox', { name: 'Find a setting' }), 'approve'); expect(await screen.findByRole('link', { name: /Requests/ })).toHaveAttribute('href', '#admin/requests') })
})

describe('the login screen, for admins', () => {
  const opened = async (server: object = {}) => {
    let now: object = { ...DEFAULTS, check_interval: 180, ...server }
    const s = await open(as(ROBIN), '#admin/sign-in', { 'GET /api/admin/settings': () => now, 'PUT /api/admin/settings': c => now = { ...now, ...c.body as object } }); await waitFor(() => row('login_screen'))
    return { s, saved: () => s.sent('PUT', '/api/admin/settings').map(c => c.body), pick: (name: string) => userEvent.click(within(row('login_screen')).getByRole('radio', { name })) }
  }
  const colours = () => within(within(row('login_screen')).getByRole('radiogroup', { name: 'Colour of the login screen' })).getAllByRole('radio').map(r => r.textContent)
  it('looks like the device, or has a theme of its own', async () => {
    const { saved, pick } = await opened(); expect(within(row('login_screen')).getByRole('radio', { name: 'Per device' })).toBeChecked(); expect(document.querySelector('[data-at=door_theme], [data-at=door_accent]')).toBeNull()
    await pick('Expressive'); await waitFor(() => row('door_theme')); expect(colours()).toEqual(['Violet', 'Blue', 'Teal', 'Green']); await pick('Teal'); await pick('Dark'); await pick('Per device'); await waitFor(() => expect(document.querySelector('[data-at=door_theme]')).toBeNull())
    expect(saved()).toEqual([{ door_skin: 'expressive', door_accent: 'violet' }, { door_accent: 'teal' }, { door_theme: 'dark' }, { door_skin: '' }])
  })
  it('takes a colour that fits the theme', async () => {
    const { saved, pick } = await opened({ door_skin: 'glass', door_accent: 'red' }); expect(colours()).toHaveLength(8); await pick('Dot'); await pick('Glass'); await pick('Red'); await pick('Expressive')
    await waitFor(() => expect(saved()).toEqual([{ door_skin: 'dot', door_accent: 'none' }, { door_skin: 'glass', door_accent: 'violet' }, { door_accent: 'red' }, { door_skin: 'expressive', door_accent: 'violet' }]))
  })
})
