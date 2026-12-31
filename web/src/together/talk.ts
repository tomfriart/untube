/** What the pages of a party say to UnTube, and what they hear. Outside lib/api: who came in with a link has no profile here, and for the others an answer must never reload the page. */
import type { Card } from '../data/me'

export interface Shown { id: string; kind: 'video' | 'film'; title: string; duration: number }
/** Somebody who is in. `id` counts from 1, the host. */
export interface One extends Pick<Card, 'name' | 'shape' | 'tint' | 'photo'> { id: number; how: 'host' | 'member' | 'guest'; /** Gives a shape and a colour until somebody chose them. */ draw: number; /** Their number in UnTube, for who may know it. */ person: number }
/** The last thing that somebody did. */
export interface Said { n: number; who: number; name: string; what: 'play' | 'pause' | 'jump' | 'in' | 'out' | 'lost' | 'taken' | 'video' | 'looking' | 'may'; at?: number; may?: boolean }
export interface State {
  /** Which answer came later. */ t: number; /** Goes up when somebody else than the host changes something, and with every video. */ n: number
  video: Shown; /** Where it is now, in seconds. */ at: number; paused: boolean; /** The player of the host loads. */ waits: boolean; rate: number; /** The host looks for another video. */ looking: boolean
  /** Seconds since the host was heard. */ quiet: number; /** Others than the host may pause and jump. */ may: boolean; you: number; host: number; people: One[]; said: Said | null; /** Only for the host: who was asked and is not here. */ asked?: Card[]
}
export type Did = { what: 'play' | 'pause' | 'jump'; at: number; video: string } | { what: 'may'; may: boolean } | { what: 'remove'; who: number }
/** What the host says each second. */
export interface Word { n?: number; video?: string | null; at?: number; paused?: boolean; waits?: boolean; rate?: number; size?: number; did?: Did }

/** `status` 0: no answer. */
export interface Heard<T> { status: number; body: (T & { error?: string; over?: boolean; out?: boolean; full?: boolean; left?: number; wait?: number }) | undefined }
export async function talk<T>(path: string, json?: unknown, keepalive = false): Promise<Heard<T>> {
  const patience = new AbortController(), t = setTimeout(() => patience.abort(), 10_000)
  try {
    const r = await fetch(path, json === undefined ? { signal: patience.signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json), ...(keepalive ? { keepalive } : { signal: patience.signal }) })
    return { status: r.status, body: await r.json().catch(() => undefined) as Heard<T>['body'] }
  } catch { return { status: 0, body: undefined } } finally { clearTimeout(t) }
}
