/** Adding up: the levels, how it lies on every screen, counting by tapping, choosing the answer and writing it. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { FORMS } from '../src/games/digits'
import type { Road } from '../src/games/roads'
import { laySums, make, total } from '../src/games/sums'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3].map(t => ({ l, r: make(l, chance(l * 100 + t)) })))
describe('the levels', () => {
  it('first the answer is chosen, and from level 30 the child writes it', () => { for (const { l, r } of rounds) { expect(r.writes, `level ${l}`).toBe(l >= 30); for (const s of r.sums) { if (r.writes) { expect(s.choices).toEqual([]); continue } expect(s.choices).toContain(total(s)); expect(new Set(s.choices).size).toBe(s.choices.length); expect(s.choices.length).toBe(l < 4 ? 2 : l < 15 ? 3 : 4); expect(Math.min(...s.choices)).toBeGreaterThan(0) } } })
  it('to 5, to 10, one group only as a number, written, three groups, and to 20', () => {
    for (const { l, r } of rounds) for (const s of r.sums) {
      const n = total(s); expect(s.parts.length, `level ${l}`).toBe(l > 40 && l < 51 ? 3 : 2); expect(Math.min(...s.parts)).toBeGreaterThan(0); expect(Math.max(...s.parts)).toBeLessThanOrEqual(l > 50 ? 10 : 9)
      const [low, high] = l < 11 ? [2, 5] : l < 21 ? [4, 10] : l < 30 ? [4, 10] : l < 41 ? [3, 9] : l < 51 ? [4, 9] : [10, 20]; expect(n).toBeGreaterThanOrEqual(low); expect(n).toBeLessThanOrEqual(high)
      expect(s.box >= 0, `level ${l}`).toBe(l > 20 && l < 30 || l > 55 && n < 16); if (s.box >= 0) { expect(s.parts[s.box]).toBeLessThanOrEqual(5); expect(s.parts[s.box]).toBeGreaterThan(1) }
    }
  })
  it('they get larger, and the same sum does not come twice after each other', () => { const most = LEVELS.map(l => Math.max(...rounds.filter(r => r.l === l).flatMap(({ r }) => r.sums.map(total)))); expect([most[0]! <= 3, most[9], most[19], most[39], most[59]]).toEqual([true, 5, 10, 9, 20]); for (const { r } of rounds) for (let i = 1; i < r.sums.length; i++) expect(r.sums[i]!.parts).not.toEqual(r.sums[i - 1]!.parts) })
  it('on every screen a finger can tap all of it, inside its place, and write', () => {
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const { l, r } of rounds) for (const s of r.sums) {
      const lay = laySums({ w, h }, s, r.writes), where = `${name}, level ${l}, ${s.parts}`; expect(lay.size, where).toBeGreaterThanOrEqual(40)
      lay.plates.forEach((p, i) => { for (let k = 0; k < s.parts[i]!; k++) { const q = p.at(k); expect(q.x - lay.size / 2, where).toBeGreaterThanOrEqual(p.x - 1); expect(q.x + lay.size / 2, where).toBeLessThanOrEqual(p.x + p.w + 1); expect(q.y - lay.size / 2, where).toBeGreaterThanOrEqual(p.y - 1); expect(q.y + lay.size / 2, where).toBeLessThanOrEqual(p.y + p.h + 1) } })
      for (const c of lay.cards) expect(c.size, where).toBeGreaterThanOrEqual(64); for (const p of lay.slates) { expect(Math.min(p.w, p.h), where).toBeGreaterThanOrEqual(130); expect(p.x + p.w).toBeLessThanOrEqual(w); expect(p.y + p.h).toBeLessThanOrEqual(h) }
      expect([lay.cards.length, lay.slates.length], where).toEqual(r.writes ? [0, `${total(s)}`.length] : [s.choices.length, 0])
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { sums: level }), more), game = await start('sums', 'language' in more); return { s, game, told: () => s.sent.filter(([w]) => w === 'signs').flatMap(([, b]) => (b as { signs: unknown[] }).signs) } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const want = (game: Element) => [...game.querySelectorAll('[data-part]')].reduce((n, p) => n + Number((p as HTMLElement).dataset.part), 0), cards = (game: Element) => buttons(game, '.sum-card'), number = (b: Element) => Number(b.getAttribute('aria-label'))
/** Writes this digit in the middle of a slate. */
const writes = (slate: HTMLElement, ways: Road[]) => { const [x, y, w, h] = ['left', 'top', 'width', 'height'].map(k => parseFloat(slate.style.getPropertyValue(k))) as [number, number, number, number], k = Math.min(w, h) * .6; for (const way of ways) { const p = ([a, b]: readonly [number, number]) => ({ pointerId: 1, button: 0, clientX: x + w * .3 + a * k, clientY: y + h * .15 + b * k }); fireEvent.pointerDown(slate, p(way[0]!)); for (const q of way) fireEvent.pointerMove(slate, p(q)); fireEvent.pointerUp(slate, p(way.at(-1)!)) } }
const digit = (d: number) => FORMS[d]![0]!, slates = (game: Element) => buttons(game, '.sum-slate')

