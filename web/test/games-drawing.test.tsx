/** Drawing whatever one likes: with what, and what the sheet can do. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { friends, STAMPS } from '../src/games/stamps'
import { click, games, hub, open, start } from './games'

afterEach(() => { vi.useRealTimers() })
const sheet = (game: HTMLElement) => game.querySelector<HTMLElement>('.g-sheet')!, tool = (game: HTMLElement, name: string) => within(game).getByRole('button', { name })
/** A pen that only writes down what it was asked to do. */
const recorder = () => { const did: string[] = []; return { did, pen: new Proxy({} as CanvasRenderingContext2D, { get: (_, k) => (...a: unknown[]) => { did.push(`${String(k)}(${a.join()})`) }, set: () => true }) } }

describe('drawing', () => {
  it('without a task: a crayon, a sponge, a roller and stamps, one at a time; a tap only colours a part with the paint', async () => {
    await open(games({}, { drawing: 1 })); const game = await start('drawing'), names = ['Fill a part', 'Draw', 'Sponge', 'Roller', 'Stamps with friends'], on = () => names.filter(n => tool(game, n).getAttribute('aria-pressed') === 'true')
    expect(on()).toEqual(['Fill a part']); expect(sheet(game).querySelector('canvas')!.hasAttribute('data-draws')).toBe(false); for (const n of names.slice(1)) { click(tool(game, n)); expect(on()).toEqual([n]); expect(sheet(game).querySelector('canvas')!.hasAttribute('data-draws')).toBe(true) }
  })
  it('it dances when one likes, and then lies still again', async () => {
    await open(games({}, { drawing: 1 })); const game = await start('drawing'); vi.useFakeTimers(); expect(sheet(game).dataset.dances).toBeUndefined(); click(tool(game, 'Let it dance')); expect(sheet(game).dataset.dances).toBe(''); await act(async () => { vi.advanceTimersByTime(6000) }); expect(sheet(game).dataset.dances).toBeUndefined()
  })
  it('an empty sheet has the same things, without the paint for parts', async () => {
    await open(games({}, { drawing: 1 })); await hub(); click(screen.getByRole('button', { name: 'My drawings' })); click((await screen.findAllByRole('button', { name: 'An empty sheet' }))[0]!); const game = (await waitFor(() => screen.getByRole('region', { name: 'An empty sheet' }))) as HTMLElement
    for (const n of ['Draw', 'Sponge', 'Roller', 'Stamps with friends', 'Let it dance']) expect(tool(game, n)).toBeTruthy(); expect(within(game).queryByRole('button', { name: 'Fill a part' })).toBeNull()
  })
  it('a finished picture dances before it hangs up', async () => {
    await open(games({}, { drawing: 8 })); const game = await start('drawing'), parts = () => [...game.querySelectorAll<HTMLElement>('.g-part')], paints = () => within(game).getAllByRole('radio')
    for (const c of paints()) { click(c); for (const p of parts()) if (c.getAttribute('aria-label')!.toLowerCase() === p.getAttribute('aria-label')!.split(', ')[1]) fireEvent.keyDown(p, { key: 'Enter' }); await act(async () => {}) }
    await waitFor(() => expect(sheet(game).dataset.dances).toBe('')); expect(screen.queryByRole('dialog')).toBeNull(); await screen.findByRole('dialog', {}, { timeout: 5000 })
  }, 10_000)
})
describe('stamps', () => {
  it('each is another friend with a face, in the colour one has, around where the finger was', () => {
    const all = Array.from({ length: STAMPS }, (_, k) => { const { did, pen } = recorder(); friends(pen, k, 300, 200, 120, '#f2543d'); return did }); expect(new Set(all.map(d => d.join())).size).toBe(STAMPS); expect(STAMPS).toBeGreaterThan(4)
    for (const did of all) { expect(did.filter(d => d.startsWith('fill(')).length).toBeGreaterThan(2); expect(did[0]).toBe('save()'); expect(did.at(-1)).toBe('restore()'); expect(did).toContain('translate(300,200)') }
  })
})
