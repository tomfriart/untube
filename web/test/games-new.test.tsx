/** What cooking, racing and building do that the other games do not. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { buttons, click, games, open, play, start, type Id } from './games'

const at = async (id: Id, level: number, dutch = false) => { const s = await open(games({}, { [id]: level }), dutch ? { language: 'nl' } : {}); return { s, game: await start(id, dutch) } }
const pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const middle = (b: HTMLElement) => ({ x: parseFloat(b.style.left) + parseFloat(b.style.width) / 2, y: parseFloat(b.style.top) + parseFloat(b.style.height) / 2 })
const drag = async (b: HTMLElement, to: { x: number; y: number }) => { const p = middle(b), e = (x: number, y: number) => ({ pointerId: 1, clientX: x, clientY: y, button: 0 }); fireEvent.pointerDown(b, e(p.x, p.y)); fireEvent.pointerMove(b, e(p.x + 20, p.y)); fireEvent.pointerMove(b, e(to.x, to.y)); fireEvent.pointerUp(b, e(to.x, to.y)); fireEvent.click(b); await pause(0) }
/** What is asked, as it is said: { Carrot: 2 }. */
const asked = (game: HTMLElement): Record<string, number> => Object.fromEntries([...game.querySelectorAll('.g-heaps [role=img]')].map(e => e.getAttribute('aria-label')!.split(': ')).map(([a, n]) => [a, Number(n)]))
const take = (game: HTMLElement, name: string) => within(game).getByRole('button', { name })

