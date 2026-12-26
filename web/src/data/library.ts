/** Everything more than one page needs. Pages load their own lists. */
import { computed, signal } from '@preact/signals'
import { api } from '../lib/api'
import { read, write } from '../lib/storage'
import { adoptSettings } from '../theme/theme'
import { book } from './book'
import { alone, me } from './me'
import type { Channel, Coming, Download, Playlist, Settings, Topic } from './types'

export const channels = signal<Channel[]>([])
export const playlists = signal<Playlist[]>([])
const COPY = 'untube_view', COPIED = ['feed_filter', 'feed_sort', 'view_mode', 'card_density', 'thumbnail_size', 'watched_style', 'player_mode', 'films', 'shelves'] as const
/** Starts as this browser last saw them, so the first page needs no second try. */
export const settings = signal<Partial<Settings>>(read<Partial<Settings>>(COPY, {}, (v): v is Partial<Settings> => typeof v === 'object' && v !== null && !Array.isArray(v)))
/** Folders of Cinema with a place of their own in the menu; nothing when there is no Cinema for whoever has it open. While nobody signs in the settings say it. */
export const shelves = computed(() => { const says = me.value ?? settings.value; return says.films ? says.shelves ?? [] : undefined })
/** What the place of a folder is called. */
export const shelfName = (folder: string) => shelves.value?.find(s => s.folder === folder)?.name ?? folder
export const downloads = signal<Download[]>([])
export const newCounts = signal<Record<string, number>>({})
export const laterCount = signal(0)
export const rejectedCount = signal(0)
/** Videos others sent that were not opened yet. */
export const sentCount = signal(0)
/** Questions that wait for an answer of an admin; 0 for everybody else. */
export const requestCount = signal(0)
/** What the children one looks after ask, for each that asks something. */
export const wishCounts = signal<Record<string, number>>({})
/** What is on its way to them. */
export const coming = signal<Coming[]>([])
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

const own = book('/api/settings', settings, () => {
  write(COPY, Object.fromEntries(COPIED.map(k => [k, settings.peek()[k]])))
  void adoptSettings(settings.peek())
})
/** Loads the settings; false when a save made the answer out of date. */
export const loadSettings = async (...how: Parameters<typeof own.load>) => { const taken = await own.load(...how); if (taken) alone(settings.peek().language); return taken }
export const saveSettings = own.save

/** Through the server's own switch, which also starts what was waiting. */
export const setPaused = (on: boolean) => saveSettings({ downloads_paused: on }, false, async now => {
  await api(`/api/downloads/${on ? 'pause' : 'resume'}`, { method: 'POST' })
  return { ...now, downloads_paused: on }
})
