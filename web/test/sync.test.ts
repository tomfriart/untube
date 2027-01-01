import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const TOPICS = { videos: 'v1', channels: 'c1', progress: 'p1', playlists: 'l1', later: 'w1', seen: 's1', settings: 'e1' }
const server = {
  down: false, delay: 0, fail: new Set<string>(),
  coming: undefined as object[] | undefined, topics: { ...TOPICS }, downloads: [] as object[], counts: { new: { a: 2 } as Record<string, number>, later: 1, rejected: 3, sent: 4 },
  channels: [] as object[], playlists: [] as object[], settings: {} as Record<string, unknown>,
  calls: [] as string[], me: {} as object, door: '',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
  const path = url.split('?')[0]!, method = init?.method ?? 'GET'
  server.calls.push(method === 'GET' ? path : `${method} ${path}`)
  const reply = () => {
    if (server.down) throw new TypeError('Failed to fetch')
    if (server.fail.has(`${method} ${path}`)) return json({ error: 'Disk full' }, 500)
    if (server.door) return json({ error: 'Sign in first.', door: server.door }, 401)
    if (path === '/api/me') return json(server.me)
    if (path === '/api/changes') return json({ topics: server.topics, downloads: server.downloads, counts: server.counts, ...(server.coming && { coming: server.coming }) })
    if (path === '/api/channels') return json(server.channels)
    if (path === '/api/playlists') return json(server.playlists)
    if (method === 'PUT') Object.assign(server.settings, JSON.parse(String(init!.body)))
    return json(server.settings)
  }
  // The answer describes the moment the request arrives, as on a real server.
  let made: Response | Error
  try { made = reply() } catch (e) { made = e as Error }
  const give = () => made instanceof Error ? Promise.reject(made) : Promise.resolve(made)
  return server.delay ? new Promise((ok, no) => setTimeout(() => give().then(ok, no), server.delay)) : give()
}

let hidden = false
const setHidden = (h: boolean) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')) }
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const polls = () => server.calls.filter(c => c === '/api/changes').length
const reset = () => { server.calls = [] }

let stop = () => {}
const start = async () => {
  vi.resetModules()
  const [lib, sync, toasts] = [await import('../src/data/library'), await import('../src/data/sync'), await import('../src/ui/Toast')]
  stop = sync.startSync()
  await wait(0)
  return { ...lib, ...sync, messages: toasts.messages }
}

beforeEach(() => {
  vi.useFakeTimers(); hidden = false
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => hidden ? 'hidden' : 'visible')
  Object.assign(server, {
    down: false, delay: 0, fail: new Set(), coming: undefined, topics: { ...TOPICS }, downloads: [], counts: { new: { a: 2 }, later: 1, rejected: 3, sent: 4 },
    channels: [
      { id: 'uncategorized', name: 'Uncategorized', latest_upload: '20261222' }, { id: 'a', name: 'A', latest_upload: '20261201' },
      { id: 'b', name: 'B', latest_upload: '20261215' }, { id: 'z', name: 'zeta', latest_upload: '' }, { id: 'y', name: 'Ypsilon', latest_upload: '' },
    ],
    playlists: [{ id: 'p', name: 'Trains', video_count: 2 }], settings: { quality: '720', loop_video: false, theme: 'dark', accent: 'blue' }, calls: [], me: {}, door: '',
  })
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
})
afterEach(() => stop())

describe('who has this open', () => {
  const NOOR = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [] }
  const on = (me: object = NOOR) => { server.me = me; Object.assign(server.topics, { me: JSON.stringify(me) }) }
  const load = async () => ({ ...await start(), who: await import('../src/data/me') })

  it('alone nothing is asked', async () => { const { who } = await load(); expect(server.calls).not.toContain('/api/me'); expect([who.me.value, localStorage.getItem('untube_me')]).toEqual([null, null]) })
  it('is asked once, and again when it changed', async () => {
    on(); const { who } = await load(); expect(who.me.value).toEqual(NOOR); await wait(15_000); expect(server.calls.filter(c => c === '/api/me')).toHaveLength(1)
    on({ ...NOOR, name: 'Noortje' }); await wait(15_000); expect(who.me.value!.name).toBe('Noortje')
    localStorage.setItem('x', '1'); server.topics = { ...TOPICS }; await wait(15_000); expect([who.me.value, localStorage.getItem('untube_me')]).toEqual([null, null]) // turned off
    on(); await wait(15_000); expect(JSON.parse(localStorage.getItem('untube_me')!).name).toBe('Noor') // and on again
  })
  it('at the door nothing is asked', async () => {
    on(); await load(); server.door = 'who'; await wait(15_000); reset(); await wait(120_000); setHidden(true); setHidden(false); window.dispatchEvent(new Event('online')); await wait(1000); expect(server.calls).toEqual([])
  })
  it('a key that this browser still knows opens nothing', async () => { localStorage.setItem('untube_api_key', 'old'); on(); await load(); expect(localStorage.getItem('untube_api_key')).toBeNull(); await wait(15_000); expect(new Headers(vi.mocked(fetch).mock.lastCall![1]!.headers).get('X-API-Key')).toBeNull() })
})

