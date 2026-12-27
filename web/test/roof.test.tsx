/** The strip along the top of an iPhone or iPad: it only names the colour that iOS paints behind the clock.
    An iPad looks for it until the first touch, and from then on lays its blur over the app as soon as that one element is gone. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hub, open, start } from './games'
import { colour, offIOS, onIOS, strip } from './ios'
import { film, hill, openKids, time } from './kids'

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

describe('on an iPad', () => {
  const held = () => strip().style.backgroundColor
  it('the colour stays from the first touch on, as iOS does not look again', async () => {
    onIOS('iPad'); vi.resetModules(); const { turnRoof, stays } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'), only = strip(); render(<Roof />)
    act(() => turnRoof([1, 2, 3])); expect(colour()).toBe('rgb(1 2 3)'); expect(stays.value).toBe('')
    strip().style.backgroundColor = 'rgb(1, 2, 3)'; act(() => { fireEvent.pointerDown(document.body) }); expect(stays.value).toBe('rgb(1, 2, 3)'); const [knock] = asked()
    act(() => turnRoof([9, 9, 9])); expect(held()).toBe('rgb(1, 2, 3)'); expect(colour()).toBe('rgb(1 2 3)'); expect(asked()[0]).toBe(knock); expect(strip()).toBe(only)
  })
  it('a key counts as a touch', async () => { onIOS('iPad'); vi.resetModules(); const { stays } = await import('../src/lib/roof'); strip().style.backgroundColor = 'rgb(4, 5, 6)'; fireEvent.keyDown(document.body, { key: 'a' }); expect(stays.value).toBe('rgb(4, 5, 6)') })
  it('an iPhone goes on looking', async () => {
    vi.resetModules(); const { turnRoof, stays } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'); render(<Roof />); fireEvent.pointerDown(document.body); act(() => turnRoof([9, 9, 9])); expect(colour()).toBe('rgb(9 9 9)'); expect(stays.value).toBe('')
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
      expect(`${file}${rule}${/display|visibility|opacity|clip-path|transform/.exec(body!)?.[0] ?? ''}`).toBe(`${file}${rule}`); if (/z-index|position/.test(body!)) expect(file).toBe('styles/shell.css')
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
  it('a present darkens it as it does the rest', async () => {
    const snow = film('snow', 'Snow', 'UCa', { sent: { name: 'Robin' } }); await openKids(hill({ present: { videos: 1, later: 0, from: ['Robin'] } }), { answers: { 'POST /api/kids/present': () => ({ films: [snow], sign: 'open' }) } })
    fireEvent.click(await button('A present with a video')); await waitFor(() => expect(document.querySelector('.opening')).toBeInTheDocument()); expect(colour()).toBe('color-mix(in srgb, #0e2350 62%, #8edcff)')
  })
  it('each game has its own, and the way of its levels', async () => {
    await open(); const only = strip(); await hub(); expect(colour()).toBe(document.querySelector<HTMLElement>('.own-page')!.style.getPropertyValue('--sf')); fireEvent.click(screen.getByRole('button', { name: 'Puzzle' })); const game = await screen.findByRole('region', { name: 'Puzzle' })
    expect(colour()).toBe(game.style.getPropertyValue('--back')); fireEvent.click(document.querySelector('.g-step')!); expect(document.querySelector('.g-steps')).toBeInTheDocument(); expect(colour()).toBe('#5dd88b'); expect(strip()).toBe(only)
  })
  it('is not there on other devices', async () => { offIOS(); await open(); await start('puzzle'); expect(document.querySelector('.roof, .knock')).toBeNull() })
})
