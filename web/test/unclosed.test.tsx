/** An iPad with UnTube on the home screen: its page is never done loading, so that iPadOS goes on looking at the top of it. Then the bar with the clock can be black while the player covers the app, and after that what it was. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { colour, offIOS, onIOS, strip } from './ios'
import { hill, openKids } from './kids'

const button = (name: string) => screen.findByRole('button', { name })
const BLACK = 'rgb(0, 0, 0)', PAGE = 'rgb(236, 231, 235)', held = () => strip().style.backgroundColor, shown = () => getComputedStyle(strip()).backgroundColor, knock = () => document.querySelector('.knock'), html = () => document.documentElement.style.background
const touch = () => act(() => { fireEvent.pointerDown(document.body) })
const app = (on: boolean) => { if (on) Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }); else delete (navigator as { standalone?: boolean }).standalone }
/** The page as iPadOS takes it: still being read, or not. */
const reads = (on: boolean) => { vi.resetModules(); vi.doMock('../src/lib/unclosed', () => ({ unread: () => on })) }
let sheet: HTMLStyleElement
beforeEach(() => { onIOS('iPad'); sheet = document.head.appendChild(document.createElement('style')); sheet.textContent = `.roof { background-color: ${PAGE} }` })
afterEach(() => { cleanup(); app(false); sheet.remove(); vi.doUnmock('../src/lib/unclosed'); offIOS(); document.documentElement.style.background = '' })

describe('the strip', () => {
  const open = async () => { const r = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'); render(<Roof />); return r }
  it('is black for as long as the player covers the app, and then what it was, every time anew', async () => {
    reads(true); const { night, stays } = await open(), only = strip(); touch(); expect(held()).toBe(PAGE)
    for (let i = 0; i < 3; i++) {
      const before = knock(), day = night(); expect(shown()).toBe(BLACK); expect(html()).toBe(BLACK); const at = knock(); expect(at).not.toBe(before) // it looks when something fixed comes or goes
      day(); expect(held()).toBe(PAGE); expect(html()).toBe(''); expect(knock()).not.toBe(at); day(); expect(held()).toBe(PAGE)
    }
    expect(stays.value).toBe(PAGE); expect(strip()).toBe(only)
  })
  it('a first touch in the meantime does not keep the black', async () => {
    reads(true); const { night, stays } = await open(), day = night(); touch(); expect(stays.value).toBe(PAGE); expect(shown()).toBe(BLACK); day(); expect(held()).toBe(PAGE)
  })
  it('two at the same time: it ends with the last', async () => { reads(true); const { night } = await open(), one = night(), two = night(); one(); expect(shown()).toBe(BLACK); two(); expect(shown()).toBe(PAGE) })
  it('the black is not taken for another theme, which would load the page anew', async () => { reads(true); const { night, outworn } = await open(); touch(); night(); expect(outworn()).toBe(false); expect(shown()).toBe(BLACK) })
  it('an iPad that no longer looks keeps what it has', async () => {
    reads(false); const { night } = await open(); touch(); const was = [held(), html(), knock()], day = night(); expect([held(), html(), knock()]).toEqual(was); day(); expect([held(), html(), knock()]).toEqual(was)
  })
  it('an iPhone keeps its strip, and has the black only behind the page', async () => {
    onIOS('iPhone'); reads(true); const { night } = await open(); touch(); const was = held(), behind = html(), day = night(); expect(held()).toBe(was); expect(html()).toBe('rgb(0, 0, 0)'); day(); expect([held(), html()]).toEqual([was, behind])
  })
})

describe('the player that covers the app', () => {
  const player = async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); await import('../src/shell/Roof'); const { Fullscreen } = await import('../src/player/fullscreen'), full = new Fullscreen(), box = document.body.appendChild(document.createElement('div')); return { full, leave: full.attach(box, document.createElement('video')) }
  }
  it('black as long as it does, also when one goes to another page from there', async () => {
    reads(true); const { full, leave } = await player(); touch(); expect(shown()).toBe(PAGE); full.toggle(); expect(full.pseudo.value).toBe(true); expect(shown()).toBe(BLACK); full.toggle(); expect(shown()).toBe(PAGE); full.toggle(); expect(shown()).toBe(BLACK); leave(); expect(shown()).toBe(PAGE)
  })
  it('the strip lies above it, or iPadOS would find the player, and for what fills the screen it keeps the colour it had', async () => {
    const layer: Element[] = [], out = (e: Element) => { const i = layer.indexOf(e); if (i >= 0) layer.splice(i, 1) }, matches = Element.prototype.matches, proto = HTMLElement.prototype as unknown as Record<string, unknown>, had = [proto.showPopover, proto.hidePopover]
    proto.showPopover = function (this: HTMLElement) { if (layer.includes(this)) throw new Error('not now'); layer.push(this) }; proto.hidePopover = function (this: HTMLElement) { out(this) }; vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s) { return s === ':popover-open' ? layer.includes(this) : matches.call(this, s) })
    try { reads(true); const { full } = await player(); for (let i = 0; i < 2; i++) { full.toggle(); expect(layer.at(-1)).toBe(strip()); expect(layer).toHaveLength(2); full.toggle(); expect(layer).toEqual([strip()]) } } finally { ['showPopover', 'hidePopover'].forEach((n, i) => { if (had[i]) proto[n] = had[i]; else delete proto[n] }) }
  })
})

