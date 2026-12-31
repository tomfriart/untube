import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const NOOR = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, others: [] }, SAM = { ...NOOR, id: 3, name: 'Sam' }
const OWN = ['untube_view', 'feed_ghosts', 'untube_glass_colours', 'untube_api_key']
const from = (address: string) => vi.spyOn(document, 'referrer', 'get').mockReturnValue(address)
async function open(stored?: object) {
  if (stored) localStorage.setItem('untube_me', JSON.stringify(stored))
  vi.resetModules(); const who = await import('../src/data/me'), { page } = await import('../src/data/update'), storage = await import('../src/lib/storage')
  page.reload = vi.fn(); return { ...who, page, storage }
}
beforeEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); history.replaceState(null, '', '#feed') })

describe('who has this open', () => {
  it('alone: nobody, and nothing is kept', async () => { const w = await open(); expect([w.me.value, w.door.value, localStorage.length, sessionStorage.length]).toEqual([null, '', 0, 0]) })
  it('is as this browser last knew it', async () => { const w = await open(NOOR); expect([w.me.value!.name, w.door.value]).toEqual(['Noor', '']) })
  it('something else that was stored counts for nothing', async () => { for (const bad of ['x', '{}', '{"id":"2","name":"x"}', 'null', '[]']) { localStorage.setItem('untube_me', bad); expect((await open()).me.value).toBeNull() } })
})

describe('a shared device', () => {
  const shared = { ...NOOR, shared: true }
  it('starts at the door when it is opened anew', async () => { const w = await open(shared); expect([w.door.value, w.anew()]).toEqual(['who', true]) })
  it('not when the page is loaded again', async () => { const w = await open(shared); w.change({ id: 2 }); expect((await open()).door.value).toBe('') })
  it('not for a link from UnTube itself, but for one from elsewhere', async () => { from(`${location.origin}/`); expect((await open(shared)).door.value).toBe(''); sessionStorage.clear(); from('https://elsewhere.example/'); expect((await open(shared)).door.value).toBe('who') })
  it('found out only later: the door as well', async () => { const w = await open(); w.known(shared as never); expect([w.door.value, w.anew()]).toEqual(['who', true]) })
  it('that becomes one while somebody watches does not disturb them', async () => { const w = await open(NOOR); w.known(shared as never); expect(w.door.value).toBe(''); expect((await open()).door.value).toBe('') })
  it('goes to the door when it is shown after half an hour', async () => {
    vi.useFakeTimers(); const w = await open(NOOR); w.known(shared as never); const stop = w.startMe(), seen = () => document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(29 * 60_000); seen(); expect(w.door.value).toBe(''); vi.advanceTimersByTime(2 * 60_000); seen(); expect([w.door.value, w.anew()]).toEqual(['who', false]); stop()
  })
  it.each([[120, 119, 2], [5, 4, 2]])('or after %i minutes, as an admin chose', async (idle, not, then) => {
    vi.useFakeTimers(); const w = await open(NOOR); w.known({ ...shared, idle } as never); const stop = w.startMe(), seen = () => document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(not * 60_000); seen(); expect(w.door.value).toBe(''); vi.advanceTimersByTime(then * 60_000); seen(); expect(w.door.value).toBe('who'); stop()
  })
  it('or never', async () => { vi.useFakeTimers(); const w = await open(NOOR); w.known({ ...shared, idle: 0 } as never); const stop = w.startMe(); vi.advanceTimersByTime(11 * 3600_000); document.dispatchEvent(new Event('visibilitychange')); expect(w.door.value).toBe(''); stop() })
  it('the door stays when the page is loaded again there', async () => { const w = await open(NOOR); w.knock('who'); expect((await open()).door.value).toBe('who') })
})

describe('a device that always opens for one child', () => {
  const always = { ...NOOR, always: 4 }, FINN = { ...NOOR, id: 4, name: 'Finn', role: 'child', always: 4 }
  it('for a grown-up it is just open, on a device of several people too', async () => { const w = await open({ ...NOOR, shared: true, always: NOOR.id }); expect([w.door.value, w.anew()]).toEqual(['', false]) })
  it('starts at the door, which opens by itself', async () => { const w = await open(always); expect([w.door.value, w.anew()]).toEqual(['who', true]) })
  it('not while that child is in, shared or not', async () => { expect((await open(FINN)).door.value).toBe(''); sessionStorage.clear(); expect((await open({ ...FINN, shared: true })).door.value).toBe('') })
  it('another child: the door', async () => { expect((await open({ ...FINN, id: 5 })).door.value).toBe('who') })
  it('left with a PIN: the door, and the child again when UnTube is opened anew', async () => {
    const w = await open(); w.known(FINN as never); w.knock('who'); expect([(await open()).door.value, (await open()).anew()]).toEqual(['who', false])
    sessionStorage.clear(); const again = await open(); expect([again.door.value, again.anew()]).toEqual(['who', true])
  })
  it('found out only later: the door as well', async () => { const w = await open(); w.known(always as never); expect([w.door.value, w.anew()]).toEqual(['who', true]) })
  it('after half an hour the child is in again', async () => { vi.useFakeTimers(); const w = await open(); w.known({ ...NOOR, always: null } as never); w.known(always as never); const stop = w.startMe(); vi.advanceTimersByTime(31 * 60_000); document.dispatchEvent(new Event('visibilitychange')); expect([w.door.value, w.anew()]).toEqual(['who', true]); stop() })
})

