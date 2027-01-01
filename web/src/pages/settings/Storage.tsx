import { useContext, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { rights } from '../../data/me'
import { bytes, count } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Loaded } from '../../ui/Loaded'
import { Wave } from '../../ui/Progress'
import { TextField } from '../../ui/TextField'
import { Book, DAYS, GB, Num, title, Toggle } from './fields'
import { ITEMS } from './catalog'
import { Section, Setting } from './Row'
import { msg, NUMBERS } from '../../lib/words'

interface Disk { total_gb: number; free_gb: number; used_pct: number; media_gb: number; days_until_full?: number | null; puid: number; pgid: number; pieces?: Pieces }
/** Where converting happens: `folder` is the one it is now. */
interface Pieces { folder: string; chosen: string; error: string; free: number }
interface FileInfo { path: string; size?: number }
interface Cleanup { parts: FileInfo[]; orphans: FileInfo[]; parts_bytes: number; orphans_bytes: number }
interface Scan { missing: { id: string; title: string; file_path: string }[]; untracked: FileInfo[]; duplicates: { video_id: string; title: string; keep: string; files: FileInfo[] }[]; /** Not one video has its file: then the disk is away, rather than that all are deleted. */ empty?: boolean }

const gb = (n: number) => `${Math.round(n * 10 ** (n < 10 ? 1 : 0)) / 10 ** (n < 10 ? 1 : 0)}`.replace(/\B(?=(\d{3})+$)/g, ',') + ' GB'
const MOST = 50
/** More days than this and the end is too far away to mention. */
export const FAR = 3650
/** Names of files, so one can see what a button is about. */
const Files = ({ files, name = msg`Show the files` }: { files: string[]; name?: string }) => files.length ? <details class="files"><summary>{name}</summary><ul>{files.slice(0, MOST).map(f => <li key={f}>{f}</li>)}{files.length > MOST && <li>{msg`and ${(files.length - MOST).toLocaleString(NUMBERS)} more`}</li>}</ul></details> : null

/** Once people sign in, the page with everybody's space says how full the disk is. */
export function Storage() {
  const { several } = rights()
  const disk = useGet<Disk>('/api/storage/status'), mess = useGet<Cleanup>('/api/storage/cleanup')
  const { act, busy } = useAct(() => { void mess.reload(); void disk.reload() }), m = mess.data.value, d = disk.data.value
  const clean = async (what: 'parts' | 'orphans', n: number) => {
    const orphans = what === 'orphans'
    if (!await confirm({ title: orphans ? msg`Delete unknown files?` : msg`Delete old unfinished files?`, text: orphans ? msg`${count(n, msg`video file`, msg`video files`)} that UnTube does not have in its library. This cannot be undone.` : msg`Pieces of ${count(n, msg`download`, msg`downloads`)} that never finished.`, action: msg`Delete`, danger: true })) return
    void act(what, msg`Not deleted`, () => api<{ removed: number; freed_bytes: number }>('/api/storage/cleanup', { method: 'POST', json: { parts: !orphans, orphans, confirm: orphans } }), r => msg`${count(r.removed, msg`file`, msg`files`)} deleted, ${bytes(r.freed_bytes)} free`)
  }
  const limits = async () => {
    if (await confirm({ title: msg`Apply the limits of channels now?`, text: msg`Deletes downloads of channels that have more than you allow them. Nothing happens to channels without a limit.`, action: msg`Apply now`, danger: true })) void act('limits', msg`Not applied`, () => api('/api/storage/retention', { method: 'POST' }), msg`The limits were applied`)
  }
  const line = (files: FileInfo[] | undefined, size = 0) => !files ? msg`Looking` : files.length ? `${count(files.length, msg`file`, msg`files`)}, ${bytes(size)}` : msg`None`
  const owner = !d || d.puid || d.pgid
  return (
    <Section name={several ? 'disk_files' : 'storage'}>
      {!several && <><Loaded got={disk} what={msg`The disk`}>{s => (
        <div class="opt full"><div class="opt-text"><strong>{msg`${gb(s.free_gb)} free of ${gb(s.total_gb)}`}</strong><p class="mut">{msg`Videos take ${gb(s.media_gb)}.`}{s.days_until_full != null && s.days_until_full < FAR && msg` At this pace it is full in about ${s.days_until_full > 730 ? count(Math.round(s.days_until_full / 365), msg`year`, msg`years`) : count(s.days_until_full, msg`day`, msg`days`)}.`}</p></div><Wave value={s.used_pct} label={msg`Space in use`} /></div>)}</Loaded>
      <Free /></>}
      <Converting now={d?.pieces} changed={() => { void disk.reload() }} />
      <Num is="stale_part_days" max={3650} unit={DAYS} none={msg`Never`} />
      <Toggle is="auto_cleanup_parts" />
      <Setting is="unfinished_files" text={<>{line(m?.parts, m?.parts_bytes)}<Files files={m?.parts.map(p => p.path) ?? []} /></>}><Button busy={busy('parts')} disabled={!m?.parts.length} onClick={() => { void clean('parts', m!.parts.length) }}>{msg`Delete`}</Button></Setting>
      <Setting is="unknown_files" text={<>{line(m?.orphans, m?.orphans_bytes)}<Files files={m?.orphans.map(p => p.path) ?? []} /></>}><Button busy={busy('orphans')} disabled={!m?.orphans.length} onClick={() => { void clean('orphans', m!.orphans.length) }}>{msg`Delete`}</Button></Setting>
      <Setting is="file_permissions" {...(!owner && { text: msg`Set PUID or PGID on the container to use this.` })}><Button busy={busy('rights')} disabled={!d || !owner} onClick={() => { void act('rights', msg`Not repaired`, () => api('/api/storage/fix-permissions', { method: 'POST' }), msg`Repairing the permissions`) }}>{msg`Repair`}</Button></Setting>
      <Setting is="channel_limits"><Button busy={busy('limits')} onClick={() => { void limits() }}>{msg`Apply now`}</Button></Setting>
      <Health changed={() => { void mess.reload() }} />
    </Section>
  )
}

