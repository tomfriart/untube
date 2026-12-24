/** Changing what one channel does. */
import { api } from '../lib/api'
import { toast } from '../ui/Toast'
import { toldAsked } from './actions'
import { channels } from './library'
import type { Channel } from './types'

const queue = new Map<string, Promise<unknown>>()
const change = (id: string, patch: Partial<Channel>) => { channels.value = channels.value.map(c => c.id === id ? { ...c, ...patch } : c) }
const only = (c: Partial<Channel>, keys: string[]) => Object.fromEntries(Object.entries(c).filter(([k]) => keys.includes(k)))

/** Shows the change at once and takes it back when the server refuses it. One at a
    time for each channel, so that answers cannot overtake each other. */
export function saveChannel(c: Channel, patch: Partial<Channel>): Promise<void> {
  const before = channels.peek().find(x => x.id === c.id) ?? c, keys = Object.keys(patch), old = only(before, keys)
  change(c.id, patch)
  const run = (queue.get(c.id) ?? Promise.resolve()).then(async () => {
    try {
      const now = await api<Channel & { asked?: boolean }>(`/api/channels/${encodeURIComponent(c.id)}`, { method: 'PUT', json: patch })
      change(c.id, only(now, keys))
      if (now.asked) toldAsked()
    } catch (e) {
      change(c.id, old)
      toast(`Not saved: ${(e as Error).message}`, { kind: 'error' })
    }
  })
  queue.set(c.id, run)
  return run
}
