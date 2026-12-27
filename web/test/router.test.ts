import { beforeEach, describe, expect, it, vi } from 'vitest'
import { href, parse, type Route } from '../src/shell/router'

const ROUTES: [Route, string][] = [
  [{ page: 'dashboard' }, '#dashboard'], [{ page: 'feed' }, '#feed'], [{ page: 'feed', channel: 'UC-a_1' }, '#feed/UC-a_1'],
  [{ page: 'watch', id: 'dQw4w9WgXcQ' }, '#watch/dQw4w9WgXcQ'], [{ page: 'browse', channel: 'UC1' }, '#browse/UC1'], [{ page: 'playlist', id: 'p1' }, '#playlist/p1'], [{ page: 'youtube', id: '-w4w9WgXcQ_' }, '#youtube/-w4w9WgXcQ_'],
  [{ page: 'rejected' }, '#rejected'], [{ page: 'later' }, '#watch-later'], [{ page: 'library' }, '#library'],
  [{ page: 'settings', tab: 'downloads' }, '#settings/downloads'], [{ page: 'settings', tab: 'appearance' }, '#settings/appearance'],
  [{ page: 'settings', tab: 'channels', at: 'UC-a_1' }, '#settings/channels?at=UC-a_1'], [{ page: 'settings', tab: 'you' }, '#settings/you'],
  [{ page: 'child', id: '4' }, '#child/4'], [{ page: 'child', id: '4', videos: true }, '#child/4/videos'], [{ page: 'child', id: '4', videos: true, wish: 12 }, '#child/4/videos?wish=12'], [{ page: 'child', id: '4', own: 7 }, '#child/4/own/7'], [{ page: 'child', id: '4', games: true }, '#child/4/games'],
  [{ page: 'admin', tab: 'people' }, '#admin/people'], [{ page: 'admin', tab: 'people', at: '2' }, '#admin/people?at=2'],
]
describe('addresses', () => {
  it.each(ROUTES)('%o', (r, hash) => { expect(href(r)).toBe(hash); expect(parse(hash)).toEqual(r) })
  it('keep unusual ids intact', () => {
    for (const id of ['a/b', '100%', 'two words', 'ünï', '#x?y&z', '%41'])
      for (const r of [{ page: 'watch', id }, { page: 'playlist', id }, { page: 'feed', channel: id }] as Route[]) expect(parse(href(r))).toEqual(r)
  })
  it('fall back to the feed when they mean nothing', () => {
    for (const h of ['', '#', '#nonsense', '#watch', '#watch/', '#youtube/', '#playlist/', '#browse/', '#feed/', '#watch/%E0%A4%A', '#constructor', '#__proto__']) expect(parse(h), h).toEqual({ page: 'feed' })
  })
  it('lead to the first page for admins', () => { for (const h of ['#admin', '#admin/', '#admin/bogus', '#admin/people?at=']) expect(parse(h), h).toEqual({ page: 'admin', tab: 'people' }) })
  it('accept the settings addresses of version 1', () => {
    for (const h of ['#settings', '#settings/', '#settings/bogus', '#settings/downloads?at=', '#settings/downloads?x=1']) expect(parse(h), h).toEqual({ page: 'settings', tab: 'downloads' })
  })
})

describe('go', () => {
  beforeEach(() => { history.replaceState(null, '', '#feed') })
  it('adds a step for Back, or replaces the current one', async () => {
    const { go, route, startRouter } = await import('../src/shell/router'); const stop = startRouter()
    const steps = history.length
    go({ page: 'library' }); await vi.waitFor(() => expect(route.value.page).toBe('library'))
    expect(history.length).toBe(steps + 1)
    go({ page: 'settings', tab: 'system' }, { replace: true })
    expect([route.value, location.hash, history.length]).toEqual([{ page: 'settings', tab: 'system' }, '#settings/system', steps + 1])
    history.back(); await vi.waitFor(() => expect(route.value.page).toBe('feed'))
    stop()
  })
  it('follows links to its own pages itself, and leaves the rest to the browser', async () => {
    history.pushState(null, '', '#feed') // nothing to go forward to, so every step counts
    const { route, startRouter } = await import('../src/shell/router'), stop = startRouter(), steps = history.length
    document.body.innerHTML = '<a id="own" href="#feed/a%20b"><b>In</b></a><a id="same" href="#feed/a%20b">Here</a><a id="other" href="https://example.org/">Out</a><a id="tab" href="#dashboard" target="_blank">Tab</a>'
    const tap = (what: string, more = {}) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...more }); let left = true; const see = (x: Event) => { left = !x.defaultPrevented; x.preventDefault() }; addEventListener('click', see); document.querySelector(what)!.dispatchEvent(e); removeEventListener('click', see); return left ? 'browser' : 'app' }
    expect(tap('#own b')).toBe('app'); expect([route.value, location.hash, history.length]).toEqual([{ page: 'feed', channel: 'a b' }, '#feed/a%20b', steps + 1])
    expect(tap('#same')).toBe('app'); expect(history.length).toBe(steps + 1)
    expect([tap('#other'), tap('#tab'), tap('#own', { ctrlKey: true }), tap('#own', { metaKey: true }), tap('#own', { button: 1 })]).toEqual(Array(5).fill('browser'))
    history.back(); await vi.waitFor(() => expect(route.value).toEqual({ page: 'feed' })); stop(); expect(tap('#own')).toBe('browser'); document.body.innerHTML = ''
  })
  it('changes page without touching the address in the way a link does', async () => {
    const { go, startRouter } = await import('../src/shell/router'), stop = startRouter(), seen = vi.fn(); addEventListener('hashchange', seen); go({ page: 'dashboard' }); await new Promise(r => setTimeout(r, 30)); expect(location.hash).toBe('#dashboard'); expect(seen).not.toHaveBeenCalled(); removeEventListener('hashchange', seen); stop()
  })
  it('also follows an address typed by hand', async () => { const { route, startRouter } = await import('../src/shell/router'), stop = startRouter(); location.hash = '#library'; await vi.waitFor(() => expect(route.value.page).toBe('library')); stop() })
})