describe('loading', () => {
  it('fills the store', async () => {
    const m = await start()
    expect(m.sortedChannels.value.map(c => c.id)).toEqual(['b', 'a', 'y', 'z', 'uncategorized'])
    expect(m.playlists.value.map(p => p.name)).toEqual(['Trains'])
    expect(m.settings.value.quality).toBe('720')
    expect([m.newCounts.value, m.laterCount.value, m.rejectedCount.value, m.sentCount.value, m.loaded.value]).toEqual([{ a: 2 }, 1, 3, 4, true])
  })
  it('asks every 15 seconds and loads nothing else when nothing changed', async () => {
    await start(); reset()
    await wait(14_900); expect(server.calls).toEqual([])
    await wait(200); expect(server.calls).toEqual(['/api/changes'])
    await wait(45_000); expect(server.calls).toEqual(Array(4).fill('/api/changes'))
  })
  it('and while something comes for a child, but not while that only waits', async () => {
    const m = await start(); server.coming = [{ child: 4, id: 'd', status: 'queued' }]; await wait(15_000); expect(m.coming.value).toHaveLength(1); reset(); await wait(5000); expect(polls()).toBe(5)
    server.coming = [{ child: 4, id: 'd', status: 'waiting' }]; await wait(1000); reset(); await wait(14_000); expect(polls()).toBe(0); server.coming = undefined; await wait(2000); expect(m.coming.value).toEqual([])
  })
  it('asks every second while something downloads', async () => {
    const m = await start()
    server.downloads = [{ id: 'd', status: 'downloading', progress: 10 }]; await wait(15_000)
    expect(m.downloads.value).toHaveLength(1); reset()
    await wait(10_000); expect(polls()).toBe(10)
    server.downloads = []; await wait(1000); reset()
    await wait(14_000); expect(polls()).toBe(0)
  })
  it.each([
    ['channels', ['/api/channels']], ['videos', ['/api/channels']], ['playlists', ['/api/playlists']], ['settings', ['/api/settings']],
    ['progress', []], ['seen', []], ['later', []],
  ] as const)('a change in %s loads only what needs it', async (topic, expected) => {
    const m = await start(); reset()
    server.topics = { ...server.topics, [topic]: 'changed' }; await wait(15_000)
    expect(server.calls).toEqual(['/api/changes', ...expected])
    expect(m.topics.value[topic]).toBe('changed')
  })
  it('loads the settings again once a key is known, because some were hidden', async () => {
    const m = await start(); server.settings.webhook_url = 'https://example.com/hook'
    ;(await import('../src/lib/api')).enterKey('k'); await wait(15_000)
    expect(m.settings.value.webhook_url).toBe('https://example.com/hook')
  })
  it('tries a list again when loading it failed', async () => {
    const m = await start()
    server.fail.add('GET /api/playlists'); server.playlists = []; server.topics.playlists = 'l2'; await wait(15_000)
    expect(m.playlists.value).toHaveLength(1)
    server.fail.clear(); await wait(15_000)
    expect(m.playlists.value).toEqual([])
  })
})

describe('a hidden tab', () => {
  it('asks nothing, and asks at once when it is shown again', async () => {
    await start(); setHidden(true); reset()
    await wait(120_000); expect(server.calls).toEqual([])
    setHidden(false); await wait(0); expect(polls()).toBe(1)
    await wait(15_000); expect(polls()).toBe(2)
  })
  it('starts quietly when opened in the background', async () => {
    hidden = true; await start(); await wait(60_000); expect(server.calls).toEqual([])
    setHidden(false); await wait(0); expect(server.calls).toContain('/api/channels')
  })
  it('stops asking after stop', async () => {
    await start(); stop(); reset(); setHidden(true); setHidden(false); await wait(60_000)
    expect(server.calls).toEqual([])
  })
})

