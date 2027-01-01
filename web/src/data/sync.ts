/** Keeps the store up to date with one small request that says what changed. */
import { batch } from '@preact/signals'
import { api, dropKey, keyVersion, type ApiError } from '../lib/api'
import { put } from './book'
import { tellAsked } from '../together/asked'
import { channels, coming, downloads, invites, laterCount, loadSettings, loaded, newCounts, online, playlists, rejectedCount, requestCount, sentCount, wishCounts, topics } from './library'
import { door, known, me, type Me } from './me'
import type { Changes, Channel, Playlist, Topic } from './types'
import { msg } from '../lib/words'

const CALM = 15_000, BUSY = 1_000, RETRY = 2_000, SLOWEST = 30_000, PATIENCE = 20_000
const FAILURES_UNTIL_OFFLINE = 3

type Loader = { needs: Topic[]; load: (stop: AbortSignal, current: () => boolean) => Promise<boolean> }
const LISTS: Loader[] = [
  { needs: ['me'], load: async (stop, current) => {
    const got = topics.peek().me === undefined ? null : await api<Me>('/api/me', { signal: stop })
    if (current()) { if (got) dropKey(); known(got) }
    return true
  } },
  // The order of the channels depends on their newest video.
  { needs: ['channels', 'videos'], load: async (stop, current) => {
    const got = await api<Channel[]>('/api/channels?latest=1', { signal: stop })
    if (current()) put(channels, got)
    return true
  } },
  { needs: ['playlists'], load: async (stop, current) => {
    const got = await api<Playlist[]>('/api/playlists', { signal: stop })
    if (current()) put(playlists, got)
    return true
  } },
  { needs: ['settings'], load: loadSettings },
]

let running = false, turn = 0, failures = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** Per list: the signatures and key it was last loaded for. */
let have: string[] = []

/** Nothing is asked at the door: whoever goes through it loads the page anew. The Kids look asks for itself. */
const visible = () => document.visibilityState !== 'hidden' && !door.peek() && me.peek()?.role !== 'child'
export const limit = () => {
  const c = new AbortController()
  setTimeout(() => c.abort(new Error(msg`No answer in time`)), PATIENCE)
  return c.signal
}

function plan() {
  clearTimeout(timer)
  if (!running || !visible()) return
  const wait = failures ? Math.min(SLOWEST, RETRY * 2 ** (failures - 1)) : downloads.peek().length || coming.peek().some(c => c.status !== 'waiting') ? BUSY : CALM
  timer = setTimeout(poll, wait)
}

async function poll() {
  clearTimeout(timer)
  const mine = ++turn, current = () => running && mine === turn
  try {
    const now = await api<Changes>('/api/changes', { signal: limit() })
    if (!current()) return
    failures = 0
    batch(() => {
      online.value = true
      put(downloads, now.downloads)
      put(coming, now.coming ?? [])
      put(invites, now.together ?? [])
      put(newCounts, now.counts.new)
      laterCount.value = now.counts.later
      rejectedCount.value = now.counts.rejected
      sentCount.value = now.counts.sent ?? 0
      requestCount.value = now.counts.requests ?? 0
      put(wishCounts, now.counts.wishes ?? {})
      put(topics, now.topics)
    })
    tellAsked(now.together ?? [])
    const results = await Promise.all(LISTS.map(async ({ needs, load }, i) => {
      const wanted = [...needs.map(t => now.topics[t]), keyVersion].join()
      if (have[i] === wanted) return true
      try {
        const done = await load(limit(), current)
        if (done && current()) have[i] = wanted
        return done
      } catch { return false } // tried again with the next round
    }))
    if (!current()) return
    if (results.every(Boolean)) loaded.value = true
  } catch (e) {
    if (!current()) return
    // A child has this open, which this browser did not know.
    if ((e as ApiError).more?.kids) await api<Me>('/api/me').then(known, () => {})
    if (++failures >= FAILURES_UNTIL_OFFLINE) online.value = false
  }
  plan()
}

/** Asks right away, for example after a change made here. */
export function refreshNow() { if (running && visible()) void poll() }

/** The device says so before its network really works: what fails now is soon tried again, not after the long pause of before. Only once the loss is on the page: a device that keeps saying so would never get there. */
const back = () => { if (!online.peek()) failures = 0; refreshNow() }
const shown = () => { if (visible()) refreshNow(); else clearTimeout(timer) }

export function startSync(): () => void {
  running = true
  failures = 0
  have = []
  document.addEventListener('visibilitychange', shown)
  addEventListener('online', back)
  refreshNow()
  return () => {
    running = false
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', shown)
    removeEventListener('online', back)
  }
}
