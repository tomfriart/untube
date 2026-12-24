import { beforeEach, describe, expect, it, vi } from 'vitest'

type Reply = { status?: number; body?: unknown } | 'down'
const answer = (r: Reply) => r === 'down' ? Promise.reject(new TypeError('Failed to fetch'))
  : Promise.resolve(new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {}), { status: r.status ?? 200 }))
const keyOf = (init?: RequestInit) => new Headers(init?.headers).get('X-API-Key')

let fetched: ReturnType<typeof vi.fn>
const load = async () => { vi.resetModules(); return import('../src/lib/api') }
beforeEach(() => { fetched = vi.fn(); vi.stubGlobal('fetch', fetched) })

describe('api', () => {
  it('reads and sends JSON', async () => {
    const { api } = await load()
    fetched.mockImplementation(() => answer({ body: { ok: true } }))
    expect(await api('/api/x')).toEqual({ ok: true })
    await api('/api/x', { method: 'PUT', json: { a: 1 } })
    const [url, init] = fetched.mock.calls[1]!
    expect([url, init.method, init.body, new Headers(init.headers).get('Content-Type')]).toEqual(['/api/x', 'PUT', '{"a":1}', 'application/json'])
  })
  it('sends files as a form, without naming the kind itself', async () => {
    const { api } = await load(), form = new FormData()
    fetched.mockImplementation(() => answer({ body: {} }))
    await api('/api/x', { method: 'POST', form })
    const [, init] = fetched.mock.calls[0]!
    expect([init.body, new Headers(init.headers).get('Content-Type')]).toEqual([form, null])
  })
  it('gives the server\'s own words for an error, or plain ones', async () => {
    const { api } = await load()
    fetched.mockImplementationOnce(() => answer({ status: 400, body: { error: 'URL required' } }))
      .mockImplementationOnce(() => answer({ status: 502, body: '<html>Bad Gateway</html>' }))
      .mockImplementationOnce(() => answer('down'))
      .mockImplementationOnce(() => answer({ body: '<html>a login page</html>' }))
    await expect(api('/a')).rejects.toMatchObject({ status: 400, message: 'URL required' })
    await expect(api('/b')).rejects.toMatchObject({ status: 502, message: 'The server gave an error (502).' })
    await expect(api('/c')).rejects.toMatchObject({ status: 0, message: 'No connection to UnTube.' })
    await expect(api('/d')).rejects.toMatchObject({ status: 0, message: 'UnTube gave an answer that could not be read.' })
  })
  it('says when everything it was saving is done, and does not wait for ever', async () => {
    const { background, saved } = await load(); let done = false, arrive!: (r: unknown) => void; await saved()
    fetched.mockImplementation(() => new Promise(r => { arrive = r })); void background('/a', { method: 'PUT' }); void saved().then(() => { done = true }); await new Promise(r => setTimeout(r, 20)); expect(done).toBe(false)
    arrive(await answer({})); await vi.waitFor(() => expect(done).toBe(true))
    vi.useFakeTimers(); done = false; void background('/b', { method: 'PUT' }); void saved().then(() => { done = true }); await vi.advanceTimersByTimeAsync(2900); expect(done).toBe(false); await vi.advanceTimersByTimeAsync(200); expect(done).toBe(true); vi.useRealTimers()
  })
  it('can be stopped, and can outlive the page, only when asked for', async () => {
    const { api } = await load(), stop = new AbortController().signal; fetched.mockImplementation(() => answer({})); await api('/a', { signal: stop }); await api('/a', { keepalive: true }); await api('/a')
    expect(fetched.mock.calls.map(([, i]) => [i.signal, i.keepalive])).toEqual([[stop, undefined], [undefined, true], [undefined, undefined]])
  })
  it('an abort stays an abort', async () => {
    const { api } = await load()
    fetched.mockImplementation(() => Promise.reject(new DOMException('stop', 'AbortError')))
    await expect(api('/a')).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('people', () => {
  const signedIn = async (id = 2) => { localStorage.setItem('untube_me', JSON.stringify({ id, name: 'Noor' })); const m = await load(); return { ...m, who: await import('../src/data/me'), page: (await import('../src/data/update')).page } }
  const sent = (n = 0) => new Headers(fetched.mock.calls[n]![1].headers)
  const pending = async (p: Promise<unknown>) => { let done = false; p.finally(() => { done = true }).catch(() => {}); await new Promise(r => setTimeout(r, 20)); return !done }

  it('nobody signs in: nothing is said about anybody', async () => { const { api } = await load(); fetched.mockImplementation(() => answer({})); await api('/a'); expect([sent().get('X-Person'), sent().get('X-Idle')]).toEqual([null, null]) })
  it('says for whom the page is, and how long nothing was touched', async () => { const { api } = await signedIn(); fetched.mockImplementation(() => answer({})); await api('/a'); expect([sent().get('X-Person'), sent().get('X-Idle')]).toEqual(['2', '0']) })
  it.each(['who', 'sign-in'] as const)('the server leads to the door: %s', async at => {
    const { api, who, needsKey } = await signedIn(); fetched.mockImplementation(() => answer({ status: 401, body: { error: 'Sign in first.', door: at } }))
    expect(await pending(api('/a'))).toBe(true); expect([who.door.value, needsKey.value]).toEqual([at, null])
  })
  it('an answer to the door itself is for the door; everything else waits until somebody is in', async () => {
    const m = await signedIn(), refused = (door: string) => fetched.mockImplementation(() => answer({ status: 401, body: { error: 'Sign in first.', door } }))
    refused('who'); expect(await pending(m.api('/api/door/leave', { method: 'POST' }))).toBe(true); expect(m.who.door.value).toBe('who')
    refused('sign-in'); expect(await pending(m.api('/api/feed'))).toBe(true); expect(m.who.door.value).toBe('who'); await expect(m.api('/api/door/open', { method: 'POST' })).rejects.toMatchObject({ status: 401, more: { door: 'sign-in' } })
  })
  it('somebody else has it open now: the page starts over', async () => {
    const { api, who, page } = await signedIn(); page.reload = vi.fn(); fetched.mockImplementation(() => answer({ status: 401, body: { error: 'x', door: 'changed' } }))
    expect(await pending(api('/a'))).toBe(true); expect(page.reload).toHaveBeenCalledTimes(1); expect([who.door.value, localStorage.getItem('untube_me')]).toEqual(['', null])
  })
  it('a missing connection is no reason to go to the door', async () => { const { api, who } = await signedIn(); fetched.mockImplementation(() => answer('down')); await expect(api('/a')).rejects.toMatchObject({ status: 0 }); expect(who.door.value).toBe('') })
  it('tells more about a refusal', async () => { const { api } = await signedIn(); fetched.mockImplementation(() => answer({ status: 403, body: { error: 'Wrong PIN.', left: 4 } })); await expect(api('/a')).rejects.toMatchObject({ status: 403, message: 'Wrong PIN.', more: { left: 4 } }) })

  const ask = { status: 403, body: { error: 'This asks for your password.', ask: 'password' } }
  it('asks for the password, and sends what waited once more', async () => {
    const m = await signedIn(); let open = false; fetched.mockImplementation(() => answer(open ? { body: { ok: 1 } } : ask))
    const both = Promise.all([m.api('/a', { method: 'PUT', json: { x: 1 } }), m.api('/b')]); await vi.waitFor(() => expect([m.needsProof.value, fetched.mock.calls.length]).toEqual([true, 2]))
    open = true; m.proved(true); expect(await both).toEqual([{ ok: 1 }, { ok: 1 }]); expect([m.needsProof.value, fetched.mock.calls.length, fetched.mock.calls[2]![1].body]).toEqual([false, 4, '{"x":1}'])
  })
  it('once more, and only once', async () => {
    const m = await signedIn(); fetched.mockImplementation(() => answer(ask)); const a = m.api('/a'); await vi.waitFor(() => expect(m.needsProof.value).toBe(true))
    m.proved(true); await expect(a).rejects.toMatchObject({ status: 403 }); expect([fetched.mock.calls.length, m.needsProof.value]).toEqual([2, false])
  })
  it('whoever cancels is not asked again by the page itself, only for what they do or on another page', async () => {
    const m = await signedIn(); location.hash = '#settings/system'; fetched.mockImplementation(() => answer(ask)); const a = m.api('/a'); await vi.waitFor(() => expect(m.needsProof.value).toBe(true))
    m.proved(false); await expect(a).rejects.toMatchObject({ status: 403, message: 'This asks for your password.' })
    await expect(m.api('/a')).rejects.toMatchObject({ status: 403 }); expect(m.needsProof.value).toBe(false)
    const b = m.api('/a', { method: 'POST' }); await vi.waitFor(() => expect(m.needsProof.value).toBe(true)); m.proved(false); await expect(b).rejects.toBeTruthy()
    location.hash = '#feed'; const c = m.api('/a'); await vi.waitFor(() => expect(m.needsProof.value).toBe(true)); m.proved(false); await expect(c).rejects.toBeTruthy()
  })
  it('does not ask for something in the background, or when the server asks something else', async () => {
    const m = await signedIn(); fetched.mockImplementationOnce(() => answer(ask)).mockImplementationOnce(() => answer({ status: 409, body: { error: 'x', ask: 'nobody-signs-in' } }))
    await expect(m.api('/a', { quiet: true })).rejects.toMatchObject({ status: 403 }); await expect(m.api('/b')).rejects.toMatchObject({ status: 409, more: { ask: 'nobody-signs-in' } }); expect(m.needsProof.value).toBe(false)
  })
})

describe('the API key', () => {
  const guarded = (right: string) => fetched.mockImplementation((_u, init) => answer(keyOf(init) === right ? { body: 'fine'.length } : { status: 401, body: { error: 'Unauthorized' } }))

  it('uses the key saved by version 1', async () => {
    localStorage.setItem('untube_api_key', 'old'); const { api } = await load(); guarded('old')
    expect(await api('/a')).toBe(4); expect(fetched).toHaveBeenCalledTimes(1)
  })
  it('asks, then repeats every waiting request once', async () => {
    const m = await load(); guarded('right')
    const both = Promise.all([m.api('/a'), m.api('/b')])
    await vi.waitFor(() => expect(m.needsKey.value).toBe('missing'))
    m.enterKey('right')
    expect(await both).toEqual([4, 4])
    expect(fetched).toHaveBeenCalledTimes(4)
    expect(m.needsKey.value).toBe(null)
    expect(localStorage.getItem('untube_api_key')).toBe('right')
  })
  it('a wrong key asks again', async () => {
    const m = await load(); guarded('right')
    const a = m.api('/a')
    await vi.waitFor(() => expect(m.needsKey.value).toBe('missing'))
    m.enterKey('wrong')
    await vi.waitFor(() => expect(m.needsKey.value).toBe('wrong'))
    m.enterKey('right'); expect(await a).toBe(4)
  })
  it('giving up fails the requests, and a later one asks again', async () => {
    const m = await load(); guarded('right')
    const a = m.api('/a')
    await vi.waitFor(() => expect(m.needsKey.value).toBe('missing'))
    m.cancelKey()
    await expect(a).rejects.toMatchObject({ status: 401, message: 'This needs the API key.' })
    expect(m.needsKey.value).toBe(null)
    const b = m.api('/b'); await vi.waitFor(() => expect(m.needsKey.value).toBe('missing'))
    m.enterKey('right'); expect(await b).toBe(4)
  })
  it('a request sent before the key changed does not ask again', async () => {
    const m = await load()
    let late!: (r: Response) => void
    fetched.mockImplementationOnce(() => new Promise(r => { late = r }))
    const a = m.api('/a'); guarded('right'); m.enterKey('right')
    late(new Response('{}', { status: 401 }))
    expect(await a).toBe(4); expect(m.needsKey.value).toBe(null)
  })
  it('works for this visit when storage is blocked, and ignores characters a header cannot hold', async () => {
    const m = await load(); guarded('right')
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    const a = m.api('/a'); await vi.waitFor(() => expect(m.needsKey.value).toBe('missing'))
    m.enterKey('ключ'); await vi.waitFor(() => expect(m.needsKey.value).toBe('wrong'))
    m.enterKey(' right\n'); expect(await a).toBe(4)
    set.mockRestore()
  })
})
