/** Sending a video to somebody, and what others sent. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { video, type Answer } from './library'
import { openApp, titles } from './open'
import { fakeMedia } from './media'
import { settle, watch } from './watching'
import type { Video } from '../src/data/types'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, SAM = { ...ROBIN, id: 3, name: 'Sam', role: 'member' }, LOU = { ...ROBIN, id: 4, name: 'Lou', role: 'child' }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', pin: 0, asks: false, password_at: '', shared: false, others: [ROBIN, SAM, LOU] }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const pick = async (menu: string, item: string) => { await press(menu); await userEvent.click(await screen.findByRole('menuitem', { name: item })) }
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const as = (who: object | null) => { localStorage.clear(); if (who) localStorage.setItem('untube_me', JSON.stringify(who)); return { 'GET /api/me': () => who } as Record<string, Answer> }
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('sending', () => {
  const open = async (answers: Record<string, Answer> = {}, who: object = NOOR) => { const s = await openApp([video('x')], '#feed', { answers: { ...as(who), ...answers } }); await pick('Options for Title of x', 'Send'); return Object.assign(s, { d: within(await screen.findByRole('dialog', { name: 'Send to' })) }) }
  it('to one of the others, with a note', async () => {
    const s = await open(); expect(s.d.getByText('Title of x')).toBeInTheDocument(); const people = within(s.d.getByRole('radiogroup', { name: 'Send to' })).getAllByRole('radio')
    expect(people.map(p => p.getAttribute('aria-label') ?? p.lastChild!.textContent)).toEqual(['Robin', 'Sam']); expect(people[0]).toBeChecked(); expect(s.d.getByText('It is on the server already, so Robin can watch it right away.')).toBeInTheDocument()
    await userEvent.click(people[1]!); expect(s.d.getByText('It is on the server already, so Sam can watch it right away.')).toBeInTheDocument(); await userEvent.type(s.d.getByLabelText('A note (optional)'), ' For Saturday? '); await userEvent.click(s.d.getByRole('button', { name: 'Send' }))
    await toast('Sent to Sam'); expect(s.sent('POST', '/api/videos/x/send')[0]!.body).toEqual({ to: 3, note: 'For Saturday?' }); expect(screen.queryByRole('dialog')).toBeNull(); expect(titles()).toEqual(['Title of x'])
  })
  it('stays open when it did not work', async () => {
    const s = await open({ 'POST /api/videos/x/send': () => new Error('Not found') }); await userEvent.type(s.d.getByLabelText('A note (optional)'), 'Look'); await userEvent.click(s.d.getByRole('button', { name: 'Send' }))
    expect(await s.d.findByRole('alert')).toHaveTextContent('Not sent: Not found'); expect(s.d.getByLabelText('A note (optional)')).toHaveValue('Look'); expect(s.d.getByRole('button', { name: 'Send' })).toBeEnabled()
  })
  it.each([['alone', null], ['with nobody else', { ...NOOR, others: [] }], ['with a child only', { ...NOOR, others: [LOU] }]])('is not offered %s', async (_, who) => { await openApp([video('x')], '#feed', { answers: as(who) }); await press('Options for Title of x'); expect(screen.getAllByRole('menuitem').map(i => i.textContent)).not.toContain('Send') })
  it('to a child one looks after, without a note', async () => {
    const s = await open({}, { ...NOOR, children: [LOU] }), people = within(s.d.getByRole('radiogroup', { name: 'Send to' })).getAllByRole('radio'); expect(people.map(p => p.lastChild!.textContent)).toEqual(['Robin', 'Sam', 'Lou'])
    await userEvent.type(s.d.getByLabelText('A note (optional)'), 'Look'); await userEvent.click(people[2]!); expect(s.d.queryByLabelText('A note (optional)')).toBeNull(); expect(s.d.getByText('Lou finds it on the hill, with your name on it.')).toBeInTheDocument()
    await userEvent.click(s.d.getByRole('button', { name: 'Send' })); await toast('Sent to Lou'); expect(s.sent('POST', '/api/videos/x/send')[0]!.body).toEqual({ to: 4, note: '' })
  })
  it('to a child only', async () => { const s = await open({}, { ...NOOR, others: [LOU], children: [LOU] }); expect(within(s.d.getByRole('radiogroup')).getByRole('radio', { name: 'Lou' })).toBeChecked(); expect(s.d.queryByLabelText('A note (optional)')).toBeNull() })
  it('is not offered for a grey card', async () => { await openApp([video('x', { ghost: true })], '#feed', { answers: as(NOOR) }); expect(screen.queryByRole('button', { name: 'Options for Title of x' })).toBeNull() })
  it('stands under the player', async () => { await watch({ answers: as(NOOR) }); await press('Send'); expect(await screen.findByRole('dialog', { name: 'Send to' })).toBeInTheDocument() })
  it('stands in the menu under the player on a phone', async () => { await watch({ answers: as(NOOR), phone: true }); await pick('More for this video', 'Send'); expect(await screen.findByRole('dialog', { name: 'Send to' })).toBeInTheDocument() })
})

describe('sent to you', () => {
  type Sent = Video & { sent_at: string }
  const gift = (id: string, note = '', from: object | null = ROBIN): Sent => ({ ...video(id), from: from as Video['from'], note, sent_at: '2026-12-24T10:00:00+00:00' })
  /** What the server says of lists and numbers. */
  const server = (gifts: Sent[], videos = [video('x')]) => {
    const now = { gifts }
    const answers: Record<string, Answer> = { ...as(NOOR),
      'GET /api/feed': ({ query: q }) => { const all: Video[] = q.list === 'sent' ? now.gifts : q.list ? [] : videos; return { videos: all, total: all.length, ghosts: 0, unwatched: all.length, page: 1, pages: 1 } },
      'GET /api/watch/g': () => ({ ...video('g'), sent: now.gifts.length > 0, description: '', like_count: 0, file_path: 'x.mp4', status: 'active', playlists: [] }), 'DELETE /api/sent/g': () => { now.gifts = now.gifts.filter(g => g.id !== 'g'); return { ok: true } },
    }
    return Object.assign(now, { answers })
  }
  type Setup = Parameters<typeof openApp>[2]
  /** Opens a page and says how many are waiting, as the server does with every "what changed". */
  const open = async (gifts: Sent[], hash = '#feed', more: Setup = {}) => {
    const s = server(gifts), a = await openApp([], hash, { answers: s.answers, ...more }), count = (n: number) => act(() => { a.lib.sentCount.value = n; a.lib.topics.value = { videos: 'v', progress: 'p', later: 'l', seen: 's', sent: `s${n}` } })
    count(gifts.length); return Object.assign(a, { arrives: (g: Sent) => { s.gifts = [g, ...s.gifts]; count(s.gifts.length) } })
  }
  const block = () => screen.findByRole('region', { name: 'Sent to you' })
  it('stands on top of the feed, with who sent it and the note', async () => {
    await open([gift('g', 'For Saturday?'), gift('h', '', SAM), gift('i', 'Look', null)]); const b = within(await block())
    expect(b.getAllByRole('listitem').map(li => li.querySelector('.from')!.textContent)).toEqual(['RRobin: For Saturday?', 'SFrom Sam', 'Look']); expect(b.getByRole('link', { name: 'Title of g' })).toHaveAttribute('href', '#watch/g')
    expect(document.querySelector('.sent-to')!.compareDocumentPosition(document.querySelector('.cards')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('not in a channel, with a filter or a search', async () => {
    await open([gift('g')]); await block(); await userEvent.click(screen.getByRole('radio', { name: 'Unwatched' })); await waitFor(() => expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull())
    await userEvent.click(screen.getByRole('radio', { name: 'All' })); await block(); await userEvent.type(screen.getByRole('textbox', { name: 'Search your videos' }), 'x'); await waitFor(() => expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull())
    act(() => { location.hash = '#feed/a' }); await screen.findByRole('heading', { level: 1, name: 'Slow Rails' }); expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull()
  })
  it('the number stands on my picture and in my menu, which leads there', async () => {
    await open([gift('g'), gift('h')], '#library'); await press('Noor, your menu, 2 waiting'); const item = screen.getByRole('menuitem', { name: 'Sent to you 2' }); await userEvent.click(item)
    await waitFor(() => expect(location.hash).toBe('#feed')); await block()
  })
  it('the menu leads there too when another filter is on', async () => {
    const a = await open([gift('g')], '#feed', { settings: { feed_filter: 'Unwatched' } }); await press('Noor, your menu, 1 waiting'); expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sent to you 1' })); await block(); expect(screen.getByRole('radio', { name: 'All' })).toBeChecked(); expect(a.sent('PUT', '/api/settings')).toEqual([])  // for now only
  })
  it('nothing sent: no block, no number', async () => { await open([]); await press('Noor, your menu'); expect(screen.getAllByRole('menuitem').map(i => i.textContent)).not.toContain('Sent to you'); expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull() })
  it('one that arrives appears by itself', async () => {
    const a = await open([]); await screen.findByRole('button', { name: 'Noor, your menu' }); a.arrives(gift('g', 'Look')); expect(await block()).toHaveTextContent('Look'); expect(screen.getByRole('button', { name: 'Noor, your menu, 1 waiting' })).toBeInTheDocument()
  })
  it('many: three, and the others on request', async () => {
    await open(['a', 'b', 'c', 'd', 'e'].map(id => gift(id)), '#feed', { phone: true }); const b = within(await block()); expect(b.getAllByRole('listitem')).toHaveLength(3); await userEvent.click(b.getByRole('button', { name: 'Show all 5' })); expect(b.getAllByRole('listitem')).toHaveLength(5)
  })
  it.each([false, true])('opening one ends it (incognito: %s)', async incognito => {
    fakeMedia(); const a = await open([gift('g', 'Look')], '#feed', { settings: { incognito, player_mode: 'custom', autoplay: true } }); await userEvent.click(within(await block()).getByRole('link', { name: 'Title of g' }))
    await waitFor(() => expect(a.sent('DELETE', '/api/sent/g')).toHaveLength(1)); await settle(50); expect(a.lib.sentCount.value).toBe(0); expect(a.sent('POST', '/api/seen')).toHaveLength(incognito ? 0 : 1); act(() => { location.hash = '#feed' }); await screen.findByRole('button', { name: 'Noor, your menu' }); expect(screen.queryByRole('region', { name: 'Sent to you' })).toBeNull()
  })
  it('once opened it stands in the feed at once, not at the next question of the page', async () => {
    fakeMedia(); const s = server([gift('g')]), n = () => s.gifts.length, feed = s.answers['GET /api/feed'] as (r: { query: Record<string, string> }) => { videos: Video[] }
    await openApp([], '#feed', { settings: { player_mode: 'custom' }, answers: { ...s.answers,
      'GET /api/feed': r => { const got = feed(r as never); return r.query.list || n() ? got : { ...got, videos: [video('g'), ...got.videos], total: 2 } },
      'GET /api/changes': () => ({ topics: { videos: 'v', channels: 'c', progress: 'p', playlists: 'l', later: 'l', seen: 's', sent: `s${n()}`, settings: 'e' }, downloads: [], counts: { new: {}, later: 0, rejected: 0, sent: n() } }) } })
    onTestFinished((await import('../src/data/sync')).startSync())
    await userEvent.click(within(await block()).getByRole('link', { name: 'Title of g' })); await waitFor(() => expect(n()).toBe(0)); act(() => { location.hash = '#feed' })
    expect(await screen.findByRole('link', { name: 'Title of g' }, { timeout: 4000 })).toBeInTheDocument()
  })
  it('opening any other video tells the server nothing', async () => { const a = await watch({ answers: as(NOOR) }); await waitFor(() => expect(a.sent('POST', '/api/seen')).toHaveLength(1)); expect(a.calls.filter(c => c.method === 'DELETE')).toEqual([]) })
})
