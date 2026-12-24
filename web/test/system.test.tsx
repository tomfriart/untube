import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, type Answer } from './library'
import { answer, inRow, openSettings, press, row } from './settingsServer'

const open = (answers: Record<string, Answer> = {}, settings: object = {}) => openSettings('system', settings, answers)
const upload = async (label: string, name: string) => userEvent.upload(screen.getByLabelText(label), new File(['x'], name))
const reload = vi.fn()
beforeEach(() => { reload.mockReset() })
afterEach(() => { vi.useRealTimers() })
/** The page is loaded again after a restart; here that is only counted. */
const watchReload = async () => { (await import('../src/pages/settings/restart')).page.reload = reload }

describe('this UnTube', () => {
  it('tells its versions and how long it runs', async () => { await open(); await waitFor(() => expect(row('version')).toHaveTextContent('UnTube 1.5.8, database 14, running for 1 h 23 min')) })
  it('updates the details of videos', async () => { const s = await open(); await press('Update', 'metadata_refresh'); await waitFor(() => expect(s.sent('POST', '/api/metadata-refresh')).toHaveLength(1)); expect(await screen.findByText('Updating the details of your videos')).toBeInTheDocument() })
  it('tells about the key and lets one enter it', async () => {
    await open({}, { secrets_hidden: true }); expect(row('api_key')).toHaveTextContent('This UnTube has a key, and this device does not know it.'); await press('Enter the key', 'api_key'); expect(await screen.findByRole('dialog', { name: 'Enter the API key' })).toBeInTheDocument()
  })
  it('says when there is no key', async () => { await open(); expect(row('api_key')).toHaveTextContent('Not in use') })
})

describe('restarting', () => {
  it('waits until the new one answers, then loads the page again', async () => {
    let up = 5000, down = false; const s = await open({ 'GET /api/version': () => { if (down) throw new TypeError('offline'); return { app: '1.5.8', schema: 14, ytdlp: 'x', loaded_ytdlp: 'x', uptime_seconds: up } } }); await watchReload()
    await press('Restart UnTube'); await answer('Restart'); expect(await screen.findByRole('dialog', { name: 'UnTube is restarting' })).toBeInTheDocument(); expect(s.sent('POST', '/api/app/restart')).toHaveLength(1)
    await new Promise(r => setTimeout(r, 1200)); expect(reload).not.toHaveBeenCalled(); down = true; await new Promise(r => setTimeout(r, 1200)); down = false; up = 1; await waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 3000 })
  }, 10000)
  it('is refused while something downloads', async () => { await open({ 'POST /api/app/restart': () => new Error('1 download(s) in progress; try again when idle') }); await press('Restart UnTube'); await answer('Restart'); expect(await screen.findByRole('alert')).toHaveTextContent('Not restarted: 1 download(s) in progress'); expect(screen.queryByRole('dialog')).toBeNull() })
  it('does not wait forever', async () => {
    await open(); await watchReload(); const { patience } = await import('../src/pages/settings/restart'); patience.ms = 1500; await press('Restart UnTube'); await answer('Restart')
    expect(await screen.findByText(/did not come back/, {}, { timeout: 5000 })).toBeInTheDocument(); expect(reload).not.toHaveBeenCalled(); await press('Close'); expect(screen.queryByRole('dialog')).toBeNull()
  }, 10000)
})

describe('yt-dlp', () => {
  const versions = (version: string, loaded: string, latest: string) => ({ 'GET /api/ytdlp/version': () => ({ version, loaded, restart_required: version !== loaded }), 'GET /api/ytdlp/latest': () => ({ version: latest, installed: version, fetched: !!latest }), 'GET /api/ytdlp/update-status': () => ({ updating: false, restart_required: version !== loaded, version }) })
  it('is the newest', async () => { await open(); await waitFor(() => expect(row('ytdlp')).toHaveTextContent('Version 2026.12.1This is the newest.')) })
  it('can be updated', async () => {
    const s = await open(versions('2026.12.1', '2026.12.1', '2026.12.9')); await waitFor(() => expect(row('ytdlp')).toHaveTextContent('2026.12.9 is available.')); await press('Update', 'ytdlp'); await waitFor(() => expect(s.sent('POST', '/api/ytdlp/update')).toHaveLength(1))
  })
  it('works until it is done, and then asks for a restart', async () => {
    let updating = false, version = '1'; const s = await open({ 'GET /api/ytdlp/version': () => ({ version, loaded: '1', restart_required: version !== '1' }), 'GET /api/ytdlp/latest': () => ({ version: '2', installed: version, fetched: true }), 'GET /api/ytdlp/update-status': () => ({ updating, restart_required: version !== '1', version }), 'POST /api/ytdlp/update': () => { updating = true; return { ok: true } } })
    await waitFor(() => expect(row('ytdlp')).toHaveTextContent('2 is available')); await press('Update', 'ytdlp'); expect(await inRow('ytdlp').findByRole('button', { name: 'Updating' })).toBeDisabled(); updating = false; version = '2'
    await waitFor(() => expect(row('ytdlp')).toHaveTextContent('UnTube still uses 1. Restart it to use the new one.'), { timeout: 4000 }); await press('Restart', 'ytdlp'); await answer('Restart'); await waitFor(() => expect(s.sent('POST', '/api/app/restart')).toHaveLength(1))
  }, 10000)
  it('says why it is not updated', async () => { await open({ ...versions('1', '1', '2'), 'POST /api/ytdlp/update': () => new Error('Downloads are in progress; update when idle') }); await waitFor(() => expect(row('ytdlp')).toHaveTextContent('2 is available')); await press('Update', 'ytdlp'); expect(await screen.findByRole('alert')).toHaveTextContent('Downloads are in progress') })
  it('says when the newest is not known', async () => { await open(versions('1', '1', '')); await waitFor(() => expect(row('ytdlp')).toHaveTextContent('The newest version could not be looked up.')) })
})

