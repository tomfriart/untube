import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Download } from '../src/data/types'
import { many, video, type Answer } from './library'
import { openApp, titles } from './open'

const HOUR = 3600e3, ago = (ms: number) => new Date(Date.now() - ms).toISOString()
const STATUS = {
  channels: { total: 12, enabled: 11, paused: 1, with_errors: 0, errors: [] as object[] }, videos: { active: 249, ghost: 12, missing_subtitles: 3 }, downloads: { active: 0, queue: 0, skipped: 4 }, subtitles: { jobs: 0, missing: 3 },
  storage: { total_gb: 1000, used_gb: 400, free_gb: 600, used_pct: 40, min_free_gb: 5 }, health: { last_check: ago(2 * HOUR), channels_with_errors: 0 }, ytdlp: { installed: '2026.12.1', loaded: '2026.12.1', restart_required: false },
}
const LOG = Array.from({ length: 40 }, (_, i) => ({ id: 40 - i, ts: ago(i * HOUR), level: i === 1 ? 'error' : 'success', category: i % 2 ? 'channel' : 'download', message: `Happened ${i}` }))
const activity: Answer = ({ query }) => LOG.filter(l => !query.category || l.category === query.category).slice(0, Number(query.limit))
const open = (more: object = {}, answers: Record<string, Answer> = {}, settings: object = {}, videos = [video('a1'), video('a2', { time: 60 })]) => openApp(videos, '#dashboard', { settings, answers: { 'GET /api/status': () => ({ ...STATUS, ...more }), 'GET /api/activity': activity, ...answers } })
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
  it('can be loaded again by hand, and when they do not come', async () => {
    let down = true; const s = await open({}, { 'GET /api/status': () => { if (down) throw new TypeError('offline'); return STATUS } }); expect(await screen.findByText('The figures could not be loaded')).toBeInTheDocument(); down = false; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); await waitFor(() => expect(tile('Library')).toHaveTextContent('249'))
    const n = s.sent('GET', '/api/status').length; await userEvent.click(screen.getByRole('button', { name: 'Refresh' })); await waitFor(() => expect(s.sent('GET', '/api/status').length).toBe(n + 1)); expect(s.sent('GET', '/api/activity').length).toBeGreaterThan(1)
  })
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
    const s = await open(); await waitFor(() => expect(lines()).toHaveLength(12)); const n = s.sent('GET', '/api/status').length; vi.useFakeTimers({ shouldAdvanceTime: true }); await userEvent.click(screen.getByRole('button', { name: 'Refresh' })); await act(async () => { await vi.advanceTimersByTimeAsync(32_000) }); expect(s.sent('GET', '/api/status').length).toBeGreaterThan(n + 1)
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); await act(async () => { await vi.advanceTimersByTimeAsync(40_000) }); const still = s.sent('GET', '/api/status').length; await act(async () => { await vi.advanceTimersByTimeAsync(60_000) }); expect(s.sent('GET', '/api/status').length).toBe(still); hidden.mockRestore(); vi.useRealTimers()
  })
})
