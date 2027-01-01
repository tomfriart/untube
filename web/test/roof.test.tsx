/** The strip along the top of an iPhone or iPad: it only names the colour that iOS paints behind the clock.
    An iPad looks for it until the first touch, and from then on lays its blur over the app as soon as that one element is gone. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { games, hub, open, start } from './games'
import { colour, offIOS, onIOS, strip } from './ios'
import { film, FILMS, hill, openKids, time } from './kids'

const asked = () => document.querySelectorAll('.knock')
beforeEach(() => onIOS())
afterEach(() => { offIOS(); vi.useRealTimers() })

describe('the colour goes along with the page', () => {
  it('in steps, and ends at the new one', async () => {
    vi.useFakeTimers(); vi.resetModules(); const { roof, turnRoof, noRoof } = await import('../src/lib/roof'), seen: string[] = []
    turnRoof([10, 20, 30], 1400); expect(roof.value).toBe('rgb(10 20 30)') // the first has nothing to come from
    roof.subscribe(c => seen.push(c)); turnRoof([110, 20, 30], 1400); await vi.advanceTimersByTimeAsync(1500)
    expect(seen.length).toBeGreaterThan(7); expect(seen.length).toBeLessThan(14); expect(seen.at(-1)).toBe('rgb(110 20 30)'); const reds = seen.map(c => Number(c.slice(4).split(' ')[0])); expect(reds).toEqual([...reds].sort((a, b) => a - b))
    await vi.advanceTimersByTimeAsync(3000); expect(seen.at(-1)).toBe('rgb(110 20 30)'); turnRoof([0, 0, 0]); expect(roof.value).toBe('rgb(0 0 0)'); noRoof(); expect(roof.value).toBe('')
  })
  it('another one on the way goes on from where it is', async () => {
    vi.useFakeTimers(); vi.resetModules(); const { roof, turnRoof } = await import('../src/lib/roof'); turnRoof([0, 0, 0]); turnRoof([200, 0, 0], 1400); await vi.advanceTimersByTimeAsync(700)
    const half = Number(roof.value.slice(4).split(' ')[0]); expect(half).toBeGreaterThan(60); expect(half).toBeLessThan(140); turnRoof([0, 0, 0], 1400); await vi.advanceTimersByTimeAsync(150); expect(Number(roof.value.slice(4).split(' ')[0])).toBeGreaterThan(half - 20); await vi.advanceTimersByTimeAsync(1500); expect(roof.value).toBe('rgb(0 0 0)')
  })
  it('on the same strip, always, and iOS is made to look again', async () => {
    vi.resetModules(); const { turnRoof } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'), only = strip(); render(<Roof />); expect(colour()).toBe(''); const [before] = asked()
    act(() => turnRoof([1, 2, 3])); expect(colour()).toBe('rgb(1 2 3)'); expect(strip()).toBe(only); expect(document.querySelectorAll('.roof')).toHaveLength(1)
    expect(asked()).toHaveLength(1); expect(asked()[0]).not.toBe(before) // it looks when something fixed comes or goes
  })
  it('the screen that came last has its way, and gives it back', async () => {
    vi.resetModules(); const { Roof } = await import('../src/shell/Roof'), only = strip(), two = (b?: string, a = '#111') => <><Roof of={a} />{b && <Roof of={b} />}</>, { rerender, unmount } = render(two()); expect(colour()).toBe('#111')
    rerender(two('#222')); expect(colour()).toBe('#222'); rerender(two('#222', '#333')); expect(colour()).toBe('#222'); rerender(two('#444', '#333')); expect(colour()).toBe('#444')
    rerender(two(undefined, '#333')); expect(colour()).toBe('#333'); unmount(); expect(colour()).toBe(''); expect(strip()).toBe(only)
  })
})

describe('what opens over everything', () => {
  /** The top layer of a browser, which jsdom has not: what came last lies highest. */
  const layer: Element[] = [], out = (e: Element) => { const i = layer.indexOf(e); if (i >= 0) layer.splice(i, 1) }, matches = Element.prototype.matches
  const names = ['showPopover', 'hidePopover', 'showModal', 'close'] as const, proto = HTMLElement.prototype as unknown as Record<string, unknown>, dialog = HTMLDialogElement.prototype as unknown as Record<string, unknown>, had = [proto.showPopover, proto.hidePopover, dialog.showModal, dialog.close]
  beforeEach(() => {
    layer.length = 0; proto.showPopover = function (this: HTMLElement) { if (!this.hasAttribute('popover') || layer.includes(this)) throw new Error('not now'); layer.push(this) }; proto.hidePopover = function (this: HTMLElement) { out(this) }
    dialog.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); layer.push(this) }; dialog.close = function (this: HTMLDialogElement) { this.removeAttribute('open'); out(this) }
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s) { return s === ':popover-open' ? layer.includes(this) : matches.call(this, s) })
  })
  afterEach(() => { cleanup(); names.forEach((n, i) => { const o = i < 2 ? proto : dialog; if (had[i]) o[n] = had[i]; else delete o[n] }) })
  const windows = async () => { vi.resetModules(); const { Dialog } = await import('../src/ui/Dialog'), { Menu } = await import('../src/ui/Menu'), { Fullscreen } = await import('../src/player/fullscreen'); return { Dialog, Menu, Fullscreen } }

  it.each(['iPad', 'iPhone'] as const)('on an %s', async kind => {
    onIOS(kind); const only = strip(), { Dialog, Menu } = await windows(), all = (first: boolean, second: boolean) => <><Dialog open={first} title="One" onClose={() => {}}><Menu label="More" items={[{ label: 'Rename', onSelect: () => {} }]} trigger={p => <button type="button" {...p}>More</button>} /></Dialog><Dialog open={second} title="Two" onClose={() => {}}>And</Dialog></>
    const highest = () => layer.at(-1), { rerender } = render(all(true, false)), above = kind === 'iPad'
    expect(highest() === only).toBe(above); fireEvent.click(screen.getByText('More')); expect(document.querySelector('.menu')).toBeTruthy(); expect(highest() === only).toBe(above); rerender(all(true, true)); expect(layer.filter(e => e.tagName === 'DIALOG')).toHaveLength(2); expect(highest() === only).toBe(above)
    rerender(all(false, false)); expect(layer.filter(e => e.isConnected)).toEqual(above ? [only] : []); expect(strip()).toBe(only); expect(only.isConnected).toBe(true) // it never goes, also not with what it lay above
  })
  // So it was in every version in which the bar was right: in a moment in which iOS looks, it finds the player, which is black.
  it('but not over the player that covers the app', async () => {
    onIOS('iPad'); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); const { Fullscreen } = await windows(), full = new Fullscreen(), box = document.body.appendChild(document.createElement('div')), leave = full.attach(box, document.createElement('video'))
    full.toggle(); await waitFor(() => expect(full.pseudo.value).toBe(true)); expect(layer.at(-1)).toBe(box); full.toggle(); expect(layer).toEqual([]); expect(strip().isConnected).toBe(true); leave(); box.remove()
  })
  it('there is one way to open any of it, which sees to this', () => {
    const own = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !['lib/roof.ts', 'player/fullscreen.ts'].includes(f)).filter(f => readFileSync(`src/${f}`, 'utf8').split('\n').some(l => /\.show(Modal|Popover)\(/.test(l) && !/\bover\(/.test(l))); expect(own).toEqual([])
    const css = readFileSync('src/styles/shell.css', 'utf8'); expect(css).toMatch(/\.roof::backdrop \{ display: none \}/) // else iOS takes that for a layer over the page
  })
})

