import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { rights } from '../../data/me'
import { bytes, count } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Loaded } from '../../ui/Loaded'
import { Wave } from '../../ui/Progress'
import { DAYS, GB, Num, Toggle } from './fields'
import { Section, Setting } from './Row'

interface Disk { total_gb: number; free_gb: number; used_pct: number; media_gb: number; days_until_full?: number | null; puid: number; pgid: number }
interface FileInfo { path: string; size?: number }
interface Cleanup { parts: FileInfo[]; orphans: FileInfo[]; parts_bytes: number; orphans_bytes: number }
interface Scan { missing: { id: string; title: string; file_path: string }[]; untracked: FileInfo[]; duplicates: { video_id: string; title: string; keep: string; files: FileInfo[] }[] }

const gb = (n: number) => `${Math.round(n * 10 ** (n < 10 ? 1 : 0)) / 10 ** (n < 10 ? 1 : 0)}`.replace(/\B(?=(\d{3})+$)/g, ',') + ' GB'
const MOST = 50
/** More days than this and the end is too far away to mention. */
export const FAR = 3650
/** Names of files, so one can see what a button is about. */
const Files = ({ files, name = 'Show the files' }: { files: string[]; name?: string }) => files.length ? <details class="files"><summary>{name}</summary><ul>{files.slice(0, MOST).map(f => <li key={f}>{f}</li>)}{files.length > MOST && <li>and {(files.length - MOST).toLocaleString('en')} more</li>}</ul></details> : null

/** Once people sign in, the page with everybody's space says how full the disk is. */
export function Storage() {
  const { several } = rights()
  const disk = useGet<Disk>('/api/storage/status'), mess = useGet<Cleanup>('/api/storage/cleanup')
  const { act, busy } = useAct(() => { void mess.reload(); void disk.reload() }), m = mess.data.value, d = disk.data.value
  const clean = async (what: 'parts' | 'orphans', n: number) => {
    const orphans = what === 'orphans'
    if (!await confirm({ title: orphans ? 'Delete unknown files?' : 'Delete old unfinished files?', text: orphans ? `${count(n, 'video file', 'video files')} that UnTube does not have in its library. This cannot be undone.` : `Pieces of ${count(n, 'download', 'downloads')} that never finished.`, action: 'Delete', danger: true })) return
    void act(what, 'Not deleted', () => api<{ removed: number; freed_bytes: number }>('/api/storage/cleanup', { method: 'POST', json: { parts: !orphans, orphans, confirm: orphans } }), r => `${count(r.removed, 'file', 'files')} deleted, ${bytes(r.freed_bytes)} free`)
  }
  const limits = async () => {
    if (await confirm({ title: 'Apply the limits of channels now?', text: 'Deletes downloads of channels that have more than you allow them. Nothing happens to channels without a limit.', action: 'Apply now', danger: true })) void act('limits', 'Not applied', () => api('/api/storage/retention', { method: 'POST' }), 'The limits were applied')
  }
  const line = (files: FileInfo[] | undefined, size = 0) => !files ? 'Looking' : files.length ? `${count(files.length, 'file', 'files')}, ${bytes(size)}` : 'None'
  const owner = !d || d.puid || d.pgid
  return (
    <Section name={several ? 'disk_files' : 'storage'}>
      {!several && <><Loaded got={disk} what="The disk">{s => (
        <div class="opt full"><div class="opt-text"><strong>{gb(s.free_gb)} free of {gb(s.total_gb)}</strong><p class="mut">Videos take {gb(s.media_gb)}.{s.days_until_full != null && s.days_until_full < FAR && ` At this pace it is full in about ${s.days_until_full > 730 ? count(Math.round(s.days_until_full / 365), 'year', 'years') : count(s.days_until_full, 'day', 'days')}.`}</p></div><Wave value={s.used_pct} label="Space in use" /></div>)}</Loaded>
      <Free /></>}
      <Num is="stale_part_days" max={3650} unit={DAYS} none="Never" />
      <Toggle is="auto_cleanup_parts" />
      <Setting is="unfinished_files" text={<>{line(m?.parts, m?.parts_bytes)}<Files files={m?.parts.map(p => p.path) ?? []} /></>}><Button busy={busy('parts')} disabled={!m?.parts.length} onClick={() => { void clean('parts', m!.parts.length) }}>Delete</Button></Setting>
      <Setting is="unknown_files" text={<>{line(m?.orphans, m?.orphans_bytes)}<Files files={m?.orphans.map(p => p.path) ?? []} /></>}><Button busy={busy('orphans')} disabled={!m?.orphans.length} onClick={() => { void clean('orphans', m!.orphans.length) }}>Delete</Button></Setting>
      <Setting is="file_permissions" {...(!owner && { text: 'Set PUID or PGID on the container to use this.' })}><Button busy={busy('rights')} disabled={!d || !owner} onClick={() => { void act('rights', 'Not repaired', () => api('/api/storage/fix-permissions', { method: 'POST' }), 'Repairing the permissions') }}>Repair</Button></Setting>
      <Setting is="channel_limits"><Button busy={busy('limits')} onClick={() => { void limits() }}>Apply now</Button></Setting>
      <Health changed={() => { void mess.reload() }} />
    </Section>
  )
}

