/** Learning the planets: what they look like, their row from the sun, what is special about each, how large they are, and flying to them. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { ACROSS, ANSWER, GROUPS, laySky, make, PLANETS, SCALE, type Planet } from '../src/games/planets'
import { buttons, click, games, open, PLAY, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), order = (p: Planet) => PLANETS.indexOf(p)
const SCREENS = [['tablet', 1180, 716], ['upright', 820, 1076], ['phone', 390, 760], ['small', 360, 556], ['sideways', 844, 322]] as const
describe('what is true', () => {
  it('their row, and how large they are', () => {
    expect(PLANETS).toEqual(['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'])
    const large = [...PLANETS].sort((a, b) => ACROSS[a] - ACROSS[b]); expect(large).toEqual(['mercury', 'mars', 'venus', 'earth', 'neptune', 'uranus', 'saturn', 'jupiter'])
    // Drawn in the same order; two that are nearly as large are never asked for together.
    for (let i = 1; i < large.length; i++) expect(SCALE[large[i]!], large[i]).toBeGreaterThanOrEqual(SCALE[large[i - 1]!])
    expect(GROUPS.flat().sort()).toEqual([...PLANETS].sort()); for (const g of GROUPS) if (g.length > 1) expect(Math.max(...g.map(p => ACROSS[p])) / Math.min(...g.map(p => ACROSS[p]))).toBeLessThan(1.1)
  })
  it('the answers', () => expect(ANSWER).toEqual({ rings: 'saturn', largest: 'jupiter', smallest: 'mercury', home: 'earth', red: 'mars', near: 'mercury', far: 'neptune', spot: 'jupiter', side: 'uranus' }))
})
describe('the levels', () => {
  it('every ten levels something else, and more of it', () => {
    for (const { l, r } of rounds) { const where = `level ${l}`; expect(r.kind, where).toBe(['match', 'row', 'who', 'flight', 'size', 'all'][Math.ceil(l / 10) - 1]); expect(new Set(r.tray).size, where).toBe(r.tray.length); expect(new Set(r.shown).size).toBe(r.shown.length) }
    const n = (l: number) => make(l, chance(l)).tray.length; expect([1, 10, 11, 20, 41, 60].map(n)).toEqual([3, 7, 2, 6, 4, 8])
  })
  it('a question can be answered with what one sees, and none has the answer of another', () => { for (const { l, r } of rounds) if (r.kind === 'who') { expect(r.asks.length, `level ${l}`).toBeGreaterThan(2); const a = r.asks.map(x => ANSWER[x]); expect(new Set(a).size).toBe(a.length); for (const p of a) expect(r.shown, `level ${l}`).toContain(p); expect(r.shown.map(order)).toEqual(r.shown.map(order).sort((x, y) => x - y)) } })
  it('from small to large: each clearly larger than the one before', () => { for (const { l, r } of rounds) if (r.kind === 'size') { const s = r.shown.map(p => SCALE[p]); for (let i = 1; i < s.length; i++) expect(s[i]! - s[i - 1]!, `level ${l}`).toBeGreaterThan(.08); expect([...r.tray].sort()).toEqual([...r.shown].sort()) } })
  it('the rocket flies to planets that are there', () => { for (const { l, r } of rounds) if (r.kind === 'flight') { expect(r.list.length, `level ${l}`).toBeGreaterThan(2); expect(new Set(r.list).size).toBe(r.list.length); for (const p of r.list) expect(r.shown).toContain(p) } })
  it('large enough for a finger, and inside, on every screen', () => {
    for (const { l, r } of rounds) for (const [name, w, h] of SCREENS) { const lay = laySky({ w, h }, r), where = `level ${l}, ${name}`
      expect(lay.size, where).toBeGreaterThan(40); if (r.tray.length) expect(lay.lies, where).toBeGreaterThan(40)
      const all = [...lay.places.map(p => [p, lay.size] as const), ...r.tray.map((_, i) => [lay.tray(i), lay.lies] as const)]
      for (const [p, s] of all) { expect(p.x - s / 2, where).toBeGreaterThan(-2); expect(p.x + s / 2, where).toBeLessThan(w + 2); expect(p.y - s / 2, where).toBeGreaterThan(-2); expect(p.y + s / 2, where).toBeLessThan(h + 2) }
      all.forEach(([p, s], i) => all.slice(i + 1).forEach(([q, t]) => expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)), where).toBeGreaterThan((s + t) / 2 * .92)))
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { planets: level }), more), game = await start('planets', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms))), planet = (game: Element, name: string) => game.querySelector<HTMLElement>(`button[data-planet=${name}]`)!, next = (game: Element) => game.querySelector<HTMLElement>('[data-next]')?.dataset.next ?? ''
const told = (s: Awaited<ReturnType<typeof at>>['s']) => s.sent.filter(([w]) => w === 'planets').length

describe('among the stars', () => {
  it('each planet to its picture; one reads what is special about it, and at the end all go round the sun', async () => {
    const { s, game } = await at(1); expect(task()).toBe('Bring each planet to its picture'); const things = buttons(game, '.g-carry'); expect(things.length).toBe(3)
    const first = things[0]!, name = first.getAttribute('aria-label')!; click(first); click(buttons(game, '.g-goal').find(g => !g.getAttribute('aria-label')!.endsWith(name))!); expect(first.dataset.placed).toBeUndefined()
    if (first.getAttribute('aria-pressed') !== 'true') click(first); click(buttons(game, '.g-goal').find(g => g.getAttribute('aria-label')!.endsWith(name))!); expect(first.dataset.placed).toBe(''); expect(task()).toContain(name === 'Earth' ? 'live' : name)
    PLAY.carry!(game); await waitFor(() => expect(told(s)).toBe(1)); await waitFor(() => expect(game.querySelectorAll('.g-film').length).toBe(1), { timeout: 3000 }); click(screen.getByRole('button', { name: 'Go on' })); await waitFor(() => screen.getByRole('dialog'), { timeout: 3000 })
  }, 15_000)
  it('their row: the poster shows how it goes, and later it turns over and back again', async () => {
    const { game } = await at(12); expect(task()).toBe('Which planets are missing?'); expect(game.querySelectorAll('.sky-poster [data-of]').length).toBe(8); PLAY.carry!(game); document.body.innerHTML = ''
    const last = (await at(60)).game, poster = () => last.querySelector<HTMLElement>('.sky-poster')!; expect(poster().dataset.away).toBeUndefined(); await waitFor(() => expect(poster().dataset.away).toBe(''), { timeout: 9000 }); click(poster()); expect(poster().dataset.away).toBeUndefined()
  }, 20_000)
  it('who is it: a wrong one says its name, the right one is glad', async () => {
    const { s, game } = await at(25), right = next(game), wrong = PLANETS.find(p => p !== right && planet(game, p))!; click(planet(game, wrong)); expect(task()).toMatch(/^That is /); expect(next(game)).toBe(right); click(planet(game, right)); expect(planet(game, right).dataset.glad).toBe('')
    for (let i = 0; i < 40 && !told(s); i++) { if (next(game)) click(planet(game, next(game))); await pause(150) } expect(told(s)).toBe(1)
  }, 15_000)
  it('the rocket flies to the planets of the list, one after another', async () => {
    const { s, game } = await at(35), first = next(game), many = game.querySelectorAll('.sky-list [data-of]').length; expect(many).toBeGreaterThan(2); click(game.querySelector('.sky-rocket')!); expect(planet(game, first).dataset.been).toBe(''); expect(next(game)).not.toBe(first)
    for (let i = 1; i < many; i++) { click(game.querySelector('.sky-rocket')!); await pause(10) } await waitFor(() => expect(told(s)).toBe(1))
  }, 15_000)
  it('from small to large, first with places of their size and later without', async () => {
    const sizes = (g: Element) => new Set([...g.querySelectorAll<HTMLElement>('.g-goal .sky-place')].map(e => e.style.width)).size, one = (await at(42)).game; expect(task()).toBe('From small to large'); expect(sizes(one)).toBe(one.querySelectorAll('.g-goal').length); document.body.innerHTML = ''; const two = (await at(48)).game; expect(sizes(two)).toBe(1)
  }, 15_000)
  it('in Dutch', async () => { const { game } = await at(20, { language: 'nl' }); expect(task()).toBe('Welke planeten ontbreken er?'); expect(buttons(game, '.g-carry').length).toBe(6) })
})
