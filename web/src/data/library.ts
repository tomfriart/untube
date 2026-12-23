/** Everything more than one page needs. Pages load their own lists. */
import { computed, signal, type Signal } from '@preact/signals'
import { api } from '../lib/api'
import { read, write } from '../lib/storage'
import { adoptSettings } from '../theme/theme'
import { toast } from '../ui/Toast'
import type { Channel, Download, Playlist, Settings, Topic } from './types'

export const channels = signal<Channel[]>([])
export const playlists = signal<Playlist[]>([])
const COPY = 'untube_view', COPIED = ['feed_filter', 'feed_sort', 'view_mode', 'card_density', 'thumbnail_size', 'watched_style', 'player_mode'] as const
/** Starts as this browser last saw them, so the first page needs no second try. */
export const settings = signal<Partial<Settings>>(read<Partial<Settings>>(COPY, {}, (v): v is Partial<Settings> => typeof v === 'object' && v !== null && !Array.isArray(v)))
export const downloads = signal<Download[]>([])
export const newCounts = signal<Record<string, number>>({})
export const laterCount = signal(0)
export const rejectedCount = signal(0)
/** Signatures of the data as last seen; a page reloads when its topic differs. */
export const topics = signal<Partial<Record<Topic, string>>>({})
/** False until the first lists are in, so "empty" and "not here yet" differ. */
export const loaded = signal(false)
export const online = signal(true)

/** Newest upload first, then by name; Uncategorized is always last. */
export const sortedChannels = computed(() => [...channels.value].sort((a, b) =>
  Number(a.id === 'uncategorized') - Number(b.id === 'uncategorized')
  || (b.latest_upload || '').localeCompare(a.latest_upload || '')
  || (a.name || a.id).localeCompare(b.name || b.id, undefined, { sensitivity: 'base' })))

export const channelById = computed(() => new Map(channels.value.map(c => [c.id, c])))

/** Replaces a value only when it differs, so nothing is drawn again for nothing. */
export function put<T>(target: Signal<T>, value: T) {
  if (JSON.stringify(target.peek()) !== JSON.stringify(value)) target.value = value
}

// The server's settings with the changes on their way to it laid on top.
let confirmed = settings.peek()
let pending: Partial<Settings>[] = []
let saves = 0
let queue: Promise<unknown> = Promise.resolve()

function showSettings() {
  put(settings, Object.assign({}, confirmed, ...pending))
  write(COPY, Object.fromEntries(COPIED.map(k => [k, settings.peek()[k]])))
  void adoptSettings(settings.peek())
}

/** Loads the settings; false when a save made the answer out of date. */
export async function loadSettings(stop: AbortSignal, current: () => boolean): Promise<boolean> {
  const before = saves
  const got = await api<Settings>('/api/settings', { signal: stop })
  if (!current() || before !== saves || pending.length) return false
  confirmed = got
  showSettings()
  return true
}

/** Shows the change at once and takes it back when the server refuses it.
    `quiet`: something that also works unsaved, so no questions or messages. */
export function saveSettings(patch: Partial<Settings>, quiet = false, send = () => api<Settings>('/api/settings', { method: 'PUT', json: patch, quiet })): Promise<boolean> {
  saves++
  pending.push(patch)
  showSettings()
  // One at a time: the server reads, changes and writes all settings as one.
  const run = queue.then(async () => {
    let error = ''
    try { confirmed = await send() } catch (e) { error = (e as Error).message }
    pending = pending.filter(p => p !== patch)
    showSettings()
    if (error && !quiet) toast(`Not saved: ${error}`, { kind: 'error' })
    return !error
  })
  queue = run
  return run
}

/** Through the server's own switch, which also starts what was waiting. */
export const setPaused = (on: boolean) => saveSettings({ downloads_paused: on }, false, async () => {
  await api(`/api/downloads/${on ? 'pause' : 'resume'}`, { method: 'POST' })
  return { ...confirmed, downloads_paused: on } as Settings
})