describe('no connection', () => {
  it('says so after three failures, slows down, keeps the data and recovers', async () => {
    const m = await start(); server.down = true
    await wait(15_000); await wait(2000); expect(m.online.value).toBe(true)
    await wait(4000); expect(m.online.value).toBe(false)
    expect(m.channels.value).toHaveLength(5)
    await wait(300_000); reset(); await wait(90_000); expect(polls()).toBe(3)
    server.down = false; await wait(30_000)
    expect(m.online.value).toBe(true); reset(); await wait(15_000); expect(polls()).toBe(1)
  })
  it('tries again soon when the network is not there yet as the device says that it is back online', async () => {
    const m = await start(); server.down = true; await wait(200_000); expect(m.online.value).toBe(false)
    dispatchEvent(new Event('online')); await wait(500); expect(m.online.value).toBe(false)
    server.down = false; await wait(2000); expect(m.online.value).toBe(true)
  })
  it('says that the connection is gone also when the device keeps saying that it is online', async () => {
    const m = await start(); server.down = true
    for (let i = 0; i < 4; i++) { dispatchEvent(new Event('online')); await wait(500) }
    expect(m.online.value).toBe(false)
  })
  it('tries at once when the device is back online or the person asks', async () => {
    const m = await start(); server.down = true; await wait(60_000); expect(m.online.value).toBe(false)
    server.down = false; dispatchEvent(new Event('online')); await wait(0); expect(m.online.value).toBe(true)
    server.down = true; await wait(120_000); expect(m.online.value).toBe(false)
    server.down = false; m.refreshNow(); await wait(0); expect(m.online.value).toBe(true)
  })
  it('a server that never answers counts as no connection', async () => {
    const m = await start()
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener('abort', () => no(init.signal!.reason))))
    await wait(200_000); expect(m.online.value).toBe(false)
  })
})

it('an older answer never replaces a newer one', async () => {
  const m = await start()
  server.delay = 5000; server.counts = { ...server.counts, later: 7 }; m.refreshNow(); await wait(10)
  server.delay = 100; server.counts = { ...server.counts, later: 8 }; m.refreshNow()
  await wait(200); expect(m.laterCount.value).toBe(8)
  await wait(6000); expect(m.laterCount.value).toBe(8)
})

describe('saveSettings', () => {
  it('keeps what this browser remembered when something changes before the first answer', async () => {
    localStorage.setItem('untube_view', JSON.stringify({ view_mode: 'list', player_mode: 'custom' })); vi.resetModules()
    const m = await import('../src/data/library'); void m.saveSettings({ thumbnail_size: 'large' })
    expect(m.settings.value).toEqual({ view_mode: 'list', player_mode: 'custom', thumbnail_size: 'large' })
  })
  it('shows the change at once and restores it when saving fails', async () => {
    const m = await start(); server.delay = 50; server.fail.add('PUT /api/settings')
    const saved = m.saveSettings({ quality: '1080' })
    expect(m.settings.value.quality).toBe('1080')
    await wait(60); expect(await saved).toBe(false)
    expect(m.settings.value.quality).toBe('720')
    expect(m.messages.value.map(x => [x.kind, x.text])).toEqual([['error', 'Not saved: Disk full']])
  })
  it('two quick saves both survive, and are sent one after the other', async () => {
    const m = await start(); server.delay = 50; reset()
    const both = [m.saveSettings({ quality: '1080' }), m.saveSettings({ loop_video: true })]
    await wait(10); expect(server.calls).toEqual(['PUT /api/settings'])
    await wait(45); expect(m.settings.value.loop_video).toBe(true)
    await wait(60); expect(await Promise.all(both)).toEqual([true, true])
    expect(m.settings.value).toMatchObject({ quality: '1080', loop_video: true })
    expect(server.settings).toMatchObject({ quality: '1080', loop_video: true })
  })
  it('a failed save does not undo a later one of the same setting', async () => {
    const m = await start(); server.delay = 50; server.fail.add('PUT /api/settings')
    const a = m.saveSettings({ quality: '1080' }), b = m.saveSettings({ quality: '480' })
    await wait(55); server.fail.clear(); expect(await a).toBe(false); expect(m.settings.value.quality).toBe('480')
    // The second request had already left and failed too.
    await wait(60); await b; expect(m.settings.value.quality).toBe(await b ? '480' : '720')
  })
  it('settings loaded during a save do not undo it', async () => {
    const m = await start(); server.delay = 100
    server.topics.settings = 'e2'; m.refreshNow(); await wait(150)
    const saved = m.saveSettings({ quality: '1080' }); await wait(60)
    expect(m.settings.value.quality).toBe('1080')
    await wait(100); await saved; expect(m.settings.value.quality).toBe('1080')
    await wait(15_200); expect(m.settings.value.quality).toBe('1080')
  })
  it('the server has the last word on what was saved', async () => {
    const m = await start()
    vi.stubGlobal('fetch', async () => json({ ...server.settings, quality: '720' }))
    await m.saveSettings({ quality: '99999' }); expect(m.settings.value.quality).toBe('720')
  })
  it('colours follow the server', async () => {
    await start(); server.settings.theme = 'light'; server.topics.settings = 'e3'; await wait(15_000)
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
