/** The service worker: pictures stay on the device, whole, and only as long as the server says. */
import { readFileSync } from 'node:fs'
import { beforeEach, expect, it, vi } from 'vitest'

const AT = 'https://tube.example.com', WEEK = 7 * 86400, KEPT = 'untube-pictures-1'
type Handler = (e: unknown) => void
let on: Record<string, Handler>, stores: Map<string, Map<string, Response>>, server: ReturnType<typeof vi.fn>, now: number, later: Promise<unknown>[]

const keyOf = (r: string | Request) => new URL(typeof r === 'string' ? r : r.url, AT).href
const store = (all: Map<string, Response>) => ({
  match: async (r: string | Request) => all.get(keyOf(r))?.clone(),
  put: async (r: string | Request, answer: Response) => { const k = keyOf(r); all.delete(k); all.set(k, answer) },
  delete: async (r: string | Request) => all.delete(keyOf(r)),
  keys: async () => [...all.keys()].map(k => new Request(k)),
  add: async () => {},
})
const caches = {
  open: async (name: string) => { if (!stores.has(name)) stores.set(name, new Map()); return store(stores.get(name)!) },
  keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name),
  match: async (r: string | Request) => { for (const s of stores.values()) { const hit = s.get(keyOf(r)); if (hit) return hit.clone() } return undefined },
}
const PIC = 'x'.repeat(500)
const picture = (body = PIC, more: Record<string, string> = {}, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'image/webp', 'Content-Length': '500', 'Cache-Control': `private, max-age=${WEEK}`, ...more } })
const kept = () => [...stores.get(KEPT)?.keys() ?? []].map(k => k.replace(AT, ''))

beforeEach(() => {
  on = {}; stores = new Map(); now = 1_700_000_000_000; later = []; server = vi.fn(async () => picture())
  const self = { addEventListener: (what: string, f: Handler) => { on[what] = f }, skipWaiting: () => {}, clients: { claim: async () => {} }, location: new URL(AT) }
  const clock = class extends Date { static override now() { return now } }
  new Function('self', 'caches', 'fetch', 'Date', readFileSync('public/sw.js', 'utf8'))(self, caches, server, clock)
})
/** What the page gets for a picture; undefined when the service worker keeps out of it. */
async function get(path: string, destination = 'image') {
  const request = new Request(path.startsWith('http') ? path : AT + path); Object.defineProperty(request, 'destination', { value: destination })
  let answer: Promise<Response> | undefined
  on.fetch!({ request, respondWith: (p: Promise<Response>) => { answer = Promise.resolve(p) }, waitUntil: (p: Promise<unknown>) => { later.push(p) } })
  const r = await answer; while (later.length) await later.shift()
  return r
}
const text = async (r: Response | undefined) => r && r.type !== 'error' ? r.text() : r?.type