export const Free = () => <Num is="min_free_gb" max={10000} step={.5} unit={GB} none="Off" />

/** Compares the library with the files. Only on request: it reads the whole folder. */
function Health({ changed }: { changed: () => void }) {
  const [scan, setScan] = useState<Scan | null>(null), { act, busy } = useAct()
  const look = () => act('scan', 'Could not check the library', async () => { setScan(await api<Scan>('/api/library/reconcile')) })
  const repair = async (action: 'mark_missing_ghost' | 'delete_duplicates') => {
    const twice = action === 'delete_duplicates', n = twice ? scan!.duplicates.reduce((a, g) => a + g.files.length - 1, 0) : scan!.missing.length
    if (!await confirm(twice ? { title: 'Delete double files?', text: `${count(n, 'file', 'files')}. The one the library uses stays. This cannot be undone.`, action: 'Delete double files', danger: true }
      : { title: 'Mark as deleted?', text: `${count(n, 'video', 'videos')} without a file. They stay in the list as deleted and are not downloaded again by themselves.`, action: 'Mark as deleted' })) return
    if (await act('repair', 'Not repaired', () => api<{ removed?: number; affected?: number }>('/api/library/reconcile', { method: 'POST', json: { action } }), r => twice ? `${count(r.removed ?? 0, 'double file', 'double files')} deleted` : `${count(r.affected ?? 0, 'video', 'videos')} marked as deleted`)) { changed(); await look() }
  }
  const parts = scan && [scan.missing.length && `${count(scan.missing.length, 'video', 'videos')} without a file`, scan.untracked.length && `${count(scan.untracked.length, 'file', 'files')} without a video`, scan.duplicates.length && `${count(scan.duplicates.length, 'video', 'videos')} with double files`].filter(Boolean)
  return (
    <Setting is="library_check" text={!scan ? undefined : parts!.length ? <><span>{parts!.join(', ')}</span>
      <Files name="Videos without a file" files={scan.missing.map(x => `${x.title}: ${x.file_path}`)} />
      <Files name="Files without a video" files={scan.untracked.map(x => `${x.path} (${bytes(x.size)})`)} />
      <Files name="Double files" files={scan.duplicates.flatMap(g => g.files.filter(f => f.path !== g.keep).map(f => `${f.path}, keeps ${g.keep}`))} />
    </> : 'Everything is in order'}>
      <div class="opt-acts">
        {scan && scan.missing.length > 0 && <Button busy={busy('repair')} onClick={() => { void repair('mark_missing_ghost') }}>Mark as deleted</Button>}
        {scan && scan.duplicates.length > 0 && <Button busy={busy('repair')} onClick={() => { void repair('delete_duplicates') }}>Delete double files</Button>}
        <Button icon="search" busy={busy('scan')} onClick={() => { void look() }}>{busy('scan') ? 'Checking' : 'Check'}</Button>
      </div>
    </Setting>
  )
}
