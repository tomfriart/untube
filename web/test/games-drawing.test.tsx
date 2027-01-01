/** Drawing whatever one likes: with what, and what the sheet can do. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { friends, STAMPS } from '../src/games/stamps'
import { draw, goes, known, MOST, nextStamp, short, type Stroke } from '../src/games/strokes'
import { SHEET } from '../src/games/pictures'
import { click, games, hub, open, pass, start } from './games'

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
/** A finger on the sheet, in points of the picture. */
const finger = (game: HTMLElement, ...way: [number, number][]) => {
  const c = game.querySelector('canvas')!; c.getBoundingClientRect = () => ({ left: 0, top: 0, width: SHEET.w, height: SHEET.h }) as DOMRect
  way.forEach(([clientX, clientY], i) => fireEvent[i ? 'pointerMove' : 'pointerDown'](c, { pointerId: 1, clientX, clientY })); fireEvent.pointerUp(c, { pointerId: 1 })
}
describe('what one draws stays when one leaves', () => {
  /** What each canvas was asked to draw. */
  const canvases = () => { const all: string[][] = [], of = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>(); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) { if (!of.has(this)) { const { did, pen } = recorder(); all.push(did); of.set(this, pen) } return of.get(this) as never }); return all }
  afterEach(() => { vi.restoreAllMocks() })
  const room = async () => { click(await screen.findByRole('button', { name: 'My drawings' })); click((await screen.findAllByRole('button', { name: 'An empty sheet' }))[0]!); return waitFor(() => screen.getByRole('region', { name: 'An empty sheet' })) }, lines = (did: string[]) => did.filter(d => !d.startsWith('clearRect'))
  it('with every tool it is drawn the same way again, piece by piece or at once', () => {
    for (const [t, n] of [['crayon', 0], ['roller', 0], ['sponge', 0], ['stamp', 3]] as const) {
      const s: Stroke = { t, c: 2, p: [], n }, live = recorder(), later = recorder(); for (let i = 0; i < 40; i++) { const at = s.p.length; if (goes(s, 100 + i * 5.3, 200 + i)) draw(live.pen, s, at) }
      draw(later.pen, JSON.parse(JSON.stringify(s)) as Stroke); expect(later.did).toEqual(live.did); expect(live.did.length).toBeGreaterThan(2); expect(s.p.length).toBe({ crayon: 48, roller: 48, sponge: 12, stamp: 2 }[t])
    }
  })
  it('a lot of it takes no more room than there is, and every line still goes from where it began to where it ended', () => {
    const one = (k: number): Stroke => ({ t: k % 2 ? 'roller' : 'crayon', c: 1, p: Array.from({ length: 2000 }, (_, i) => i + k) }); let all = Array.from({ length: 10 }, (_, k) => one(k)); const before = all; for (let i = 0; i < 3; i++) all = short(all)
    expect(all.reduce((n, s) => n + s.p.length, 0)).toBeLessThan(MOST); all.forEach((s, k) => { expect(s.p.slice(0, 2)).toEqual(before[k]!.p.slice(0, 2)); expect(s.p.slice(-2)).toEqual(before[k]!.p.slice(-2)); expect(s.p.length % 2).toBe(0) }); expect(known(all)).toBe(true)
  })
  it('anything else is not drawn', () => { for (const v of [null, {}, [null], [{ t: 'axe', c: 1, p: [] }], [{ t: 'crayon', c: 1, p: [1] }], [{ t: 'crayon', c: 1, p: ['a', 2] }]]) expect(known(v)).toBe(false); expect(nextStamp([{ t: 'stamp', c: 1, p: [1, 1] }, { t: 'crayon', c: 1, p: [1, 1] }])).toBe(1) })
  it('a level without a task: the parts, the lines, the colour and the tool', async () => {
    const all = canvases(), s = await open(games({}, { drawing: 1 })); let game = await start('drawing'); const paint = (n: number) => within(game).getAllByRole('radio')[n]!
    click(paint(3)); fireEvent.keyDown(within(game).getByRole('button', { name: 'Part 1' }), { key: 'Enter' }); click(paint(1)); click(tool(game, 'Roller')); finger(game, [40, 50], [80, 60], [120, 90]); click(tool(game, 'Stamps with friends')); finger(game, [200, 100]); finger(game, [260, 140]); await pass(20)
    const before = lines(all[0]!), part = within(game).getByRole('button', { name: /^Part 1/ }).getAttribute('aria-label'); expect(before.length).toBeGreaterThan(20)
    click(screen.getByRole('button', { name: 'Back to the games' })); click(await screen.findByRole('button', { name: 'Drawing' })); game = await screen.findByRole('region', { name: 'Drawing' }); await pass(20)
    expect(lines(all[1]!)).toEqual(before); expect(within(game).getByRole('button', { name: /^Part 1/ }).getAttribute('aria-label')).toBe(part); expect(part).toContain(','); expect(paint(1).getAttribute('aria-checked')).toBe('true'); expect(tool(game, 'Stamps with friends').getAttribute('aria-pressed')).toBe('true'); expect((tool(game, 'Ready: hang it up') as HTMLButtonElement).disabled).toBe(false)
    // Wiped, nothing of it comes back.
    click(tool(game, 'Start again')); await pass(20); click(screen.getByRole('button', { name: 'Back to the games' })); click(await screen.findByRole('button', { name: 'Drawing' })); await screen.findByRole('region', { name: 'Drawing' }); await pass(20); expect(lines(all[2] ?? [])).toEqual([]); expect(s.sent.filter(([w]) => w === 'drawing')).toEqual([])
  })
  it('an empty sheet too, until it is wiped or hangs', async () => {
    const all = canvases(), s = await open(games({}, { drawing: 1 })); await hub(); let game = await room(); expect(s.saves.sheet).toBeUndefined()
    click(tool(game, 'Sponge')); finger(game, [40, 50], [80, 60], [120, 90]); await pass(20); const before = lines(all[0]!); click(screen.getByRole('button', { name: 'Back to the games' })); await waitFor(() => expect(s.saves.sheet).toBeDefined())
    game = await room(); await pass(20); expect(lines(all[1]!)).toEqual(before); expect(before.length).toBeGreaterThan(20); expect(tool(game, 'Sponge').getAttribute('aria-pressed')).toBe('true'); expect((tool(game, 'Ready: hang it up') as HTMLButtonElement).disabled).toBe(false)
    click(tool(game, 'Start again')); click(screen.getByRole('button', { name: 'Back to the games' })); await waitFor(() => expect(s.saves.sheet).toBeUndefined()); await room(); await pass(20); expect(lines(all[2] ?? [])).toEqual([])
  })
})
describe('stamps', () => {
  it('each is another friend with a face, in the colour one has, around where the finger was', () => {
    const all = Array.from({ length: STAMPS }, (_, k) => { const { did, pen } = recorder(); friends(pen, k, 300, 200, 120, '#f2543d'); return did }); expect(new Set(all.map(d => d.join())).size).toBe(STAMPS); expect(STAMPS).toBeGreaterThan(4)
    for (const did of all) { expect(did.filter(d => d.startsWith('fill(')).length).toBeGreaterThan(2); expect(did[0]).toBe('save()'); expect(did.at(-1)).toBe('restore()'); expect(did).toContain('translate(300,200)') }
  })
})
