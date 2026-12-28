/** Starts UnTube with a layer in the browser instead of its server. Whatever the app asks for is answered here, and nothing goes to another website. */
import { fileOf, NONE } from './files'
import { demo } from './server'
import type { Base, State } from './world'

const KEPT = 'untube_demo'
const kept = (): State | undefined => { try { return JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as State ?? undefined } catch { return undefined } }
/** Back to how it was recorded. What the app itself stored here goes as well: it is about somebody who may not be in any more. */
export function clear() {
  over = true
  try {
    sessionStorage.removeItem(KEPT)
    for (const store of [localStorage, sessionStorage]) for (const key of Object.keys(store)) if (/^(untube|kids|feed)_/.test(key)) store.removeItem(key)
  } catch { /* nothing was stored */ }
}
let over = false
const real = window.fetch.bind(window), base = await real('./data.json').then(r => r.json()) as Base, state = kept()
if (!state) { clear(); over = false }
const layer = demo(base, { language: () => document.documentElement.lang === 'nl' ? 'nl' : 'en', state })

let later: ReturnType<typeof setTimeout> | undefined
function keep() { clearTimeout(later); later = undefined; if (!over) try { sessionStorage.setItem(KEPT, JSON.stringify(layer.state())) } catch { /* until this page goes */ } }
addEventListener('pagehide', keep)

// ── What the app asks for ──
const asText = (file: Blob) => new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result as string); r.onerror = no; r.readAsDataURL(file) })
async function sent(body: BodyInit | null | undefined): Promise<unknown> {
  if (typeof body === 'string') return JSON.parse(body)
  const file = body instanceof FormData && body.get('file')
  return file instanceof Blob ? { picture: await asText(file) } : undefined
}
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href)
  if (url.protocol === 'blob:' || url.protocol === 'data:') return real(input, init)
  if (url.origin !== location.origin) throw new TypeError('This demo asks nothing of other websites')
  if (!/^\/(?:$|api\/|media\/)/.test(url.pathname) || url.pathname === new URL('.', location.href).pathname) return real(input, init)
  if (init?.signal?.aborted) throw init.signal.reason
  const method = init?.method ?? 'GET', address = url.pathname + url.search, file = method === 'GET' ? fileOf(layer.world, address) : null
  if (file && file !== NONE) return real(file, init)
  const { status, body } = file || url.pathname === '/' ? { status: 404, body: { error: 'Not found' } } : layer.answer(method, address, await sent(init?.body))
  if (method !== 'GET') later ??= setTimeout(keep, 100)
  if (status === 404 && method === 'GET') lost.add(address)
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}
/** For the check of the demo: what the app asked for and did not get. */
const lost = new Set<string>()

// ── What the page shows ──
/** The same address, or the file it stands for. */
function place(address: string): string {
  const own = address.startsWith(`${location.origin}/`) ? address.slice(location.origin.length) : address
  if (/^\/(?:api|media)\//.test(own)) return fileOf(layer.world, own) ?? NONE
  return /^(?:https?:)?\/\//.test(own) ? NONE : address
}
for (const [kind, name] of [[HTMLImageElement, 'src'], [HTMLMediaElement, 'src'], [HTMLSourceElement, 'src'], [HTMLTrackElement, 'src'], [HTMLVideoElement, 'poster']] as const) {
  const was = Object.getOwnPropertyDescriptor(kind.prototype, name)!
  Object.defineProperty(kind.prototype, name, { ...was, set(this: Element, address: string) { was.set!.call(this, place(String(address))) } })
}
const put = Element.prototype.setAttribute // eslint-disable-line @typescript-eslint/unbound-method
Element.prototype.setAttribute = function (name, value) { put.call(this, name, (name === 'src' || name === 'poster' || (name === 'href' && this instanceof SVGImageElement)) ? place(String(value)) : value) }
/** Backgrounds: vite.demo.ts puts this around their addresses. */
Object.assign(window, { untubePlace: place, untubeLost: lost })
// The lock screen fetches its picture by itself.
if (window.MediaMetadata) window.MediaMetadata = class extends MediaMetadata { constructor({ artwork, ...of }: MediaMetadataInit = {}) { super({ ...of, ...(artwork && { artwork: artwork.map(a => ({ ...a, src: new URL(place(a.src), location.href).href })) }) }) } }
// Nothing works without a connection here, so nothing is kept for that.
Object.defineProperty(navigator, 'serviceWorker', { value: undefined })

await import('../src/main')
const { show } = await import('./Guide')
show({ first: !state, clear })
export {}
