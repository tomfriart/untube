/** Everything one can do to a video, a channel or a download. */
import { signal } from '@preact/signals'
import { api, background } from '../lib/api'
import { count } from '../lib/format'
import { confirm } from '../ui/Confirm'
import { toast } from '../ui/Toast'
import { go } from '../shell/router'
import { rights } from './me'
import { laterCount, playlists, rejectedCount, sentCount, settings } from './library'
import { changeVideos, filters, loadListsAgain, type Query, type VideoList } from './list'
import { changeCard, type Kind } from './motion'
import { refreshNow } from './sync'
import type { Channel, Playlist, Video } from './types'

const at = (v: { id: string }) => encodeURIComponent(v.id)
const post = <T = unknown>(path: string, json?: unknown) => api<T>(path, { method: 'POST', ...(json !== undefined && { json }) })

/** Asks with what `kept` knows; false when the server does not say what would happen. */
async function askKept<T>(failed: string, ask: (kept: typeof import('./kept')) => Promise<T>): Promise<T | false> {
  try { return await ask(await import('./kept')) } catch (e) { toast(`${failed}: ${(e as Error).message}`, { kind: 'error' }); return false }
}

/** Runs a request; when it fails, says so and has the lists loaded again. */
async function send(failed: string, run: () => Promise<unknown>): Promise<boolean> {
  try { await run(); refreshNow(); return true } catch (e) {
    toast(`${failed}: ${(e as Error).message}`, { kind: 'error' })
    loadListsAgain()
    return false
  }
}

/** Whether a video still belongs in a list after a change made here. */
const belongs = ({ query: q }: VideoList, v: Video) =>
  !(q.filter === 'Unwatched' && v.watched) && !(q.watched === false && v.watched) && !(q.filter === 'In progress' && (v.watched || v.time < 2))
  && !(q.list === 'continue' && (v.watched || v.time < 30)) && !(q.list === 'later' && !v.later)

const patch = (id: string, change: Partial<Video>) => changeVideos(id, (v, list) => { const next = { ...v, ...change }; return belongs(list, next) ? next : null })
const change = (v: Video, how: Partial<Video>, kind: Kind = 'leave') => changeCard(v.id, kind, () => patch(v.id, how))

export function setWatched(v: Video, on: boolean): Promise<boolean> {
  const time = on ? v.duration : 0
  void change(v, { time, watched: on, ...(on && { fresh: false }) })
  return send(on ? 'Not marked as watched' : 'Not marked as unwatched', () => api(`/api/progress/${at(v)}`, { method: 'PUT', json: { time } }))
}
/** Shows a position that the player saves itself. */
export const showTime = (id: string, time: number, duration: number) => patch(id, { time, watched: duration > 0 && time / duration >= 0.95 })

export async function markAllWatched(query: Query, n: number) {
  if (!await confirm({ icon: 'done_all', title: 'Mark all as watched?', text: `This marks ${count(n, 'video', 'videos')} as watched.`, action: 'Mark as watched' })) return
  if (await send('Not marked as watched', () => post('/api/feed/watched', filters(query)))) toast(`${count(n, 'video', 'videos')} marked as watched`)
}

export async function setLater(v: Video, on: boolean): Promise<boolean> {
  laterCount.value = Math.max(0, laterCount.value + (on ? 1 : -1))
  void change(v, { later: on })
  const ok = await send(on ? 'Not added to Watch Later' : 'Not removed from Watch Later', () => on ? post('/api/watch-later', { video_id: v.id, bucket: 'today' }) : api(`/api/watch-later/${at(v)}`, { method: 'DELETE' }))
  if (ok) toast(on ? 'Added to Watch Later' : 'Removed from Watch Later', { action: ['Undo', () => { void setLater(v, !on) }] })
  else refreshNow()
  return ok
}

