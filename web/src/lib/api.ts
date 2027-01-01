/** Requests to UnTube's server, including asking for the API key when needed. */
import { signal } from '@preact/signals'
import { change, door, idle, knock, me } from '../data/me'
import { heard } from './network'
import { msg, said } from './words'

export class ApiError extends Error {
  /** The HTTP status, or 0 when there was no usable answer. */
  constructor(readonly status: number, message: string, /** All that the server said. */ readonly more: { kids?: boolean; left?: number; wait?: number; door?: string; ask?: string; there?: number; channel?: { id: string; name: string; thumbnail: string } } = {}) { super(message); this.name = 'ApiError' }
}

/** Set while requests wait for the key: none known yet, or the last one was refused. */
export const needsKey = signal<'missing' | 'wrong' | null>(null)

const KEY = 'untube_api_key' // plain text, as version 1 stored it
let key = ''
try { key = localStorage.getItem(KEY) ?? '' } catch { /* asked for again */ }
/** Goes up with every key entered: the server hides some settings without one. */
export let keyVersion = 0
let waiting: ((entered: boolean) => void)[] = []

const release = (entered: boolean) => {
  const all = waiting
  waiting = []
  needsKey.value = null
  all.forEach(go => go(entered))
}
export function enterKey(value: string) {
  key = value.trim()
  keyVersion++
  try { localStorage.setItem(KEY, key) } catch { /* kept for this visit only */ }
  release(true)
}
export const cancelKey = () => release(false)
export const hasKey = () => !!key
/** Once people sign in the key is for scripts: a browser that sent it would be the first admin. */
export function dropKey() {
  key = ''
  try { localStorage.removeItem(KEY) } catch { /* nothing was stored */ }
}

/** True while requests wait for the password of whoever has this open. */
export const needsProof = signal(false)
let unproved: ((typed: boolean) => void)[] = []
/** The page on which somebody closed that question. */
let refusedOn: string | null = null
/** Somebody wants to try again here, so the question may come again. */
export const askAgain = () => { refusedOn = null }
export function proved(typed: boolean) {
  const all = unproved
  unproved = []
  needsProof.value = false
  refusedOn = typed ? null : location.hash
  all.forEach(go => go(typed))
}

/** Since when the server restarts; 0: it does not. After a backup is put back no device is known any more, and the
    old server says so before it goes. Until the new one is there that is no reason to go to the door. */
export const restarting = signal(0)

/** For addresses the browser opens itself, such as a backup download. */
export const withKey = (url: string) => key ? `${url}${url.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key)}` : url

interface Options {
  method?: string; json?: unknown; /** Files. */ form?: FormData; signal?: AbortSignal
  /** Never ask for the key or the password, just fail. */
  quiet?: boolean
  /** Finish the request even when the page is closed. */
  keepalive?: boolean
}

export async function api<T = unknown>(path: string, { method = 'GET', json, form, signal: stop, quiet, keepalive }: Options = {}): Promise<T> {
  let asked = false, typed = false
  for (;;) {
    const used = key, headers: Record<string, string> = {}
    // A header can only hold plain characters; such a key can never be right.
    if (used && /^[\x20-\x7e]+$/.test(used)) headers['X-API-Key'] = used
    if (json !== undefined) headers['Content-Type'] = 'application/json'
    const person = me.peek(), outside = !!door.peek()
    if (person && !outside) { headers['X-Person'] = String(person.id); headers['X-Idle'] = String(idle()) }
    let r: Response
    try {
      r = await fetch(path, { method, headers, ...(json !== undefined ? { body: JSON.stringify(json) } : form && { body: form }), ...(stop && { signal: stop }), ...(keepalive && { keepalive }) })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new ApiError(0, msg`No connection to UnTube.`)
    }
    heard(r.headers.get('X-Network'))
    const body = await r.json().catch(() => undefined) as (ApiError['more'] & { error?: unknown }) | undefined
    if (r.status === 401 && body?.door && !restarting.peek() && !(outside && path.startsWith('/api/door'))) {
      // The page goes, so nobody waits for an answer any more.
      if (body.door === 'changed') change(); else if (!door.peek()) knock(body.door === 'who' ? 'who' : 'sign-in')
      return new Promise<never>(() => {})
    }
    if (r.status === 403 && body?.ask === 'password' && !quiet && !typed && !(method === 'GET' && refusedOn === location.hash)) {
      needsProof.value = true
      if (await new Promise<boolean>(go => unproved.push(go))) { typed = true; continue }
    }
    if (r.status === 401 && !body?.door) {
      if (used !== key) continue // the key was entered while this was under way
      if (quiet) throw new ApiError(401, msg`This needs the API key.`)
      needsKey.value = asked ? 'wrong' : needsKey.value ?? 'missing'
      asked = true
      if (await new Promise<boolean>(go => waiting.push(go))) continue
      throw new ApiError(401, msg`This needs the API key.`)
    }
    if (!r.ok) throw new ApiError(r.status, body?.error ? said(String(body.error)) : msg`The server gave an error (${r.status}).`, body)
    if (body === undefined) throw new ApiError(0, msg`UnTube gave an answer that could not be read.`)
    return body as T
  }
}

let declined = -1
/** For saves the viewer did not ask for, such as the watch position: whoever
    closes the question for the key once is not asked again until there is one. */
export function background(path: string, options: Options): Promise<boolean> {
  const sent = api(path, { ...options, quiet: declined === keyVersion }).then(() => true, e => {
    if ((e as ApiError).status === 401) declined = keyVersion
    return false
  })
  saving.add(sent)
  void sent.then(() => saving.delete(sent))
  return sent
}
const saving = new Set<Promise<boolean>>()
/** When all of that has arrived or failed, or takes too long. */
export const saved = () => Promise.race([Promise.all(saving), new Promise(go => setTimeout(go, 3000))])