describe('on an iPad', () => {
  const held = () => strip().style.backgroundColor
  it('the colour stays from the first touch on, as iOS does not look again', async () => {
    onIOS('iPad'); vi.resetModules(); const { turnRoof, stays } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'), only = strip(); render(<Roof />)
    act(() => turnRoof([1, 2, 3])); expect(colour()).toBe('rgb(1 2 3)'); expect(stays.value).toBe('')
    strip().style.backgroundColor = 'rgb(1, 2, 3)'; act(() => { fireEvent.pointerDown(document.body) }); expect(stays.value).toBe('rgb(1, 2, 3)'); const [knock] = asked()
    act(() => turnRoof([9, 9, 9])); expect(held()).toBe('rgb(1, 2, 3)'); expect(colour()).toBe('rgb(1 2 3)'); expect(asked()[0]).toBe(knock); expect(strip()).toBe(only)
  })
  // An iPad takes that colour for the bar whenever it does not count the strip, as under a player that covers the app. Until 4.8.1 it was that of the theme, which is black or nearly so in the dark; 4.8.2 laid the colours of the videos there.
  it('behind the page is the colour of the theme, whatever the page has', async () => {
    const html = () => document.documentElement.style.background; onIOS('iPad'); vi.resetModules(); const { turnRoof } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'); const { rerender } = render(<Roof />); act(() => turnRoof([1, 2, 3])); expect(colour()).toBe('rgb(1 2 3)'); expect(html()).toBe('')
    strip().style.backgroundColor = 'rgb(1, 2, 3)'; act(() => { fireEvent.pointerDown(document.body) }); act(() => turnRoof([9, 9, 9])); expect(html()).toBe(''); rerender(<Roof of="#123456" />); expect(html()).toBe('')
  })
  it('a key counts as a touch', async () => { onIOS('iPad'); vi.resetModules(); const { stays } = await import('../src/lib/roof'); strip().style.backgroundColor = 'rgb(4, 5, 6)'; fireEvent.keyDown(document.body, { key: 'a' }); expect(stays.value).toBe('rgb(4, 5, 6)') })
  it('an iPhone goes on looking', async () => {
    vi.resetModules(); const { turnRoof, stays } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'); render(<Roof />); fireEvent.pointerDown(document.body); act(() => turnRoof([9, 9, 9])); expect(colour()).toBe('rgb(9 9 9)'); expect(stays.value).toBe('')
  })
})

