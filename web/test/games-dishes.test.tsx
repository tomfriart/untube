/** The dishes besides soup and pizza, from the order to the meal. */
import { act, cleanup, fireEvent, render } from '@testing-library/preact'
import type { ComponentType } from 'preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chance } from '../src/games/chance'
import { make } from '../src/games/cooking'
import type { Playing } from '../src/games/game'
import { WORDS } from '../src/games/words'
import { counter, twice, type Burger, type Cookies, type IceCream, type Pancakes, type Skewer } from '../src/games/treats'

const heard = vi.hoisted(() => [] as string[])
vi.mock('../src/games/sounds', async real => ({ ...await real<object>(), sound: (k: string) => { heard.push(k) }, works: (k: string) => { heard.push(k) }, runs: (k: string) => { heard.push(k); return () => {} } }))
const { PlayIce } = await import('../src/games/PlayIce'), { PlayBurger } = await import('../src/games/PlayBurger'), { PlayCookies } = await import('../src/games/PlayCookies'), { PlayPancakes } = await import('../src/games/PlayPancakes'), { PlaySkewer } = await import('../src/games/PlaySkewer')

const w = WORDS.en, told = { good: vi.fn(), miss: vi.fn(), earn: vi.fn(), done: vi.fn(), say: vi.fn() }, BOX = { w: 1180, h: 716 }
function at<R>(Play: ComponentType<Playing<R>>, level: number) {
  const round = make(level, chance(level)) as R, props = { round, box: BOX, w, who: 4, hint: false, idle: false, onGood: told.good, onMiss: told.miss, onEarn: told.earn, onDone: told.done, onSay: told.say, onTurn: () => {}, onSign: () => {} } as unknown as Playing<R>
  const { container } = render(<div class="g-field"><Play {...props} /></div>); return { round, field: container, button: (name: string) => [...container.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === name)! }
}
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) }), finger = (x: number, y: number) => ({ pointerId: 1, button: 0, clientX: x, clientY: y }), mid = (b: HTMLElement) => ({ x: parseFloat(b.style.left) + parseFloat(b.style.width) / 2, y: parseFloat(b.style.top) + parseFloat(b.style.height) / 2 })
const tap = (b: HTMLElement) => { const { x, y } = mid(b); fireEvent.pointerDown(b, finger(x, y)); fireEvent.pointerUp(b, finger(x, y)); fireEvent.click(b, { detail: 1 }); wait(600) }
const rub = (b: HTMLElement, times = 30) => { const { x, y } = mid(b); fireEvent.pointerDown(b, finger(x, y)); for (let i = 0; i < times; i++) fireEvent.pointerMove(b, finger(x + (i % 2 ? 40 : -40), y)); fireEvent.pointerUp(b, finger(x, y)); wait(600) }
const carry = (b: HTMLElement, x: number, y: number, more: () => void = () => {}) => { const from = mid(b); fireEvent.pointerDown(b, finger(from.x, from.y)); fireEvent.pointerMove(b, finger(from.x + 20, from.y)); fireEvent.pointerMove(b, finger(x, y)); more(); fireEvent.pointerUp(b, finger(x, y)); wait(600) }

beforeEach(() => { vi.useFakeTimers(); heard.length = 0; Object.values(told).forEach(f => f.mockClear()) })
afterEach(() => { cleanup(); vi.useRealTimers() })
const eats = (field: Element) => { expect(told.earn).toHaveBeenCalledTimes(1); wait(2500); expect(field.querySelector('.act-meal')).not.toBeNull() }

