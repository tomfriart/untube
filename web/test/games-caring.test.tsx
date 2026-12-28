/** Caring for an animal: what it needs and in which order, who eats what, what it thinks of, two at a time, and a whole day. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { EATS, make, onFur, stagesOf, standOf, tuftAt } from '../src/games/caring'
import { chance } from '../src/games/chance'
import { points } from '../src/games/washing'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), jobs = (r: ReturnType<typeof make>) => stagesOf(r).flat(), ids = (r: ReturnType<typeof make>) => jobs(r).map(j => j.id)
describe('the levels', () => {
  it('every ten levels something else', () => {
    for (const { l, r } of rounds) { const has = ids(r), where = `level ${l}`, band = Math.ceil(l / 10)
      expect(has, where).toContain('brush'); expect(r.pets.length, where).toBe(band === 5 ? 2 : 1); expect(has.includes('mud'), where).toBe(band === 2 || band === 6); expect(has.some(x => x.startsWith('wish')), where).toBe(band === 3 || band === 5); expect(has.includes('bed'), where).toBe(band === 6); if (band === 4) expect(has.includes('burrs') || has.includes('sore'), where).toBe(true); if (l > 35 && l < 41) expect(has, where).toEqual(expect.arrayContaining(['burrs', 'sore'])); expect(stagesOf(r).length, where).toBeLessThan(9) }
  })
  it('first out what hurts, then washing, drying and brushing, then a plaster, food, and sleep last', () => { const order = ['burrs', 'mud', 'foam', 'wet', 'brush', 'sore', 'food', 'wish0', 'wish1', 'wish2', 'bed']; for (const { l, r } of rounds) { const has = ids(r); expect(has, `level ${l}`).toEqual(order.filter(x => has.includes(x))) } })
  it('everybody gets what they eat, and only one thing of the choice is right', () => { for (const { l, r } of rounds) for (const j of jobs(r)) if (j.how === 'put') { const from = j.id === 'sore' ? r.patches : r.tray, where = `level ${l}, ${j.id}`; expect(new Set(from).size, where).toBe(from.length); expect(from.length, where).toBeGreaterThan(1); j.spots.forEach((s, i) => { expect(from, where).toContain(s.tool); if (j.id === 'food') expect(s.tool, where).toBe(EATS[r.pets[i]!]) }) } })
  it('it never wants the same twice, and two of them are two different ones', () => { for (const { l, r } of rounds) { expect(new Set(r.wishes).size, `level ${l}`).toBe(r.wishes.length); expect(new Set(r.pets).size).toBe(r.pets.length); expect(new Set(r.sores.map(s => s.patch)).size).toBe(r.sores.length) } })
  it('ruffled fur is never before its eyes', () => { for (const n of [1, 2]) for (let k = 0; k < 8; k++) { const p = standOf(n, 0), t = tuftAt(n, 0, k); for (const eye of [40, 60]) expect(Math.hypot((t.x - p.x) / p.s - eye, (t.y - p.y) / p.s - 33), `${n}, tuft ${k}`).toBeGreaterThan(14) } })
  it('everything lies in the drawing, and there is fur to wash but no face', () => { for (const { l, r } of rounds) for (const j of jobs(r)) if (j.how !== 'rub') for (const s of j.spots) { expect(s.x, `level ${l}, ${j.id}`).toBeGreaterThan(-8); expect(s.x).toBeLessThan(108); expect(s.y).toBeGreaterThan(-8); expect(s.y).toBeLessThan(108) } for (const n of [1, 2]) { expect(points('all', onFur(n)).length).toBeGreaterThan(40); for (let k = 0; k < n; k++) { const p = standOf(n, k); expect(onFur(n)(p.x + 50 * p.s, p.y + 36 * p.s)).toBe(false); expect(onFur(n)(p.x + 50 * p.s, p.y + 74 * p.s)).toBe(true) } } })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { caring: level }), more), game = await start('caring', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const tool = (game: Element, id: string) => buttons(game, '.bench-tool').find(b => b.dataset.with === id)!, pet = (game: Element) => game.querySelector<HTMLElement>('.bench-thing')!, spots = (game: Element) => [...pet(game).querySelectorAll<HTMLElement>('[data-spot]')].map(e => e.dataset.spot!.split(' ')[2]!)
const work = async (game: Element, id: string) => { const was = task(); click(tool(game, id)); for (let i = 0; i < 90 && task() === was && !screen.queryByRole('dialog'); i++) { click(pet(game)); await pause(4) } }

describe('with an animal', () => {
  it('brushing its fur smooth, and then what it eats', async () => {
    const { s, game } = await at(3); expect(task()).toBe('Brush the fur smooth'); expect(game.querySelector('.pet-thinks')).toBeNull(); await work(game, 'brush'); expect(game.querySelectorAll('.pet-tuft').length).toBe(0); expect(task()).toBe('What does it like to eat?'); expect(game.querySelector('.pet-thinks')).not.toBeNull()
    const right = spots(game)[0]!, other = buttons(game, '.bench-tool').find(b => b.dataset.with !== right)!; click(other); click(pet(game)); expect(task()).toBe('It likes something else'); expect(s.sent.some(([w]) => w === 'caring')).toBe(false); click(tool(game, right)); click(pet(game)); await waitFor(() => expect(s.sent.filter(([w]) => w === 'caring').length).toBe(1)); await waitFor(() => screen.getByRole('dialog'), { timeout: 5000 })
  }, 15_000)
  it('from level 6 on it does not show what it eats', async () => { const { game } = await at(8); await work(game, 'brush'); expect(task()).toBe('What does it like to eat?'); expect(game.querySelector('.pet-thinks')).toBeNull() }, 15_000)
  it('washing: the sponge, the shower, the towel, and then the brush', async () => { const { game } = await at(12); expect(task()).toBe('Wash the mud off'); await work(game, 'sponge'); expect(task()).toBe('Rinse off the foam'); await work(game, 'shower'); expect(task()).toBe('Rub it dry'); await work(game, 'towel'); expect(task()).toBe('Brush the fur smooth') }, 15_000)
  it('it thinks of what it wants, one thing after another', async () => { const { game } = await at(28); await work(game, 'brush'); expect(task()).toBe('What does it want now?'); const first = spots(game)[0]!; click(tool(game, first)); click(pet(game)); await pause(20); const next = spots(game)[0]!; expect(next).not.toBe(first); expect(game.querySelector(`.pet-has[data-what=${first}]`)).not.toBeNull(); const wrong = buttons(game, '.bench-tool').find(b => b.dataset.with !== next)!; click(wrong); click(pet(game)); expect(task()).toBe('Look at what it is thinking of') }, 15_000)
  it('burrs, and the plaster that fits', async () => { const { game } = await at(38); expect(task()).toBe('Pull out the burrs'); await work(game, 'tweezers'); await work(game, 'brush'); expect(task()).toBe('Which plaster fits?'); const need = spots(game), other = buttons(game, '.bench-tool').find(b => !need.includes(b.dataset.with!))!; click(other); click(pet(game)); expect(task()).toBe('That one does not fit'); expect(game.querySelectorAll('.pet-plaster').length).toBe(0); click(tool(game, need[0]!)); click(pet(game)); await pause(20); expect(game.querySelectorAll('.pet-plaster').length).toBe(1); expect(task()).not.toBe('That one does not fit') }, 15_000)
  it('two of them: each its own food', async () => { const { game } = await at(48); expect(task()).toBe('Brush them both'); await work(game, 'brush'); expect(task()).toBe('Who eats what?'); expect(new Set(spots(game)).size).toBe(2) }, 15_000)
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toBe('Borstel de vacht glad') })
})
