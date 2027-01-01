/** What cooking, racing, building and washing do that the other games do not. */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { homesOf, make as building } from '../src/games/building'
import { buttons, click, games, open, play, start, until, type Id } from './games'

const at = async (id: Id, level: number, dutch = false) => { const s = await open(games({}, { [id]: level }), dutch ? { language: 'nl' } : {}); return { s, game: await start(id, dutch) } }
const pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const middle = (b: HTMLElement) => ({ x: parseFloat(b.style.left) + parseFloat(b.style.width) / 2, y: parseFloat(b.style.top) + parseFloat(b.style.height) / 2 })
const drag = async (b: HTMLElement, to: { x: number; y: number }) => { const p = middle(b), e = (x: number, y: number) => ({ pointerId: 1, clientX: x, clientY: y, button: 0 }); fireEvent.pointerDown(b, e(p.x, p.y)); fireEvent.pointerMove(b, e(p.x + 20, p.y)); fireEvent.pointerMove(b, e(to.x, to.y)); fireEvent.pointerUp(b, e(to.x, to.y)); fireEvent.click(b); await pause(0) }
/** What is asked, as it is said: { Carrot: 2 }. */
const asked = (game: HTMLElement): Record<string, number> => Object.fromEntries([...game.querySelectorAll('.g-heaps [role=img]')].map(e => e.getAttribute('aria-label')!.split(': ')).map(([a, n]) => [a, Number(n)]))
const take = (game: HTMLElement, name: string) => within(game).getByRole('button', { name })

