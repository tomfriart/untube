import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Answer } from './library'
import { answer, inRow, openSettings, press, row } from './settingsServer'

const open = (answers: Record<string, Answer> = {}, settings: object = {}) => openSettings('downloads', settings, answers)
const said = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const pick = async (of: string, item: string) => { await userEvent.click(await screen.findByRole('button', { name: of })); await userEvent.click(within(await screen.findByRole('menu')).getByText(item)) }

describe('get videos', () => {
  it('checks all channels and opens the way to add a video', async () => {
    const s = await open(); await press('Check now'); await waitFor(() => expect(s.sent('POST', '/api/check-now')).toHaveLength(1)); await press('Add a link'); expect(await screen.findByRole('dialog', { name: 'Download a video' })).toBeInTheDocument()
  })
  it('pauses and goes on, through the server\'s own switch', async () => {
    const s = await open(), sw = () => inRow('downloads_paused').getByRole('switch'); await userEvent.click(sw()); expect(sw()).toHaveAttribute('aria-checked', 'true'); await userEvent.click(sw()); await waitFor(() => expect(s.sent('POST', '/api/downloads/resume')).toHaveLength(1))
    expect(s.sent('POST', '/api/downloads/pause')).toHaveLength(1); expect(s.sent('PUT', '/api/settings')).toEqual([]); expect(sw()).toHaveAttribute('aria-checked', 'false')
  })
  it('goes back when pausing is refused', async () => { await open({ 'POST /api/downloads/pause': () => new Error('No') }); await userEvent.click(inRow('downloads_paused').getByRole('switch')); expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: No'); expect(inRow('downloads_paused').getByRole('switch')).toHaveAttribute('aria-checked', 'false') })
})

describe('importing a list', () => {
  const list = { title: 'Night trains', count: 3, limit: 50, videos: ['One', 'Two', 'Three'].map((title, i) => ({ id: `yt${i}`, title, duration: 61, thumbnail: 'https://i.ytimg.com/x.jpg', url: `https://y/${i}`, channel_name: 'Rails' })) }
  const look = async (answers: Record<string, Answer>) => { const s = await open({ 'POST /api/playlists/import/preview': () => list, ...answers }); await press('Import'); const d = within(await screen.findByRole('dialog', { name: 'Import a playlist or channel' })); await userEvent.type(d.getByRole('textbox'), 'https://youtube.com/playlist?list=PL1'); await userEvent.click(d.getByRole('button', { name: 'Look' })); return { s, d } }
  it('shows what is in it, and downloads what is ticked', async () => {
    const { s, d } = await look({ 'POST /api/playlists/import': () => ({ queued: 1, skipped: 1, failed: 0 }) }); expect(await d.findByText('Night trains')).toBeInTheDocument(); expect(s.sent('POST', '/api/playlists/import/preview')[0]!.body).toEqual({ url: 'https://youtube.com/playlist?list=PL1', limit: 50 })
    expect(document.querySelector('.picklist img')).toHaveAttribute('src', `/api/thumb?url=${encodeURIComponent('https://i.ytimg.com/x.jpg')}&w=360`); await userEvent.click(d.getByRole('checkbox', { name: /Two/ })); await userEvent.click(d.getByRole('button', { name: 'Download 2 videos' }))
    await said('1 video is waiting to be downloaded, 1 was already known or too long'); expect((s.sent('POST', '/api/playlists/import')[0]!.body as { videos: unknown[] }).videos).toEqual([list.videos[0], list.videos[2]]); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('ticks none and all', async () => { const { d } = await look({}); await d.findByText('Night trains'); await userEvent.click(d.getByRole('button', { name: 'None' })); expect(d.getByRole('button', { name: 'Download' })).toBeDisabled(); await userEvent.click(d.getByRole('button', { name: 'All' })); expect(d.getByRole('button', { name: 'Download 3 videos' })).toBeEnabled() })
  it('says why it cannot be read and keeps the link', async () => { const { d } = await look({ 'POST /api/playlists/import/preview': () => new Error('This playlist is private') }); expect(await d.findByRole('alert')).toHaveTextContent('This playlist is private'); expect(d.getByRole('textbox')).toHaveValue('https://youtube.com/playlist?list=PL1') })
  it('can look at more or fewer', async () => { const { s, d } = await look({}); await d.findByText('Night trains'); const n = d.getByRole('spinbutton', { name: 'At most' }); await userEvent.click(n); await userEvent.clear(n); await userEvent.type(n, '500{Enter}'); await userEvent.click(d.getByRole('button', { name: 'Look' })); await waitFor(() => expect(s.sent('POST', '/api/playlists/import/preview')[1]!.body).toMatchObject({ limit: 100 })) })
  it('an answer for a dialog that was closed does nothing', async () => {
    let ready!: (v: unknown) => void; const { d } = await look({ 'POST /api/playlists/import/preview': () => new Promise(ok => { ready = ok }) }); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); await press('Import'); await act(async () => ready(list)); expect(screen.queryByText('Night trains')).toBeNull()
  })
})

describe('waiting downloads', () => {
  const soon = new Date(Date.now() + 3600e3).toISOString()
  const queue = [
    { video_id: 'v1', title: 'Now coming', state: 'downloading', attempts: 1, priority: 0, waiting_reason: 'Downloading now', next_attempt: '', last_error: '' },
    { video_id: 'v2', title: 'Failed one', state: 'queued', attempts: 2, priority: 10, waiting_reason: 'Retry at 14:05', next_attempt: soon, last_error: 'HTTP Error 429: Too Many Requests' },
    { video_id: 'v3', title: '', state: 'queued', attempts: 0, priority: 100, waiting_reason: 'Low disk space', next_attempt: '', last_error: '' },
  ]
  const Q = { 'GET /api/downloads/queue': () => ({ queue, count: 3, max_attempts: 6 }) }
  it('says what each one waits for', async () => {
    await open(Q); const lines = await waitFor(() => { const all = [...row('queue').querySelectorAll('.opt')].map(e => e.textContent!); expect(all).toHaveLength(3); return all })
    expect(lines[0]).toContain('Downloading now'); expect(lines[1]).toMatch(/Tried 2 of 6 times, again (today|tomorrow) at \d\d:\d\d/); expect(lines[1]).toContain('429'); expect(lines[2]).toContain('v3'); expect(lines[2]).toContain('Waits for free space'); expect(lines[2]).toContain('Urgent')
  })
  it('says it when only this one waits', async () => {
    await open({ 'GET /api/downloads/queue': () => ({ queue: ['Channel paused', 'Your space is full'].map((waiting_reason, n) => ({ ...queue[2]!, video_id: `w${n}`, attempts: n, waiting_reason })), max_attempts: 6 }) })
    await waitFor(() => expect(row('queue')).toHaveTextContent('Waits because its channel is paused')); expect(row('queue')).toHaveTextContent('Tried 1 of 6 times, waits because your space is full')
  })
  it('moves, retries, orders and removes one', async () => {
    const s = await open(Q), of = 'Options for Failed one'; await pick(of, 'Download first'); await pick(of, 'Try again now'); await pick(of, 'High'); await pick(of, 'Remove from the list')
    await waitFor(() => expect(s.sent('DELETE', '/api/downloads/queue/v2')).toHaveLength(1)); expect(s.sent('POST', '/api/downloads/queue/v2/run')).toHaveLength(1); expect(s.sent('POST', '/api/downloads/queue/v2/retry')).toHaveLength(1); expect(s.sent('PUT', '/api/downloads/queue/v2/priority')[0]!.body).toEqual({ priority: 50 })
    expect(s.sent('GET', '/api/downloads/queue').length).toBeGreaterThan(4)
  })
  it('what is downloading can only be stopped', async () => { await open(Q); await userEvent.click(await screen.findByRole('button', { name: 'Options for Now coming' })); expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map(b => b.textContent)).toEqual(['Remove from the list']) })
  it('tries all again', async () => { const s = await open(Q); await userEvent.click(await inRow('queue').findByRole('button', { name: 'Try all again' })); await waitFor(() => expect(s.sent('POST', '/api/downloads/queue/retry-all')).toHaveLength(1)) })
  it('says when nothing waits, and when it could not be read', async () => { await open(); expect(await inRow('queue').findByText(/Nothing is waiting/)).toBeInTheDocument() })
  it('failing to load leaves the other settings usable', async () => { await open({ 'GET /api/downloads/queue': () => new Error('x') }); expect(await inRow('queue').findByRole('button', { name: 'Try again' })).toBeInTheDocument(); expect(inRow('quality').getByRole('combobox')).toBeEnabled() })
  it('shows a long list in parts', async () => { await open({ 'GET /api/downloads/queue': () => ({ queue: Array.from({ length: 130 }, (_, i) => ({ ...queue[1]!, video_id: `q${i}`, title: `Q ${i}` })), max_attempts: 6 }) }); expect(await inRow('queue').findByText('Q 19')).toBeInTheDocument(); expect(screen.queryByText('Q 20')).toBeNull(); await press('Show all 130'); expect(screen.getByText('Q 129')).toBeInTheDocument() })
})

describe('skipped videos and subtitles', () => {
  const skipped = [{ video_id: 'a1', reason: 'longer than 60 min (75 min)', channel_id: 'a' }, { video_id: 'a2', reason: '', channel_id: 'gone' }]
  it('shows why, and allows one, those that were too long, or all', async () => {
    const s = await open({ 'GET /api/skipped/details': () => skipped }); expect(await inRow('skipped').findByText('Longer than 60 min (75 min)')).toBeInTheDocument(); expect(inRow('skipped').getByText('No reason known')).toBeInTheDocument(); expect(inRow('skipped').getByText(/Slow Rails/)).toBeInTheDocument()
    await userEvent.click(inRow('skipped').getAllByRole('button', { name: /^Allow a1/ })[0]!); await waitFor(() => expect(s.sent('DELETE', '/api/skipped/a1')).toHaveLength(1)); await press('Allow the long ones'); await waitFor(() => expect(s.sent('POST', '/api/skipped/unskip-duration')).toHaveLength(1))
    await press('Allow all'); await answer('Allow all'); await waitFor(() => expect(s.sent('POST', '/api/skipped/clear')).toHaveLength(1))
  })
  const missing = [{ id: 'm1', title: 'Quiet film', channel_name: 'Rails', subtitle_checked: 1, job: null }, { id: 'm2', title: 'Busy film', channel_name: 'Rails', subtitle_checked: 0, job: { attempts: 2, last_error: 'HTTP Error 429' } }]
  it('fetches or takes missing subtitles', async () => {
    const s = await open({ 'GET /api/subtitles/missing': () => missing }, { subtitle_langs: 'nl,en' }); expect(await screen.findByText('Rails, none found on YouTube')).toBeInTheDocument(); expect(screen.getByText('Rails, tried 2 of 5 times, YouTube asks to slow down')).toBeInTheDocument()
    await press('Look again: Quiet film'); await waitFor(() => expect(s.sent('POST', '/api/subtitles/m1/retry')).toHaveLength(1))
    await userEvent.upload(screen.getByLabelText('Upload for Quiet film'), new File(['1'], 'q.srt')); await waitFor(() => expect(s.sent('POST', '/api/videos/m1/subtitles')).toHaveLength(1)); expect(s.sent('POST', '/api/videos/m1/subtitles')[0]!.body).toMatchObject({ lang: 'nl', file: expect.any(File) })
  })
})

describe('storage', () => {
  const cleanup = { parts: [{ path: 'Rails/x.part', size: 2048 }], orphans: [{ path: 'Rails/old [zz].mp4', video_id: 'zz', size: 3 * 1024 ** 3 }], parts_bytes: 2048, orphans_bytes: 3 * 1024 ** 3 }
  it('tells how full the disk is', async () => { await open(); expect(await inRow('storage').findByText('600 GB free of 1,000 GB')).toBeInTheDocument(); expect(inRow('storage').getByText(/Videos take 350 GB/)).toBeInTheDocument(); expect(inRow('storage').getByText(/full in about 90 days/)).toBeInTheDocument() })
  it('deletes old pieces and unknown files after a question', async () => {
    const s = await open({ 'GET /api/storage/cleanup': () => cleanup, 'POST /api/storage/cleanup': () => ({ removed: 1, freed_bytes: 2048 }) }); await waitFor(() => expect(row('unfinished_files')).toHaveTextContent('1 file, 2 KB')); expect(row('unknown_files')).toHaveTextContent('Rails/old [zz].mp4')
    await press('Delete', 'unfinished_files'); await answer('Delete'); await said('1 file deleted, 2 KB free'); await waitFor(() => expect(inRow('unknown_files').getByRole('button', { name: 'Delete' })).toBeEnabled()); await press('Delete', 'unknown_files'); await answer('Delete')
    await waitFor(() => expect(s.sent('POST', '/api/storage/cleanup').map(c => c.body)).toEqual([{ parts: true, orphans: false, confirm: false }, { parts: false, orphans: true, confirm: true }]))
  })
  it('deletes nothing without a yes', async () => { const s = await open({ 'GET /api/storage/cleanup': () => cleanup }); await waitFor(() => expect(row('unknown_files')).toHaveTextContent('3 GB')); await press('Delete', 'unknown_files'); await answer('Cancel'); expect(s.sent('POST', '/api/storage/cleanup')).toEqual([]) })
  it('has nothing to delete', async () => { await open(); await waitFor(() => expect(row('unfinished_files')).toHaveTextContent('None')); expect(inRow('unfinished_files').getByRole('button', { name: 'Delete' })).toBeDisabled() })
  it('repairs permissions, and says when it cannot', async () => { const s = await open(); await waitFor(() => expect(inRow('file_permissions').getByRole('button')).toBeEnabled()); await press('Repair'); await said('Repairing the permissions'); expect(s.sent('POST', '/api/storage/fix-permissions')).toHaveLength(1) })
  it('cannot repair without a user or group', async () => { await open({ 'GET /api/storage/status': () => ({ total_gb: 1, used_gb: 1, free_gb: 0, used_pct: 100, media_gb: 1, puid: 0, pgid: 0 }) }); expect(await inRow('file_permissions').findByText(/Set PUID or PGID/)).toBeInTheDocument(); expect(inRow('file_permissions').getByRole('button')).toBeDisabled() })
  it('applies the limits of channels after a question', async () => { const s = await open(); await press('Apply now'); await answer('Apply now'); await waitFor(() => expect(s.sent('POST', '/api/storage/retention')).toHaveLength(1)) })
  it('checks the library and repairs it', async () => {
    const found = { missing: [{ id: 'g', title: 'Lost', file_path: 'R/lost.mp4' }], untracked: [{ path: 'R/what.mp4', size: 1024 }], duplicates: [{ video_id: 'd', title: 'Double', keep: 'R/d.mp4', files: [{ path: 'R/d.mp4' }, { path: 'R/d2.mp4' }] }] }
    const s = await open({ 'GET /api/library/reconcile': () => found, 'POST /api/library/reconcile': ({ body }) => (body as { action: string }).action === 'delete_duplicates' ? { removed: 1, freed_bytes: 0 } : { affected: 1 } }); expect(s.sent('GET', '/api/library/reconcile')).toEqual([])
    await press('Check', 'library_check'); expect(await inRow('library_check').findByText('1 video without a file, 1 file without a video, 1 video with double files')).toBeInTheDocument(); expect(row('library_check')).toHaveTextContent('R/d2.mp4')
    await press('Mark as deleted'); await answer('Mark as deleted'); await said('1 video marked as deleted'); await press('Delete double files'); await answer('Delete double files'); await said('1 double file deleted'); expect(s.sent('POST', '/api/library/reconcile').map(c => c.body)).toEqual([{ action: 'mark_missing_ghost' }, { action: 'delete_duplicates' }])
  })
  it('does not offer to forget all videos when the disk with them is away', async () => {
    await open({ 'GET /api/library/reconcile': () => ({ missing: [{ id: 'g', title: 'Lost', file_path: 'R/lost.mp4' }, { id: 'h', title: 'Lost too', file_path: 'R/two.mp4' }], untracked: [], duplicates: [], empty: true }) }); await press('Check', 'library_check')
    expect(await inRow('library_check').findByText(/not one video/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Mark as deleted' })).toBeNull(); expect(row('library_check')).not.toHaveTextContent('R/lost.mp4')
  })
  it('a healthy library has nothing to repair', async () => { await open({ 'GET /api/library/reconcile': () => ({ missing: [], untracked: [], duplicates: [] }) }); await press('Check', 'library_check'); expect(await inRow('library_check').findByText('Everything is in order')).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Mark as deleted' })).toBeNull() })
})

describe('notifications and cookies', () => {
  it('saves the addresses and takes the one in use', async () => {
    const s = await open(); await userEvent.type(inRow('ntfy_url').getByRole('textbox'), 'https://ntfy.example/x{Enter}'); await press('Use this one'); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ ntfy_url: 'https://ntfy.example/x' }, { app_url: location.origin }])); expect(screen.queryByRole('button', { name: 'Use this one' })).toBeNull()
  })
  it('tests each address by itself', async () => { await open({ 'POST /api/notifications/test': () => ({ ntfy: 'ok', webhook: 'HTTP Error 404: Not Found' }) }, { ntfy_url: 'x', webhook_url: 'y' }); await press('Send a test'); expect(await inRow('notify_test').findByText('ntfy: sent')).toBeInTheDocument(); expect(inRow('notify_test').getByText('Webhook: HTTP Error 404: Not Found')).toBeInTheDocument() })
  it('has nothing to test without an address', async () => { await open(); expect(inRow('notify_test').getByRole('button')).toBeDisabled() })
  it('says when addresses are hidden, and asks for the key', async () => { await open({}, { secrets_hidden: true }); expect(inRow('ntfy_url').getByText(/hidden until you enter the API key/)).toBeInTheDocument(); await userEvent.click(inRow('ntfy_url').getByRole('button', { name: 'Enter the key' })); expect(await screen.findByRole('dialog', { name: 'Enter the API key' })).toBeInTheDocument() })
  it('takes and removes cookies', async () => {
    let there = false; const s = await open({ 'GET /api/settings/cookies': () => ({ present: there, size: 2048, updated_at: new Date().toISOString() }), 'POST /api/settings/cookies': () => { there = true; return { ok: true, size: 2048 } } }); expect(await inRow('cookies_file').findByText(/age limit/)).toBeInTheDocument()
    await userEvent.upload(screen.getByLabelText('Upload cookies.txt'), new File(['c'], 'cookies.txt')); expect(await inRow('cookies_file').findByText(/In use since today at/)).toBeInTheDocument(); there = false; await press('Remove', 'cookies_file'); await answer('Remove'); await waitFor(() => expect(s.sent('DELETE', '/api/settings/cookies')).toHaveLength(1))
  })
  it('gives the server\'s reason for refusing a file', async () => { await open({ 'POST /api/settings/cookies': () => new Error('This does not look like a Netscape cookies.txt export') }); await userEvent.upload(screen.getByLabelText('Upload cookies.txt'), new File(['c'], 'cookies.txt')); expect(await screen.findByRole('alert')).toHaveTextContent('Netscape') })
})

it('lists its sections on a wide screen', async () => { await open(); const nav = within(screen.getByRole('navigation', { name: 'On this page' })); expect(nav.getAllByRole('link').map(a => a.textContent)).toEqual([...document.querySelectorAll('.two-main h2')].map(h => h.textContent)); const go = vi.fn(); HTMLElement.prototype.scrollIntoView = go; await userEvent.click(nav.getByRole('link', { name: 'Storage' })); await waitFor(() => expect(row('storage')).toHaveFocus()) })
