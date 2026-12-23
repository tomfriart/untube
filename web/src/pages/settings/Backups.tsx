import { useGet } from '../../data/get'
import { settings } from '../../data/library'
import { refreshNow } from '../../data/sync'
import { api, hasKey, needsKey, withKey } from '../../lib/api'
import { bytes, count, moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { FileButton } from '../../ui/FileButton'
import { Loaded, Some } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { Num, Toggle } from './fields'
import { awaitRestart } from './restart'
import { Section, Setting } from './Row'

interface Backup { name: string; size: number; created_at: string }
const WHY: Record<string, string> = { daily: 'Nightly', manual: 'Made by hand', 'pre-restore': 'Before a restore', 'pre-migration': 'Before an update' }
const why = (b: Backup) => { const r = /^db-\d+-\d+-(.+)\.sqlite$/.exec(b.name)?.[1] ?? ''; return WHY[r] ?? (r || 'Backup') }
const when = (b: Backup) => { const m = moment(b.created_at); return m ? m[0]!.toUpperCase() + m.slice(1) : b.name }

/** The browser does the downloading, so the key must be known before. */
function download(path: string) {
  if (settings.peek().secrets_hidden && !hasKey()) { needsKey.value = 'missing'; return }
  const a = document.createElement('a')
  a.href = withKey(path)
  a.download = ''
  document.body.append(a); a.click(); a.remove()
}

export function Backups() {
  const got = useGet<Backup[]>('/api/backups'), { act, busy } = useAct(got.reload)
  const restore = async (what: { name: string } | { file: File }, title: string) => {
    if (!await confirm({ icon: 'history', title: 'Restore this backup?', text: `${title}\nIt replaces your channels, settings, history and playlists. The current ones are backed up first, and UnTube restarts. Video files are not touched.`, action: 'Restore', danger: true })) return
    const form = new FormData()
    if ('file' in what) form.append('file', what.file)
    if (await act('restore', 'Not restored', () => api('/api/backups/restore', { method: 'POST', ...('file' in what ? { form } : { json: what }) }))) awaitRestart()
  }
  const remove = async (b: Backup) => { if (await confirm({ title: 'Delete this backup?', text: `${when(b)}, ${why(b).toLowerCase()}`, action: 'Delete', danger: true })) void act(b.name, 'Not deleted', () => api(`/api/backups/${encodeURIComponent(b.name)}`, { method: 'DELETE' }), 'Backup deleted') }
  const items = (b: Backup): MenuItem[] => [
    { label: 'Download', icon: 'download', onSelect: () => download(`/api/backups/${encodeURIComponent(b.name)}`) },
    { label: 'Restore', icon: 'history', onSelect: () => { void restore({ name: b.name }, `${when(b)}, ${why(b).toLowerCase()}`) } },
    { label: 'Delete', icon: 'delete', danger: true, onSelect: () => { void remove(b) } },
  ]
  return (
    <Section name="backups">
      <Toggle is="backup_enabled" />
      <Num is="backup_keep" min={1} max={100} unit={['backup', 'backups']} />
      <Setting is="backup_now"><Button icon={MORE.hard_drive} busy={busy('now')} onClick={() => { void act('now', 'No backup made', () => api<Backup>('/api/backups', { method: 'POST' }), b => `Backup made, ${bytes(b.size)}`) }}>Back up</Button></Setting>
      <Setting is="backup_restore"><FileButton accept=".sqlite,.db,.sqlite3" busy={busy('restore')} onFile={file => { void restore({ file }, file.name) }}>Choose a backup</FileButton></Setting>
      <Loaded got={got} what="Your backups">{all => <Some all={all} first={5}>{b => (
        <div class="opt" key={b.name}><div class="opt-text"><strong>{when(b)}</strong><p class="mut">{why(b)}, {bytes(b.size)}</p></div>
          <Menu label={when(b)} items={items(b)} trigger={t => <IconButton {...t} icon="more_vert" label={`Options for the backup of ${moment(b.created_at)}`} />} /></div>)}</Some>}</Loaded>
    </Section>
  )
}

export function Transfer() {
  const { act, busy } = useAct(refreshNow)
  const send = <T,>(path: string, file: File, done: (got: T) => string) => { const form = new FormData(); form.append('file', file); void act(path, 'Not imported', () => api<T>(path, { method: 'POST', form }), done) }
  const channelsFrom = (r: { imported: number; skipped: number; total_found: number }) => !r.total_found ? 'No channels were found in this file' : `Imported ${count(r.imported, 'channel', 'channels')}${r.skipped ? `, ${r.skipped.toLocaleString('en')} ${r.skipped === 1 ? 'was' : 'were'} already here` : ''}`
  return (
    <Section name="transfer">
      <Setting is="export"><Button icon="download" onClick={() => download('/api/export')}>Export</Button></Setting>
      <Setting is="import"><FileButton accept=".json" busy={busy('/api/import')} onFile={f => send<{ imported_channels: number; imported_watch_progress: number }>('/api/import', f, r => `Imported ${count(r.imported_channels, 'channel', 'channels')} and the progress of ${count(r.imported_watch_progress, 'video', 'videos')}`)}>Choose a file</FileButton></Setting>
      <Setting is="import_opml"><FileButton accept=".opml,.xml" busy={busy('/api/import/opml')} onFile={f => send('/api/import/opml', f, channelsFrom)}>Choose an OPML file</FileButton></Setting>
      <Setting is="import_takeout"><FileButton accept=".html,.htm,.csv,.txt" busy={busy('/api/import/takeout')} onFile={f => send('/api/import/takeout', f, channelsFrom)}>Choose subscriptions.html</FileButton></Setting>
    </Section>
  )
}
