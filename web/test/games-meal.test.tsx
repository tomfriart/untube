/** Who asked for it eats it: the piece that a finger takes goes along, and at the end somebody says something. */
import { act, cleanup, fireEvent, render } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Words } from '../src/games/words'

const heard = vi.hoisted(() => [] as string[])
vi.mock('../src/games/sounds', async real => ({ ...await real<object>(), sound: (kind: string) => { heard.push(kind) } }))
const { Meal, wedges } = await import('../src/games/Meal')

const w = { cooking: { bite: 'A bite', after: { burp: 'Burp!', mmm: 'Mmm!', yum: 'Yummy!' } } } as unknown as Words, FRIEND = { x: 800, y: 300 }
const said: string[] = [], done = vi.fn()
const pizza = (hands = false) => render(<div class="g-field"><Meal box={{ w: 1000, h: 600 }} w={w} who={1} eats="munch" hands={hands} idle={false} pieces={size => wedges(size, () => <i />)} onGood={() => {}} onSay={t => said.push(t)} onDone={done} /></div>).container
const slices = (at: Element) => [...at.querySelectorAll<HTMLButtonElement>('.act-bite')], names = (at: Element) => slices(at).map(s => s.dataset.name)
const down = (el: Element, x: number, y: number) => fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: x, clientY: y }), move = (x: number, y: number) => fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y }), up = (x: number, y: number) => fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y })
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => { vi.useFakeTimers(); heard.length = 0; said.length = 0; done.mockClear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('a pizza in slices', () => {
  it('each slice is one to take, and a finger only touches the slice itself', () => {
    const at = pizza(); expect(slices(at)).toHaveLength(6); expect(new Set(slices(at).map(s => s.style.clipPath)).size).toBe(6)
  })
  it('the slice under the finger goes along, and no other', () => {
    const at = pizza(), third = slices(at)[2]!; down(third, 300, 400); move(420, 380)
    expect(third.style.translate).toBe('120px -20px'); expect(slices(at).filter(s => s.style.translate)).toEqual([third])
    move(FRIEND.x, FRIEND.y); up(FRIEND.x, FRIEND.y); expect(names(at)).toEqual(['0', '1', '3', '4', '5']); expect(heard).toEqual(['munch'])
  })
  it('let go before the mouth it lies on the plate again', () => { const at = pizza(); down(slices(at)[4]!, 200, 300); move(400, 300); up(400, 300); expect(slices(at)).toHaveLength(6); expect(heard).toEqual([]) })
})
describe('all gone', () => {
  const all = () => { const at = pizza(); for (let i = 0; i < 6; i++) { fireEvent.click(slices(at)[0]!); expect(done).not.toHaveBeenCalled() } wait(5000); return heard.at(-1)! }
  it('only then it burps or says how good it was, with the words that go with it, and the level is done', () => {
    const at = pizza(); for (let i = 0; i < 5; i++) fireEvent.click(slices(at)[0]!); wait(5000); expect(new Set(heard)).toEqual(new Set(['munch'])); expect(said).toEqual([])
    fireEvent.click(slices(at)[0]!); expect(heard.at(-1)).toBe('munch'); wait(900); expect(['burp', 'mmm', 'yum']).toContain(heard.at(-1)); expect(said).toEqual([{ burp: 'Burp!', mmm: 'Mmm!', yum: 'Yummy!' }[heard.at(-1)!]]); expect(done).not.toHaveBeenCalled(); wait(4000); expect(done).toHaveBeenCalledTimes(1)
  })
  it('not always a burp: never the same twice in a row, and each of them now and then', () => {
    const ends = Array.from({ length: 24 }, () => { const end = all(); cleanup(); done.mockClear(); return end }); expect(new Set(ends)).toEqual(new Set(['burp', 'mmm', 'yum'])); ends.forEach((e, i) => { if (i) expect(e).not.toBe(ends[i - 1]) })
  })
})
describe('in later levels', () => {
  it('a tap of a finger brings nothing to the mouth, carrying does, and so do the keys', () => {
    const at = pizza(true), first = slices(at)[0]!; down(first, 300, 200); up(300, 200); fireEvent.click(first); expect(slices(at)).toHaveLength(6); expect(at.querySelector('.act-meal')!.hasAttribute('data-asks')).toBe(true)
    wait(3000); expect(at.querySelector('.act-meal')!.hasAttribute('data-asks')).toBe(false)
    down(first, 300, 200); move(FRIEND.x, FRIEND.y); up(FRIEND.x, FRIEND.y); expect(slices(at)).toHaveLength(5); fireEvent.click(slices(at)[0]!); expect(slices(at)).toHaveLength(4)
  })
})
