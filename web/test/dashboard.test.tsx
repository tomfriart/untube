import { act, cleanup, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Download } from '../src/data/types'
import { many, video, type Answer } from './library'
import { FINN, ROBIN as GUARDIAN } from './finn'
import { openApp, titles } from './open'

const HOUR = 3600e3, ago = (ms: number) => new Date(Date.now() - ms).toISOString()
const STATUS = {
  channels: { total: 12, enabled: 11, paused: 1, with_errors: 0, errors: [] as object[] }, videos: { active: 249, ghost: 12, missing_subtitles: 3 }, downloads: { active: 0, queue: 0, skipped: 4 }, subtitles: { jobs: 0, missing: 3 },
  storage: { total_gb: 1000, used_gb: 400, free_gb: 600, used_pct: 40, min_free_gb: 5 }, health: { last_check: ago(2 * HOUR), channels_with_errors: 0 }, ytdlp: { installed: '2026.12.1', loaded: '2026.12.1', restart_required: false },
}
const LOG = Array.from({ length: 40 }, (_, i) => ({ id: 40 - i, ts: ago(i * HOUR), level: i === 1 ? 'error' : 'success', category: i % 2 ? 'channel' : 'download', message: `Happened ${i}` }))
const activity: Answer = ({ query }) => LOG.filter(l => !query.category || l.category === query.category).slice(0, Number(query.limit))
const open = (more: object = {}, answers: Record<string, Answer> = {}, settings: object = {}, videos = [video('a1'), video('a2', { time: 60 })]) => openApp(videos, '#dashboard', { settings, answers: { 'GET /api/status': () => ({ ...STATUS, ...more }), 'GET /api/activity': activity, ...answers } })
it('says what is on its way to each child one looks after', async () => {
  const LOU = { ...FINN, id: 5, name: 'Lou' }, coming = (child: number, title: string, more: object) => ({ child, id: title, title, thumbnail: '', duration: 60, status: 'queued', progress: 0, why: '', tries: 0, error: '', ...more })
  const s = await open(); const { known } = await import('../src/data/me'); act(() => { known({ ...GUARDIAN, children: [FINN, LOU] } as never); s.lib.coming.value = [coming(4, 'Kelp', { status: 'downloading', progress: 7 }), coming(5, 'Zeehonden', {})] as never })
  const of = async (name: string) => (await screen.findByRole('region', { name })).querySelector('.opt-text')!.textContent; expect([await of('On its way to Finn'), await of('On its way to Lou')]).toEqual(['KelpDownloading, 7%', 'ZeehondenStarts soon'])
  act(() => { s.lib.coming.value = [] }); await waitFor(() => expect(screen.queryByRole('region', { name: /^On its way/ })).toBeNull()); act(() => known(null))
})
const tile = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
const attention = () => screen.queryByRole('region', { name: 'Needs attention' })

