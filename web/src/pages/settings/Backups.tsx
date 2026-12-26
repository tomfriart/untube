import { useGet } from '../../data/get'
import { settings } from '../../data/library'
import { me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { api, askAgain, hasKey, needsKey, type ApiError } from '../../lib/api'
import { download } from '../../lib/download'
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
import { msg, NUMBERS } from '../../lib/words'

/** What the server asks to be sure of, in its own word. */
const NOBODY = 'nobody-signs-in'
interface Backup { name: string; size: number; created_at: string }
const WHY: Record<string, string> = { daily: msg`Nightly`, manual: msg`Made by hand`, 'pre-restore': msg`Before a restore`, 'pre-migration': msg`Before an update`, 'before-v7': msg`Before 2.3, kept until you delete it`, 'before-v8': msg`Before 3.0, kept until you delete it` }
const why = (b: Backup) => { const r = /^db-\d+-\d+-(.+?)(?:-\d+)?\.sqlite$/.exec(b.name)?.[1] ?? ''; return WHY[r] ?? (r || msg`Backup`) }
const when = (b: Backup) => { const m = moment(b.created_at); return m ? m[0]!.toUpperCase() + m.slice(1) : b.name }

/** The browser does the downloading, so the key must be known before, and a password that is asked for typed. */
async function fetchFile(path: string) {
  if (settings.peek().secrets_hidden && !hasKey()) { needsKey.value = 'missing'; return }
  if (me.peek()) { askAgain(); await api('/api/backups') }
  download(path)
}

export function Backups() {
  const got = useGet<Backup[]>('/api/backups'), { act, busy } = useAct(got.reload)
  const restore = async (what: { name: string } | { file: File }, title: string) => {
    if (!await confirm({ icon: MORE.history, title: msg`Restore this backup?`, text: msg`${title}\nIt replaces ${me.peek() ? msg`the channels, settings, history and playlists of everybody` : msg`your channels, settings, history and playlists`}. The current ones are backed up first, and UnTube restarts. Video files are not touched.${me.peek() ? msg` Everybody has to sign in again.` : ''}`, action: msg`Restore`, danger: true })) return
    const send = (more?: { confirm: string }) => {
      const form = new FormData()
      for (const [k, v] of Object.entries({ ...what, ...more })) form.append(k, v)
      return api('/api/backups/restore', { method: 'POST', ...('file' in what ? { form } : { json: { ...what, ...more } }) })
    }
    await act('restore', msg`Not restored`, async () => {
      try { await send() } catch (e) {
        if ((e as ApiError).more?.ask !== NOBODY) throw e
        if (!await confirm({ icon: MORE.group, title: msg`Nobody signs in in this backup`, text: msg`It is from before people signed in here. Once it is back, everybody who can open UnTube is the admin, and what the others have here is gone.`, action: msg`Restore anyway`, danger: true })) return
        await send({ confirm: NOBODY })
      }
      awaitRestart()
    })
  }
  const remove = async (b: Backup) => { if (await confirm({ title: msg`Delete this backup?`, text: `${when(b)}, ${why(b).toLowerCase()}`, action: msg`Delete`, danger: true })) void act(b.name, msg`Not deleted`, () => api(`/api/backups/${encodeURIComponent(b.name)}`, { method: 'DELETE' }), msg`Backup deleted`) }
  const items = (b: Backup): MenuItem[] => [
    { label: msg`Download`, icon: 'download', onSelect: () => { void act('download', msg`Not downloaded`, () => fetchFile(`/api/backups/${encodeURIComponent(b.name)}`)) } },
    { label: msg`Restore`, icon: MORE.history, onSelect: () => { void restore({ name: b.name }, `${when(b)}, ${why(b).toLowerCase()}`) } },
    { label: msg`Delete`, icon: 'delete', danger: true, onSelect: () => { void remove(b) } },
  ]
  return (
    <Section name="backups">
      <Toggle is="backup_enabled" />
      <Num is="backup_keep" min={1} max={100} unit={[msg`backup`, msg`backups`]} />
      <Setting is="backup_now"><Button icon={MORE.hard_drive} busy={busy('now')} onClick={() => { void act('now', msg`No backup made`, () => api<Backup>('/api/backups', { method: 'POST' }), b => msg`Backup made, ${bytes(b.size)}`) }}>{msg`Back up`}</Button></Setting>
      <Setting is="backup_restore"><FileButton accept=".sqlite,.db,.sqlite3" busy={busy('restore')} onFile={file => { void restore({ file }, file.name) }}>{msg`Choose a backup`}</FileButton></Setting>
      <Loaded got={got} what={msg`Your backups`}>{all => <Some all={all} first={5}>{b => (
        <div class="opt" key={b.name}><div class="opt-text"><strong>{when(b)}</strong><p class="mut">{why(b)}, {bytes(b.size)}</p></div>
          <Menu label={when(b)} items={items(b)} trigger={t => <IconButton {...t} icon="more_vert" label={msg`Options for the backup of ${moment(b.created_at)}`} />} /></div>)}</Some>}</Loaded>
    </Section>
  )
}

function useUpload() {
  const { act, busy } = useAct(refreshNow)
  const send = <T,>(path: string, file: File, done: (got: T) => string) => { const form = new FormData(); form.append('file', file); void act(path, msg`Not imported`, () => api<T>(path, { method: 'POST', form }), done) }
  return { act, busy, send }
}

/** Subscriptions out of another program. */
export function Subscriptions() {
  const { busy, send } = useUpload()
  const channelsFrom = (r: { imported: number; skipped: number; total_found: number }) => !r.total_found ? msg`No channels were found in this file` : msg`Imported ${count(r.imported, msg`channel`, msg`channels`)}${r.skipped === 1 ? msg`, 1 was already here` : r.skipped ? msg`, ${r.skipped.toLocaleString(NUMBERS)} were already here` : ''}`
  return <>
    <Setting is="import_opml"><FileButton accept=".opml,.xml" busy={busy('/api/import/opml')} onFile={f => send('/api/import/opml', f, channelsFrom)}>{msg`Choose an OPML file`}</FileButton></Setting>
    <Setting is="import_takeout"><FileButton accept=".html,.htm,.csv,.txt" busy={busy('/api/import/takeout')} onFile={f => send('/api/import/takeout', f, channelsFrom)}>{msg`Choose subscriptions.html`}</FileButton></Setting>
  </>
}

/** Everything of this UnTube in one file. */
export function Transfer() {
  const { act, busy, send } = useUpload()
  return (
    <Section name="transfer">
      <Setting is="export"><Button icon="download" busy={busy('download')} onClick={() => { void act('download', msg`Not downloaded`, () => fetchFile('/api/export')) }}>{msg`Export`}</Button></Setting>
      <Setting is="import"><FileButton accept=".json" busy={busy('/api/import')} onFile={f => send<{ imported_channels: number; imported_watch_progress: number }>('/api/import', f, r => msg`Imported ${count(r.imported_channels, msg`channel`, msg`channels`)} and the progress of ${count(r.imported_watch_progress, msg`video`, msg`videos`)}`)}>{msg`Choose a file`}</FileButton></Setting>
      {!me.value && <Subscriptions />}
    </Section>
  )
}
