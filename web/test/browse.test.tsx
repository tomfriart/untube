import { act, cleanup, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Download } from '../src/data/types'
import { video, type Answer } from './library'
import { channel, openApp } from './open'

const stub = (id: string, status = 'available') => ({ id, title: `Film ${id}`, duration: 65, thumbnail: `https://i.ytimg.com/vi/${id}/x.jpg`, status })
const LIST = [stub('v1'), stub('v2', 'downloaded'), stub('v3', 'deleted'), stub('v4', 'downloading'), stub('v5')]
const short = (id: string, status = 'available') => ({ ...stub(id, status), title: `Short ${id}`, duration: null, short: true })
/** Without Shorts, unless `shorts` says which. */
const open = (browse: Answer = () => LIST, answers: Record<string, Answer> = {}, shorts: Answer = () => []) => openApp([video('x')], '#browse/a', { answers: { 'GET /api/channels/a/browse': c => c.query.shorts ? shorts(c) : browse(c), ...answers } })
beforeEach(() => { localStorage.clear() })
const box = (name: RegExp) => screen.getByRole('checkbox', { name })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('browsing a channel', () => {
  it('shows what is on YouTube and what is already here', async () => {
    const s = await open(); await screen.findByText('Film v1'); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Slow Rails'); expect(s.sent('GET', '/api/channels/a/browse').map(c => c.query).filter(q => !q.shorts)).toEqual([{ max: '60' }])
    expect(screen.getAllByRole('checkbox')).toHaveLength(3); expect(screen.getByText('Downloaded')).toBeInTheDocument(); expect(screen.getByText('Deleted')).toBeInTheDocument(); expect(screen.getByText('Downloading')).toBeInTheDocument(); expect(screen.getByText('1 downloaded, 2 available')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Downloaded videos' })).toHaveAttribute('href', '#feed/a'); expect(document.querySelector('.picklist img')).toHaveAttribute('src', expect.stringMatching(/^\/api\/thumb\?/))
  })
  it('downloads what is ticked, all at once', async () => {
    const s = await open(() => Array.from({ length: 12 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': ({ body }) => ({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }) }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(box(/Film n3/)); await userEvent.click(button('Download 11 videos'))
    expect(await screen.findByText('11 videos are waiting to be downloaded')).toBeInTheDocument(); const asked = s.sent('POST', '/api/videos/download').map(c => c.body as { video_ids: string[]; channel_id: string }); expect(asked.map(a => a.video_ids.length)).toEqual([11]); expect(asked.flatMap(a => a.video_ids)).not.toContain('n3'); expect(asked[0]!.channel_id).toBe('a')
    expect(screen.getAllByText('Waiting')).toHaveLength(11); expect(screen.getAllByRole('checkbox')).toHaveLength(1); expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull()
  })
  it('"all" leaves out what was deleted, which can still be chosen', async () => { await open(); await screen.findByText('Film v1'); await userEvent.click(button('Select all')); expect(box(/Film v3/)).not.toBeChecked(); expect(button('Download 2 videos')).toBeEnabled(); await userEvent.click(box(/Film v3/)); expect(button('Download 3 videos')).toBeEnabled(); await userEvent.click(button('Select none')); expect(screen.queryByRole('button', { name: /^Download \d/ })).toBeNull() })
  it('keeps them ticked when the server refuses', async () => {
    await open(() => Array.from({ length: 8 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': () => new Error('Disk full') }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 8 videos'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not added: Disk full'); expect(button('Download 8 videos')).toBeEnabled(); expect(screen.queryByText('Waiting')).toBeNull()
  })
  it('says how many were left out by the settings', async () => { await open(undefined, { 'POST /api/videos/download': () => ({ ok: true, queued: 1 }) }); await screen.findByText('Film v1'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 2 videos')); expect(await screen.findByText('1 video is waiting to be downloaded, 1 was skipped before')).toBeInTheDocument() })
  it('goes on where the list ended, as long as there is more', async () => {
    const s = await open(({ query }) => Array.from({ length: Number(query.from ?? 0) < 120 ? 60 : 5 }, (_, i) => stub(`n${Number(query.from ?? 0) + i}`))); await screen.findByText('Film n0'); await userEvent.click(box(/Film n5\b/)); await userEvent.click(button('Load more videos')); await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(120))
    await userEvent.click(button('Load more videos')); await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(125)); expect(s.sent('GET', '/api/channels/a/browse').map(c => c.query).filter(q => !q.shorts)).toEqual([{ max: '60' }, { max: '60', from: '60' }, { max: '60', from: '120' }]); expect(box(/Film n5\b/)).toBeChecked(); expect(screen.queryByRole('button', { name: 'Load more videos' })).toBeNull()
  }, 15000)
  it('what is there twice, because the channel got something new meanwhile, is shown once', async () => {
    await open(({ query }) => query.from ? [stub('n59'), stub('n60')] : Array.from({ length: 60 }, (_, i) => stub(`n${i}`))); await screen.findByText('Film n0'); await userEvent.click(button('Load more videos')); await screen.findByText('Film n60'); expect(screen.getAllByText('Film n59')).toHaveLength(1)
  })
  it('what is there stays when more does not come', async () => {
    let down = true; await open(({ query }) => query.from ? down ? new Error('YouTube does not answer. Try again in a moment.') : [stub('n60')] : Array.from({ length: 60 }, (_, i) => stub(`n${i}`))); await screen.findByText('Film n0'); await userEvent.click(button('Load more videos')); await screen.findByText('YouTube does not answer. Try again in a moment.')
    expect(screen.getAllByRole('checkbox')).toHaveLength(60); down = false; await userEvent.click(button('Load more videos')); await screen.findByText('Film n60'); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('asks YouTube once, not again and again, when nothing comes', async () => {
    let down = true; const s = await open(() => { if (down) return new Error('Channel not found'); return LIST }); expect(await screen.findByText('The videos of this channel could not be loaded')).toBeInTheDocument(); await new Promise(r => setTimeout(r, 60)); expect(s.sent('GET', '/api/channels/a/browse').filter(c => !c.query.shorts)).toHaveLength(1); down = false; await userEvent.click(button('Try again')); expect(await screen.findByText('Film v1')).toBeInTheDocument()
  })
  it('an empty answer can be tried again', async () => { let list: object[] = []; await open(() => list); expect(await screen.findByText('No videos found')).toBeInTheDocument(); list = LIST; await userEvent.click(button('Try again')); expect(await screen.findByText('Film v1')).toBeInTheDocument() })
  it('follows a download that starts now', async () => { const s = await open(); await screen.findByText('Film v1'); await act(async () => { s.lib.downloads.value = [{ id: 'v1' } as Download] }); expect(screen.getAllByText('Downloading')).toHaveLength(2) })
  it('a late answer after leaving lands nowhere', async () => {
    let answer = (_: unknown) => {}; await openApp([video('x')], '#later', { answers: { 'GET /api/channels/a/browse': () => new Promise(ok => { answer = ok }) } }); act(() => { location.hash = '#browse/a' }); await screen.findByText(/Asking YouTube/); act(() => { location.hash = '#library' }); await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Library')); await act(async () => { answer(LIST); await new Promise(r => setTimeout(r, 30)) }); expect(screen.queryByText('Film v1')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('goes on adding after leaving, and says when it is done', async () => {
    const next: (() => void)[] = []; const s = await open(() => Array.from({ length: 7 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': ({ body }) => new Promise(ok => next.push(() => ok({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }))) }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 7 videos')); await waitFor(() => expect(next).toHaveLength(1)); expect(button('Adding 7 videos')).toBeDisabled()
    act(() => { location.hash = '#library' }); next[0]!(); expect(await screen.findByText('7 videos are waiting to be downloaded')).toBeInTheDocument(); expect(s.sent('POST', '/api/videos/download')).toHaveLength(1)
  })
  it('asks again when the answer got lost, as an iPhone does with an app one leaves', async () => {
    let n = 0; const s = await open(() => Array.from({ length: 7 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': () => { if (++n === 1) throw new TypeError('Load failed'); return { ok: true, queued: 7 } } }), seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 7 videos'))
    await waitFor(() => expect(n).toBe(1)); await new Promise(r => setTimeout(r, 1300)); expect(n).toBe(1); expect(screen.queryByRole('alert')).toBeNull(); seen.mockReturnValue('visible'); document.dispatchEvent(new Event('visibilitychange'))
    expect(await screen.findByText('7 videos are waiting to be downloaded')).toBeInTheDocument(); expect(s.sent('POST', '/api/videos/download')).toHaveLength(2); seen.mockRestore()
  })
  it('says so when there really is no connection', async () => {
    let n = 0; await open(undefined, { 'POST /api/videos/download': () => { n++; throw new TypeError('Load failed') } }); await screen.findByText('Film v1'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 2 videos')); expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('Not added: No connection to UnTube.'); expect(n).toBe(2); expect(button('Download 2 videos')).toBeEnabled()
  })
  it('what one added as single videos is no channel, so nobody is asked for its Shorts', async () => {
    const s = await openApp([video('x')], '#browse/uncategorized', { answers: { 'GET /api/channels/uncategorized/browse': () => LIST } }); act(() => { s.lib.channels.value = [channel('uncategorized', 'Uncategorized')] }); expect(await screen.findByText('Film v1')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Show Shorts' })).toBeNull(); expect(s.sent('GET', '/api/channels/uncategorized/browse').filter(c => c.query.shorts)).toEqual([])
  })
  it('a channel that is gone says so', async () => { const s = await openApp([video('x')], '#browse/zzz', {}); expect(await screen.findByText('This channel is not here')).toBeInTheDocument(); expect(s.sent('GET', '/api/channels/zzz/browse')).toEqual([]) })
})
describe('the Shorts of a channel', () => {
  const list = () => screen.findByRole('list', { name: 'Shorts on YouTube' }), flip = () => screen.getByRole('switch', { name: 'Show Shorts' }), of = (s: Awaited<ReturnType<typeof open>>) => s.sent('GET', '/api/channels/a/browse').map(c => c.query).filter(q => q.shorts)
  it('stand above its videos, to choose from too', async () => {
    const s = await open(undefined, { 'POST /api/videos/download': ({ body }) => ({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }) }, () => [short('s1'), short('s2', 'downloaded')]); expect(within(await list()).getAllByRole('listitem')).toHaveLength(2); expect(of(s)).toEqual([{ shorts: '1', max: '24' }]); expect(within(await list()).getByText('Downloaded')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Videos on YouTube' })).queryByText('Short s1')).toBeNull(); await userEvent.click(box(/Short s1/)); await userEvent.click(box(/Film v1/)); await userEvent.click(button('Download 2 videos')); await screen.findByText('2 videos are waiting to be downloaded'); expect((s.sent('POST', '/api/videos/download')[0]!.body as { video_ids: string[] }).video_ids.sort()).toEqual(['s1', 'v1'])
  })
  it('"all" are the videos, not the Shorts', async () => { await open(undefined, {}, () => [short('s1')]); await list(); await userEvent.click(button('Select all')); expect(box(/Short s1/)).not.toBeChecked(); expect(button('Download 2 videos')).toBeEnabled() })
  it('can be hidden, and this device remembers that', async () => {
    const s = await open(undefined, {}, () => [short('s1')]); await list(); expect(flip()).toBeChecked(); await userEvent.click(box(/Short s1/)); await userEvent.click(flip()); expect(screen.queryByRole('list', { name: 'Shorts on YouTube' })).toBeNull(); expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull(); cleanup()
    const again = await open(undefined, {}, () => [short('s1')]); await screen.findByText('Film v1'); expect(flip()).not.toBeChecked(); await new Promise(r => setTimeout(r, 30)); expect([of(s).length, of(again).length]).toEqual([1, 0]); await userEvent.click(flip()); await list(); expect(of(again)).toHaveLength(1)
  })
  it('go on too', async () => {
    const s = await open(undefined, {}, ({ query }) => Array.from({ length: query.from ? 3 : 24 }, (_, i) => short(`s${Number(query.from ?? 0) + i}`))); await list(); await userEvent.click(button('Load more Shorts')); await waitFor(async () => expect(within(await list()).getAllByRole('checkbox')).toHaveLength(27)); expect(of(s).at(-1)).toEqual({ shorts: '1', max: '24', from: '24' }); expect(screen.queryByRole('button', { name: 'Load more Shorts' })).toBeNull()
  })
  it('a channel without them says so', async () => { await open(); expect(await screen.findByText('This channel has no Shorts.')).toBeInTheDocument() })
  it('the videos do not wait for them, and they can be asked again', async () => { let down = true; await open(undefined, {}, () => down ? new Error('YouTube does not answer. Try again in a moment.') : [short('s1')]); await screen.findByText('Film v1'); await screen.findByText('YouTube does not answer. Try again in a moment.'); down = false; await userEvent.click(button('Try again')); await list() })
  it('a channel with only Shorts shows those', async () => { await open(() => [], {}, () => [short('s1')]); await list(); expect(screen.getByText('No videos found')).toBeInTheDocument() })
  it('a search finds them as well, unless they are hidden', async () => {
    await open(({ query }) => query.q ? [{ ...stub('v9'), title: 'A long train' }, { ...short('s9'), title: 'A quick train' }] : LIST, {}, () => [{ ...short('s1'), title: 'Train in snow' }]); await list(); await userEvent.type(screen.getByRole('textbox', { name: 'Search the titles of this channel' }), 'train{Enter}'); await screen.findByText('A long train'); const found = within(screen.getByRole('list', { name: 'Videos on YouTube' }))
    expect([...found.getAllByRole('listitem')].map(l => [l.querySelector('.t2')!.textContent, l.querySelector('.mut')?.textContent])).toEqual([['Train in snow', 'Short'], ['A long train', '1:05'], ['A quick train', 'Short']]); await userEvent.click(button('Clear the search')); await userEvent.click(flip()); await userEvent.type(screen.getByRole('textbox', { name: 'Search the titles of this channel' }), 'train{Enter}'); await screen.findByText('A long train'); expect(screen.queryByText('A quick train')).toBeNull(); expect(screen.queryByText('Train in snow')).toBeNull()
  })
})
describe('searching the titles of a channel', () => {
  const NAMED = [{ ...stub('v1'), title: 'Night train to Öland' }, { ...stub('v2', 'downloaded'), title: 'The train depot' }, { ...stub('v3'), title: 'Kelp' }]
  const OLD = [{ ...stub('old1'), title: 'An old train' }, { ...stub('v1'), title: 'Night train to Öland' }, { ...stub('old2'), title: 'Steam and snow' }]
  const start = async (more: Answer = () => OLD, answers: Record<string, Answer> = {}) => { const s = await open(c => c.query.q ? more(c) : NAMED, answers); await screen.findByText('Kelp'); return s }
  const field = () => screen.getByRole('textbox', { name: 'Search the titles of this channel' }), titles = (list = 'Videos on YouTube') => within(screen.getByRole('list', { name: list })).getAllByRole('listitem').map(l => l.querySelector('.t2')!.textContent)
  const asked = (s: Awaited<ReturnType<typeof start>>) => s.sent('GET', '/api/channels/a/browse').map(c => c.query).filter(q => q.q)
  it('what is loaded at once, then the whole channel', async () => {
    const s = await start(); await userEvent.type(field(), 'oland TRAIN'); await waitFor(() => expect(titles()).toEqual(['Night train to Öland'])); expect(asked(s)).toEqual([])
    await userEvent.clear(field()); await userEvent.type(field(), 'train{Enter}'); await waitFor(() => expect(titles()).toEqual(['Night train to Öland', 'The train depot', 'An old train'])); expect(asked(s)).toEqual([{ q: 'train', max: '60' }]); expect(titles('Also found by YouTube')).toEqual(['Steam and snow'])
    await userEvent.click(button('Clear the search')); await waitFor(() => expect(titles()).toEqual(['Night train to Öland', 'The train depot', 'Kelp'])); expect(screen.queryByRole('list', { name: 'Also found by YouTube' })).toBeNull()
  })
  it('asks by itself after a pause, once', async () => { const s = await start(); await userEvent.type(field(), 'tra'); await userEvent.type(field(), 'in'); await waitFor(() => expect(asked(s)).toEqual([{ q: 'train', max: '60' }]), { timeout: 3000 }) })
  it('ticks stay, also of what is not shown now', async () => {
    const s = await start(undefined, { 'POST /api/videos/download': ({ body }) => ({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }) }); await userEvent.click(box(/Kelp/)); await userEvent.type(field(), 'train{Enter}'); await userEvent.click(await screen.findByRole('checkbox', { name: /An old train/ })); await userEvent.click(button('Clear the search'))
    await waitFor(() => expect(screen.queryByText('An old train')).toBeNull()); await userEvent.click(button('Download 2 videos')); await screen.findByText('2 videos are waiting to be downloaded'); expect((s.sent('POST', '/api/videos/download')[0]!.body as { video_ids: string[] }).video_ids).toEqual(['v3', 'old1'])
  })
  it('"all" is what has the words in its title', async () => { await start(); await userEvent.type(field(), 'train{Enter}'); await screen.findByText('Steam and snow'); await userEvent.click(button('Select all')); expect([/Öland/, /An old train/, /Steam/].map(n => (box(n) as HTMLInputElement).checked)).toEqual([true, true, false]) })
  it('nothing, and no answer', async () => {
    let answer: () => unknown = () => []; await start(() => answer()); await userEvent.type(field(), 'zebra{Enter}'); await screen.findByText('Nothing on this channel has “zebra” in its title.')
    answer = () => new Error('YouTube does not answer. Try again in a moment.'); await userEvent.clear(field()); await userEvent.type(field(), 'train{Enter}'); await screen.findByText('YouTube does not answer. Try again in a moment.'); expect(titles()).toEqual(['Night train to Öland', 'The train depot'])
    answer = () => OLD; await userEvent.click(button('Try again')); await screen.findByText('An old train')
  })
  it('a slow answer to earlier words does not count', async () => {
    const wait: Record<string, (v: unknown) => void> = {}; await start(({ query }) => new Promise(ok => { wait[query.q!] = ok })); await userEvent.type(field(), 'train{Enter}'); await waitFor(() => expect(wait.train).toBeDefined()); await userEvent.clear(field()); await userEvent.type(field(), 'steam{Enter}'); await waitFor(() => expect(wait.steam).toBeDefined())
    wait.steam!(OLD); await screen.findByText('Steam and snow'); wait.train!([{ ...stub('late'), title: 'Late steam' }]); await new Promise(r => setTimeout(r, 30)); expect(screen.queryByText('Late steam')).toBeNull()
  })
})
it('is reached from the channel', async () => { await openApp([video('x')], '#feed/a', { answers: { 'GET /api/channels/a/browse': () => LIST } }); await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Browse' })); expect(await screen.findByText('Film v1')).toBeInTheDocument() })