describe('backups', () => {
  const now = new Date().toISOString(), LIST = [{ name: 'db-20261222-023000-daily.sqlite', size: 5 * 1024 ** 2, created_at: now }, { name: 'db-20261221-101010-manual.sqlite', size: 1024, created_at: now }, { name: 'db-20261220-101010-pre-restore.sqlite', size: 1024, created_at: now }]
  const has = { 'GET /api/backups': () => LIST }, pick = async (n: number, item: string) => { await userEvent.click((await screen.findAllByRole('button', { name: /^Options for the backup/ }))[n]!); await userEvent.click(within(await screen.findByRole('menu')).getByText(item)) }
  it('are listed with when and why', async () => { await open(has); await waitFor(() => expect(row('backups')).toHaveTextContent(/Today at \d\d:\d\dNightly, 5 MB/)); expect(row('backups')).toHaveTextContent('Made by hand, 1 KB'); expect(row('backups')).toHaveTextContent('Before a restore, 1 KB') })
  it('of before the move to 2.3 says that it stays', async () => { await open({ 'GET /api/backups': () => [{ name: 'db-20261224-080000-before-v7.sqlite', size: 1024, created_at: now }, { name: 'db-20261224-080000-before-v7-2.sqlite', size: 2048, created_at: now }] }); await waitFor(() => expect(row('backups')).toHaveTextContent('Before 2.3, kept until you delete it, 1 KB')); expect(row('backups')).toHaveTextContent('Before 2.3, kept until you delete it, 2 KB') })
  it('of before the move to 3.0 says the same', async () => { await open({ 'GET /api/backups': () => [{ name: 'db-20261224-080000-before-v8.sqlite', size: 1024, created_at: now }] }); await waitFor(() => expect(row('backups')).toHaveTextContent('Before 3.0, kept until you delete it, 1 KB')) })
  it('ask for the password before the browser begins, when a PIN was enough to come in', async () => {
    let sure = false; const ask = () => refuse(403, { error: 'This asks for your password.', ask: 'password' }), click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}); localStorage.setItem('untube_me', JSON.stringify({ id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [] }))
    await open({ 'GET /api/backups': () => sure ? [] : ask(), 'POST /api/door/prove': () => { sure = true; return { ok: true } } }).catch(() => {}); const cancel = async () => userEvent.click(within(await screen.findByRole('dialog', { name: 'It’s you, Robin?' })).getByRole('button', { name: 'Cancel' })); await cancel()
    await press('Export'); await cancel(); expect(await screen.findByText('Not downloaded: This asks for your password.')).toBeInTheDocument(); expect(click).not.toHaveBeenCalled()
    await press('Export'); const d = within(await screen.findByRole('dialog', { name: 'It’s you, Robin?' })); await userEvent.type(d.getByLabelText('Password'), 'the password{Enter}'); await waitFor(() => expect(click).toHaveBeenCalledTimes(1)); click.mockRestore(); localStorage.removeItem('untube_me')
  })
  it('are made', async () => { const s = await open({ 'POST /api/backups': () => ({ ok: true, name: 'db-x.sqlite', size: 2048 }) }); await press('Back up', 'backup_now'); expect(await screen.findByText('Backup made, 2 KB')).toBeInTheDocument(); expect(s.sent('GET', '/api/backups').length).toBeGreaterThan(1) })
  it('are deleted after a question', async () => { const s = await open(has); await pick(1, 'Delete'); await answer('Delete'); await waitFor(() => expect(s.sent('DELETE', '/api/backups/db-20261221-101010-manual.sqlite')).toHaveLength(1)) })
  it('are put back after a question, and UnTube restarts', async () => { const s = await open(has); await watchReload(); await pick(0, 'Restore'); await answer('Restore'); await waitFor(() => expect(s.sent('POST', '/api/backups/restore').map(c => c.body)).toEqual([{ name: 'db-20261222-023000-daily.sqlite' }])); expect(await screen.findByRole('dialog', { name: 'UnTube is restarting' })).toBeInTheDocument() })
  it('can come from a file; a wrong one changes nothing', async () => { const s = await open({ 'POST /api/backups/restore': () => new Error('Not a SQLite database') }); await upload('Choose a backup', 'x.sqlite'); await answer('Restore'); expect(await screen.findByRole('alert')).toHaveTextContent('Not restored: Not a SQLite database'); expect(s.sent('POST', '/api/backups/restore')[0]!.body).toMatchObject({ file: expect.any(File) }); expect(screen.queryByRole('dialog')).toBeNull() })
  it('are downloaded with the key this device knows', async () => {
    localStorage.setItem('untube_api_key', 'geheim'); await open(has); const clicked: string[] = []; const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.getAttribute('href')!) }); await pick(0, 'Download')
    expect(clicked).toEqual(['/api/backups/db-20261222-023000-daily.sqlite?api_key=geheim']); await press('Export'); expect(clicked[1]).toBe('/api/export?api_key=geheim'); click.mockRestore(); localStorage.removeItem('untube_api_key')
  })
  it('ask for the key first when it is not known', async () => { await open(has, { secrets_hidden: true }); const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}); await press('Export'); expect(await screen.findByRole('dialog', { name: 'Enter the API key' })).toBeInTheDocument(); expect(click).not.toHaveBeenCalled(); click.mockRestore() })
})