/** `left` runs once it is done but still shown, to leave the page of the video first. */
export async function reject(v: Video, left?: () => void): Promise<boolean> {
  if (!await confirm({ icon: 'archive', title: 'Reject video?', text: `${v.title}\nIt moves to Rejected. You can restore it from there.`, action: 'Reject' })) return false
  if (!await send('Could not reject the video', () => post(`/api/videos/${at(v)}/archive`))) return false
  rejectedCount.value++
  left?.()
  await changeCard(v.id, 'reject', () => changeVideos(v.id, (x, l) => l.query.list ? x : null))
  return true
}
export async function restore(v: Video): Promise<boolean> {
  if (!await send('Could not restore the video', () => post(`/api/videos/${at(v)}/restore`))) return false
  rejectedCount.value = Math.max(0, rejectedCount.value - 1)
  await changeCard(v.id, 'leave', () => changeVideos(v.id, (x, l) => l.query.list === 'rejected' ? null : x))
  toast('Back in your feed')
  return true
}

/** Takes a video out of one's list, where it stays as a grey card. Its file goes when nobody else has it. */
export async function remove(v: Video, left?: () => void): Promise<boolean> {
  const { several } = rights(), failed = `Could not ${several ? 'remove' : 'delete'} the video`
  const yes = several ? await askKept(failed, k => k.askForVideo(v)) : await confirm({ title: 'Delete video?', text: `${v.title}\nThe video file is deleted from disk.`, action: 'Delete', danger: true }) && { there: false }
  if (!yes) return false
  if (!await send(failed, () => api(`/api/videos/${at(v)}`, { method: 'DELETE' }))) return false
  left?.()
  await changeCard(v.id, 'delete', () => changeVideos(v.id, (x, { query: q }) =>
    q.ghosts === false || q.list === 'rejected' || q.list === 'continue' ? null : { ...x, ghost: true, there: yes.there, time: 0, watched: false, fresh: false }))
  toast(several ? 'Video removed' : 'Video deleted')
  return true
}
/** Takes a deleted video out of every list and never downloads it again. */
export async function forget(v: Video): Promise<boolean> {
  if (!await confirm({ title: 'Remove for good?', text: `${v.title}\nIt disappears from your feed, playlists and Watch Later, and UnTube won't download it again. You can still get it back with Add.`, action: 'Remove', danger: true })) return false
  if (!await send('Could not remove the video', () => post(`/api/videos/${at(v)}/remove`))) return false
  await changeCard(v.id, 'delete', () => changeVideos(v.id, () => null))
  toast('Video removed')
  return true
}
/** An admin says whether it comes. */
export const toldAsked = (text = 'Asked. You see the answer under Channels.') => toast(text, { action: ['Look', () => go({ page: 'settings', tab: 'channels', at: 'asked' })] })
/** A removed video comes back: at once when its file is still there. */
export async function redownload(v: Video): Promise<boolean> {
  try {
    const d = await post<{ asked?: boolean; there?: boolean; already_downloaded?: boolean; already_queued?: boolean }>(`/api/videos/${at(v)}/restore`)
    if (d.there) patch(v.id, { ghost: false, there: false })
    if (d.asked) toldAsked()
    else toast(d.there ? 'Back in your videos' : d.already_downloaded ? 'This video is already in your library' : d.already_queued ? 'Already downloading' : 'Download started')
    refreshNow()
    return true
  } catch (e) {
    const why = (e as Error).message
    toast(why === 'Channel not found' ? 'Its channel was removed, so it cannot be downloaded again. Use Add with the link to the video.' : `Could not start the download: ${why}`, { kind: 'error' })
    return false
  }
}

/** Opened videos lose their New badge. */
export function markSeen(v: Video) {
  if (settings.peek().incognito) return
  patch(v.id, { fresh: false })
  void background('/api/seen', { method: 'POST', json: { video_id: v.id } })
}

