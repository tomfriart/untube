/** Changing what one channel does. */
import { api } from '../lib/api'
import { toast } from '../ui/Toast'
import { toldAsked } from './actions'
import { channels } from './library'
import { refreshNow } from './sync'
import type { Channel } from './types'
import { msg } from '../lib/words'

const queue = new Map<string, Promise<unknown>>()
const change = (id: string, patch: Partial<Channel>) => { channels.value = channels.value.map(c => c.id === id ? { ...c, ...patch } : c) }
const only = (c: Partial<Channel>, keys: string[]) => Object.fromEntries(Object.entries(c).filter(([k]) => keys.includes(k)))

/** Shows the change at once and takes it back when the server refuses it. One at a
    time for each channel, so that answers cannot overtake each other. */
export function saveChannel(c: Channel, patch: Partial<Channel>): Promise<boolean> {
  const before = channels.peek().find(x => x.id === c.id) ?? c, keys = Object.keys(patch), old = only(before, keys)
  change(c.id, patch)
  const run = (queue.get(c.id) ?? Promise.resolve()).then(async () => {
    try {
      const now = await api<Channel & { asked?: boolean }>(`/api/channels/${encodeURIComponent(c.id)}`, { method: 'PUT', json: patch })
      change(c.id, only(now, keys))
      if (now.asked) toldAsked()
      if ('in_feed' in patch) refreshNow() // the lists are others now
      return true
    } catch (e) {
      change(c.id, old)
      toast(msg`Not saved: ${(e as Error).message}`, { kind: 'error' })
      return false
    }
  })
  queue.set(c.id, run)
  return run
}

export const inFeed = (c: Channel | undefined) => c?.in_feed !== false
/** Somebody has a channel for a child, and not its videos between their own; or wants them back there. */
export async function turnInFeed(c: Channel): Promise<void> {
  const to = !inFeed(c), name = c.name || c.id
  if (await saveChannel(c, { in_feed: to })) toast(to ? msg`${name} is in your feed again` : msg`${name} stays out of your feed. Its own page keeps its videos.`)
}
export const feedAct = (c: Channel) => ({ label: inFeed(c) ? msg`Hide from my feed` : msg`Show in my feed`, icon: inFeed(c) ? 'visibility_off' as const : 'visibility' as const })