describe('ice cream', () => {
  it('first levels: a tap on each tub in the order of the picture, then the right jar', () => {
    const { round, field, button } = at<IceCream>(PlayIce, 3); expect(round.hands).toBe(false)
    const other = round.tubs.find(t => t !== round.scoops[0])!; tap(button(w.dish.flavour[other])); expect(told.miss).toHaveBeenCalledTimes(1); expect(field.querySelectorAll('.ck-cone [data-scoop]').length).toBe(round.scoops.length)
    for (const s of round.scoops) tap(button(w.dish.flavour[s])); expect(told.good).toHaveBeenCalledTimes(round.scoops.length)
    tap(button(w.dish.jar[round.jars.find(j => j !== round.strew)!])); expect(told.miss).toHaveBeenCalledTimes(2); for (let i = 0; i < 3; i++) tap(button(w.dish.jar[round.strew])); expect(heard).toContain('shaker'); eats(field)
  })
  it('later: only rubbing gives a ball, only carrying brings it to the cone, and the jar has to be shaken above it', () => {
    const { round, field, button } = at<IceCream>(PlayIce, 19); expect(round.hands).toBe(true); const X = 560, Y = 360
    for (const s of round.scoops) {
      const tub = () => button(`${w.dish.dig}: ${w.dish.flavour[s]}`); tap(tub()); expect(button(w.dish.flavour[s])).toBeUndefined(); expect(field.querySelector('.g-hand')).not.toBeNull()
      rub(tub()); const ball = button(w.dish.flavour[s]); tap(ball); expect(button(w.dish.flavour[s])).toBeDefined(); carry(ball, 1000, 700); expect(button(w.dish.flavour[s])).toBeDefined(); carry(ball, X, Y)
    }
    expect(told.good).toHaveBeenCalledTimes(round.scoops.length); const jar = button(w.dish.jar[round.strew]); tap(jar); carry(jar, X, Y); expect(told.earn).not.toHaveBeenCalled()
    carry(button(w.dish.jar[round.strew]), X, Y, () => { for (let i = 0; i < 60; i++) fireEvent.pointerMove(jar, finger(X + (i % 2 ? 40 : -40), Y)) }); eats(field)
  })
})
describe('burger', () => {
  it('first levels: the meat goes into the pan, is turned and laid on the bun; the rest in the order of the picture', () => {
    const { round, field, button } = at<Burger>(PlayBurger, 4); expect(round.hands).toBe(false)
    for (const l of round.layers) {
      tap(button(w.dish.layer[l])); if (l !== 'patty' && l !== 'egg') continue
      expect(heard).toContain('fry'); expect(told.earn).not.toHaveBeenCalled(); tap(button(w.dish.flip)); wait(3000); tap(button(w.dish.flip)); wait(3000); tap(button(w.dish.fried))
    }
    expect(told.good).toHaveBeenCalledTimes(round.layers.length); expect(told.miss).not.toHaveBeenCalled(); tap(button(w.dish.bun)); eats(field)
  })
  it('what is not next is not laid on it', () => { const { round, button } = at<Burger>(PlayBurger, 4), other = round.shelf.find(l => l !== round.layers[0])!; tap(button(w.dish.layer[other])); expect(told.miss).toHaveBeenCalledTimes(1); expect(told.good).not.toHaveBeenCalled() })
  it('later: a tap lays nothing on it and turns nothing', () => {
    const { round, field, button } = at<Burger>(PlayBurger, 20); expect(round.layers[0]).toBe('patty'); const meat = button(w.dish.layer.patty); tap(meat); expect(button(w.dish.flip)).toBeUndefined(); carry(meat, 460, 360); wait(4000)
    tap(button(w.dish.flip)); expect(button(w.dish.flip)).toBeDefined(); rub(button(w.dish.flip), 8); wait(4000); const fried = button(w.dish.fried); tap(fried); expect(told.good).not.toHaveBeenCalled(); carry(fried, 700, 360); expect(told.good).toHaveBeenCalledTimes(1); expect(field.querySelectorAll('.ck-plate [data-layer]')).toHaveLength(1)
  })
})
const hold = (b: HTMLElement, ms: number) => { const { x, y } = mid(b); fireEvent.pointerDown(b, finger(x, y)); wait(ms); fireEvent.pointerUp(b, finger(x, y)); wait(600) }
describe('skewer', () => {
  it('goes on as the order begins; another fruit does not slide on it', () => {
    const { round, field, button } = at<Skewer>(PlaySkewer, 8); expect(round.hands).toBe(false); tap(button(w.food[round.shelf.find(f => f !== round.want[0])!])); expect(told.miss).toHaveBeenCalledTimes(1)
    round.want.forEach((f, i) => { tap(button(w.food[f])); expect(field.querySelectorAll('.ck-tray + .ck-stick [data-fruit]')).toHaveLength(i + 1) }); expect(told.good).toHaveBeenCalledTimes(round.want.length); eats(field)
  })
  it('later: the order shows only how it begins, and a tap slides nothing on it', () => {
    const { round, field, button } = at<Skewer>(PlaySkewer, 24); expect(field.querySelectorAll('.g-order [data-fruit]').length).toBe(round.shown); expect(round.shown).toBeLessThan(round.want.length); tap(button(w.food[round.want[0]!])); expect(told.good).not.toHaveBeenCalled()
    for (const f of round.want) carry(button(w.food[f]), 560, 360); eats(field)
  })
})
describe('pancakes', () => {
  const cake = (b: (n: string) => HTMLElement, pour: () => void, flip: () => void, serve: () => void) => { pour(); expect(b(w.dish.flip)).toBeDefined(); wait(3000); flip(); wait(3000); serve() }
  it('first levels: a tap pours, turns and lays it on the plate; then as much fruit as is asked', () => {
    const { round, field, button } = at<Pancakes>(PlayPancakes, 7); expect(round.hands).toBe(false)
    for (let i = 0; i < round.stack; i++) cake(button, () => tap(button(w.dish.batter)), () => tap(button(w.dish.flip)), () => tap(button(w.dish.fried)))
    expect(field.querySelectorAll('.ck-plate [data-cake]')).toHaveLength(round.stack); tap(button(w.food[round.shelf.find(f => !round.want.some(a => a.food === f))!])); expect(told.miss).toHaveBeenCalledTimes(1)
    for (const a of round.want) for (let i = 0; i < a.n; i++) tap(button(w.food[a.food])); eats(field)
  })
  it('later: the jug is held above the pan until there is enough, and the pan is swiped', () => {
    const { round, button } = at<Pancakes>(PlayPancakes, 23); expect(round.hands).toBe(true); tap(button(w.dish.batter)); expect(button(w.dish.flip)).toBeUndefined(); const jug = button(w.dish.batter), [pan, plate] = twice(counter(BOX, false).work).map(a => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 })) as [{ x: number; y: number }, { x: number; y: number }]
    carry(jug, pan.x, pan.y, () => wait(400)); expect(button(w.dish.flip)).toBeUndefined(); carry(jug, pan.x, pan.y, () => wait(1500)); wait(3000); tap(button(w.dish.flip)); expect(button(w.dish.fried)).toBeUndefined(); rub(button(w.dish.flip), 8); wait(3000); carry(button(w.dish.fried), plate.x, plate.y); expect(told.good).toHaveBeenCalledTimes(1)
  })
})
describe('cookies', () => {
  const sum = (r: Cookies) => r.want.reduce((n, b) => n + b.n, 0)
  it('first levels: roll, press out, into the oven, and the icing of the picture on each', () => {
    const { round, field, button } = at<Cookies>(PlayCookies, 6); expect(round.hands).toBe(false); expect(button(w.dish.shape[round.cutters[0]!])).toBeUndefined(); for (let i = 0; i < 5; i++) tap(button(w.dish.roll))
    tap(button(w.dish.shape[round.cutters.find(c => !round.want.some(b => b.shape === c))!])); expect(told.miss).toHaveBeenCalledTimes(1); for (const b of round.want) for (let i = 0; i < b.n; i++) tap(button(w.dish.shape[b.shape])); expect(field.querySelectorAll('[data-cookie]')).toHaveLength(sum(round))
    tap(button(w.cooking.bake)); wait(3000); expect(heard).toContain('ding'); tap(button(w.dish.icing[round.icings.find(c => !round.want.some(b => b.icing === c))!])); expect(told.miss).toHaveBeenCalledTimes(2)
    for (const b of round.want) for (let i = 0; i < b.n; i++) tap(button(w.dish.icing[b.icing])); expect(told.earn).toHaveBeenCalledTimes(1); wait(2500); expect(field.querySelectorAll('.act-bite')).toHaveLength(sum(round))
  })
  it('later: rolling, pressing where the finger lets go, holding the oven, and icing by going over them', () => {
    const { round, field, button } = at<Cookies>(PlayCookies, 14); expect(round.hands).toBe(true); tap(button(w.dish.roll)); rub(button(w.dish.roll), 60); const first = round.want[0]!; tap(button(w.dish.shape[first.shape])); expect(field.querySelectorAll('[data-cookie]')).toHaveLength(0)
    for (const b of round.want) for (let i = 0; i < b.n; i++) carry(button(w.dish.shape[b.shape]), 560, 360); expect(field.querySelectorAll('[data-cookie]')).toHaveLength(sum(round))
    tap(button(w.cooking.bake)); wait(2500); expect(button(w.cooking.bake)).toBeDefined(); hold(button(w.cooking.bake), 2200); wait(3000)
    for (const b of round.want) { const tube = button(w.dish.icing[b.icing]); carry(tube, 5, 5, () => field.querySelectorAll<HTMLElement>('[data-cookie]').forEach(c => { const { x, y } = mid(c); fireEvent.pointerMove(tube, finger(x, y)) })) } eats(field)
  })
})