describe('moving data', () => {
  it.each([['Choose a file', 'untube.json', '/api/import', { imported_channels: 3, imported_watch_progress: 1 }, 'Imported 3 channels and the progress of 1 video'], ['Choose an OPML file', 's.opml', '/api/import/opml', { imported: 2, skipped: 1, total_found: 3 }, 'Imported 2 channels, 1 was already here'], ['Choose subscriptions.html', 'subscriptions.html', '/api/import/takeout', { imported: 0, skipped: 0, total_found: 0 }, 'No channels were found in this file']])('%s', async (label, file, path, got, said) => {
    const s = await open({ [`POST ${path}`]: () => got }); await upload(label, file); expect(await screen.findByText(said)).toBeInTheDocument(); expect(s.sent('POST', path)[0]!.body).toMatchObject({ file: expect.any(File) })
  })
  it('says why a file is refused', async () => { await open({ 'POST /api/import': () => new Error('Unsupported backup version') }); await upload('Choose a file', 'x.json'); expect(await screen.findByRole('alert')).toHaveTextContent('Not imported: Unsupported backup version') })
})

describe('the log', () => {
  it('shows what is new and can be cleared', async () => {
    let lines = [{ i: 1, ts: '10:00:01', level: 'INFO', msg: 'Checking Slow Rails' }, { i: 2, ts: '10:00:02', level: 'ERROR', msg: 'HTTP Error 429' }]; const s = await open({ 'GET /api/ytdlp/logs': ({ query }) => lines.filter(l => l.i > Number(query.since)) })
    const log = await screen.findByRole('log', { name: 'Log' }); await waitFor(() => expect(within(log).getAllByRole('listitem')).toHaveLength(2)); expect(within(log).getByText('HTTP Error 429').closest('li')).toHaveClass('bad'); lines = [...lines, { i: 3, ts: '10:00:03', level: 'WARNING', msg: 'Slow answer' }]
    expect(await within(log).findByText('Slow answer', {}, { timeout: 5000 })).toBeInTheDocument(); expect(s.sent('GET', '/api/ytdlp/logs').at(-1)!.query).toEqual({ since: '2' }); await press('Clear'); expect(within(log).queryAllByRole('listitem')).toHaveLength(0)
  }, 10000)
  it('says when there is nothing yet, and starts again after a restart of the server', async () => {
    let lines: object[] = [], down = false; await open({ 'GET /api/ytdlp/logs': ({ query }) => { if (down) throw new TypeError('offline'); return lines.filter(l => (l as { i: number }).i > Number(query.since)) } }); expect(await screen.findByText(/Nothing has happened yet/)).toBeInTheDocument()
    lines = [{ i: 40, ts: '1', level: 'INFO', msg: 'Old' }]; expect(await screen.findByText('Old', {}, { timeout: 5000 })).toBeInTheDocument(); down = true; await act(() => new Promise(r => setTimeout(r, 3100))); down = false; lines = [{ i: 1, ts: '1', level: 'INFO', msg: 'Young' }]; expect(await screen.findByText('Young', {}, { timeout: 5000 })).toBeInTheDocument()
  }, 20000)
})
