/** Writing with a finger: along the road, inside the letter, by oneself, and what happens when it does not work out. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { glyph } from '../src/games/letters'
import { buttons, click, games, open, start, type Id } from './games'

type P = [number, number]
const ways = (game: Element): P[][] => [...game.querySelectorAll('.g-strokes path')].map(p => p.getAttribute('d')!.slice(1).split('L').map(s => s.split(' ').map(Number) as P))
const pad = (game: Element) => game.querySelector('.g-write')!
const stroke = (game: Element, way: P[], shift: P = [0, 0]) => { const at = (p: P) => ({ pointerId: 1, clientX: p[0] + shift[0], clientY: p[1] + shift[1] }); fireEvent.pointerDown(pad(game), at(way[0]!)); for (const p of way.slice(1)) fireEvent.pointerMove(pad(game), at(p)); fireEvent.pointerUp(pad(game), at(way.at(-1)!)) }
const letter = (game: Element, shift?: P) => { for (const w of ways(game)) stroke(game, w, shift) }
const inked = (game: Element): P[] => [...game.querySelectorAll('.g-ink path')].flatMap(p => p.getAttribute('d')!.slice(1).split('L').map(s => s.split(' ').map(parseFloat) as P))
const now = (game: Element) => game.querySelector('.g-strokes')?.getAttribute('data-item')
const at = async (id: Id, level: number, more: object = {}) => { const s = await open(games({}, { [id]: level }), more), game = await start(id); await waitFor(() => expect(pad(game)).toBeTruthy()); return { s, game } }

describe('numbers', () => {
  it('one digit after the other, and both numbers of the level', async () => {
    const { s, game } = await at('numbers', 30); expect(screen.getByRole('heading').textContent).toBe('Write the numbers'); const seen: (string | null | undefined)[] = []
    for (let i = 0; i < 4; i++) { seen.push(now(game)); letter(game); await act(() => new Promise(r => setTimeout(r, 750))) }
    expect(seen).toEqual(['3', '9', '4', '0']); await screen.findByRole('dialog', { name: 'You write so well!' }, { timeout: 4000 }); expect(s.sent.filter(([w]) => w === 'numbers')).toEqual([['numbers', { level: 30 }]])
  }, 15_000) // plays a whole level, which takes over four seconds
  it('by heart: above it only until the first stroke, for each of the two', async () => {
    const { game } = await at('numbers', 60), shown = () => !!game.querySelector('.g-sample'), nines = ways(game); expect(shown()).toBe(true); stroke(game, nines[0]!.slice(0, 8)); expect(shown()).toBe(false); click(within(game).getByRole('button', { name: 'Start again' })); letter(game); expect(now(game)).toBe('9'); expect(shown()).toBe(false); letter(game)
    await waitFor(() => expect(now(game)).toBe('1'), { timeout: 2000 }); expect(shown()).toBe(true)
  })
  it('a 3 is not an 8: the child may go on, or begin again', async () => {
    const { game } = await at('numbers', 51); expect(now(game)).toBe('8'); const eight = ways(game).flat(), of = glyph('8').strokes.flat(), k = (Math.max(...eight.map(p => p[1])) - Math.min(...eight.map(p => p[1]))) / (Math.max(...of.map(p => p[1])) - Math.min(...of.map(p => p[1]))), x = eight[0]![0] - of[0]![0] * k, y = eight[0]![1] - of[0]![1] * k
    const three = glyph('3').strokes.map(w => w.map(([a, b]): P => [x + a * k, y + b * k])); for (const w of three) stroke(game, w); expect(now(game)).toBe('8'); click(within(game).getByRole('button', { name: 'Start again' })); letter(game); expect(now(game)).toBe('1')
  })
})

describe('its name', () => {
  it('assisted: the pencil only goes along the letters, one after the other, and then the level is done', async () => {
    const { s, game } = await at('name', 1); expect(pad(game).getAttribute('data-help')).toBe('road'); expect(screen.getByRole('heading').textContent).toBe('Write your name'); expect(now(game)).toBe('F')
    stroke(game, [[5, 5], [9, 9]]); expect(now(game)).toBe('F') // beside it nothing happens
    letter(game); expect(now(game)).toBe('I'); letter(game); letter(game); expect(now(game)).toBe('N'); letter(game)
    await screen.findByRole('dialog', { name: 'You write so well!' }, { timeout: 4000 }); expect(s.sent.filter(([w]) => w === 'name')).toEqual([['name', { level: 1 }]])
  })
  it('then by oneself, but the ink does not leave the letter', async () => {
    const { game } = await at('name', 4); expect(pad(game).getAttribute('data-help')).toBe('inside')
    const all = ways(game).flat(); stroke(game, ways(game)[0]!, [70, 0])
    expect(inked(game).length).toBeGreaterThan(5); for (const [x, y] of inked(game)) expect(Math.min(...all.map(p => Math.hypot(p[0] - x, p[1] - y)))).toBeLessThan(22); click(within(game).getByRole('button', { name: 'Start again' })); expect(inked(game)).toEqual([])
    letter(game, [6, 4]); expect(now(game)).toBe('I')
  })
  it('then one can go outside, and a letter that is a little beside it counts', async () => { const { game } = await at('name', 7); expect(pad(game).getAttribute('data-help')).toBe('over'); const [down] = ways(game); stroke(game, down!, [90, 0]); expect(Math.max(...inked(game).map(p => p[0]))).toBeGreaterThan(down![0]![0] + 80); click(within(game).getByRole('button', { name: 'Start again' })); letter(game, [14, -10]); expect(now(game)).toBe('I') })
  it('less and less is shown: dots, where to begin, only lines with the name above them, and by heart', async () => {
    const seen: [string | null, boolean, string][] = []
    for (const level of [13, 16, 18, 20]) { document.body.innerHTML = ''; const { game } = await at('name', level); seen.push([pad(game).getAttribute('data-help'), !!game.querySelector('.g-sample'), screen.getByRole('heading').textContent!]); if (level === 20) { letter(game); expect(game.querySelector('.g-sample'), 'gone after the first letter').toBeNull(); expect(now(game)).toBe('I') } }
    expect(seen).toEqual([['dots', true, 'Write your name'], ['starts', true, 'Write your name'], ['lines', true, 'Write your name'], ['memory', true, 'Write your name by heart']])
  })
  it('what does not become the letter goes, and there is more help, until it works', async () => {
    const { game } = await at('name', 18), scribble = () => { for (let i = 0; i < 9 && game.querySelector('.g-write'); i++) { const before = pad(game).getAttribute('data-help'); stroke(game, [[300, 200 + i * 9], [340, 260 + i * 9]]); if (pad(game).getAttribute('data-help') !== before) return } }
    const seen = [pad(game).getAttribute('data-help')]; for (let i = 0; i < 4; i++) { scribble(); seen.push(pad(game).getAttribute('data-help')); await act(() => new Promise(go => setTimeout(go, 20))) }
    expect(seen.slice(0, 4)).toEqual(['lines', 'starts', 'dots', 'over']); letter(game); expect(now(game)).toBe('I'); expect(pad(game).getAttribute('data-help')).toBe('lines')
  })
  it('joined-up after the capital, in one go', async () => { const { game } = await at('name', 47); expect(now(game)).toBe('F'); letter(game); expect(now(game)).toBe('inn') })
})
describe('letters', () => {
  it('the capital, then the small letter; a second finger does nothing', async () => { const { game } = await at('writing', 20); expect(now(game)).toMatch(/^[A-Z]$/); const big = now(game)!, [first] = ways(game); fireEvent.pointerDown(pad(game), { pointerId: 1, clientX: first![0]![0], clientY: first![0]![1] }); fireEvent.pointerDown(pad(game), { pointerId: 2, clientX: 3, clientY: 3 }); fireEvent.pointerUp(pad(game), { pointerId: 2, clientX: 3, clientY: 3 }); fireEvent.pointerUp(pad(game), { pointerId: 1, clientX: first![0]![0], clientY: first![0]![1] }); click(within(game).getByRole('button', { name: 'Start again' })); letter(game); expect(now(game)).toBe(big.toLowerCase()) })
  it('says which letter there is, and what to do, in Dutch too', async () => { const { game } = await at('writing', 1); expect(buttons(game, '.g-pen').map(b => b.getAttribute('aria-label'))).toEqual(['Hold the pencil and follow the arrows']); document.body.innerHTML = ''; await open(games({}, { writing: 60 }), { language: 'nl' }); await start('writing', true); expect(screen.getByRole('heading').textContent).toBe('Schrijf het woord') })
})
describe('a letter and its word', () => {
  it('a wrong picture says its word and stays, the right one brings the next', async () => {
    await open(games({}, { first: 21 })); const game = await start('first'), cards = () => buttons(game, '.g-word-card'), letter = game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!, wrong = cards().find(b => b.getAttribute('aria-label')![0]!.toLowerCase() !== letter)!, right = cards().find(b => b.getAttribute('aria-label')![0]!.toLowerCase() === letter)!
    expect(game.querySelectorAll('.g-reads').length).toBe(0); click(wrong); expect(wrong.querySelector('.g-reads')).toBeTruthy(); click(right); expect(right.dataset.right).toBe('true'); expect(right.querySelector('.g-reads')).toBeTruthy()
    await waitFor(() => expect(game.querySelectorAll('.g-turns [data-on]').length).toBe(1)); await waitFor(() => expect(cards().some(b => b.dataset.right)).toBe(false), { timeout: 3000 })
  })
  it('a word gets its letters in their order', async () => {
    await open(games({}, { first: 51 })); const game = await start('first'), boxes = () => game.querySelectorAll('.g-boxes [data-empty]').length, n = boxes(), all = buttons(game, '.g-choice'); expect(n).toBe(all.length); expect(n).toBeGreaterThan(2)
    for (let i = 0; i < n * n && boxes(); i++) click(all[i % n]!); expect(boxes()).toBe(0); expect(all.every(b => b.disabled)).toBe(true)
  })
})
