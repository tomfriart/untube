/** In which quality a video begins: what one chose in the player goes along to the next, and before that the settings say it for Wi-Fi and for mobile data. */
import { readFileSync } from 'node:fs'
import { act, cleanup, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film } from './film'
import { video } from './library'
import { settle, watch } from './watching'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
const open = async (name: string | RegExp = /^Quality/) => { await userEvent.click(button(name)); return within(screen.getByRole('menu')).getAllByRole('menuitemradio') }
const pick = async (item: string) => { await userEvent.click((await open()).find(i => i.textContent!.startsWith(item))!) }
const agent = (of: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(of)
/** What Android's browsers know of the line. */
const line = (type?: string) => { const it = Object.assign(new EventTarget(), { type }); Object.defineProperty(navigator, 'connection', { value: it, configurable: true }); return { to: (next: string) => { it.type = next; it.dispatchEvent(new Event('change')) } } }
const TALL = { height: 1080 }, src = (s: { media: { el: () => HTMLVideoElement } }) => s.media.el()?.getAttribute('src') ?? '', MADE = (id: string, q: number) => `/api/hls/${id}/${q}/index.m3u8`
const three = [video('x', TALL), video('y', TALL), video('z', TALL)]
const begin = (settings: object = {}) => watch({ videos: three.map(v => ({ ...v })), more: TALL, settings })
const next = async (s: Awaited<ReturnType<typeof begin>>, id: string) => { s.media.ready(); await act(async () => { location.hash = `#watch/${id}` }); await waitFor(() => expect(src(s)).toContain(`/${id}`)) }
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); HTMLMediaElement.prototype.canPlayType = () => 'maybe' })
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'connection') })