it('a picture is asked for once', async () => {
  expect(await text(await get('/api/videos/a/thumb?w=720'))).toBe(PIC); expect(await text(await get('/api/videos/a/thumb?w=720'))).toBe(PIC)
  expect(server).toHaveBeenCalledTimes(1); expect(kept()).toEqual(['/api/videos/a/thumb?w=720'])
})
it('its type and its rules stay with it', async () => { await get('/api/videos/a/thumb'); const r = await get('/api/videos/a/thumb'); expect([r!.status, r!.headers.get('Content-Type'), r!.headers.get('Cache-Control')]).toEqual([200, 'image/webp', `private, max-age=${WEEK}`]) })
it('one that is older than it may be is shown at once, and asked for behind it', async () => {
  await get('/api/videos/a/thumb'); now += (WEEK + 60) * 1000; server.mockImplementation(async () => picture('y'.repeat(500)))
  expect(await text(await get('/api/videos/a/thumb'))).toBe(PIC); expect(server).toHaveBeenCalledTimes(2)
  expect((server.mock.calls[1]![0] as Request).cache).toBe('no-cache') // not what the browser itself still had
  expect(await text(await get('/api/videos/a/thumb'))).toBe('y'.repeat(500)); expect(server).toHaveBeenCalledTimes(2)
})
it('without a connection an old one stays', async () => {
  await get('/api/videos/a/thumb'); now += WEEK * 2000; server.mockRejectedValue(new TypeError('offline'))
  expect(await text(await get('/api/videos/a/thumb'))).toBe(PIC); expect(kept()).toHaveLength(1)
})
it.each([401, 403, 404])('what is answered with %i is not kept, and takes away what was', async status => {
  await get('/api/videos/a/thumb'); now += WEEK * 2000; server.mockImplementation(async () => picture('{}', { 'Content-Length': '2', 'Content-Type': 'application/json' }, status))
  await get('/api/videos/a/thumb'); expect(kept()).toEqual([]); expect((await get('/api/videos/a/thumb'))!.status).toBe(status); expect(kept()).toEqual([])
})
it('a server that fails takes nothing away', async () => { await get('/api/videos/a/thumb'); now += WEEK * 2000; server.mockImplementation(async () => picture('', { 'Content-Length': '0' }, 502)); await get('/api/videos/a/thumb'); expect(kept()).toHaveLength(1) })
it('one that broke off is an error and not the half of a picture', async () => {
  server.mockImplementation(async () => picture('x'.repeat(200))); expect(await text(await get('/api/videos/a/thumb'))).toBe('error'); expect(kept()).toEqual([])
})
it('its length says nothing when it was packed on the way, or is not told', async () => {
  server.mockImplementation(async () => picture('x'.repeat(700), { 'Content-Encoding': 'gzip' })); expect((await text(await get('/api/videos/a/thumb')))!.length).toBe(700)
  server.mockImplementation(async () => { const r = picture(); r.headers.delete('Content-Length'); return r }); expect(await text(await get('/api/videos/b/thumb'))).toBe(PIC)
})
it('asking again goes to the server, and is kept for the usual address', async () => {
  await get('/api/thumb?url=x&w=360'); server.mockImplementation(async () => picture('y'.repeat(500)))
  expect(await text(await get('/api/thumb?url=x&w=360&again=1'))).toBe('y'.repeat(500)); expect(kept()).toEqual(['/api/thumb?url=x&w=360']); expect(await text(await get('/api/thumb?url=x&w=360'))).toBe('y'.repeat(500))
})
it('only what the server lets a browser keep', async () => {
  for (const how of ['no-store', 'private, no-store, max-age=60', 'max-age=0', 'no-cache', '']) { server.mockImplementation(async () => picture(PIC, { 'Cache-Control': how })); expect(await text(await get('/api/videos/a/thumb')), how).toBe(PIC); expect(kept(), how).toEqual([]) }
})
it('nothing but pictures of UnTube itself', async () => {
  expect(await get('/api/feed', '')).toBeUndefined(); expect(await get('/media/a.mp4', 'video')).toBeUndefined(); expect(await get('/together/abc/picture')).toBeUndefined(); expect(await get('https://i.example.com/x.jpg')).toBeUndefined(); expect(server).not.toHaveBeenCalled()
})
it('at most so many, and the oldest go', async () => {
  for (let i = 0; i < 1600; i++) await get(`/api/videos/${i}/thumb`)
  expect(kept().length).toBeGreaterThan(1400); expect(kept().length).toBeLessThanOrEqual(1550); expect(kept()).toContain('/api/videos/1599/thumb'); expect(kept()).not.toContain('/api/videos/0/thumb')
})
it('a browser that keeps nothing still shows them', async () => { const open = caches.open; caches.open = async () => { throw new Error('not allowed') }; try { expect(await text(await get('/api/videos/a/thumb'))).toBe(PIC) } finally { caches.open = open } })
it('a new version of the app leaves them alone, and removes what is older', async () => {
  await get('/api/videos/a/thumb'); stores.set('untube-shell-3', new Map()); stores.set('untube-2', new Map()); stores.set('other', new Map())
  on.activate!({ waitUntil: (p: Promise<unknown>) => { later.push(p) } }); while (later.length) await later.shift()
  expect([...stores.keys()].sort()).toEqual(['other', 'untube-2', KEPT])
})
it('files of the app as before', async () => { server.mockImplementation(async () => new Response('js')); await get('/assets/a.js', 'script'); await get('/assets/a.js', 'script'); expect(server).toHaveBeenCalledTimes(1); await get('/assets/boat.svg'); expect(kept()).toEqual([]) })
