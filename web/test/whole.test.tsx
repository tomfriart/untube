/** On Android UnTube takes the whole screen, with the first tap once somebody is in. */
import { fireEvent, screen, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { games, open } from './games'

const device = vi.hoisted(() => ({ isIOS: false, isMobile: true, canSetVolume: false }))
vi.mock('../src/player/device', () => device)
let now: Element | null, asked: ReturnType<typeof vi.fn>, stop = () => {}, link: HTMLLinkElement
const start = async () => { const m = await import('../src/shell/whole'); stop = m.startWhole(); return m }
const tap = (html: string) => { const box = document.createElement('div'); box.innerHTML = html; document.body.append(box); fireEvent.click(box.querySelector('[data-tap]') ?? box.firstElementChild!) }
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); device.isIOS = false; device.isMobile = true; now = null; link = Object.assign(document.createElement('link'), { rel: 'manifest', href: '/manifest.json' }); document.head.append(link)
  asked = vi.fn(() => { now = document.documentElement; return Promise.resolve() }); Object.assign(document.documentElement, { requestFullscreen: asked }); Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => now }); Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: vi.fn(() => { now = null; return Promise.resolve() }) })
})
afterEach(() => { stop(); stop = () => {}; link.remove(); document.body.innerHTML = ''; Reflect.deleteProperty(document, 'fullscreenElement'); Reflect.deleteProperty(document, 'exitFullscreen'); Reflect.deleteProperty(document.documentElement, 'requestFullscreen') })

describe('the whole screen', () => {
  it('with the first tap, without the bars, and not again while it is there', async () => { await start(); expect(asked).not.toHaveBeenCalled(); tap('<button>a</button>'); expect(asked).toHaveBeenCalledExactlyOnceWith({ navigationUI: 'hide' }); tap('<button>b</button>'); expect(asked).toHaveBeenCalledOnce() })
  it('comes back with the next tap, for who went back with the button of the phone', async () => { await start(); tap('<p>a</p>'); now = null; tap('<p>b</p>'); expect(asked).toHaveBeenCalledTimes(2) })
  it('a browser that says no is no problem', async () => { asked.mockImplementation(() => Promise.reject(new TypeError('no'))); await start(); tap('<p>a</p>'); await new Promise(r => setTimeout(r, 5)); expect(asked).toHaveBeenCalledOnce() })
  it.each([['a field, whose keyboard would go away', '<input>'], ['a choice', '<select></select>'], ['a link to another page', '<a target="_blank" href="#x"><b data-tap>x</b></a>'], ['the player, which asks for itself', '<div class="player"><button data-tap>f</button></div>']])('not with a tap on %s', async (_, html) => { await start(); tap(html); expect(asked).not.toHaveBeenCalled() })
  it('not before somebody is in: the page is loaded anew then, and that ends it', async () => { localStorage.setItem('untube_door', '"who"'); await start(); tap('<button>Noor</button>'); expect(asked).not.toHaveBeenCalled() })
  it.each([['on an iPad', () => { device.isIOS = true }], ['on a computer', () => { device.isMobile = false }]])('never %s, and the app on the home screen stays as it was', async (_, is) => { is(); const { fits } = await start(); expect(fits).toBe(false); tap('<p>a</p>'); expect(asked).not.toHaveBeenCalled(); expect(link.getAttribute('href')).toBe('/manifest.json') })
  it('as an app on the home screen it begins that way', async () => { await start(); expect(link.getAttribute('href')).toBe('/manifest.json?whole') })
  it('turned off it leaves at once, stays away, and is remembered on this device', async () => {
    const { setWhole, whole } = await start(); expect(whole.value).toBe(true); tap('<p>a</p>'); setWhole(false); expect(document.exitFullscreen).toHaveBeenCalledOnce(); expect(localStorage.getItem('untube_whole')).toBe('false'); expect(link.getAttribute('href')).toBe('/manifest.json'); tap('<p>b</p>'); expect(asked).toHaveBeenCalledOnce()
    stop(); vi.resetModules(); const again = await start(); expect(again.whole.value).toBe(false); expect(link.getAttribute('href')).toBe('/manifest.json'); again.setWhole(true); expect(link.getAttribute('href')).toBe('/manifest.json?whole')
  })
})
it('a child too: with the tap on a video or on the games', async () => { await open(games()); await start(); fireEvent.click(await screen.findByRole('button', { name: 'Games' })); await waitFor(() => expect(asked).toHaveBeenCalledOnce()) })
it('both descriptions of the app say the same, but for the screen', async () => {
  const { readFileSync } = await import('node:fs'), read = (f: string) => JSON.parse(readFileSync(`public/${f}`, 'utf8')) as Record<string, unknown>, plain = read('manifest.json'), { display_override, ...rest } = read('manifest-whole.json'); expect(display_override).toEqual(['fullscreen']); expect(rest).toEqual(plain)
})
it('the switch stands under "On a phone", on Android alone', async () => {
  const { openSettings, row } = await import('./settingsServer'); await openSettings('appearance'); const s = await screen.findByRole('switch', { name: 'Fullscreen' }); expect(s).toBeChecked(); expect(row('whole_screen')).toHaveTextContent('Only on this device'); fireEvent.click(s); expect(s).not.toBeChecked(); expect(localStorage.getItem('untube_whole')).toBe('false')
  const { placeOf } = await import('../src/pages/settings/catalog'); expect(placeOf('whole_screen', true, false)).toEqual({ page: 'settings', tab: 'appearance', at: 'whole_screen' }); vi.resetModules(); device.isMobile = false; expect((await import('../src/pages/settings/catalog')).placeOf('whole_screen', true, true)).toBeNull()
})