describe('choosing', () => {
  it('a tap counts, and the right card brings everybody together', async () => {
    const { s, game } = await at(8), n = want(game), all = buttons(game, '.sum-one'); expect(task()).toBe('How many are there together?'); expect(all.length).toBe(n); click(all[1]!); click(all[0]!); click(all[1]!); expect(all.slice(0, 2).map(b => b.querySelector('b')?.textContent)).toEqual(['2', '1'])
    click(cards(game).find(c => number(c) === n)!); expect(game.querySelector('.sum-line')!.textContent).toMatch(new RegExp(`= ?${n}$`)); expect(game.querySelector('.sum-together')).toBeTruthy(); expect(buttons(game, '.sum-one').map(b => Number(b.querySelector('b')!.textContent)).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
    await waitFor(() => expect(game.querySelector('.sum-together')).toBeNull(), { timeout: 5000 }); expect(game.querySelectorAll('.sum-one b').length).toBe(0); expect(s.sent.filter(([w]) => w === 'sums')).toEqual([])
  }, 10_000)
  it('a wrong card stays, and says to count', async () => { const { game } = await at(8), n = want(game), no = cards(game).find(c => number(c) !== n)!; click(no); expect(no.className).toContain('g-no'); expect(task()).toBe('Count them: tap them one by one'); expect(game.querySelector('.sum-together')).toBeNull(); expect(cards(game).length).toBe(3) })
  it('a box with a number lets them out one by one', async () => {
    const { game } = await at(25), box = game.querySelector<HTMLElement>('.sum-box')!, n = Number(box.dataset.part), out = () => buttons(game, '.sum-one').length, first = out(); expect(box.closest('button')!.getAttribute('aria-label')).toBe(`Box with ${n}`); click(box); expect(out()).toBe(first + 1); for (let i = 0; i < n + 2; i++) click(box); expect(out()).toBe(first + n); expect(want(game)).toBe(first + n)
  })
})
describe('writing the answer', () => {
  it('the right digit is taken as it was written, and the next sum comes', async () => {
    const { game, told } = await at(34), n = want(game), slate = slates(game)[0]!; expect(task()).toBe('How many together? Write the number'); expect(cards(game)).toEqual([]); writes(slate, digit(n)); expect(game.querySelector('.sum-line')!.textContent).toMatch(new RegExp(`= ?${n}$`)); expect(slate.querySelectorAll('path').length).toBeGreaterThan(0)
    await waitFor(() => expect(slates(game)[0]!.querySelectorAll('.sum-ink path').length).toBe(0), { timeout: 6000 }); click(screen.getByRole('button', { name: 'Back to the games' })); await waitFor(() => expect(told()).toEqual([[`${n}`, 'write', true]]))
  }, 10_000)
  it('another digit is read as what it is, and goes; what can not be read too', async () => {
    const { game } = await at(34), n = want(game), other = [2, 3, 5, 6].find(d => d !== n)!, slate = slates(game)[0]!, ink = () => slate.querySelectorAll('.sum-ink path').length
    writes(slate, digit(other)); expect(ink()).toBeGreaterThan(0); await waitFor(() => expect(task()).toBe(`That is a ${other}. Count them once more`), { timeout: 3000 }); await waitFor(() => expect(ink()).toBe(0), { timeout: 2000 })
    writes(slate, [Array.from({ length: 16 }, (_, i): [number, number] => [(i % 2) * .8, i / 16])]); await waitFor(() => expect(task()).toBe('I can not read that yet. Write it once more'), { timeout: 3000 }); expect(game.querySelector('.sum-ghost')).toBeNull(); await waitFor(() => expect(ink()).toBe(0), { timeout: 2000 })
    writes(slate, digit(other)); await waitFor(() => expect(game.querySelector('.sum-ghost'), 'after three times it stands there').toBeTruthy(), { timeout: 3000 })
  }, 15_000)
  it('a digit of two strokes gets the time for the second one', async () => { const { game } = await at(34); for (let i = 0; i < 8 && want(game) !== 5; i++) { const n = want(game); fireEvent.keyDown(slates(game)[0]!, { key: `${n}` }); await waitFor(() => expect(want(game) !== n || !!screen.queryByRole('dialog')).toBe(true), { timeout: 5000 }).catch(() => {}) } if (want(game) !== 5) return; const [one, two] = digit(5); writes(slates(game)[0]!, [one!]); await pause(500); writes(slates(game)[0]!, [two!]); expect(game.querySelector('.sum-together')).toBeTruthy() }, 40_000)
  it('above ten there are two of them, in any order; and the keys do it too', async () => {
    const { s, game } = await at(52), [tens, ones] = [Math.floor(want(game) / 10), want(game) % 10]; expect(slates(game).map(b => b.getAttribute('aria-label'))).toEqual(['Write the first digit here', 'Write the second digit here']); writes(slates(game)[1]!, digit(ones)); expect(slates(game)[1]!.dataset.ready).toBe(''); expect(game.querySelector('.sum-together')).toBeNull()
    fireEvent.keyDown(slates(game)[0]!, { key: `${(tens + 4) % 10}` }); expect(game.querySelector('.sum-together')).toBeNull(); fireEvent.keyDown(slates(game)[0]!, { key: `${tens}` }); expect(game.querySelector('.sum-together')).toBeTruthy(); expect(s.sent.filter(([w]) => w === 'sums')).toEqual([])
  })
  it('in Dutch', async () => { const { game } = await at(34, { language: 'nl' }); expect(task()).toBe('Hoeveel samen? Schrijf het cijfer'); within(game).getByRole('button', { name: 'Schrijf hier het cijfer' }) })
})