describe('a child that watches', () => {
  const SKY = 'rgb(142, 220, 255)'
  it('on its side: black with the strip in place, no room for a blur, and home without loading the page anew', async () => {
    sheet.textContent = `.roof { background-color: ${SKY} }`; reads(true); const s = await openKids(hill()); fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); touch()
    expect(strip().isConnected).toBe(true); expect(shown()).toBe(BLACK); expect(html()).toBe(BLACK); expect(document.querySelector('.viewing')).toHaveClass('bare'); expect(document.querySelector('.viewing')).not.toHaveAttribute('data-under')
    fireEvent.click(await button('Back to all videos')); await button('Watch The night train'); expect(s.page.reload).not.toHaveBeenCalled(); expect(shown()).toBe(SKY); expect(html()).toBe(SKY); expect(colour()).toBe('#8edcff')
  })
  it('held upright the sky stays along the top; once on its side it is black until the video is left', async () => {
    sheet.textContent = `.roof { background-color: ${SKY} }`; reads(true); await openKids(hill()); await button('Watch The night train'); touch(); const { upright } = await import('../src/lib/screen'); act(() => { upright.value = true }); fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument())
    expect(shown()).toBe(SKY); act(() => { upright.value = false }); expect(shown()).toBe(BLACK); act(() => { upright.value = true }); expect(shown()).toBe(BLACK); fireEvent.click(await button('Back to all videos')); await button('Watch The night train'); expect(shown()).toBe(SKY)
  })
})

describe('opening the page once more', () => {
  /** What a browser does with it: everything goes, and it is being read again. jsdom leaves out the second. */
  const spied = (what: () => void) => { const f = vi.fn(() => { what(); return document }); vi.spyOn(document, 'open').mockImplementation(f as unknown as Document['open']); return f }
  const opened = () => spied(() => { while (document.firstChild) document.firstChild.remove() }), wrote = () => vi.spyOn(document, 'write').mockImplementation(() => {})
  const load = async () => { vi.resetModules(); return import('../src/lib/unclosed') }
  it('on an iPad, as an app: the same page is there afterwards, and nobody closes it', async () => {
    app(true); const root = document.documentElement, body = document.body, open = opened(), write = wrote(), close = vi.spyOn(document, 'close'), { openAnew, unread } = await load(), at = openAnew(); expect(at).toBeTruthy(); expect(unread()).toBe(false)
    await at; expect(open).toHaveBeenCalledTimes(1); expect(write).toHaveBeenCalledWith('<!DOCTYPE html>'); expect(close).not.toHaveBeenCalled(); expect(document.documentElement).toBe(root); expect(document.body).toBe(body); expect(unread()).toBe(true); expect(root.style.background).toBe('')
  })
  it('waits for the styles, so that nothing is seen without them, but not for ever', async () => {
    vi.useFakeTimers(); try {
      app(true); opened(); wrote(); const link = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet' })), { openAnew } = await load(); let done = 0; void openAnew()!.then(() => { done++ }); await vi.advanceTimersByTimeAsync(500); expect(done).toBe(0); link.dispatchEvent(new Event('load')); await vi.advanceTimersByTimeAsync(1); expect(done).toBe(1)
      const again = (await load()).openAnew; void again()!.then(() => { done++ }); await vi.advanceTimersByTimeAsync(1000); expect(done).toBe(1); await vi.advanceTimersByTimeAsync(5000); expect(done).toBe(2); link.remove()
    } finally { vi.useRealTimers() }
  })
  it('a browser that does not do it: the page is as it was', async () => { app(true); const root = document.documentElement; spied(() => {}); const write = wrote(), { openAnew, unread } = await load(); await openAnew(); expect(write).not.toHaveBeenCalled(); expect(document.documentElement).toBe(root); expect(unread()).toBe(false) })
  it('one that fails half-way: the page comes back', async () => { app(true); const root = document.documentElement; opened(); vi.spyOn(document, 'write').mockImplementation(() => { throw new Error('no') }); const { openAnew, unread } = await load(); await openAnew(); expect(document.documentElement).toBe(root); expect(unread()).toBe(false) })
  it('nowhere else: not in Safari, where the whole screen is real, not on an iPhone and not on a computer', async () => {
    const open = opened(); expect((await load()).openAnew()).toBeNull(); app(true); onIOS('iPhone'); expect((await load()).openAnew()).toBeNull(); offIOS(); app(true); expect((await load()).openAnew()).toBeNull(); expect(open).not.toHaveBeenCalled()
  })
})