describe('the figures', () => {
  it('shows six, each leading to its page', async () => {
    await open(); await waitFor(() => expect(tile('Downloads')).toHaveTextContent('Nothing now')); expect(tile('Downloads')).toHaveAttribute('href', '#settings/downloads?at=queue')
    expect(tile('Channels')).toHaveTextContent('121 paused'); expect(tile('Channels')).toHaveAttribute('href', '#settings/channels'); expect(tile('Library')).toHaveTextContent('249 videos'); expect(tile('Library')).toHaveAttribute('href', '#feed'); expect(tile('Library')).toHaveTextContent('3 without subtitles')
    expect(tile('Storage')).toHaveTextContent('600 GB free'); expect(tile('Storage')).toHaveAttribute('href', '#settings/downloads?at=storage'); expect(within(tile('Storage')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40'); expect(tile('yt-dlp')).toHaveTextContent('2026.12.1Up and running'); expect(tile('yt-dlp')).toHaveAttribute('href', '#settings/system?at=ytdlp')
    const check = screen.getByRole('button', { name: /^Last check/ }); expect(check).toHaveTextContent('2 hours ago'); expect(attention()).toBeNull()
  })
  it('counts what is downloading by itself', async () => {
    const s = await open({ downloads: { active: 0, queue: 2, skipped: 0 } }); await waitFor(() => expect(tile('Downloads')).toHaveTextContent('2 waiting')); await act(async () => { s.lib.downloads.value = [{ id: 'd', title: 'Now coming', status: 'downloading', progress: 30, speed: 1e6, eta: 60, channel_id: 'a', channel_name: 'Rails', thumbnail: '', duration: 1 } as Download] })
    await waitFor(() => expect(tile('Downloads')).toHaveTextContent('1 downloading')); expect(tile('Downloads')).toHaveTextContent('Now coming'); expect(within(tile('Downloads')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30')
  })
  it('asks before it checks all channels', async () => {
    const s = await open(), tile = () => screen.getByRole('button', { name: /^Last check/ }), sent = () => s.sent('POST', '/api/check-now').length; await waitFor(() => expect(tile()).toHaveTextContent('ago'))
    await userEvent.click(tile()); const d = within(await screen.findByRole('dialog', { name: 'Check all channels now?' })); expect(d.getByText(/^The last check was 2 hours ago\./)).toBeInTheDocument(); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(sent()).toBe(0)
    await userEvent.click(tile()); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Check now' })); await waitFor(() => expect(sent()).toBe(1))
  })
  it('says when nothing was ever checked', async () => { await open({ health: { last_check: '', channels_with_errors: 0 } }); await waitFor(() => expect(screen.getByRole('button', { name: /^Last check/ })).toHaveTextContent('Never')) })
  it('can be loaded again when they do not come', async () => {
    let down = true; await open({}, { 'GET /api/status': () => { if (down) throw new TypeError('offline'); return STATUS } }); expect(await screen.findByText('The figures could not be loaded')).toBeInTheDocument(); down = false; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); await waitFor(() => expect(tile('Library')).toHaveTextContent('249'))
  })
  it('looking for new videos has the round arrow, as everywhere, and nothing else has: the figures come again by themselves', async () => {
    await open(); const { ICONS } = await import('../src/ui/icons'), round = [...document.querySelectorAll('.head button')].filter(b => b.innerHTML.includes(ICONS.refresh)); expect(round.map(b => b.textContent)).toEqual(['Check now'])
  })
})

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] as object[] }, NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }, GB = 1024 ** 3
const COMING: Download = { id: 'd', title: 'Now coming', status: 'downloading', progress: 30, speed: 1e6, eta: 60, channel_id: 'a', channel_name: 'Rails', thumbnail: '', duration: 60 }
const JOB = { video_id: 'v2', title: 'Failed one', state: 'queued', attempts: 2, priority: 10, waiting_reason: 'Low disk space', next_attempt: '', last_error: 'HTTP Error 429' }
/** As the server answers a member: nothing of its own state. */
const OWN = { channels: STATUS.channels, videos: { active: 249, ghost: 12 }, downloads: STATUS.downloads, health: STATUS.health, space: { used: 12 * GB, most: 50, full: false } }
describe('once people sign in', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  const as = async (who: object, status: object = {}, answers: Record<string, Answer> = {}, settings: object = {}) => {
    localStorage.setItem('untube_me', JSON.stringify(who)); const all = who === NOOR ? OWN : { ...STATUS, space: OWN.space }
    const s = await openApp([video('a1'), video('a2', { time: 60 })], '#dashboard', { settings, answers: { 'GET /api/status': () => ({ ...all, ...status }), 'GET /api/activity': activity, 'GET /api/downloads/queue': () => ({ queue: [], max_attempts: 6 }), ...answers } }); await screen.findByRole('link', { name: /^Channels/ }); return s
  }
  const names = () => [...document.querySelectorAll('.tile')].map(t => t.querySelector('.mut')!.textContent), box = () => screen.queryByRole('region', { name: 'Your downloads' })

  it('a member sees five figures, with their own space', async () => {
    const s = await as(NOOR); expect(names()).toEqual(['Downloads', 'Your space', 'Channels', 'Library', 'Last check']); expect(tile('Your space')).toHaveTextContent('12 of 50 GB'); expect(tile('Your space')).toHaveTextContent('38 GB left'); expect(tile('Your space')).toHaveAttribute('href', '#settings/you?at=your_space')
    expect(within(tile('Your space')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '24'); expect(tile('Library')).not.toHaveTextContent('subtitles'); expect(attention()).toBeNull()
    expect(s.calls.map(c => c.path).filter(p => /^\/api\/(admin|storage|ytdlp|backups|version|subtitles)/.test(p))).toEqual([])
  })
  it('only an admin checks for new videos', async () => {
    await as(NOOR); expect(screen.queryByRole('button', { name: /^Last check|^Check now/ })).toBeNull(); expect([...document.querySelectorAll('.tile')].at(-1)).toHaveTextContent('By itself'); cleanup(); await as(ROBIN); expect(await screen.findByRole('button', { name: /^Last check/ })).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Check now' })).toBeInTheDocument()
  })
  it('without a limit there is nothing to fill', async () => { await as(NOOR, { space: { used: 12 * GB, most: 0, full: false } }); expect(tile('Your space')).toHaveTextContent('12 GBNo limit'); expect(within(tile('Your space')).queryByRole('progressbar')).toBeNull() })
  it('an admin keeps the figures of the server', async () => { await as(ROBIN); expect(names()).toEqual(['Downloads', 'Storage', 'Channels', 'Library', 'yt-dlp', 'Last check']); expect(tile('Storage')).toHaveAttribute('href', '#admin/storage?at=storage') })
  it('a full space leads to what takes most, for both', async () => {
    for (const who of [NOOR, ROBIN]) { await as(who, { space: { used: 50 * GB, most: 50, full: true } }); const line = within(attention()!).getByRole('link', { name: /Your space is full/ }); expect(line).toHaveTextContent('New downloads wait until there is room.'); expect(line).toHaveAttribute('href', '#settings/you?at=biggest'); cleanup() }
  })
  it('paused is said to everybody, only an admin resumes', async () => {
    await as(NOOR, {}, {}, { downloads_paused: true }); expect(within(attention()!).getByText('Downloads are paused')).toBeInTheDocument(); expect(attention()).toHaveTextContent('New videos wait until an admin resumes.'); expect(within(attention()!).queryByRole('button')).toBeNull(); cleanup()
    await as(ROBIN, {}, {}, { downloads_paused: true }); expect(within(attention()!).getByRole('button', { name: 'Resume' })).toBeInTheDocument()
  })
  it('names one\'s own failing channels', async () => { await as(NOOR, { channels: { ...STATUS.channels, with_errors: 1, errors: [{ id: 'a', name: 'Slow Rails', last_error: 'HTTP Error 404', error_count: 4 }] } }); expect(within(attention()!).getByRole('link', { name: /Slow Rails/ })).toHaveAttribute('href', '#settings/channels?at=a') })
  it.each([['a member', NOOR], ['an admin', ROBIN]])('%s sees what is on its way and what waits, of their own', async (_, who) => {
    const s = await as(who, {}, { 'GET /api/downloads/queue': () => ({ queue: [JOB], max_attempts: 6 }) }); await act(async () => { s.lib.downloads.value = [COMING, { ...COMING, id: 'e', title: 'Then this', status: 'queued', progress: 0 }] })
    await waitFor(() => expect([...box()!.querySelectorAll('.opt strong')].map(e => e.textContent)).toEqual(['Now coming', 'Then this', 'Failed one'])); expect(within(box()!).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30'); expect(box()).toHaveTextContent('Next in line'); expect(box()).toHaveTextContent('Tried 2 of 6 times, waits for free space')
    await userEvent.click(within(box()!).getByRole('button', { name: 'Options for Now coming' })); await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from the list' })); await waitFor(() => expect(s.sent('DELETE', '/api/downloads/queue/d')).toHaveLength(1))
  })
  it('nothing on its way: no empty box', async () => { await as(NOOR); await new Promise(r => setTimeout(r, 50)); expect(box()).toBeNull(); expect(tile('Downloads')).toHaveAttribute('href', '#feed') })
  it('the figure Downloads of a member leads to the list below', async () => { await as(NOOR, { downloads: { active: 0, queue: 1 } }, { 'GET /api/downloads/queue': () => ({ queue: [JOB], max_attempts: 6 }) }); await waitFor(() => expect(box()).not.toBeNull()); const into = vi.fn(); box()!.scrollIntoView = into; await userEvent.click(screen.getByRole('button', { name: /^Downloads/ })); expect(into).toHaveBeenCalled(); expect(box()).toHaveFocus() })
  it('messages that do not arrive, with the way to where somebody can do something about it', async () => {
    const messages = { to: 'phone', at: new Date().toISOString(), why: 'The ntfy server does not accept the access token (401).' }; await as(ROBIN, { messages }); let line = await screen.findByRole('link', { name: /Messages do not arrive/ }); expect(line).toHaveTextContent('The ntfy server does not accept the access token (401).'); expect(line).toHaveAttribute('href', '#admin/system?at=notifications'); cleanup()
    await as(NOOR, { messages }); line = await screen.findByRole('link', { name: /Messages do not arrive/ }); expect(line).toHaveAttribute('href', '#settings/you?at=my_phone'); cleanup(); await as(ROBIN, { messages: { ...messages, to: 'webhook', why: 'The webhook does not answer.' } }); expect(await screen.findByRole('link', { name: /The webhook does not work/ })).toHaveTextContent('The webhook does not answer.')
  })
  it('the check is of one\'s own channels', async () => { await as(ROBIN); await userEvent.click(await screen.findByRole('button', { name: /^Last check/ })); expect(await screen.findByRole('dialog', { name: 'Check your channels now?' })).toBeInTheDocument() })
  it('the log has no subjects of the server for a member', async () => { await as(NOOR); expect(screen.getAllByRole('radio').map(r => r.textContent)).toEqual(['All', 'Downloads', 'Channels', 'Checks']); cleanup(); await as(ROBIN); expect(screen.getAllByRole('radio')).toHaveLength(6) })
})

describe('what needs attention', () => {
  it('names all of it, with the way to solve it', async () => {
    await open({ channels: { ...STATUS.channels, with_errors: 2, errors: [{ id: 'a', name: 'Slow Rails', last_error: 'HTTP Error 404', error_count: 4 }, { id: 'b', name: 'Tidewatch', last_error: 'Timed out', error_count: 1 }] }, storage: { ...STATUS.storage, free_gb: 3 }, ytdlp: { installed: '2', loaded: '1', restart_required: true } }, {}, { downloads_paused: true })
    const box = within(await screen.findByRole('region', { name: 'Needs attention' })); expect(box.getByRole('link', { name: /Slow Rails/ })).toHaveAttribute('href', '#settings/channels?at=a'); expect(box.getByRole('link', { name: /Slow Rails/ })).toHaveTextContent('Failed 4 times: HTTP Error 404'); expect(box.getByText('Little space left')).toBeInTheDocument(); expect(box.getByText(/3 GB free, while 5 GB must stay free/)).toBeInTheDocument()
    expect(box.getByRole('link', { name: /Little space/ })).toHaveAttribute('href', '#settings/downloads?at=storage'); expect(box.getByRole('link', { name: /yt-dlp/ })).toHaveAttribute('href', '#settings/system?at=ytdlp'); expect(box.getByText('Downloads are paused')).toBeInTheDocument()
  })
  it('resumes downloads at once', async () => { const s = await open({}, {}, { downloads_paused: true }); await userEvent.click(await screen.findByRole('button', { name: 'Resume' })); await waitFor(() => expect(s.sent('POST', '/api/downloads/resume')).toHaveLength(1)); await waitFor(() => expect(attention()).toBeNull()) })
  it('shows a few failing channels, and the way to all', async () => { await open({ channels: { ...STATUS.channels, with_errors: 7, errors: Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, name: `Channel ${i}`, last_error: 'x', error_count: 1 })) } }); expect(await screen.findByRole('link', { name: 'All 7 failing channels' })).toHaveAttribute('href', '#settings/channels'); expect(screen.queryByText('Channel 4')).toBeNull() })
  it('does not count space when that is off', async () => { await open({ storage: { ...STATUS.storage, free_gb: 0, min_free_gb: 0 } }); await waitFor(() => expect(tile('Storage')).toHaveTextContent('0 GB free')); expect(attention()).toBeNull() })
})