describe('nobody but a child that watches takes it away', () => {
  // An iPad that loses the strip after the first touch lays its blur over the app until the page is loaded anew: also beside a video of a grown-up, and after the whole screen.
  it('not a player, and not the whole screen', () => {
    const all = (readdirSync('src', { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f) && f !== 'lib/roof.ts'), uses = (what: RegExp) => all.filter(f => what.test(readFileSync(`src/${f}`, 'utf8')))
    expect(uses(/import \{[^}]*\bbare\b[^}]*\} from '[./]*lib\/roof'/)).toEqual(['kids/Watch.tsx']); expect(readFileSync('src/lib/roof.ts', 'utf8').match(/strip!?\??\.remove\(\)/g)).toHaveLength(1)
  })
})

describe('it is there from the start', () => {
  const css = (file: string) => readFileSync(`src/${file}`, 'utf8')
  it('laid down before the page itself, and above everything, the curtain too', () => {
    expect(strip().parentElement).toBe(document.documentElement); (window as unknown as { drawCurtain(c: object): HTMLElement }).drawCurtain({ face: '#111', back: '#222', things: [] })
    const over = /\.roof \{[^}]*z-index: (\d+)/.exec(css('styles/shell.css'))![1]; expect(Number(over)).toBe(2147483647); expect(Number(document.getElementById('curtain')!.style.zIndex)).toBeLessThan(Number(over)); document.getElementById('curtain')!.remove()
  })
  it('no style ever hides it, sets it lower or lets it go', () => {
    for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.css'))) for (const [, rule, body] of css(file).matchAll(/([^{}]*\.roof[^{}:]*(?::has\([^{}]*)?)\{([^{}]*)\}/g)) {
      expect(`${file}${rule}${/display(?!: block)|visibility|opacity|clip-path|transform/.exec(body!)?.[0] ?? ''}`).toBe(`${file}${rule}`); if (/z-index|position/.test(body!)) expect(file).toBe('styles/shell.css')
    }
  })
})