export const cancelDownload = (id: string) => send('Could not stop the download', () => post(`/api/downloads/${encodeURIComponent(id)}/cancel`))
export const cancelAll = () => send('Could not stop the downloads', () => post('/api/downloads/cancel-all'))

export const checking = signal(false)
/** Looks for new videos: of one channel, of one's own, or of everybody's. */
export async function checkNow(what?: Channel | 'all') {
  checking.value = true
  setTimeout(() => { checking.value = false; refreshNow() }, 5000)
  const channel = typeof what === 'object' ? what : undefined, all = what === 'all'
  if (await send('Could not start the check', () => all ? api('/api/check-now', { method: 'POST', json: { all } }) : post(channel ? `/api/channels/${at(channel)}/check` : '/api/check-now'))) toast(channel ? `Checking ${channel.name || channel.id}` : all ? 'Checking the channels of everybody' : 'Checking all channels')
}
export async function removeChannel(c: Channel): Promise<boolean> {
  const failed = 'Could not remove the channel', a = rights().several ? await askKept(failed, k => k.askForChannel(c)) : await confirm({ title: 'Remove channel?', text: `${c.name || c.id}\nThis removes the channel from UnTube and deletes its downloaded videos from disk.`, option: 'Keep its videos, under Uncategorized', action: 'Remove channel', danger: true })
  if (!a || !await send(failed, () => api(`/api/channels/${at(c)}${a.option ? '?keep_files=1' : ''}`, { method: 'DELETE' }))) return false
  toast('Channel removed')
  return true
}

/** The video that is being sent to somebody. */
export const sending = signal<Video | null>(null)
/** Shows the feed with what others sent. */
export const toSent = signal(false)
/** Somebody sent it. Once opened it stands in the feed like any other, also when nothing else is remembered. */
export function opened(v: Video) {
  sentCount.value = Math.max(0, sentCount.value - 1)
  changeVideos(v.id, (x, { query }) => query.list === 'sent' ? null : x)
  void background(`/api/sent/${at(v)}`, { method: 'DELETE' }).then(refreshNow) // the feed has it now
}

/** The video whose playlists are being chosen. */
export const choosing = signal<Video | null>(null)
export const addTo = (v: Video) => { choosing.value = v }

const list = (p: { id: string }) => `/api/playlists/${encodeURIComponent(p.id)}`
export async function createPlaylist(name: string, description = ''): Promise<Playlist | null> {
  let made: Playlist | null = null
  await send('Playlist not created', async () => { made = { ...await post<Playlist>('/api/playlists', { name, description }), video_count: 0 }; playlists.value = [made, ...playlists.value] })
  return made
}
export const editPlaylist = (p: Playlist, name: string, description: string) => send('Playlist not saved', async () => {
  await api(list(p), { method: 'PUT', json: { name, description } })
  playlists.value = playlists.value.map(x => x.id === p.id ? { ...x, name, description } : x)
})
export async function deletePlaylist(p: Playlist, left?: () => void): Promise<boolean> {
  if (!await confirm({ title: 'Delete playlist?', text: `${p.name}\nThe videos stay in your library.`, action: 'Delete', danger: true })) return false
  if (!await send('Could not delete the playlist', () => api(list(p), { method: 'DELETE' }))) return false
  left?.()
  playlists.value = playlists.value.filter(x => x.id !== p.id)
  toast('Playlist deleted')
  return true
}
export const putInPlaylist = (p: { id: string }, videoId: string) => send('Not added to the playlist', () => post(`${list(p)}/videos`, { video_ids: [videoId] }))
export const takeFromPlaylist = (p: { id: string }, videoId: string) => send('Not removed from the playlist', () => api(`${list(p)}/videos/${encodeURIComponent(videoId)}`, { method: 'DELETE' }))
export const orderPlaylist = (p: { id: string }, order: string[]) => send('Order not saved', () => api(`${list(p)}/reorder`, { method: 'PUT', json: { order } }))
