/** What a child asks for, and the single videos a grown-up gives it. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { time } from './kids'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'

const FINN = { id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0 }, LOU = { ...FINN, id: 5, name: 'Lou', tint: 1 }
const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [FINN, LOU], children: [FINN, LOU] }
const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString()
// With a question for time the server says the day it is about.
const MORE = { id: 7, who: FINN, kind: 'time', subject: '2026-12-24', made: ago(0.2), watched: 3600, most: 3600, closes: '19:00' }, TRAINS = { id: 8, who: FINN, kind: 'subject', subject: 'trains', made: ago(0.2) }
const CHILD = { ...FINN, time: time(0), school: 60, weekend: 90, opens: '07:00', closes: '19:00', finish: true, language: 'en', aloud: true, may_ask: true, leave_digits: 0, look: 'younger', space: { used: 0, most: 0, full: false }, guardians: [ROBIN], could: [], channels: [], wishes: [] as object[], singles: 6, own: [] }
const single = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 2300, channel: 'Slow Rails', state: 'active', watched: false, ...more })
const found = (id: string, title: string, there = false) => ({ id, title, channel: 'Slow Rails', duration: 2300, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, there })
const button = (name: string | RegExp) => screen.findByRole('button', { name }), press = async (name: string | RegExp) => userEvent.click(await button(name))
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const region = async (name: string) => within(await screen.findByRole('region', { name }))
const field = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Find something for Finn' })
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

async function openChild(hash = '#child/4', { child = {}, answers = {}, me = ROBIN as object }: { child?: object; answers?: Record<string, Answer>; me?: object } = {}) {
  localStorage.setItem('untube_me', JSON.stringify(me)); const now = { child: { ...CHILD, ...child } as Record<string, unknown> }
  const s = await openApp([video('x')], hash, { answers: { 'GET /api/me': () => me, 'GET /api/children/4': () => now.child, 'PUT /api/children/4': c => (now.child = { ...now.child, ...c.body as object }), 'GET /api/children/4/watched': () => [], 'GET /api/children/4/videos': () => ({ videos: [] }), ...answers } })
  return Object.assign(s, { now })
}

describe('what it asks', () => {
  it('nothing: no heading', async () => { await openChild(); await screen.findByRole('heading', { name: 'Watching time' }); expect(screen.queryByRole('heading', { name: 'Waiting for you' })).toBeNull() })
  it('more time: given, and gone', async () => {
    const s = await openChild('#child/4', { child: { wishes: [MORE] }, answers: { 'POST /api/children/wishes/7': () => { s.now.child = { ...s.now.child, wishes: [], time: time(15) }; return { done: true } } } }); await screen.findByRole('heading', { name: 'Waiting for you' }); const card = await region('Finn asks for more time')
    card.getByText('60 of 60 minutes watched. Bedtime is at 19:00.'); card.getByText('12 min ago'); expect(card.getAllByRole('button').map(b => b.textContent)).toEqual(['No', '15 min', '30 min', '60 min'])
    await userEvent.click(card.getByRole('button', { name: '15 minutes' })); await toast('Finn has 15 minutes more'); expect(s.sent('POST', '/api/children/wishes/7').map(c => c.body)).toEqual([{ answer: 'more', minutes: 15 }]); await waitFor(() => expect(screen.queryByRole('heading', { name: 'Waiting for you' })).toBeNull()); await screen.findByText('left today, 45 of 60 watched')
  })
  it('more time without hours: no bedtime', async () => { await openChild('#child/4', { child: { wishes: [{ ...MORE, closes: '' }] } }); (await region('Finn asks for more time')).getByText('60 of 60 minutes watched.') })
  it('no', async () => { const s = await openChild('#child/4', { child: { wishes: [MORE] }, answers: { 'POST /api/children/wishes/7': () => ({ done: true }) } }); await userEvent.click((await region('Finn asks for more time')).getByRole('button', { name: 'No' })); await toast('You said no'); expect(s.sent('POST', '/api/children/wishes/7')[0]!.body).toEqual({ answer: 'no' }) })
  it('somebody was first', async () => { await openChild('#child/4', { child: { wishes: [MORE] }, answers: { 'POST /api/children/wishes/7': () => ({ done: false }) } }); await press('15 minutes'); await toast('Not needed any more: it was answered already, or the day is over') })
  it('something to see: later, or find it', async () => {
    const s = await openChild('#child/4', { child: { wishes: [TRAINS] }, answers: { 'POST /api/children/wishes/8': () => ({ done: true }) } }), card = await region('Finn would like: Trains'); expect(card.getByRole('link', { name: 'Find something' })).toHaveAttribute('href', '#child/4/videos?wish=8')
    await userEvent.click(card.getByRole('button', { name: 'Not now' })); await toast('You said not now'); expect(s.sent('POST', '/api/children/wishes/8')[0]!.body).toEqual({ answer: 'no' })
  })
  it('a new one appears by itself', async () => {
    const s = await openChild(); await screen.findByRole('heading', { name: 'Watching time' }); s.now.child = { ...s.now.child, wishes: [TRAINS] }; act(() => { s.lib.topics.value = { ...s.lib.topics.value, asked: 'other' } as typeof s.lib.topics.value }); await region('Finn would like: Trains')
  })
  it('may ask, or not', async () => { const s = await openChild(); const may = await screen.findByRole('switch', { name: 'May ask for more time' }); expect(may).toHaveAttribute('aria-checked', 'true'); await userEvent.click(may); await waitFor(() => expect(s.sent('PUT', '/api/children/4').map(c => c.body)).toEqual([{ may_ask: false }])) })
  it('the number stands on my picture and with the child', async () => {
    const s = await openChild('#feed'); act(() => { s.lib.wishCounts.value = { 4: 2, 5: 1 }; s.lib.requestCount.value = 1 }); await press('Robin, your menu, 4 waiting'); const names = screen.getAllByRole('menuitem').map(i => i.textContent); expect(names).toContain('Admin 1'); expect(names.filter(n => /Finn|Lou/.test(n!)).map(n => n!.slice(-1))).toEqual(['2', '1'])
    await userEvent.click(screen.getByRole('menuitem', { name: /Finn/ })); await waitFor(() => expect(location.hash).toBe('#child/4'))
  })
})

describe('watched this week', () => {
  const seen = (id: string, title: string, at: string, more: object = {}) => ({ id, title, thumbnail: '', at, time: 1320, duration: 3120, ...more })
  it('title, day and how far', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T17:00:00') })
    try {
      await openChild('#child/4', { answers: { 'GET /api/children/4/watched': () => [seen('a', 'Kelp', new Date('2026-12-24T16:00:00').toISOString(), { time: 3100 }), seen('b', 'Night train', new Date('2026-12-23T16:00:00').toISOString()), seen('c', 'Walnut', new Date('2026-12-21T10:00:00').toISOString(), { time: 20 })] } })
      const rows = await waitFor(async () => { const all = [...document.querySelectorAll('.week .opt-text')]; expect(all).toHaveLength(3); return all }); expect(rows.map(r => [...r.children].map(c => c.textContent))).toEqual([['Kelp', 'Today, watched to the end'], ['Night train', 'Yesterday, 22 of 52 minutes'], ['Walnut', 'Monday, less than a minute']])
      expect(document.querySelector('.week img')).toHaveAttribute('src', '/api/children/4/videos/a/thumb?w=360')
    } finally { vi.useRealTimers() }
  })
  it('nothing yet', async () => { await openChild(); await screen.findByText('What Finn watches stands here for a week.') })
})

describe('single videos', () => {
  const open = (answers: Record<string, Answer> = {}, hash = '#child/4/videos', child: object = {}, me: object = ROBIN) => openChild(hash, { child, me, answers })
  it('the way there, and how many', async () => { await openChild(); const link = await screen.findByRole('link', { name: /^Single videos/ }); expect(link).toHaveAttribute('href', '#child/4/videos'); expect(link).toHaveTextContent('6 videos'); await userEvent.click(link); await screen.findByRole('heading', { level: 1, name: 'Single videos' }); await press('Back'); await screen.findByRole('heading', { level: 1, name: 'Finn' }) })
  it('none yet', async () => { await openChild('#child/4', { child: { singles: 0, own: [] } }); expect(await screen.findByRole('link', { name: /^Single videos/ })).toHaveTextContent('None yet') })
  it('what it has, and where it stands', async () => {
    await open({ 'GET /api/children/4/videos': () => ({ videos: [single('a', 'The last steam depot'), single('b', 'Kelp', { watched: true }), single('c', 'New one', { state: 'wanted', channel: '', thumbnail: 'https://i.ytimg.com/vi/c/mqdefault.jpg' }), single('d', 'Old one', { state: 'waiting' })] }) })
    await screen.findByText('The last steam depot'); expect([...document.querySelectorAll('.picklist .what .mut')].map(e => e.textContent)).toEqual(['Slow Rails, 38:20', 'Slow Rails, 38:20, watched to the end', '38:20, on its way', 'Slow Rails, 38:20, for 18 and over, so not shown'])
    expect([...document.querySelectorAll('.picklist img')].map(i => i.getAttribute('src')).slice(1, 3)).toEqual(['/api/children/4/videos/b/thumb?w=360', '/api/thumb?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2Fc%2Fmqdefault.jpg&w=360'])
  })
  it('nothing yet', async () => { await open(); await screen.findByText('No single videos yet'); await screen.findByText('Look for something above, or choose Send with one of your own videos.') })
  it('taken back, after a question', async () => {
    const s = await open({ 'GET /api/children/4/videos': () => ({ videos: s2 }) }); await press('Take back Kelp'); const d = within(await screen.findByRole('dialog')); s2 = []; await userEvent.click(d.getByRole('button', { name: 'Take back' })); await screen.findByText('No single videos yet'); expect(s.sent('DELETE', '/api/children/4/videos/b')).toHaveLength(1)
  })
  let s2: object[] = []; beforeEach(() => { s2 = [single('b', 'Kelp')] })

  const FOUND: Record<string, Answer> = { 'GET /api/children/4/find': () => [found('a', 'Night train'), found('b', 'Train museum', true)], 'GET /api/children/4/find/youtube': () => [found('yyyyyyyyyyy', 'Trains in the snow')] }
  it('typing looks in the own videos first, then on YouTube', async () => {
    const s = await open(FOUND); await userEvent.type(await field(), 'train'); const own = await region('In your videos'); await own.findByText('Night train'); expect(s.sent('GET', '/api/children/4/find').at(-1)!.query).toEqual({ q: 'train' }); own.getByText('Finn has it'); expect(own.queryByRole('button', { name: 'Send Train museum' })).toBeNull()
    const tube = await region('On YouTube'); await tube.findByText('Trains in the snow', undefined, { timeout: 2500 }); expect(s.sent('GET', '/api/children/4/find/youtube').map(c => c.query)).toEqual([{ q: 'train' }]); expect(screen.queryByText('No single videos yet')).toBeNull(); expect(document.querySelector('.picklist img')).toHaveAttribute('src', '/api/videos/a/thumb?w=360')
    await userEvent.clear(await field()); await screen.findByText('No single videos yet')
  })
  it('Enter does not wait', async () => { const s = await open(FOUND); await userEvent.type(await field(), 'train{Enter}'); await waitFor(() => expect(s.sent('GET', '/api/children/4/find/youtube')).toHaveLength(1), { timeout: 300 }) })
  it('sends one of the own, and one of YouTube', async () => {
    const s = await open(FOUND); await userEvent.type(await field(), 'train{Enter}'); await press('Send Night train'); await toast('Sent to Finn'); expect(s.sent('POST', '/api/children/4/videos')[0]!.body).toEqual({ video: 'a', title: 'Night train', duration: 2300 }); await waitFor(() => expect(screen.queryByRole('button', { name: 'Send Night train' })).toBeNull())
    await press('Send Trains in the snow'); await toast('On its way to Finn'); expect(s.sent('POST', '/api/children/4/videos')[1]!.body).toEqual({ video: 'yyyyyyyyyyy', title: 'Trains in the snow', duration: 2300 })
  })
  it('refused: says why, and it can be tried again', async () => { await open({ ...FOUND, 'POST /api/children/4/videos': () => new Error('Video is 200 min long; the limit is 60 min') }); await userEvent.type(await field(), 'train{Enter}'); await press('Send Trains in the snow'); await toast('Not sent: Video is 200 min long; the limit is 60 min'); await button('Send Trains in the snow') })
  it('YouTube does not answer: the own ones stay, and it is asked again only when wanted', async () => {
    let answers = false; const s = await open({ ...FOUND, 'GET /api/children/4/find/youtube': () => answers ? [found('yyyyyyyyyyy', 'Trains in the snow')] : refuse(502, { error: 'YouTube did not answer. Try again in a moment.' }) }); await userEvent.type(await field(), 'train{Enter}'); await screen.findByText('YouTube did not answer. Try again in a moment.'); await screen.findByText('Night train')
    answers = true; await press('Try again'); await screen.findByText('Trains in the snow'); expect(s.sent('GET', '/api/children/4/find/youtube')).toHaveLength(2)
  })
  it('nothing found', async () => { await open({ 'GET /api/children/4/find': () => [], 'GET /api/children/4/find/youtube': () => [] }); await userEvent.type(await field(), 'qqq{Enter}'); await screen.findByText('None of your videos fits.'); await screen.findByText('Nothing on YouTube that fits.') })
  it('who asks an admin first looks in the own videos only', async () => { const s = await open(FOUND, undefined, {}, { ...ROBIN, role: 'member', asks: true }); await userEvent.type(await field(), 'train{Enter}'); await screen.findByText('Night train'); expect(screen.queryByRole('region', { name: 'On YouTube' })).toBeNull(); expect(s.sent('GET', '/api/children/4/find/youtube')).toHaveLength(0) })
  it('for a question: the words are there, and sending answers it', async () => {
    const s = await open({ ...FOUND, 'POST /api/children/4/videos': () => { s.now.child = { ...s.now.child, wishes: [] }; return { ok: true } } }, '#child/4/videos?wish=8', { wishes: [TRAINS] }); await screen.findByText('Night train'); expect(await field()).toHaveValue('Trains'); screen.getByText('Finn asked for this. What you send is the answer.'); await screen.findByText('Trains in the snow')
    expect(['/api/children/4/find', '/api/children/4/find/youtube'].map(p => s.sent('GET', p).map(c => c.query))).toEqual([[{ subject: 'trains' }], [{ subject: 'trains' }]]); await press('Send Night train'); await toast('Sent to Finn'); expect(s.sent('POST', '/api/children/4/videos')[0]!.body).toEqual({ video: 'a', title: 'Night train', duration: 2300, wish: 8 }); await screen.findByText('Answered. You can send more.')
    // The question is gone from the child by then, and the page hears that.
    const asked = s.sent('GET', '/api/children/4').length; act(() => { s.lib.topics.value = { ...s.lib.topics.value, asked: 'answered' } as typeof s.lib.topics.value }); await waitFor(() => expect(s.sent('GET', '/api/children/4').length).toBeGreaterThan(asked)); await act(async () => { await new Promise(r => setTimeout(r, 50)) }); screen.getByText('Answered. You can send more.')
    await userEvent.clear(await field()); await userEvent.type(await field(), 'steam{Enter}'); await waitFor(() => expect(s.sent('GET', '/api/children/4/find').at(-1)!.query).toEqual({ q: 'steam' }))
  })
  it('for a question somebody answered: nothing filled in', async () => { const s = await open(FOUND, '#child/4/videos?wish=8'); await screen.findByText('No single videos yet'); expect(await field()).toHaveValue(''); expect(s.sent('GET', '/api/children/4/find')).toHaveLength(0) })
  it('of somebody else: not there', async () => { await open({ 'GET /api/children/4': () => refuse(404, { error: 'Not found' }) }, undefined, {}, { ...ROBIN, children: [] }); await screen.findByText('You do not look after this child') })
})