export const Free = () => <Num is="min_free_gb" max={10000} step={.5} unit={GB} none={msg`Off`} />

/** The server looks at the folder before it is kept. */
function Converting({ now, changed }: { now: Pieces | undefined; changed: () => void }) {
  const { values, save } = useContext(Book)
  return (
    <Setting is="pieces_folder" wide text={<>{ITEMS.pieces_folder.text}{now && msg` ${bytes(now.free)} free.`}</>} {...(now?.error && { warn: msg`${now.error} Until then ${now.folder} is used.` })}>
      <TextField label={title('pieces_folder')} value={String(values.value.pieces_folder ?? '')} placeholder={now && !now.chosen ? now.folder : ''} onChange={folder => { void save({ pieces_folder: folder }).then(kept => { if (kept) changed() }) }} />
    </Setting>
  )
}

/** Compares the library with the files. Only on request: it reads the whole folder. */
function Health({ changed }: { changed: () => void }) {
  const [scan, setScan] = useState<Scan | null>(null), { act, busy } = useAct()
  const look = () => act('scan', msg`Could not check the library`, async () => { setScan(await api<Scan>('/api/library/reconcile')) })
  const repair = async (action: 'mark_missing_ghost' | 'delete_duplicates') => {
    const twice = action === 'delete_duplicates', n = twice ? scan!.duplicates.reduce((a, g) => a + g.files.length - 1, 0) : scan!.missing.length
    if (!await confirm(twice ? { title: msg`Delete double files?`, text: msg`${count(n, msg`file`, msg`files`)}. The one the library uses stays. This cannot be undone.`, action: msg`Delete double files`, danger: true }
      : { title: msg`Mark as deleted?`, text: msg`${count(n, msg`video`, msg`videos`)} without a file. They stay in the list as deleted and are not downloaded again by themselves.`, action: msg`Mark as deleted` })) return
    if (await act('repair', msg`Not repaired`, () => api<{ removed?: number; affected?: number }>('/api/library/reconcile', { method: 'POST', json: { action } }), r => twice ? msg`${count(r.removed ?? 0, msg`double file`, msg`double files`)} deleted` : msg`${count(r.affected ?? 0, msg`video`, msg`videos`)} marked as deleted`)) { changed(); await look() }
  }
  const parts = scan && [scan.missing.length && msg`${count(scan.missing.length, msg`video`, msg`videos`)} without a file`, scan.untracked.length && msg`${count(scan.untracked.length, msg`file`, msg`files`)} without a video`, scan.duplicates.length && msg`${count(scan.duplicates.length, msg`video`, msg`videos`)} with double files`].filter(Boolean)
  return (
    <Setting is="library_check" text={!scan ? undefined : scan.empty ? msg`There is not one video in the folder with the downloads. Is that disk connected?` : parts!.length ? <><span>{parts!.join(', ')}</span>
      <Files name={msg`Videos without a file`} files={scan.missing.map(x => `${x.title}: ${x.file_path}`)} />
      <Files name={msg`Files without a video`} files={scan.untracked.map(x => `${x.path} (${bytes(x.size)})`)} />
      <Files name={msg`Double files`} files={scan.duplicates.flatMap(g => g.files.filter(f => f.path !== g.keep).map(f => msg`${f.path}, keeps ${g.keep}`))} />
    </> : msg`Everything is in order`}>
      <div class="opt-acts">
        {scan && !scan.empty && scan.missing.length > 0 && <Button busy={busy('repair')} onClick={() => { void repair('mark_missing_ghost') }}>{msg`Mark as deleted`}</Button>}
        {scan && scan.duplicates.length > 0 && <Button busy={busy('repair')} onClick={() => { void repair('delete_duplicates') }}>{msg`Delete double files`}</Button>}
        <Button icon="search" busy={busy('scan')} onClick={() => { void look() }}>{busy('scan') ? msg`Checking` : msg`Check`}</Button>
      </div>
    </Setting>
  )
}
