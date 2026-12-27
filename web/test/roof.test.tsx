/** The strip along the top of an iPhone or iPad: it only names the colour that iOS paints behind the clock. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hub, open, start } from './games'
import { film, hill, openKids, time } from './kids'

const strips = () => [...document.querySelectorAll<HTMLElement>('.roof')], colours = () => strips().map(s => s.style.getPropertyValue('--roof'))
beforeEach(() => vi.stubGlobal('CSS', { supports: (what: string) => what === '-webkit-touch-callout' }))
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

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
  it('a new strip for every colour, as iOS looks only when something is laid out anew', async () => {
    vi.resetModules(); const { turnRoof } = await import('../src/lib/roof'), { Roof } = await import('../src/shell/Roof'); render(<Roof />); const [first] = strips(); expect(colours()).toEqual([''])
    act(() => turnRoof([1, 2, 3])); expect(colours()).toEqual(['rgb(1 2 3)']); expect(strips()[0]).not.toBe(first)
  })
})

it('is there too when the app could not be loaded', async () => {
  vi.resetModules(); const { NotOpened } = await import('../src/shell/Shell'); render(<NotOpened />); expect(screen.getByRole('heading', { name: 'This page could not be loaded' })).toBeInTheDocument(); expect(strips()).toHaveLength(1)
})

describe('in Kids', () => {
  const button = (name: string) => screen.findByRole('button', { name })
  it('the colour of the sky, at every hour', async () => {
    const s = await openKids(); await button('Watch The night train'); expect(colours()).toEqual(['#8edcff']); const [day] = strips()
    s.now.hill = hill({ time: time(9), sign: 'two' }); await act(async () => { await (await import('../src/kids/state')).ask() }); expect(colours()).toEqual(['#ffac7d']); expect(strips()[0]).not.toBe(day)
  })
  it('the older look has its own', async () => { await openKids(hill({ look: 'older' })); await button('Watch'); expect(colours()).toEqual(['#17184a']) })
  it('a page of its own has the colour of that page, above that of the sky', async () => {
    await openKids(); fireEvent.click(await button('Finn')); const page = document.querySelector<HTMLElement>('.own-page')!; expect(colours()).toEqual(['#8edcff', page.style.getPropertyValue('--sf')]); expect(page).toContainElement(strips()[1]!)
  })
  it('a present darkens it as it does the rest', async () => {
    const snow = film('snow', 'Snow', 'UCa', { sent: { name: 'Robin' } }); await openKids(hill({ present: { videos: 1, later: 0, from: ['Robin'] } }), { answers: { 'POST /api/kids/present': () => ({ films: [snow], sign: 'open' }) } })
    fireEvent.click(await button('A present with a video')); await waitFor(() => expect(document.querySelector('.opening')).toBeInTheDocument()); expect(colours()).toEqual(['#8edcff', 'color-mix(in srgb, #0e2350 62%, #8edcff)'])
  })
  it('each game has its own, and the way of its levels', async () => {
    await open(); await hub(); expect(colours()).toHaveLength(2); fireEvent.click(screen.getByRole('button', { name: 'Puzzle' })); const game = await screen.findByRole('region', { name: 'Puzzle' })
    expect(colours()).toEqual(['#8edcff', game.style.getPropertyValue('--back')]); fireEvent.click(document.querySelector('.g-step')!); const steps = document.querySelector<HTMLElement>('.g-steps')!; expect(steps).toContainElement(strips()[1]!); expect(colours()[1]).toMatch(/^#/)
  })
  it('is not there on other devices', async () => { vi.stubGlobal('CSS', { supports: () => false }); await open(); await start('puzzle'); expect(strips()).toEqual([]) })
})