describe('soup', () => {
  it('takes only what the recipe says, as often as it says, and asks to stir when all is in', async () => {
    const { game } = await at('cooking', 1), want = asked(game), other = buttons(game, '.g-take').find(b => !(b.getAttribute('aria-label')! in want))!, inPan = () => game.querySelectorAll('.g-pan .g-falls').length
    click(other); await pause(0); expect(inPan()).toBe(0); expect(game.querySelector('.g-order')!.className).toMatch(/g-no/)
    const [one, ...rest] = Object.entries(want); for (let i = 0; i < one![1] + 2; i++) click(take(game, one![0])); await pause(0); expect(inPan()).toBe(one![1])
    expect(screen.getByRole('heading').textContent).toBe('Put it in the pan'); for (const [f, n] of rest) for (let i = 0; i < n; i++) click(take(game, f)); await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Stir round and round'))
    expect(screen.queryByRole('dialog')).toBeNull(); await play('cooking', game); await screen.findByRole('dialog', { name: 'Yum, soup!' }, { timeout: 4000 })
  })
  it('is carried to the pan, and falls back beside it', async () => {
    const { game } = await at('cooking', 1), [f] = Object.keys(asked(game)), pan = middle(game.querySelector<HTMLElement>('.g-pan')!), inPan = () => game.querySelectorAll('.g-pan .g-falls').length
    await drag(take(game, f!), { x: 5, y: 5 }); expect(inPan()).toBe(0); await drag(take(game, f!), pan); expect(inPan()).toBe(1); expect(game.querySelector('.g-copy')).toBeNull()
  })
  it('a recipe that turned over can be looked at again, as often as one likes', async () => {
    const { game } = await at('cooking', 59); expect(Object.keys(asked(game)).length).toBeGreaterThan(2)
    for (let i = 0; i < 2; i++) { const eye = await screen.findByRole('button', { name: 'Look at the recipe again' }, { timeout: 5000 }); expect(asked(game)).toEqual({}); click(eye); await pause(0); expect(Object.keys(asked(game)).length).toBeGreaterThan(2) }
  }, 15_000)
})
describe('pizza', () => {
  it('first says when it is enough; the oven comes when it is right', async () => {
    const { game } = await at('cooking', 2), want = asked(game), on = () => game.querySelectorAll('.g-topping').length; expect(screen.queryByRole('button', { name: 'Into the oven' })).toBeNull()
    for (const [f, n] of Object.entries(want)) for (let i = 0; i < n + 2; i++) { click(take(game, f)); await pause(0) } expect(on()).toBe(Object.values(want).reduce((a, b) => a + b, 0)); expect(game.querySelectorAll('.g-tick').length).toBe(Object.keys(want).length)
    click(screen.getByRole('button', { name: 'Into the oven' })); await screen.findByRole('dialog', { name: 'The pizza is ready!' }, { timeout: 4000 })
  })
  it('later the child counts itself: too much can come off again, and the oven only takes what is right', async () => {
    const { game } = await at('cooking', 20), want = Object.entries(asked(game)), on = () => buttons(game, '.g-topping'); expect(game.querySelector('.g-tick')).toBeNull()
    for (const [f, n] of want) for (let i = 0; i < n + (f === want[0]![0] ? 1 : 0); i++) { click(take(game, f)); await pause(0) }
    click(screen.getByRole('button', { name: 'Into the oven' })); await pause(0); expect(game.querySelector('.g-order')!.className).toMatch(/g-no/); await pause(1600); expect(screen.queryByRole('dialog')).toBeNull()
    click(on().find(b => b.getAttribute('aria-label')!.startsWith(want[0]![0]))!); await pause(0); click(screen.getByRole('button', { name: 'Into the oven' })); await screen.findByRole('dialog', { name: 'The pizza is ready!' }, { timeout: 4000 })
  })
  it('in halves: first what, then where; each half has its own order', async () => {
    const { game } = await at('cooking', 40); expect(screen.getByRole('heading').textContent).toBe('Each half is different'); const sides = ['The left half', 'The right half'], place = (n: number) => buttons(game, '.g-side')[n]!
    expect(place(0).disabled).toBe(true)
    for (const [i, side] of sides.entries()) for (const e of within(within(game).getByRole('region', { name: side })).getAllByRole('img')) { const [f, n] = e.getAttribute('aria-label')!.split(': '); for (let k = 0; k < Number(n); k++) { click(take(game, f!)); await pause(0); click(place(i)); await pause(0) } }
    const left = [...game.querySelectorAll<HTMLElement>('.g-topping')].map(e => middle(e).x), half = parseFloat(game.querySelector<HTMLElement>('.g-pizza')!.style.width) / 2; expect(left.some(x => x < half) && left.some(x => x > half)).toBe(true)
    click(screen.getByRole('button', { name: 'Into the oven' })); await screen.findByRole('dialog', {}, { timeout: 4000 })
  })
})
describe('racing', () => {
  it('waits for the light, with a car of its own choice', async () => {
    const { game } = await at('racing', 1), lanes = () => buttons(game, '.g-lanes button'); expect(lanes().every(b => b.disabled)).toBe(true)
    click(screen.getByRole('radio', { name: 'Car 3' })); expect(screen.getByRole('radio', { name: 'Car 3' })).toBeChecked(); click(screen.getByRole('button', { name: 'Start' })); await waitFor(() => expect(lanes().every(b => !b.disabled)).toBe(true), { timeout: 4000 }); expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(lanes()[1]).toHaveAttribute('aria-pressed', 'true'); click(lanes()[0]!); await waitFor(() => expect(lanes()[0]).toHaveAttribute('aria-pressed', 'true')); fireEvent.keyDown(window, { key: 'ArrowDown' }); fireEvent.keyDown(window, { key: 'ArrowDown' }); fireEvent.keyDown(window, { key: 'ArrowDown' }); await waitFor(() => expect(lanes()[2]).toHaveAttribute('aria-pressed', 'true'))
  })
  it.each([[20, 'Through the gate of this colour'], [30, 'Through the gate with this shape'], [40, 'Count the dots'], [55, 'How much is it?']] as const)('level %i: %s', async (level, words) => { await at('racing', level); expect(screen.getByRole('heading').textContent).toBe(words) })
})
describe('building', () => {
  it('a block does not hang in the air, and goes where it looks the same', async () => {
    const { game } = await at('building', 1), spot = (n: number) => buttons(game, '.g-spot')[n]!, spots = buttons(game, '.g-spot'), high = spots.findIndex(b => b.dataset.open === undefined), low = spots.findIndex(b => b.dataset.open !== undefined), is = (i: number) => buttons(game, '.g-brick').find(b => b.getAttribute('aria-label') === spots[i]!.getAttribute('aria-label')!.split(': ')[1])!
    const up = is(high), down = is(low); await drag(up, middle(spot(high))); expect(up.dataset.placed).toBeUndefined(); expect(up.dataset.wrong).toBeUndefined()
    await drag(down, middle(spot(low))); expect(down.dataset.placed).toBe('')
  })
  it('without the places drawn nothing says where; more blocks come as they are used', async () => {
    const { game } = await at('building', 40); expect(buttons(game, '.g-spot').every(b => b.classList.contains('plain'))).toBe(true); const lies = () => buttons(game, '.g-brick').filter(b => b.dataset.placed === undefined).length, was = lies(); expect(was).toBeLessThan(13); await play('building', game); await screen.findByRole('dialog', { name: 'What a building!' }, { timeout: 4000 })
  })
  it('some do not belong, and stay where they are', async () => { const { game } = await at('building', 60); await play('building', game); await screen.findByRole('dialog', {}, { timeout: 4000 }); expect(buttons(game, '.g-brick').filter(b => b.dataset.placed === undefined).length).toBe(3) }, 30_000)
})
describe('building freely', () => {
  const freely = async (more = {}) => { const s = await open(games(more)); const game = await start('building'); click(within(game).getByRole('button', { name: 'Build whatever you like' })); return { s, free: await screen.findByRole('region', { name: 'Build whatever you like' }) } }, stand = () => [...document.querySelectorAll<HTMLElement>('.g-loose')]
  it('blocks in any colour, on each other; a tap gives one that stands there the colour, and Delete takes it away', async () => {
    const { free } = await freely(); click(within(free).getByRole('radio', { name: 'Blue' })); click(within(free).getByRole('button', { name: 'Door' })); await waitFor(() => expect(stand().map(b => b.getAttribute('aria-label'))).toEqual(['Door, blue']))
    const door = stand()[0]!; await drag(within(free).getAllByRole('button', { name: 'Roof' })[0]!, { x: middle(door).x, y: parseFloat(door.style.top) - 40 }); await waitFor(() => expect(stand().length).toBe(2)); expect(parseFloat(stand()[1]!.style.top)).toBeCloseTo(parseFloat(door.style.top) - parseFloat(stand()[1]!.style.height), 0)
    click(within(free).getByRole('radio', { name: 'Red' })); click(stand()[1]!); await waitFor(() => expect(stand()[1]!.getAttribute('aria-label')).toBe('Roof, red')); fireEvent.keyDown(stand()[0]!, { key: 'Delete' }); await waitFor(() => expect(stand().map(b => b.getAttribute('aria-label'))).toEqual(['Roof, red']))
  })
  it('stays for the next time, for this child only, until it is knocked down', async () => {
    const { free } = await freely(); for (const b of ['Block', 'Window', 'Arch']) { const was = localStorage.getItem('kids_buildings'); click(within(free).getAllByRole('button', { name: b })[0]!); expect(localStorage.getItem('kids_buildings'), 'kept at once').not.toBe(was); await pause(0) } click(screen.getByRole('button', { name: 'Back to the games' })); await screen.findByRole('heading', { name: 'What shall we play?' })
    const kept = JSON.parse(localStorage.getItem('kids_buildings')!) as Record<string, unknown[]>; expect(Object.values(kept).map(b => b.length)).toEqual([3])
    click(screen.getByRole('button', { name: 'Building' })); click(await screen.findByRole('button', { name: 'Build whatever you like' })); await waitFor(() => expect(stand().length).toBe(3)); click(screen.getByRole('button', { name: 'Knock it down' })); await waitFor(() => expect(stand().length).toBe(0), { timeout: 3000 }); await waitFor(() => expect(Object.values(JSON.parse(localStorage.getItem('kids_buildings')!) as object)).toEqual([[]]))
  })
  it('something odd that was kept is not used', async () => { localStorage.setItem('kids_buildings', JSON.stringify({ 4: [{ id: 1, kind: 99, hue: 0, col: 0, row: 0 }] })); await freely(); expect(stand()).toEqual([]) })
  it('can be reached from all levels too', async () => { await open(); const game = await start('building'); click(within(game).getByRole('button', { name: /^All levels/ })); click(await screen.findByRole('button', { name: 'Build whatever you like' })); await screen.findByRole('radio', { name: 'Blue' }) })
})
it('a finger that moves over a game is no scrolling: otherwise the browser leaves out the next tap', async () => { const { game } = await at('shapes', 1), move = new Event('touchmove', { bubbles: true, cancelable: true }); game.querySelector('.g-field button')!.dispatchEvent(move); expect(move.defaultPrevented).toBe(true) })