/** Who asked for it eats it. */
const eats = (game: HTMLElement) => until(() => { const b = game.querySelector('.act-bite'); if (b) click(b) }, 400)
const knife = (game: HTMLElement) => game.querySelector<HTMLButtonElement>('.g-cut'), order = (game: HTMLElement) => game.querySelector('.g-order')!.className, bits = (game: HTMLElement) => buttons(game, '.g-slice')
/** Takes it to the board and cuts it all the way; returns in how many pieces. */
const cut = async (game: HTMLElement, name: string) => { click(take(game, name)); await pause(0); const strips = () => game.querySelectorAll('.g-strip').length; let n = 1; for (;;) { click(knife(game)!); await pause(0); if (strips() === n) break; n = strips() } await waitFor(() => expect(game.querySelector('.g-slices, .g-slice')).toBeTruthy()); return n }
describe('soup', () => {
  const inPan = (game: HTMLElement) => game.querySelectorAll('.g-pan .g-falls').length, pieces = (game: HTMLElement) => game.querySelector<HTMLButtonElement>('.g-slices')
  it('take it, cut it, and only then it goes into the pan, all pieces at once', async () => {
    const { game } = await at('cooking', 1), [f] = Object.keys(asked(game)); expect(screen.getByRole('heading').textContent).toBe('Cut it and put it in the pan'); expect(knife(game)).toBeNull()
    click(take(game, f!)); await pause(0); expect(inPan(game)).toBe(0); expect(knife(game)!.getAttribute('aria-label')).toBe(`Cut: ${f}`); expect(game.querySelectorAll('.g-strip').length).toBe(1)
    click(knife(game)!); await pause(0); expect(game.querySelectorAll('.g-strip').length).toBe(2); await pause(600); expect(pieces(game), 'one cut is not enough').toBeNull(); expect(game.querySelectorAll('.g-strip').length).toBe(2); click(knife(game)!); await waitFor(() => expect(pieces(game)!.getAttribute('aria-label')).toBe(`${f}, in pieces`)); expect(knife(game)).toBeNull(); expect(inPan(game)).toBe(0)
    click(pieces(game)!); await pause(0); expect(inPan(game)).toBe(3); expect(pieces(game)).toBeNull()
  })
  it('a stroke of the finger over it cuts, and so does the way back; beside it nothing does', async () => {
    const { game } = await at('cooking', 41), [f] = Object.keys(asked(game)); click(take(game, f!)); await pause(0); const b = knife(game)!, m = middle(b), e = (x: number, y: number) => ({ pointerId: 1, clientX: x, clientY: y, button: 0 }), strips = () => game.querySelectorAll('.g-strip').length
    const stroke = (x: number, ...ys: number[]) => { fireEvent.pointerDown(b, e(x, ys[0]!)); for (let i = 1; i < ys.length; i++) for (let k = 1; k <= 8; k++) fireEvent.pointerMove(b, e(x, ys[i - 1]! + (ys[i]! - ys[i - 1]!) * k / 8)); fireEvent.pointerUp(b, e(x, ys.at(-1)!)); fireEvent.click(b) }
    const high = parseFloat(b.style.height) * .36; stroke(m.x - parseFloat(b.style.width) * .48, m.y - high, m.y + high); await pause(0); expect(strips()).toBe(1)
    stroke(m.x, m.y - high, m.y + high); await pause(0); expect(strips()).toBe(2); stroke(m.x, m.y - high, m.y + high, m.y - high); await pause(0); expect(strips()).toBe(4)
    // Small hands stop halfway: that is a cut too, one.
    stroke(m.x, m.y - high * .3, m.y + high * .3); await pause(0); expect(strips()).toBe(5)
  })
  it('takes only what the recipe says, as often as it says, and asks to stir when all is in', async () => {
    const { game } = await at('cooking', 9), want = asked(game), other = buttons(game, '.g-take').find(b => !(b.getAttribute('aria-label')! in want))!
    click(other); await pause(0); expect(knife(game)).toBeNull(); expect(order(game)).toMatch(/g-no/)
    for (const [f, n] of Object.entries(want)) { for (let i = 0; i < n; i++) { await cut(game, f); click(pieces(game)!); await pause(0) } if (!game.querySelector('.g-stir')) { click(take(game, f)); await pause(0); expect(knife(game), 'enough').toBeNull() } }
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Stir round and round')); expect(screen.queryByRole('dialog')).toBeNull(); await play('cooking', game); await screen.findByRole('dialog', { name: 'Yum, soup!' }, { timeout: 4000 })
  }, 20_000)
  it('is carried to the board and to the pan, and falls back beside it; straight to the pan it lands on the board', async () => {
    const { game } = await at('cooking', 1), [f, g] = Object.keys(asked(game)), pan = middle(game.querySelector<HTMLElement>('.g-pan')!), board = middle(game.querySelector<HTMLElement>('.g-board')!)
    await drag(take(game, f!), { x: 5, y: 5 }); expect(knife(game)).toBeNull(); await drag(take(game, f!), board); expect(knife(game)).toBeTruthy(); expect(game.querySelector('.g-copy')).toBeNull(); click(knife(game)!); click(knife(game)!); await waitFor(() => expect(pieces(game)).toBeTruthy())
    await drag(pieces(game)!, { x: 5, y: 5 }); expect(inPan(game)).toBe(0); expect(pieces(game)).toBeTruthy(); await drag(pieces(game)!, pan); expect(inPan(game)).toBe(3); await drag(take(game, g!), pan); expect(inPan(game)).toBe(3); expect(knife(game)).toBeTruthy()
  })
  it('one thing on the board at a time: what is not cut yet can be changed, what is cut waits there', async () => {
    const { game } = await at('cooking', 1), [f, g] = Object.keys(asked(game)); click(take(game, f!)); await pause(0); click(take(game, g!)); await pause(0); expect(knife(game)!.getAttribute('aria-label')).toBe(`Cut: ${g}`)
    click(knife(game)!); await pause(0); click(take(game, f!)); await pause(0); expect(knife(game)!.getAttribute('aria-label')).toBe(`Cut: ${g}`); expect(order(game)).not.toMatch(/g-no/)
  })
  it('a recipe that turned over can be looked at again, as often as one likes', async () => {
    const { game } = await at('cooking', 57); expect(Object.keys(asked(game)).length).toBeGreaterThan(2)
    for (let i = 0; i < 2; i++) { const eye = await screen.findByRole('button', { name: 'Look at the recipe again' }, { timeout: 5000 }); expect(asked(game)).toEqual({}); click(eye); await pause(0); expect(Object.keys(asked(game)).length).toBeGreaterThan(2) }
  }, 15_000)
  it('in Dutch', async () => { const { game } = await at('cooking', 1, true), [f] = Object.keys(asked(game)); expect(screen.getByRole('heading').textContent).toBe('Snij het en doe het in de pan'); click(take(game, f!)); await pause(0); expect(knife(game)!.getAttribute('aria-label')).toBe(`Snijden: ${f}`) })
})
describe('pizza', () => {
  const on = (game: HTMLElement) => [...game.querySelectorAll<HTMLElement>('.g-topping')]
  it('one cuts as many pieces as are asked, and each goes on by itself; the oven comes when it is right', async () => {
    const { game } = await at('cooking', 2), want = asked(game); expect(screen.queryByRole('button', { name: 'Into the oven' })).toBeNull(); let there = 0
    for (const [f, n] of Object.entries(want)) { expect(await cut(game, f)).toBe(n); expect(bits(game).map(b => b.getAttribute('aria-label'))).toEqual(Array(n).fill(`${f}, a piece`)); for (let left = n; left; left--) { click(bits(game)[0]!); await pause(0); expect(bits(game).length).toBe(left - 1); expect(on(game).length).toBe(++there) } }
    expect(game.querySelectorAll('.g-tick').length).toBe(Object.keys(want).length); click(screen.getByRole('button', { name: 'Into the oven' })); await eats(game); await screen.findByRole('dialog', { name: 'The pizza is ready!' }, { timeout: 4000 })
  })
  it('a piece is laid where the finger lets go, and not beside the pizza', async () => {
    const { game } = await at('cooking', 2), [f] = Object.keys(asked(game)), p = middle(game.querySelector<HTMLElement>('.g-pizza')!); await cut(game, f!); const n = bits(game).length; await drag(bits(game)[0]!, { x: 5, y: 5 }); expect([on(game).length, bits(game).length]).toEqual([0, n])
    await drag(bits(game)[0]!, { x: p.x + 20, y: p.y }); expect([on(game).length, bits(game).length]).toEqual([1, n - 1])
  })
  it('what is enough or not asked does not go on the board', async () => {
    const { game } = await at('cooking', 2), [f] = Object.keys(asked(game)); await cut(game, f!); while (bits(game).length) { click(bits(game)[0]!); await pause(0) } click(take(game, f!)); await pause(0); expect(knife(game)).toBeNull(); expect(order(game)).toMatch(/g-no/)
  })
  it('later the child counts itself: too much can come off again, and the oven only takes what is right', async () => {
    const { game } = await at('cooking', 26), want = Object.entries(asked(game)); expect(game.querySelector('.g-tick')).toBeNull()
    for (const [f, n] of want) for (let left = n + (f === want[0]![0] ? 1 : 0); left;) { expect(await cut(game, f)).toBe(4); for (; left && bits(game).length; left--) { click(bits(game)[0]!); await pause(0) } }
    click(screen.getByRole('button', { name: 'Into the oven' })); await pause(0); expect(order(game)).toMatch(/g-no/); await pause(1600); expect(screen.queryByRole('dialog')).toBeNull()
    click(buttons(game, '.g-topping').find(b => b.getAttribute('aria-label')!.startsWith(want[0]![0]))!); await pause(0); click(screen.getByRole('button', { name: 'Into the oven' })); await eats(game); await screen.findByRole('dialog', { name: 'The pizza is ready!' }, { timeout: 4000 })
  }, 20_000)
  it('pieces that still have to go on stay on the board until they did', async () => {
    const { game } = await at('cooking', 2), [f, g] = Object.keys(asked(game)); await cut(game, f!); const n = bits(game).length; click(take(game, g!)); await pause(0); expect(knife(game)).toBeNull(); expect(bits(game).length).toBe(n); expect(game.querySelector('[data-nudge]')).toBeTruthy(); expect(order(game)).not.toMatch(/g-no/)
  })
  it('in halves: first which piece, then where; each half has its own order', async () => {
    const { game } = await at('cooking', 34); expect(screen.getByRole('heading').textContent).toBe('Each half is different'); const sides = ['The left half', 'The right half'], place = (n: number) => buttons(game, '.g-side')[n]!
    expect(place(0).disabled).toBe(true)
    const all = sides.flatMap((side, i) => within(within(game).getByRole('region', { name: side })).getAllByRole('img').map(e => { const [f, n] = e.getAttribute('aria-label')!.split(': '); return { i, f: f!, n: Number(n) } })).sort((a, b) => a.f.localeCompare(b.f))
    for (const { i, f, n } of all) { for (let k = 0; k < n; k++) { if (!bits(game).some(b => b.getAttribute('aria-label')!.startsWith(f))) await cut(game, f); click(bits(game)[0]!); await pause(0); expect(bits(game)[0]).toHaveAttribute('aria-pressed', 'true'); click(place(i)); await pause(0) } }
    const left = on(game).map(e => middle(e).x), half = parseFloat(game.querySelector<HTMLElement>('.g-pizza')!.style.width) / 2; expect(left.some(x => x < half) && left.some(x => x > half)).toBe(true)
    click(screen.getByRole('button', { name: 'Into the oven' })); await eats(game); await screen.findByRole('dialog', {}, { timeout: 4000 })
  }, 20_000)
})
describe('counting', () => {
  const front = (game: HTMLElement) => game.querySelector<HTMLButtonElement>('.act-front')!, mood = (game: HTMLElement) => game.querySelector<HTMLElement>('.act-guest')!.dataset.mood, guest = (game: HTMLElement) => { const g = game.querySelector<HTMLElement>('.act-guest')!; return { x: parseFloat(g.style.left), y: parseFloat(g.style.top) } }
  const filled = async (dutch = false) => { const { game } = await at('counting', 1, dutch); click(game.querySelector('.act-carry.tree')!); await pause(0); return game }
  const e = (x: number, y: number) => ({ pointerId: 1, clientX: x, clientY: y, button: 0 })
  it('the basket does not go along with a finger, and a finger that goes elsewhere does nothing', async () => {
    const game = await filled(), b = front(game), m = middle(b), g = guest(game), stood = b.getAttribute('style')
    fireEvent.pointerDown(b, e(m.x, m.y)); fireEvent.pointerMove(b, e(m.x + 30, m.y)); fireEvent.pointerMove(b, e(g.x, g.y)); expect(b.getAttribute('style')).toBe(stood); expect(b.dataset.held).toBeUndefined(); expect(game.querySelector('[data-brings]')).toBeNull()
    fireEvent.pointerUp(b, e(g.x, g.y)); await pause(0); expect(mood(game)).toBe('waits'); expect(front(game).getAttribute('style')).toBe(stood)
  })
  it('a tap on the basket sends it to the friend, also when the finger slips a little', async () => {
    const game = await filled(), b = front(game), m = middle(b); fireEvent.pointerDown(b, e(m.x, m.y)); fireEvent.pointerMove(b, e(m.x + 18, m.y - 9)); fireEvent.pointerUp(b, e(m.x + 18, m.y - 9)); fireEvent.click(b); await pause(0)
    expect(mood(game)).toBe('eats'); expect(middle(front(game)).x).toBeGreaterThan(m.x); await waitFor(() => expect(game.querySelector('.act-guest .act-number')?.textContent).toBe('1'), { timeout: 3000 })
  })
  it('the arrow does the same, and so do the keys', async () => { for (const kind of ['.act-bring', '.act-front']) { const game = await filled(); click(game.querySelector(kind)!); await pause(0); expect(mood(game), kind).toBe('eats'); cleanup() } })
  it('an apple in the basket goes back for a tap, but not when it is just enough and the game helps: then it is a tap on the basket', async () => {
    const { game } = await at('counting', 4), more = () => click(game.querySelector('.act-carry.tree')!), inside = () => buttons(game, '.act-carry.apple.basket'), want = Number(game.querySelector('.act-wish b')!.textContent); more(); await pause(0); more(); await pause(0); expect(want).toBeGreaterThan(2)
    click(inside()[0]!); await pause(0); expect(inside().length).toBe(1); expect(mood(game)).toBe('waits'); while (inside().length < want) { more(); await pause(0) }
    click(inside()[0]!); await pause(0); expect(inside().length).toBe(want); expect(mood(game)).toBe('eats')
  })
  it('says to tap, in both languages', async () => { for (const [dutch, words] of [[false, /tap the basket$/], [true, /op de mand$/]] as const) { await filled(dutch); expect(screen.getByRole('heading').textContent).toMatch(words); cleanup() } })
})
describe('racing', () => {
  it('one makes the car oneself: its colour, and its wheels, which stay for the next time', async () => {
    const { game } = await at('racing', 1), pick = (name: string) => within(within(game).getByRole('radiogroup', { name: 'Which wheels?' })).getByRole('radio', { name }); expect(within(within(game).getByRole('radiogroup', { name: 'Which wheels?' })).getAllByRole('radio').map(r => r.getAttribute('aria-label'))).toEqual(['Small', 'Big', 'Flowers', 'Stars'])
    click(pick('Big')); expect(pick('Big')).toBeChecked(); expect(game.querySelector('.g-driver .g-car')!.getAttribute('data-wheels')).toBe('1'); click(pick('Flowers')); expect(game.querySelector('.g-driver .g-car')!.getAttribute('data-wheels')).toBe('2'); expect(within(game).queryByRole('button', { name: 'Horn' })).toBeNull()
    click(screen.getByRole('button', { name: 'Start' })); expect(await within(game).findByRole('button', { name: 'Horn' }, { timeout: 4000 })).toBeTruthy()
  })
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

describe('washing', () => {
  const toy = (game: HTMLElement) => game.querySelector<HTMLButtonElement>('.g-dirty')!, tools = (game: HTMLElement) => buttons(game, '.g-washer'), tool = (game: HTMLElement, name: RegExp) => within(game).getByRole('radio', { name }) as HTMLButtonElement
  const chosen = (game: HTMLElement) => tools(game).find(t => t.getAttribute('aria-checked') === 'true')?.dataset.with, calls = (game: HTMLElement) => tools(game).filter(t => t.dataset.calls !== undefined).map(t => t.dataset.with), off = (game: HTMLElement) => toy(game).querySelectorAll('canvas[data-off]').length, task = () => screen.getByRole('heading').textContent
  const on = (game: HTMLElement) => { const p = middle(toy(game)), size = parseFloat(toy(game).style.width), field = game.querySelector('.g-wash')!, e = (x: number, y: number) => ({ pointerId: 1, clientX: p.x + x * size, clientY: p.y + y * size, button: 0 }); return { field, e } }
  /** To and fro over all of the toy, as a finger does; that many times. */
  const over = (game: HTMLElement, times = 1) => { const { field, e } = on(game); for (let n = 0; n < times; n++) for (let i = 0; i <= 4; i++) for (const side of i % 2 ? [1, -1] : [-1, 1]) fireEvent.pointerMove(field, e(side * .55, i / 4 - .5)) }
  const rub = (game: HTMLElement, times = 1) => { const { field, e } = on(game); fireEvent.pointerDown(field, e(-.55, -.5)); over(game, times); fireEvent.pointerUp(field, e(0, 0)) }
  const wash = async (game: HTMLElement, name: RegExp, times = 12) => { click(tool(game, name)); rub(game, times); await pause(20) }

  it('a tool that was just taken when one goes home falls without a word', async () => {
    const wrong: unknown[] = [], note = (e: ErrorEvent) => { e.preventDefault(); wrong.push(e.error) }; addEventListener('error', note)
    const { game } = await at('washing', 1), { e } = on(game); fireEvent.pointerDown(tool(game, /^Brush/), e(0, 0)); click(screen.getByRole('button', { name: 'Back to the games' }))
    await new Promise(go => requestAnimationFrame(() => setTimeout(go, 30))); removeEventListener('error', note); expect(wrong).toEqual([])
  })
  it('one takes the brush oneself: without anything in the hand nothing comes off, and the brush calls', async () => {
    const { game } = await at('washing', 1); expect(task()).toBe('Wash it clean'); expect(tools(game).map(t => [t.dataset.with, t.disabled])).toEqual([['brush', false], ['shower', true]]); expect(chosen(game)).toBeUndefined()
    rub(game, 12); await pause(20); expect(off(game)).toBe(0); expect(calls(game)).toEqual(['brush']); expect(game.querySelector('.g-using')).toBeNull()
  })
  it('what one holds stays in the hand when its work is done; the next thing calls, and works once it is taken', async () => {
    const { s, game } = await at('washing', 1), { field, e } = on(game); fireEvent.pointerDown(tool(game, /^Brush/), e(-.55, -.5)); over(game, 12); await waitFor(() => expect(task()).toBe('Rinse off the foam'))
    expect(chosen(game)).toBe('brush'); expect(game.querySelector<HTMLElement>('.g-using')!.dataset.with).toBe('brush'); expect(calls(game)).toEqual(['shower']); expect(tool(game, /^Shower/).disabled).toBe(false)
    over(game, 12); await pause(20); expect(off(game), 'a brush does not rinse').toBe(1); fireEvent.pointerUp(field, e(0, 0)); await pause(0); expect(chosen(game)).toBe('brush'); expect(game.querySelector('.g-hand'), 'the hand shows it').toBeTruthy()
    await wash(game, /^Shower/); await screen.findByRole('dialog', { name: 'All clean!' }, { timeout: 7000 }); expect(s.sent.filter(([w]) => w === 'washing')).toEqual([['washing', { level: 1 }]])
  }, 15_000)
  it('to go over it once or twice is not enough: not with the brush, the cloth, the shower or the towel', async () => {
    const { game } = await at('washing', 4)
    for (const [i, name] of [/^Brush/, /^Cloth/, /^Shower/, /^Towel/].entries()) { click(tool(game, name)); rub(game); await pause(20); expect(off(game), `${name}`).toBe(i); rub(game, 12); await pause(20); expect(off(game), `${name}, more often`).toBe(i + 1); if (i < 3) expect(task()).toBe(['Wash it clean', 'Rinse off the foam', 'Rub it dry'][i]) }
    await screen.findByRole('dialog', {}, { timeout: 7000 })
  }, 15_000)
  it('from the twelfth level nothing calls by itself, only when one goes on with what does not help', async () => {
    const { game } = await at('washing', 14); expect(calls(game)).toEqual([]); await wash(game, /^Brush/); expect(off(game), 'only the mud').toBe(1); fireEvent.pointerUp(on(game).field, on(game).e(0, 0)); expect(chosen(game)).toBe('brush'); expect(game.querySelector('.g-hand')).toBeNull()
    rub(game, 3); await pause(20); expect(calls(game).sort()).toEqual(['cloth', 'sponge']); expect(off(game)).toBe(1); await wash(game, /^Sponge/); expect(off(game)).toBe(2); await wash(game, /^Cloth/); expect(off(game)).toBe(3); expect(tool(game, /^Shower/).disabled).toBe(false)
  })
  it('under all that mud one does not see what it is, and it does not say so either', async () => {
    const { game } = await at('washing', 10); expect(task()).toBe('What is under the mud?'); expect(toy(game).getAttribute('aria-label')).toBe('Something muddy'); click(tool(game, /^Brush/)); expect(toy(game).getAttribute('aria-label')).toBe('Something muddy: Brush, for mud')
    await play('washing', game); const said = (await screen.findByRole('dialog', {}, { timeout: 7000 })).getAttribute('aria-label')!; expect(said).toMatch(/^\S.*! All clean!$/)
  }, 30_000)
  it('three toys, one after the other, all into the box; what one holds stays the same', async () => {
    const { s, game } = await at('washing', 46), first = toy(game).getAttribute('aria-label'); expect(game.querySelectorAll('.g-in').length).toBe(0)
    for (const t of tools(game)) if (!t.disabled) { click(t); rub(game, 14); await pause(20) }
    await wash(game, /^Shower/); await wash(game, /^Towel/); await waitFor(() => expect(game.querySelectorAll('.g-in').length).toBe(1), { timeout: 5000 }); expect(chosen(game)).toBe('towel'); expect(toy(game).getAttribute('aria-label')!.split(':')[0]).not.toBe(first)
    await play('washing', game); await screen.findByRole('dialog', { name: 'All clean!' }, { timeout: 7000 }); expect(game.querySelectorAll('.g-in').length).toBe(2); expect(s.sent.filter(([w]) => w === 'washing')).toEqual([['washing', { level: 46 }]])
  }, 60_000)
  it('every word is Dutch in a Dutch profile', async () => { const { game } = await at('washing', 15, true); expect(task()).toBe('Wat zit er onder de modder?'); expect(tools(game).map(t => t.getAttribute('aria-label')).sort()).toEqual(['Borstel, voor modder', 'Doek, voor krijt', 'Douche', 'Handdoek', 'Spons, voor jam']); expect(toy(game).getAttribute('aria-label')).toBe('Iets vol modder') })
})

describe('what comes after it is made', () => {
  const task = () => screen.getByRole('heading').textContent, ended = () => screen.queryByRole('dialog')
  it('building: somebody moves in, once the lights are on and the door was opened', async () => {
    const { s, game } = await at('building', 6), windows = () => within(game).queryAllByRole('button', { name: 'Light' }), doors = () => within(game).queryAllByRole('button', { name: 'Knock' }); expect(windows().length + doors().length).toBe(0)
    const put = () => { for (let i = 0; i < 16 && buttons(game, '.g-spot').some(b => b.dataset.full === undefined); i++) for (const b of buttons(game, '.g-brick')) for (const o of buttons(game, '.g-spot[data-open]')) { if (b.dataset.placed !== undefined) break; if (b.getAttribute('aria-pressed') !== 'true') click(b); click(o) } }
    put(); await waitFor(() => expect(buttons(game, '.act-home').length).toBeGreaterThan(0)); expect(s.sent.filter(([w]) => w === 'building'), 'the level counts already').toEqual([['building', { level: 6 }]]); await pause(1500); expect(ended()).toBeNull()
    const all = buttons(game, '.act-home'); click(all[0]!); expect(all[0]!.dataset.on).toBe(''); for (const b of all.slice(1)) click(b); await screen.findByRole('dialog', { name: 'What a building!' }, { timeout: 4000 })
  }, 10_000)
  it('building: every window and every door opens; without those somebody looks out from behind the blocks, never from under a flag', () => {
    for (let l = 1; l <= 60; l++) for (let t = 0; t < 10; t++) { const { stones } = building(l, chance(l * 7919 + t)), opens = stones.filter(b => b.kind === 'window' || b.kind === 'door'), homes = homesOf(stones); if (opens.length) expect(homes, `${l}`).toEqual(opens); else { expect(homes.length, `${l}`).toBeGreaterThan(0); expect(homes.length).toBeLessThan(4); expect(homes.some(b => b.kind === 'flag')).toBe(false) } }
  })
  it.each([[1, 'soup', 'Yum, soup!'], [2, 'pizza', 'The pizza is ready!']])('cooking, level %i: who asked for it eats the %s, bite by bite, until the plate is empty', async (level, dish, says) => {
    const { game } = await at('cooking', level), bite = () => game.querySelector<HTMLButtonElement>('.act-bite'); if (dish === 'pizza') { for (let i = 0; i < 600 && !game.querySelector('.g-oven[data-calls]'); i++) { const next = game.querySelector('.g-cut') ?? buttons(game, '.g-slice')[0] ?? buttons(game, '.g-take')[i % buttons(game, '.g-take').length]!; click(next); if (next.classList.contains('g-slice')) for (const o of buttons(game, '.g-side')) if (!(o as HTMLButtonElement).disabled) click(o); await pause(8) } click(game.querySelector('.g-oven')!) } else void play('cooking', game)
    await waitFor(() => expect(bite()).toBeTruthy(), { timeout: 8000 }); expect(task()).toBe('I am hungry! Bring me a bite'); expect(ended()).toBeNull(); const left = () => Number(game.querySelector<HTMLElement>('.act-meal')!.dataset.left), n = left(); expect(n).toBeGreaterThan(3)
    if (dish === 'pizza') { await drag(bite()!, { x: 5, y: 5 }); expect(left(), 'beside the friend it stays on the plate').toBe(n) }
    for (let i = 0; i < 60 && left(); i++) { if (bite()) click(bite()!); await pause(100) } expect(left()).toBe(0); await screen.findByRole('dialog', { name: says }, { timeout: 4000 })
  }, 25_000)
  it('washing: the clean toy does what it can do, before it goes into the box', async () => {
    const { game } = await at('washing', 1), toy = () => game.querySelector<HTMLElement>('.g-dirty')!, does: Record<string, string> = { Car: 'drives', Bus: 'drives', Duck: 'swims', Fish: 'swims', Boat: 'swims', Ball: 'rolls' }, name = toy().getAttribute('aria-label')!.split(':')[0]!
    void play('washing', game); await waitFor(() => expect(toy().dataset.plays).toBe(does[name]), { timeout: 5000 }); expect(ended()).toBeNull(); await screen.findByRole('dialog', {}, { timeout: 6000 })
  }, 15_000)
})
