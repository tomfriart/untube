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
  it('an abort stays an abort', async () => {
    const { api } = await load()
    fetched.mockImplementation(() => Promise.reject(new DOMException('stop', 'AbortError')))
    await expect(api('/a')).rejects.toMatchObject({ name: 'AbortError' })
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
