/** Requests to UnTube's server, including asking for the API key when needed. */
import { signal } from '@preact/signals'

export class ApiError extends Error {
  /** The HTTP status, or 0 when there was no usable answer. */
  constructor(readonly status: number, message: string) { super(message); this.name = 'ApiError' }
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

/** For addresses the browser opens itself, such as a backup download. */
export const withKey = (url: string) => key ? `${url}${url.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key)}` : url

interface Options {
  method?: string; json?: unknown; /** Files. */ form?: FormData; signal?: AbortSignal
  /** Never ask for the key, just fail. */
  quiet?: boolean
  /** Finish the request even when the page is closed. */
  keepalive?: boolean
}

export async function api<T = unknown>(path: string, { method = 'GET', json, form, signal: stop, quiet, keepalive }: Options = {}): Promise<T> {
  let asked = false
  for (;;) {
    const used = key, headers: Record<string, string> = {}
    // A header can only hold plain characters; such a key can never be right.
    if (used && /^[\x20-\x7e]+$/.test(used)) headers['X-API-Key'] = used
    if (json !== undefined) headers['Content-Type'] = 'application/json'
    let r: Response
    try {
      r = await fetch(path, { method, headers, ...(json !== undefined ? { body: JSON.stringify(json) } : form && { body: form }), ...(stop && { signal: stop }), ...(keepalive && { keepalive }) })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new ApiError(0, 'No connection to UnTube.')
    }
    if (r.status === 401) {
      if (used !== key) continue // the key was entered while this was under way
      if (quiet) throw new ApiError(401, 'This needs the API key.')
      needsKey.value = asked ? 'wrong' : needsKey.value ?? 'missing'
      asked = true
      if (await new Promise<boolean>(go => waiting.push(go))) continue
      throw new ApiError(401, 'This needs the API key.')
    }
    const body: unknown = await r.json().catch(() => undefined)
    if (!r.ok) throw new ApiError(r.status, String((body as { error?: unknown } | undefined)?.error || `The server gave an error (${r.status}).`))
    if (body === undefined) throw new ApiError(0, 'UnTube gave an answer that could not be read.')
    return body as T
  }
}

let declined = -1
/** For saves the viewer did not ask for, such as the watch position: whoever
    closes the question for the key once is not asked again until there is one. */
export async function background(path: string, options: Options): Promise<boolean> {
  try { await api(path, { ...options, quiet: declined === keyVersion }); return true } catch (e) {
    if ((e as ApiError).status === 401) declined = keyVersion
    return false
  }
}
