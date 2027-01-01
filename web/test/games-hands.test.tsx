/** A hand that lies on the screen while a finger plays: the finger has what it touches, and a tap of it counts. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import { useRef } from 'preact/hooks'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useHands } from '../src/games/hands'
import { useTake } from '../src/games/take'
import { buttons, games, hub, open, pass, start, type Id } from './games'

type P = [number, number]
const HAND = 9, touch = (pointerId: number, [clientX, clientY]: P, isPrimary = pointerId === HAND) => ({ pointerId, pointerType: 'touch', clientX, clientY, button: 0, isPrimary })
const down = (el: Element, id: number, p: P, first?: boolean) => fireEvent.pointerDown(el, touch(id, p, first)), move = (el: Element, id: number, p: P) => fireEvent.pointerMove(el, touch(id, p)), up = (el: Element, id: number, p: P) => fireEvent.pointerUp(el, touch(id, p))
const tap = (el: Element, id = 1, p: P = [5, 5]) => { down(el, id, p); up(el, id, p) }
// This pretend browser knows no other fingers than the first, and refuses to follow one.
beforeEach(() => { Element.prototype.setPointerCapture = () => {} })
const settle = (ms = 5) => act(() => new Promise(go => setTimeout(go, ms)))

describe('a tap beside a hand that rests', () => {
  const told = vi.fn()
  function Two() { useHands(); return <div><p>Nothing</p><button type="button" onClick={e => told('one', e.detail)}><i data-testid="inside">One</i></button><button type="button" disabled onClick={() => told('off')}><i data-testid="off">Off</i></button></div> }
  const one = () => screen.getByTestId('inside'), rest = () => down(screen.getByText('Nothing'), HAND, [400, 400])
  beforeEach(() => { told.mockClear(); render(<Two />) })
  it('counts, though the browser gives no click for it, and is not taken for a key', async () => { rest(); tap(one()); await settle(); expect(told.mock.calls).toEqual([['one', 1]]); tap(one()); await settle(); expect(told).toHaveBeenCalledTimes(2) })
  it('counts once when the browser does give one, before ours or after it', async () => { rest(); tap(one()); await settle(); fireEvent.click(one(), { detail: 1 }); expect(told).toHaveBeenCalledTimes(1); await settle(520); tap(one()); fireEvent.click(one(), { detail: 1 }); await settle(); expect(told).toHaveBeenCalledTimes(2) })
  it('alone it is left to the browser, also when something was never told to have gone', async () => { down(one(), 1, [5, 5], true); up(one(), 1, [5, 5]); await settle(); expect(told).not.toHaveBeenCalled(); rest(); down(one(), 2, [5, 5], true); up(one(), 2, [5, 5]); await settle(); expect(told).not.toHaveBeenCalled() })
  it('not a finger that goes elsewhere, nor one that stays, nor the hand itself when it goes, nor on what is off', async () => {
    rest(); down(one(), 1, [5, 5]); move(one(), 1, [60, 5]); up(one(), 1, [60, 5]); tap(screen.getByTestId('off')); await settle(); expect(told).not.toHaveBeenCalled()
    const now = vi.spyOn(performance, 'now'), t = performance.now(); down(one(), 3, [5, 5]); now.mockReturnValue(t + 2000); up(one(), 3, [5, 5]); now.mockRestore(); await settle(); expect(told).not.toHaveBeenCalled()
  })
})

describe('where one finger plays', () => {
  const did: string[] = []
  function One({ works }: { works?: boolean }) { const has = useRef<number | null>(null); useHands(); const goes = (e: PointerEvent, how: string) => { if (e.pointerId !== has.current) return; has.current = null; did.push(`${e.pointerId} ${how}`) }; return <div data-testid="one" data-one={works ? undefined : ''} onPointerDown={e => { if (has.current !== null) return; has.current = e.pointerId; did.push(`${e.pointerId} begins at ${e.clientX}`) }} onPointerMove={e => { if (e.pointerId === has.current) did.push(`${e.pointerId} at ${e.clientX}`) }} onPointerUp={e => goes(e, 'goes')} onPointerCancel={e => goes(e, 'was nothing')} /> }
  const field = () => screen.getByTestId('one'), on = (f: () => void) => { act(f) }
  beforeEach(() => { did.length = 0 })
  it('a hand that lies still makes way for a finger that moves, which begins where it came down', () => { render(<One />); on(() => down(field(), HAND, [300, 300])); on(() => down(field(), 1, [10, 10])); on(() => move(field(), 1, [14, 10])); expect(did).toEqual(['9 begins at 300']); on(() => move(field(), 1, [30, 10])); on(() => move(field(), HAND, [302, 300])); on(() => up(field(), 1, [30, 10])); expect(did).toEqual(['9 begins at 300', '9 was nothing', '1 begins at 10', '1 at 30', '1 goes']); did.length = 0; on(() => down(field(), 2, [50, 10])); on(() => move(field(), 2, [70, 10])); expect(did, 'the next one has it at once').toEqual(['2 begins at 50', '2 at 70']) })
  it('a hand that comes down later changes nothing, also when it slides along', () => { render(<One />); on(() => down(field(), 1, [10, 10], true)); on(() => move(field(), 1, [60, 10])); on(() => down(field(), 2, [300, 300])); on(() => move(field(), 2, [340, 300])); on(() => move(field(), 1, [80, 10])); on(() => up(field(), 1, [80, 10])); on(() => move(field(), 2, [380, 300])); expect(did).toEqual(['1 begins at 10', '1 at 60', '1 at 80', '1 goes']) })
  it('a tap beside a hand counts as soon as that lies there a moment', async () => { render(<One />); on(() => down(field(), HAND, [300, 300])); on(() => tap(field(), 1, [10, 10])); expect(did).toEqual(['9 begins at 300']); await settle(330); on(() => down(field(), 2, [20, 10])); on(() => up(field(), 2, [20, 10])); expect(did.slice(1)).toEqual(['9 was nothing', '2 begins at 20', '2 goes']) })
  it('a finger that has to lie still keeps it', () => { render(<One works />); on(() => down(field(), HAND, [300, 300])); on(() => down(field(), 1, [10, 10])); on(() => move(field(), 1, [60, 10])); expect(did).toEqual(['9 begins at 300']) })
})

it('a hand on one thing does not keep the other in its place', () => {
  const onDrop = vi.fn(); function Shelf() { useHands(); const { held, from } = useTake<string>({ onTap: () => {}, onDrop }); return <div class="g-field"><button type="button" {...from('olive')}>Olive</button><button type="button" {...from('corn')}>Corn</button>{held && <i data-testid="copy">{held.what}</i>}</div> }
  render(<Shelf />); const [olive, corn] = screen.getAllByRole('button') as [HTMLElement, HTMLElement]; down(olive, HAND, [5, 5]); down(corn, 1, [90, 5]); move(corn, 1, [120, 5]); expect(screen.getByTestId('copy').textContent).toBe('corn'); up(olive, HAND, [5, 5]); move(corn, 1, [150, 40]); up(corn, 1, [150, 40]); expect(onDrop.mock.calls).toEqual([['corn', { x: 150, y: 40 }]])
})

describe('in the games', () => {
  afterEach(() => { vi.useRealTimers() })
  const at = async (id: Id, level: number, what: string) => { await open(games({}, { [id]: level })); const game = await start(id); return { game, field: await waitFor(() => { const f = game.querySelector(what); expect(f).toBeTruthy(); return f! }) } }
  const ways = (game: Element): P[][] => [...game.querySelectorAll('.g-strokes path')].map(p => p.getAttribute('d')!.slice(1).split('L').map(s => s.split(' ').map(Number) as P)), now = (game: Element) => game.querySelector('.g-strokes')?.getAttribute('data-item')
  const draw = (field: Element, way: P[]) => { down(field, 1, way[0]!); for (const p of way.slice(1)) move(field, 1, p); up(field, 1, way.at(-1)!) }
  it.each([['inside the letter', 10], ['by oneself', 20]])('writing, %s: the finger writes, and the hand leaves no dot', async (_, level) => {
    const { game, field } = await at('writing', level, '.g-write'), was = now(game), all = ways(game), low = all.flat().reduce((a, b) => b[1] > a[1] ? b : a); down(field, HAND, [low[0] + 8, low[1] - 2]); draw(field, all[0]!)
    if (all.length > 1) { expect(game.querySelectorAll('.g-ink path').length).toBe(1); for (const w of ways(game).slice(1)) draw(field, w) }
    expect(now(game)).not.toBe(was)
  })
  it('drawing: what the hand left goes when the finger draws', async () => {
    const calls: string[] = [], pen = new Proxy({}, { get: (_, k) => (...a: unknown[]) => { calls.push(`${String(k)} ${a.slice(0, 2).join(' ')}`) }, set: () => true }); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
    try { const { game } = await at('drawing', 1, '.g-sheet canvas'), sheet = game.querySelector('.g-sheet canvas')!; if (sheet.getAttribute('data-draws') === null) fireEvent.click(buttons(game, '.g-tool').find(b => b.classList.contains('crayon'))!); down(sheet, HAND, [300, 300]); calls.length = 0; down(sheet, 1, [10, 10]); move(sheet, 1, [60, 10]); expect(calls.some(c => c.startsWith('clearRect'))).toBe(true); move(sheet, HAND, [303, 300]); up(sheet, HAND, [303, 300]); calls.length = 0; move(sheet, 1, [90, 40]); expect(calls.length, 'the finger goes on').toBeGreaterThan(0) } finally { vi.restoreAllMocks() }
  })
  it('on an empty sheet too, which is no level', async () => {
    await open(games({}, { drawing: 1 })); await hub(); fireEvent.click(screen.getByRole('button', { name: 'My drawings' })); fireEvent.click(await screen.findByRole('button', { name: 'An empty sheet' })); const red = (await screen.findAllByRole('radio')).find(r => r.getAttribute('aria-checked') === 'false')!
    down(document.querySelector('.g-draw')!, HAND, [300, 300]); tap(red); await settle(); expect(red.getAttribute('aria-checked')).toBe('true')
  })
  it('a picture for the puzzle is chosen with a hand on the screen', async () => { const { game } = await at('puzzle', 4, '.act-pick'), field = game.querySelector('.g-field')!; down(field, HAND, [300, 300]); tap(buttons(game, '.act-pick')[1]!.firstElementChild!); await pass(20); expect(buttons(game, '.act-pick').length).toBe(0); expect(buttons(game, '.g-carry').length).toBeGreaterThan(1); expect(within(game).getByRole('heading')).toBeTruthy() })
})
