/** Caring for a baby: its bottle, a clean nappy, a bath, what it cries for, porridge, twins, and a whole evening. */
import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { make, smearAt, stagesOf } from '../src/games/baby'
import { standOf } from '../src/games/caring'
import { chance } from '../src/games/chance'
import { points } from '../src/games/washing'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), jobs = (r: ReturnType<typeof make>) => stagesOf(r).flat(), ids = (r: ReturnType<typeof make>) => jobs(r).map(j => j.id)
describe('the levels', () => {
  it('every ten levels something else, and a whole evening at the end', () => {
    for (const { l, r } of rounds) { const has = ids(r), where = `level ${l}`, band = Math.ceil(l / 10), later = (l - 1) % 10 > 4
      expect(has, where).toEqual(band === 1 ? ['milk', 'burp', 'wish0'] : band === 2 ? ['off', 'wipe', 'powder', 'nappy', ...later ? ['milk'] : []] : band === 3 ? ['soap', 'foam', 'wet', 'dress', ...later ? ['milk', 'burp'] : []] : band === 4 ? r.wishes.map((_, i) => `wish${i}`) : band === 5 ? later ? ['milk', 'burp', 'wish0'] : ['eat', 'mouth', 'wish0'] : ['soap', 'foam', 'wet', 'dress', 'milk', 'burp', 'song'])
      expect(r.babies.length, where).toBe(band === 5 && later ? 2 : 1); expect(new Set(r.babies).size).toBe(r.babies.length); if (band === 4) expect(r.wishes.length, where).toBe(later ? 4 : 3)
    }
  })
  it('of what lies there one is right, and nothing lies there twice', () => {
    for (const { l, r } of rounds) for (const j of jobs(r)) if (j.how === 'put') { const from: string[] = j.id === 'nappy' ? r.nappies : j.id === 'dress' ? r.suits : r.tray, where = `level ${l}, ${j.id}`; expect(new Set(from).size, where).toBe(from.length); expect(from.length, where).toBeGreaterThan(1); for (const s of j.spots) expect(from, where).toContain(s.tool) }
    for (const { r } of rounds) expect(new Set(r.wishes).size).toBe(r.wishes.length)
    // From the sixth level of the nappies on there is one with the same picture in another colour.
    for (const { l, r } of rounds) if (l > 15 && l < 21) expect(r.nappies.filter(n => n.slice(0, -1) === r.nappy.slice(0, -1)).length, `level ${l}`).toBe(2)
  })
  it('the dirty nappy is pulled down in one go, and the dirt lies on the cloth, most of it in the middle', () => {
    for (const { l, r } of rounds) { if (!r.nappies.length) { expect(r.smears).toEqual([]); continue }
      const off = jobs(r).find(j => j.id === 'off')!, where = `level ${l}`, { x, y, s } = standOf(1, 0), dirt = r.smears.map(k => { const p = smearAt(k); return { x: (p.x - x) / s, y: (p.y - y) / s } }), middle = dirt.filter(p => Math.abs(p.x - 50) <= 10)
      expect(off.how === 'touch' && off.by, where).toBe('down'); expect(off.how !== 'rub' && off.spots.length, where).toBe(1)
      expect(dirt.length, where).toBeGreaterThan(2); expect(middle.length, where).toBeGreaterThanOrEqual(dirt.length - 1); for (const p of dirt) { expect(p.x, where).toBeGreaterThan(27); expect(p.x, where).toBeLessThan(73); expect(p.y, where).toBeGreaterThan(84); expect(p.y, where).toBeLessThan(95) }
    }
  })
  it('everything lies in the drawing, and there is something to wash', () => { for (const { l, r } of rounds) for (const j of jobs(r)) if (j.how === 'rub') expect(points('all', j.on).length, `level ${l}, ${j.id}`).toBeGreaterThan(12); else for (const s of j.spots) for (const n of [s.x, s.y]) { expect(n, `level ${l}, ${j.id}`).toBeGreaterThan(-5); expect(n).toBeLessThan(105) } })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { baby: level }), more), game = await start('baby', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms))), has = (game: Element, css: string) => !!game.querySelector(css)