describe('use', () => {
  it('is touching, typing, scrolling, and a playing video', async () => {
    vi.useFakeTimers(); const w = await open(NOOR), stop = w.startMe()
    for (const e of ['pointerdown', 'keydown', 'scroll', 'wheel']) { vi.advanceTimersByTime(100_000); expect(w.idle()).toBe(100); document.body.dispatchEvent(new Event(e)); expect(w.idle()).toBe(0) }
    const film = document.body.appendChild(document.createElement('video')); for (let s = 0; s < 3 * 3600; s += 10) { vi.advanceTimersByTime(10_000); film.dispatchEvent(new Event('timeupdate')) }
    expect(w.idle()).toBe(0); vi.advanceTimersByTime(1_800_000); expect(w.idle()).toBe(1800); film.remove(); stop(); document.body.dispatchEvent(new Event('keydown')); expect(w.idle()).toBe(1800)
  })
  it('alone nothing is counted', async () => { vi.useFakeTimers(); const w = await open(), listen = vi.spyOn(document, 'addEventListener'), stop = w.startMe(); expect(listen.mock.calls.map(c => c[0])).toEqual(['visibilitychange']); w.known(NOOR as never); expect(listen.mock.calls.length).toBeGreaterThan(4); stop() })
})

describe('change', () => {
  const kept = () => { for (const k of [...OWN, 'untube_theme', 'sb_collapsed']) localStorage.setItem(k, '1') }
  it('takes everything of the last person away, and keeps what belongs to the device', async () => {
    kept(); history.replaceState(null, '', '#watch/x'); const w = await open(NOOR); w.change(SAM)
    expect([Object.keys(localStorage).sort(), location.hash]).toEqual([['sb_collapsed', 'untube_me', 'untube_theme'], '#feed']); expect(JSON.parse(localStorage.getItem('untube_me')!).name).toBe('Sam'); expect(w.page.reload).toHaveBeenCalledTimes(1)
    w.storage.write('untube_view', { a: 1 }); expect(localStorage.getItem('untube_view')).toBeNull() // the old page stores nothing on its way out
  })
  it('the same person goes on where they were', async () => { kept(); history.replaceState(null, '', '#watch/x'); const w = await open(NOOR); w.knock('who'); w.change({ id: 2 }); expect([localStorage.getItem('untube_view'), localStorage.getItem('untube_door'), location.hash, (await open()).me.value!.name]).toEqual(['1', null, '#watch/x', 'Noor']) })
  it('whoever signs in here first keeps the address they came for', async () => { history.replaceState(null, '', '#watch/x'); const w = await open(); w.knock('sign-in'); w.change({ id: 3 }); expect([location.hash, localStorage.length, (await open()).door.value]).toEqual(['#watch/x', 0, '']) })
  it('without a name, because another tab changed person', async () => { kept(); const w = await open(NOOR); w.change(); expect(Object.keys(localStorage).sort()).toEqual(['sb_collapsed', 'untube_theme']) })
  it('twice at once: starts over once, for the first', async () => { const w = await open(NOOR); w.change(SAM); w.change(); expect(w.page.reload).toHaveBeenCalledTimes(1); expect(JSON.parse(localStorage.getItem('untube_me')!).name).toBe('Sam') })
  it('signed out: the pictures that the service worker kept go as well, and not when somebody else has a turn', async () => {
    const gone = vi.fn(async () => true); vi.stubGlobal('caches', { delete: gone })
    try { const w = await open(NOOR); w.knock('who'); w.change({ id: 3 }); expect(gone).not.toHaveBeenCalled(); (await open(NOOR)).knock('sign-in'); expect(gone).toHaveBeenCalledExactlyOnceWith('untube-pictures-1') } finally { vi.unstubAllGlobals() }
    expect(readFileSync('public/sw.js', 'utf8')).toContain("PICTURES = 'untube-pictures-1'")
  })
  it('signed out: nobody is remembered', async () => { const w = await open(NOOR); w.knock('sign-in'); expect(localStorage.getItem('untube_me')).toBeNull() })
  it('works when nothing can be stored', async () => { vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') }); vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') }); vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked') }); const w = await open(); w.known({ ...NOOR, shared: true } as never); expect(w.door.value).toBe(''); w.change(SAM); expect(w.page.reload).toHaveBeenCalled() })
})