it('stays when the app could not be loaded', async () => {
  vi.resetModules(); const only = strip(), { NotOpened } = await import('../src/shell/Shell'); render(<NotOpened />); expect(screen.getByRole('heading', { name: 'This page could not be loaded' })).toBeInTheDocument(); expect(strip()).toBe(only)
})

describe('in Kids', () => {
  const button = (name: string) => screen.findByRole('button', { name })
  it('the colour of the sky, at every hour', async () => {
    const s = await openKids(); await button('Watch The night train'); expect(colour()).toBe('#8edcff'); const only = strip()
    s.now.hill = hill({ time: time(9), sign: 'two' }); await act(async () => { await (await import('../src/kids/state')).ask() }); expect(colour()).toBe('#ffac7d'); expect(strip()).toBe(only)
  })
  it('the older look has its own', async () => { await openKids(hill({ look: 'older' })); await button('Watch'); expect(colour()).toBe('#17184a') })
  it('a page of its own has the colour of that page, above that of the sky', async () => {
    await openKids(); fireEvent.click(await button('Finn')); const page = document.querySelector<HTMLElement>('.own-page')!; expect(colour()).toBe(page.style.getPropertyValue('--sf')); expect(colour()).not.toBe('#8edcff')
  })
  it('while watching black, as the picture lies along the top, and the sky on a device that stands up', async () => {
    await openKids(); const { upright } = await import('../src/lib/screen'); fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); expect(colour()).toBe('#000')
    act(() => { upright.value = true }); expect(colour()).toBe('#8edcff'); act(() => { upright.value = false }); expect(colour()).toBe('#000')
  })
  it('an iPhone as an app has nothing behind the clock while it lies, so there the strip keeps the sky that it needs again once it stands up; behind the picture it is black', async () => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }); const html = () => document.documentElement.style.background
    try {
      await openKids(); const { upright } = await import('../src/lib/screen'); act(() => { upright.value = false }); fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); expect(colour()).toBe('#8edcff'); expect(html()).toBe('rgb(0, 0, 0)')
      act(() => { upright.value = true }); expect(colour()).toBe('#8edcff'); expect(html()).toBe('rgb(142, 220, 255)'); act(() => { upright.value = false }); expect(html()).toBe('rgb(0, 0, 0)'); expect(strip().style.backgroundColor).toBe('')
    } finally { Reflect.deleteProperty(navigator, 'standalone') }
  })
  it('behind a player that covers an iPhone it is black, which shows beside it while the phone turns', async () => {
    vi.resetModules(); const { cover, night } = await import('../src/lib/roof'), html = () => document.documentElement.style.background, page = cover('#8edcff'), day = night(); expect(html()).toBe('rgb(0, 0, 0)'); expect(strip().style.backgroundColor).toBe(''); expect(strip().hasAttribute('popover')).toBe(false)
    const more = night(); day(); expect(html()).toBe('rgb(0, 0, 0)'); more(); expect(html()).toBe('rgb(142, 220, 255)'); page.leave()
  })
  it('a present darkens it as it does the rest', async () => {
    const snow = film('snow', 'Snow', 'UCa', { sent: { name: 'Robin' } }); await openKids(hill({ present: { videos: 1, later: 0, from: ['Robin'] } }), { answers: { 'POST /api/kids/present': () => ({ films: [snow], sign: 'open' }) } })
    fireEvent.click(await button('A present with a video')); await waitFor(() => expect(document.querySelector('.opening')).toBeInTheDocument()); expect(colour()).toBe('color-mix(in srgb, #0e2350 62%, #8edcff)')
  })
  it('each game has its own, and the way of its levels', async () => {
    await open(); const only = strip(); await hub(); expect(colour()).toBe(document.querySelector<HTMLElement>('.own-page')!.style.getPropertyValue('--sf')); fireEvent.click(screen.getByRole('button', { name: 'Puzzle' })); const game = await screen.findByRole('region', { name: 'Puzzle' })
    expect(colour()).toBe(game.style.getPropertyValue('--back')); fireEvent.click(document.querySelector('.g-step')!); expect(document.querySelector('.g-steps')).toBeInTheDocument(); expect(colour()).toBe('#5dd88b'); expect(strip()).toBe(only)
  })
  describe('on an iPad, which keeps the colour of the first touch', () => {
    const SKY = 'rgb(142, 220, 255)', html = () => document.documentElement.style.background, there = () => document.querySelector('.roof')
    /** The hill, touched: from then on the sky is what the iPad keeps. */
    async function touched(...o: Parameters<typeof openKids>) {
      onIOS('iPad'); const s = await openKids(...o); await button('Watch The night train'); strip().style.backgroundColor = SKY; fireEvent.pointerDown(document.body); expect(strip().style.backgroundColor).toBe(SKY); return s
    }
    const evening = async (s: Awaited<ReturnType<typeof touched>>) => { s.now.hill = hill({ time: time(9), sign: 'two' }); await act(async () => { await (await import('../src/kids/state')).ask() }); expect(document.querySelector('.kids')).toHaveAttribute('data-part', 'evening') }
    const watching = async () => { fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()) }
    it('the strip goes while a child watches, so that the black of the video shows behind the clock', async () => {
      await touched(); expect(html()).toBe(SKY); await watching(); expect(there()).toBeNull(); expect(html()).toBe('rgb(0, 0, 0)')
      expect(document.querySelector('.viewing')).toHaveClass('bare') // where the blur lies there is black, and not the picture
    })
    it('on a device that stands up the sky is along the top, so it stays; once the iPad was on its side it is black, and stays so until the video is left', async () => {
      await touched(); const { upright } = await import('../src/lib/screen'); act(() => { upright.value = true }); await watching(); const viewing = document.querySelector('.viewing')!; expect(there()).not.toBeNull(); expect(html()).toBe(SKY); expect(viewing).not.toHaveClass('bare')
      act(() => { upright.value = false }); expect(there()).toBeNull(); expect(html()).toBe('rgb(0, 0, 0)'); expect(viewing).toHaveClass('bare'); act(() => { upright.value = true }); expect(html()).toBe('rgb(0, 0, 0)'); expect(viewing).toHaveClass('bare')
    })
    it('the sky of another hour does not go with what it keeps: then it is black from the start', async () => {
      const s = await touched(); const { upright } = await import('../src/lib/screen'); act(() => { upright.value = true }); await evening(s); await watching(); expect(there()).toBeNull(); expect(html()).toBe('rgb(0, 0, 0)'); expect(document.querySelector('.viewing')).toHaveClass('bare')
    })
    it('opened while watching on its side, and then turned: black stays, as that is what it keeps', async () => {
      onIOS('iPad'); await openKids(hill(), { hash: '#watch/train' }); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); strip().style.backgroundColor = 'rgb(0, 0, 0)'; fireEvent.pointerDown(document.body); const { upright } = await import('../src/lib/screen')
      act(() => { upright.value = true }); expect(document.querySelector('.viewing')).toHaveClass('bare'); expect(html()).toBe('rgb(0, 0, 0)')
    })
    it('the picture makes room for the blur, which is only there once the strip is gone: it does not jump at the first touch', async () => {
      onIOS('iPad'); await openKids(hill(), { hash: '#watch/train' }); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); strip().style.backgroundColor = 'rgb(0, 0, 0)'; fireEvent.pointerDown(document.body)
      expect(there()).not.toBeNull(); expect(document.querySelector('.viewing')).not.toHaveAttribute('data-under'); cleanup()
      await touched(); await watching(); expect(there()).toBeNull(); expect(document.querySelector('.viewing')).toHaveAttribute('data-under')
    })
    it('going home loads the page anew, as only that brings the strip back, below a page in the colour of the sky', async () => {
      const s = await touched(); await watching(); fireEvent.click(await button('Back to all videos')); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1))
      expect(location.hash).toBe('#feed'); expect(JSON.parse(sessionStorage.getItem('untube_curtain')!)).toMatchObject({ face: '', back: '#8edcff', fade: true, things: [] })
      expect(document.querySelector('.film, .viewing')).toBeNull(); expect(document.querySelector('.land')).not.toBeNull() // nothing one could tap that is gone a moment later
    })
    it('and the hill is as it was: what was chosen, the cards in their order, and the video in the middle', async () => {
      const s = await touched(); fireEvent.click(await button('Next video')); fireEvent.click(await button('Watch What lives under a kelp forest')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument())
      fireEvent.click(await button('Back to all videos')); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); cleanup()
      const [a, b, c] = FILMS; onIOS('iPad'); await openKids(hill({ videos: [b, c, a] })); await button('Watch What lives under a kelp forest'); const { at, cards } = await import('../src/kids/state')
      expect(cards.value.map(f => f.id)).toEqual(['train', 'kelp', 'depot']); expect(at.value).toBe(1)
      cleanup(); await openKids(hill({ videos: [b, c, a] })); await button('Watch What lives under a kelp forest'); expect((await import('../src/kids/state')).at.value).toBe(0) // only once
    })
    it('the older look is as far down as it was', async () => {
      const older = hill({ look: 'older' }), page = () => document.querySelector<HTMLElement>('.o-page')!; onIOS('iPad'); const s = await openKids(older); await button('Watch The night train'); strip().style.backgroundColor = 'rgb(23, 24, 74)'; fireEvent.pointerDown(document.body); page().scrollTop = 640; fireEvent.scroll(page())
      fireEvent.click(await button('Watch The night train')); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); fireEvent.click(await button('Back to all videos')); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); cleanup()
      onIOS('iPad'); await openKids(older); await button('Watch The night train'); expect(page().scrollTop).toBe(640); cleanup(); await openKids(older); await button('Watch The night train'); expect(page().scrollTop).toBe(0) // only once
    })
    it('no answer from UnTube: it does not go to a page that may not come', async () => {
      const s = await touched(hill(), { answers: { 'GET /api/kids/now': () => { throw new TypeError('no network') } } }); await watching(); fireEvent.click(await button('Back to all videos')); await button('Watch The night train'); expect(s.page.reload).not.toHaveBeenCalled(); expect(sessionStorage.getItem('untube_curtain')).toBeNull()
    })
    it('opened while watching, black is what it keeps: that needs a new page as well', async () => {
      onIOS('iPad'); const s = await openKids(hill(), { hash: '#watch/train' }); await waitFor(() => expect(document.querySelector('.viewing')).toBeInTheDocument()); strip().style.backgroundColor = 'rgb(0, 0, 0)'; fireEvent.pointerDown(document.body); expect(there()).not.toBeNull()
      fireEvent.click(await button('Back to all videos')); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1))
    })
    it('a page away from the hill is a sheet over the sky: it names no colour of its own, and around it is what the iPad keeps', async () => {
      await touched(); const kids = document.querySelector<HTMLElement>('.kids')!; expect(kids).toHaveAttribute('data-sheets'); expect(kids.style.getPropertyValue('--behind')).toBe(SKY)
      fireEvent.click(await button('Finn')); expect(document.querySelector('.own-page')).toBeInTheDocument(); expect(html()).toBe(SKY)
    })
    it('before the first touch too, or the iPad would keep the colour of that page', async () => {
      onIOS('iPad'); await openKids(hill({ games: games() })); fireEvent.click(await button('Finn')); expect(document.querySelector('.own-page')).toBeInTheDocument(); expect(colour()).toBe('#8edcff'); fireEvent.click(await button('Back to all videos'))
      fireEvent.click(await button('Games')); fireEvent.click(await screen.findByRole('button', { name: 'Puzzle' }, { timeout: 5000 })); await screen.findByRole('region', { name: 'Puzzle' }); expect(colour()).toBe('#8edcff'); fireEvent.click(document.querySelector('.g-step')!); expect(document.querySelector('.g-steps')).toBeInTheDocument(); expect(colour()).toBe('#8edcff')
    })
    it('a present that is opened too', async () => {
      const snow = film('snow', 'Snow', 'UCa', { sent: { name: 'Robin' } }); onIOS('iPad'); await openKids(hill({ present: { videos: 1, later: 0, from: ['Robin'] } }), { answers: { 'POST /api/kids/present': () => ({ films: [snow], sign: 'open' }) } })
      fireEvent.click(await button('A present with a video')); await waitFor(() => expect(document.querySelector('.opening')).toBeInTheDocument()); expect(colour()).toBe('#8edcff')
    })
    describe('another hour has another sky', () => {
      const WAIT = 3000, wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
      it('the hill begins in the colour it keeps, and once nobody is busy the page is loaded anew', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await touched(); await evening(s); expect(document.querySelector<HTMLElement>('.kids')!.style.getPropertyValue('--behind')).toBe(SKY)
        await wait(WAIT / 2); fireEvent.pointerDown(document.body); await wait(WAIT / 2); expect(s.page.reload).not.toHaveBeenCalled() // somebody is choosing
        await wait(WAIT); expect(s.page.reload).toHaveBeenCalledTimes(1); expect(JSON.parse(sessionStorage.getItem('untube_curtain')!)).toMatchObject({ back: '#ffac7d' })
      })
      it('not while a title is being read', async () => {
        const speech = { speaking: true, getVoices: () => [], cancel() {} }; vi.stubGlobal('speechSynthesis', speech); vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await touched(); await evening(s); await wait(WAIT * 2); expect(s.page.reload).not.toHaveBeenCalled(); speech.speaking = false; await wait(WAIT); expect(s.page.reload).toHaveBeenCalledTimes(1)
      })
      it('not while it is somewhere else or watching, only once it is back', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await touched(); fireEvent.click(await button('Finn')); await evening(s); await wait(WAIT * 2); expect(s.page.reload).not.toHaveBeenCalled(); expect(document.querySelector('.own-page')).toBeInTheDocument()
        fireEvent.click(await button('Back to all videos')); await wait(WAIT); expect(s.page.reload).toHaveBeenCalledTimes(1)
      })
      it('not without UnTube: it asks again later', async () => {
        let down = false; vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await touched(hill(), { answers: { 'GET /api/kids/now': () => { if (down) throw new TypeError('no network'); return { time: s.now.hill.time, goes_on: true, sign: s.now.hill.sign } } } })
        await evening(s); down = true; await wait(WAIT); expect(s.page.reload).not.toHaveBeenCalled(); await button('Watch The night train'); down = false; await wait(WAIT); expect(s.page.reload).toHaveBeenCalledTimes(1)
      })
      it('not under somebody who taps a video while UnTube is asked, whatever it answers', async () => {
        for (const well of [true, false]) {
          let asked: (() => void) | undefined; vi.useFakeTimers({ shouldAdvanceTime: true }); const how = (s: { now: { hill: Record<string, unknown> } }) => ({ time: s.now.hill.time, goes_on: true, sign: s.now.hill.sign })
          let slow = false; const s: Awaited<ReturnType<typeof touched>> = await touched(hill(), { answers: { 'GET /api/kids/now': async () => { if (!slow) return how(s); await new Promise<void>(done => { asked = done }); if (!well) throw new TypeError('no network'); return how(s) } } })
          await evening(s); slow = true; await wait(WAIT); expect(asked).toBeDefined(); slow = false; await watching(); await act(async () => { asked!() }); await wait(WAIT * 2)
          expect([well, document.querySelectorAll('.viewing').length]).toEqual([well, 1]); expect(s.page.reload).not.toHaveBeenCalled(); cleanup(); vi.useRealTimers()
        }
      })
      it('an iPhone goes along with the sky by itself', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await openKids(); await button('Watch The night train'); fireEvent.pointerDown(document.body); await evening(s as never); await wait(WAIT * 2); expect(s.page.reload).not.toHaveBeenCalled(); expect(colour()).toBe('#ffac7d'); expect(document.querySelector('.kids')).not.toHaveAttribute('data-sheets')
      })
    })
    it('an iPhone and a device that stands up need none of it', async () => {
      const s = await openKids(); fireEvent.pointerDown(document.body); await watching(); expect(there()).not.toBeNull(); fireEvent.click(await button('Back to all videos')); await button('Watch The night train'); expect(s.page.reload).not.toHaveBeenCalled(); cleanup()
      const p = await touched(); const { upright } = await import('../src/lib/screen'); act(() => { upright.value = true }); await watching(); fireEvent.click(await button('Back to all videos')); await button('Watch The night train'); expect(p.page.reload).not.toHaveBeenCalled()
    })
  })
  it('behind the page is the colour of the strip, as that shows while the device is being turned', async () => {
    const html = () => document.documentElement.style.background; await openKids(); await button('Watch The night train'); expect(html()).toBe('rgb(142, 220, 255)'); fireEvent.click(await button('Finn')); const own = document.createElement('i'); own.style.background = document.querySelector<HTMLElement>('.own-page')!.style.getPropertyValue('--sf'); expect(html()).toBe(own.style.background)
  })
  it('a drawing that is shown large darkens the top too', async () => {
    await open(); await hub(); fireEvent.click(screen.getByRole('button', { name: 'My drawings' })); fireEvent.click(await screen.findByRole('button', { name: 'Drawing 1' })); expect(document.querySelector('.g-large')).toBeInTheDocument(); expect(colour()).toBe('color-mix(in srgb, #0e2350 80%, #ffe3b8)')
    fireEvent.click(document.querySelector('.g-large')!); expect(colour()).toBe('#ffe3b8')
  })
  describe('from the first picture on', () => {
    const before = () => { new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))![1]!)(); return document.documentElement.style.background }, clean = () => { document.querySelectorAll('.roof').forEach(e => e.remove()); document.documentElement.style.background = '' }
    it('the sky that the child had last, so that a touch while the app still loads does not keep another colour', async () => {
      await openKids(); await button('Watch The night train'); cleanup(); clean(); expect(before()).toBe('rgb(142, 220, 255)'); expect(colour()).toBe('#8edcff')
    })
    it('and it stays that until UnTube has answered', async () => {
      for (const [sky, part, land] of [['#1e1c5c', 'night', 1], ['#ffac7d', 'evening', 1], ['#17184a', 'day', 0], ['#123456', 'day', 1]] as const) {
        localStorage.setItem('untube_sky', JSON.stringify(sky)); let come = () => {}; const there = new Promise<void>(done => { come = done }); await openKids(hill(), { answers: { 'GET /api/kids': async () => { await there; return hill() } } }); await waitFor(() => expect(document.querySelector('.kids')).toBeInTheDocument())
        const kids = document.querySelector<HTMLElement>('.kids')!; expect([sky, colour(), kids.dataset.part, document.querySelectorAll('.land').length]).toEqual([sky, sky === '#123456' ? '#8edcff' : sky, part, land]); expect(kids.style.getPropertyValue('--behind')).toBe(colour())
        await act(async () => { come() }); await button('Watch The night train'); expect([colour(), kids.dataset.part]).toEqual(['#8edcff', 'day']); cleanup()
      }
    })
    it('not for who has a link to watch along', () => {
      localStorage.setItem('untube_sky', '"#8edcff"'); localStorage.setItem('untube_me', JSON.stringify({ id: 4, name: 'Finn', role: 'child' })); clean(); expect(before()).toBe('rgb(142, 220, 255)'); clean(); history.replaceState(null, '', '/together/abc'); expect(before()).toBe(''); history.replaceState(null, '', '/')
    })
    it('not for somebody else, and not at the door', async () => {
      await openKids(); await button('Watch The night train'); cleanup(); clean(); localStorage.setItem('untube_door', '"who"'); expect(before()).toBe(''); expect(colour()).toBe(''); clean(); localStorage.removeItem('untube_door')
      localStorage.setItem('untube_me', JSON.stringify({ id: 1, name: 'Robin', role: 'admin' })); expect(before()).toBe(''); clean(); localStorage.setItem('untube_sky', '"url(x)"'); localStorage.setItem('untube_me', JSON.stringify({ id: 4, name: 'Finn', role: 'child' })); expect(before()).toBe('')
    })
  })
  it('is not there on other devices', async () => { offIOS(); await open(); await start('puzzle'); expect(document.querySelector('.roof, .knock')).toBeNull() })
})