describe('what one chooses in the player', () => {
  it('goes along to the next videos, and no setting changes', async () => {
    const s = await begin(); s.media.ready(); await pick('480p'); await waitFor(() => expect(src(s)).toBe(MADE('x', 480))); await next(s, 'y'); expect(src(s)).toBe(MADE('y', 480)); await next(s, 'z'); expect(src(s)).toBe(MADE('z', 480))
    await pick('Original'); await next(s, 'x'); expect(src(s)).toMatch(/^\/media\//); await settle(); expect(s.sent('PUT', '/api/settings')).toEqual([])
  })
  it('stays when the page is loaded anew, and is gone once UnTube was closed', async () => {
    let s = await begin({ playback_quality: '720' }); expect(src(s)).toBe(MADE('x', 720)); s.media.ready(); await pick('360p'); cleanup()
    s = await begin({ playback_quality: '720' }); expect(src(s)).toBe(MADE('x', 360)); cleanup(); sessionStorage.clear()
    s = await begin({ playback_quality: '720' }); expect(src(s)).toBe(MADE('x', 720))
  })
  it('"Automatic" goes back to the settings, at the same moment', async () => {
    const s = await begin({ playback_quality: '720' }), on = (all: HTMLElement[]) => all.filter(i => i.getAttribute('aria-checked') === 'true').map(i => i.textContent)
    s.media.ready(); s.media.run(50); let all = await open(); expect(all.map(i => i.textContent)).toEqual(['Automatic720p', 'Original', '720p', '480p', '360p']); expect(on(all)).toEqual(['Automatic720p'])
    await userEvent.click(all[3]!); await waitFor(() => expect(src(s)).toBe(MADE('x', 480))); s.media.ready(); all = await open(); expect(on(all)).toEqual(['480p'])
    await userEvent.click(all[0]!); await waitFor(() => expect(src(s)).toBe(MADE('x', 720))); s.media.ready(); expect(s.media.el().currentTime).toBe(50); await next(s, 'y'); expect(src(s)).toBe(MADE('y', 720))
  })
  it('the quality that plays already can be chosen too', async () => { const s = await begin({ playback_quality: '720' }); s.media.ready(); await pick('720p'); await act(async () => { s.lib.settings.value = { ...s.lib.settings.value, playback_quality: '360' } }); await next(s, 'y'); expect(src(s)).toBe(MADE('y', 720)) })
  it('converting a file that does not play is only for that one', async () => {
    const s = await begin(); s.media.ready(); s.media.fail(2); await screen.findByRole('alert'); await userEvent.click(button('Convert to 720p')); await waitFor(() => expect(src(s)).toBe(MADE('x', 720))); await next(s, 'y'); expect(src(s)).toMatch(/^\/media\//)
  })
})

/** The module alone, as UnTube begins with it. */
async function rules(settings: object = {}, said = '') {
  vi.resetModules(); const lib = await import('../src/data/library'), me = await import('../src/data/me'), size = await import('../src/player/size'), network = await import('../src/lib/network')
  lib.settings.value = { playback_quality: 'original', playback_quality_mobile: '', auto_quality: true, ...settings } as never; network.heard(said)
  return { ...size, ...network, me: me.me, set: (more: object) => { lib.settings.value = { ...lib.settings.value, ...more } }, lib }
}
const BOTH = { playback_quality: '1080', playback_quality_mobile: '480' }

describe('on Wi-Fi and on mobile data', () => {
  it('Android says it, also when it changes', async () => {
    agent(ANDROID); const on = line('wifi'), r = await rules(BOTH, 'away'); expect(r.wanted()).toBe('1080'); on.to('cellular'); expect(r.wanted()).toBe('480'); on.to('wifi'); expect(r.wanted()).toBe('1080'); r.heard('home'); on.to('cellular'); expect(r.wanted()).toBe('480')
  })
  it('an iPhone goes by where it comes from', async () => { agent(IPHONE); const r = await rules(BOTH), by = (said: string) => { r.heard(said); return r.wanted() }; expect([r.wanted(), by('away'), by('known'), by('away'), by('home'), by('nonsense')]).toEqual(['1080', '480', '1080', '480', '1080', '1080']) })
  it('a computer is never on mobile data', async () => { const r = await rules(BOTH, 'away'); expect(r.wanted()).toBe('1080') })
  it('mobile data is as Wi-Fi until somebody says otherwise', async () => { agent(IPHONE); const r = await rules({ playback_quality: '720' }, 'away'); expect(r.wanted()).toBe('720') })
  it('what one chose at home does not count on mobile data', async () => {
    agent(IPHONE); const r = await rules(BOTH, 'home'); r.choose('original'); expect(r.wanted()).toBe('original'); r.heard('away'); expect(r.wanted()).toBe('480'); r.choose('360'); expect(r.wanted()).toBe('360'); r.heard('home'); expect(r.wanted()).toBe('1080')
  })
  it('nor for somebody else', async () => { const r = await rules(BOTH); r.me.value = { id: 1, name: 'Robin' } as never; r.choose('360'); expect(r.wanted()).toBe('360'); r.me.value = { id: 2, name: 'Noor' } as never; expect(r.wanted()).toBe('1080') })
  it('every answer of the server tells where one is', async () => {
    agent(IPHONE); const r = await rules(BOTH); vi.stubGlobal('fetch', async () => new Response('{}', { headers: { 'X-Network': 'away' } })); await (await import('../src/lib/api')).api('/api/me'); expect(r.mobile()).toBe(true); vi.unstubAllGlobals()
  })
})

it('nginx says with everything it passes on where it comes from: one that does not would count as at home', () => {
  const all = readFileSync('../nginx.conf', 'utf8').split(/^ {4}location /m).slice(1).filter(l => l.includes('X-Real-IP')); expect(all.length).toBeGreaterThan(6)
  for (const l of all) expect(l).toContain('proxy_set_header X-Came-By $http_x_forwarded_for;')
})

describe('without the automatic quality', () => {
  const OFF = { ...BOTH, auto_quality: false }
  it('only what one chose counts, also after closing UnTube', async () => {
    agent(IPHONE); let r = await rules(OFF, 'away'); expect(r.wanted()).toBe('original'); r.choose('480'); r.heard('home'); expect(r.wanted()).toBe('480'); sessionStorage.clear(); r = await rules(OFF, 'away'); expect(r.wanted()).toBe('480')
    r.set({ auto_quality: true }); r.heard('home'); expect(r.wanted()).toBe('1080')
  })
  it('the menu has no "Automatic"', async () => { const s = await begin({ auto_quality: false, playback_quality: '480' }); expect(src(s)).toMatch(/^\/media\//); s.media.ready(); const all = await open(); expect(all.map(i => i.textContent)).toEqual(['Original', '720p', '480p', '360p']); expect(all[0]).toHaveAttribute('aria-checked', 'true') })
})

describe('films, and videos directly from YouTube', () => {
  const firstOf = async (settings: object, picture: object = {}, sizes = [1080, 720, 480], choose?: string) => { const r = await rules(settings); if (choose) r.choose(choose); const { filmSource } = await import('../src/films/source'), f = film(); return filmSource({ ...f, sizes, picture: { ...f.picture, ...picture } }, 'tab123', { file: () => true, stream: () => true, hdr: false }).first() }
  it.each([['original', {}, 'original'], ['1080', {}, 'original'], ['720', {}, '720'], ['360', {}, '480'], ['1080', { width: 3840, height: 1600 }, '1080'], ['1080', { width: 1920, height: 800 }, 'original'], ['720', { width: 1280, height: 536 }, 'original']])('at most %s, of %o: %s', async (playback_quality, picture, begins) => { expect(await firstOf({ playback_quality }, picture)).toBe(begins) })
  it('what one chose at a video counts for a film as well', async () => { expect(await firstOf({}, {}, [1080, 720, 480], '480')).toBe('480') })
})