const tool = (game: Element, id: string) => buttons(game, '.bench-tool').find(b => b.dataset.with === id)!, thing = (game: Element) => game.querySelector<HTMLElement>('.bench-thing')!, spots = (game: Element) => [...thing(game).querySelectorAll<HTMLElement>('[data-spot]')].map(e => e.dataset.spot!.split(' ')[2]!)
const work = async (game: Element, id: string) => { const was = task(); click(tool(game, id)); for (let i = 0; i < 90 && task() === was && !screen.queryByRole('dialog'); i++) { click(thing(game)); await pause(4) } }

describe('with a baby', () => {
  it('its bottle, then a pat on its back until it burps, and what it wants', async () => {
    const { s, game } = await at(1); expect(task()).toBe('It is hungry. Give it its bottle'); expect(has(game, '.baby-back')).toBe(false); await work(game, 'bottle'); expect(task()).toBe('Pat its back softly'); expect(has(game, '.baby-back')).toBe(true); await work(game, 'hand'); expect(has(game, '.baby-back')).toBe(false); expect(task()).toBe('What does it want?')
    const right = spots(game)[0]!, other = buttons(game, '.bench-tool').find(b => b.dataset.with !== right)!; click(other); click(thing(game)); expect(task()).toBe('Look at what it is thinking of'); expect(s.sent.some(([w]) => w === 'baby')).toBe(false); click(tool(game, right)); click(thing(game)); await waitFor(() => expect(s.sent.filter(([w]) => w === 'baby').length).toBe(1)); await waitFor(() => screen.getByRole('dialog'), { timeout: 5000 })
  }, 15_000)
  it('the dirty nappy comes off by swiping it down, and only so; the cloth is there before it is gone', async () => {
    const { game } = await at(12), held = () => buttons(game, '.bench-tool').find(b => b.getAttribute('aria-checked') === 'true')?.dataset.with, el = thing(game), px = (k: 'left' | 'top' | 'width') => parseFloat(el.style[k]), place = (x: number, y: number) => ({ clientX: px('left') + x / 100 * px('width'), clientY: px('top') + y / 100 * px('width'), pointerId: 1, button: 0 })
    const swipe = async (...way: [number, number][]) => { fireEvent.pointerDown(el, place(...way[0]!)); for (const p of way.slice(1)) fireEvent.pointerMove(el, place(...p)); await pause(5) }, lift = async () => { fireEvent.pointerUp(el, place(40, 90)); await pause(5) }, low = () => Number(/translate\(0 ([\d.]+)\)/.exec(game.querySelector('.baby-nappy')?.getAttribute('transform') ?? '')?.[1] ?? 0)
    // One does not have to take the hand first.
    expect(held()).toBe('hand'); expect(has(game, '.baby-cloth')).toBe(false); expect(has(game, '.baby-down'), 'an arrow').toBe(true)
    await swipe([30, 88], [50, 88], [30, 88]); await lift(); expect(low(), 'sideways').toBe(0); await swipe([40, 96], [40, 80]); await lift(); expect(low(), 'up').toBe(0)
    await swipe([40, 84], [40, 90]); expect(low(), 'half way').toBeGreaterThan(3); expect(has(game, '.baby-cloth'), 'the cloth is there already').toBe(true); expect(has(game, '.baby-down')).toBe(false); await lift(); expect(low(), 'it stays where it is').toBeGreaterThan(3); expect(task()).toBe('Pull the dirty nappy down')
    await swipe([40, 84], [40, 96]); await lift(); expect(has(game, '.baby-nappy')).toBe(false); expect(has(game, '.baby-cloth')).toBe(true); expect(task()).toBe('Wipe the dirt away'); expect(game.querySelectorAll('.baby-smear').length).toBe(3); expect(held(), 'the hand stays').toBe('hand')
  }, 15_000)
  it('a clean nappy: pull the old one down, wipe, powder, and the one with the picture of its shirt', async () => {
    const { game } = await at(12); expect(task()).toBe('Pull the dirty nappy down'); expect(has(game, '.baby-nappy[data-dirty]')).toBe(true); await work(game, 'hand'); expect(has(game, '.baby-nappy')).toBe(false); expect(has(game, '.baby-cloth'), 'a cloth instead').toBe(true); expect(task()).toBe('Wipe the dirt away'); await work(game, 'wipe'); await work(game, 'powder'); expect(task()).toBe('Which nappy goes with its shirt?')
    const right = spots(game)[0]!, other = buttons(game, '.bench-tool').find(b => b.dataset.with !== right)!; click(other); click(thing(game)); expect(task()).toBe('Look at the picture on its shirt'); expect(has(game, '.baby-nappy')).toBe(false); click(tool(game, right)); click(thing(game)); await pause(20); expect(has(game, '.baby-nappy:not([data-dirty])')).toBe(true)
  }, 15_000)
  it('a bath: soap, rinse, dry in a towel, and the pyjamas of its teddy', async () => {
    const { game } = await at(24); expect(task()).toBe('Wash it with the sponge'); expect(has(game, '.baby-tub')).toBe(true); await work(game, 'sponge'); await work(game, 'shower'); expect(task()).toBe('Rub it dry'); expect(has(game, '.baby-tub')).toBe(false); expect(has(game, '.baby-towel')).toBe(true); await work(game, 'towel'); expect(task()).toBe('The same pyjamas as its teddy'); expect(has(game, '.baby-teddy')).toBe(true)
  }, 15_000)
  it('it cries for one thing after another, and is glad in between', async () => {
    const { game } = await at(35); expect(task()).toBe('It is crying. What does it want?'); expect(has(game, '.baby-tears')).toBe(true); const seen: string[] = []; for (let i = 0; i < 3; i++) { const now = spots(game)[0]!; seen.push(now); click(tool(game, now)); click(thing(game)); await pause(20) } expect(new Set(seen).size).toBe(3)
  }, 15_000)
  it('porridge with a spoon, a clean mouth; and twins who each want something else', async () => {
    const { game } = await at(42); expect(task()).toBe('Feed it with the spoon'); await work(game, 'spoon'); expect(task()).toBe('Clean its mouth'); await work(game, 'cloth'); expect(task()).toBe('What does it want?'); document.body.innerHTML = ''
    const two = (await at(48)).game; expect(two.querySelectorAll('.baby-one').length).toBe(2); expect(task()).toBe('They are hungry. Give them both a bottle'); await work(two, 'bottle'); await work(two, 'hand'); expect(new Set(spots(two)).size).toBe(2)
  }, 20_000)
  it('the evening ends with a song, and with a baby that sleeps', async () => {
    const { game } = await at(55); for (const t of ['sponge', 'shower', 'towel']) await work(game, t); click(tool(game, spots(game)[0]!)); click(thing(game)); await pause(20); await work(game, 'bottle'); await work(game, 'hand'); expect(task()).toBe('A song to go to sleep'); expect(has(game, '.baby-cot')).toBe(true); await work(game, 'box'); expect(has(game, '[data-asleep]')).toBe(true); expect(task()).toBe('Sleep well!'); await waitFor(() => screen.getByRole('dialog'), { timeout: 6000 })
  }, 20_000)
  it('without a nappy nothing is in the hand at the beginning', async () => { const { game } = await at(1); expect(buttons(game, '.bench-tool[aria-checked=true]').length).toBe(0) })
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toBe('Hij heeft honger. Geef hem zijn flesje') })
})