describe('the way on', () => {
  it('has shortcuts', async () => { await open(); const nav = within(screen.getByRole('navigation', { name: 'Shortcuts' })); expect(nav.getByRole('link', { name: 'Watch Later' })).toHaveAttribute('href', '#watch-later'); expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#settings/downloads'); await userEvent.click(nav.getByRole('button', { name: 'Add channel' })); expect(await screen.findByRole('dialog', { name: 'Add a channel' })).toBeInTheDocument(); await userEvent.keyboard('{Escape}') })
  it('shows what was started and what was never opened', async () => { const s = await open(); expect(await screen.findByRole('region', { name: 'Continue watching' })).toBeInTheDocument(); expect(screen.getByRole('region', { name: 'Not opened yet' })).toBeInTheDocument(); expect(s.feeds().some(c => c.query.filter === 'Unseen')).toBe(true) })
  it('shows eight and says how many there are', async () => { await open({}, {}, {}, many(20)); const box = screen.getByRole('region', { name: 'Not opened yet' }); await waitFor(() => expect(titles(box)).toHaveLength(8)); expect(box).toHaveTextContent('20') })
  it('says when all was seen', async () => { await open({}, {}, {}, []); expect(await screen.findByText(/You have seen everything/)).toBeInTheDocument() })
})

describe('activity', () => {
  const lines = () => [...screen.getByRole('region', { name: 'Activity' }).querySelectorAll('li')].map(e => e.textContent)
  it('is told newest first, and more when asked', async () => { await open(); await waitFor(() => expect(lines()).toHaveLength(12)); expect(lines()[0]).toContain('Happened 0'); expect(screen.getByText('Happened 1').closest('li')).toHaveTextContent('Problem'); await userEvent.click(screen.getByRole('button', { name: 'Show more' })); await waitFor(() => expect(lines()).toHaveLength(40)); expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull() })
  it('can be narrowed down', async () => { const s = await open(); await waitFor(() => expect(lines()).toHaveLength(12)); expect(screen.getAllByRole('radio').map(r => r.textContent)).toEqual(['All', 'Downloads', 'Channels', 'Checks', 'System', 'Storage']); await userEvent.click(screen.getByRole('radio', { name: 'Channels' })); expect(lines().length).toBeGreaterThan(0); await waitFor(() => expect(lines()[0]).toContain('Happened 1')); expect(s.sent('GET', '/api/activity').at(-1)!.query).toMatchObject({ category: 'channel' }) })
  it('says when nothing happened', async () => { await open({}, { 'GET /api/activity': () => [] }); expect(await screen.findByText('Nothing here yet.')).toBeInTheDocument() })
  it('asks again now and then, but not while hidden', async () => {
    const s = await open(); await waitFor(() => expect(lines()).toHaveLength(12)); const n = s.sent('GET', '/api/status').length; vi.useFakeTimers({ shouldAdvanceTime: true }); act(() => { document.dispatchEvent(new Event('visibilitychange')) }); await act(async () => { await vi.advanceTimersByTimeAsync(32_000) }); expect(s.sent('GET', '/api/status').length).toBeGreaterThan(n + 1)
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); await act(async () => { await vi.advanceTimersByTimeAsync(40_000) }); const still = s.sent('GET', '/api/status').length; await act(async () => { await vi.advanceTimersByTimeAsync(60_000) }); expect(s.sent('GET', '/api/status').length).toBe(still); hidden.mockRestore(); vi.useRealTimers()
  })
})
