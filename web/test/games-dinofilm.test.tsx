/** The short film after a level with the dinosaurs: three things about the last one, each with its own picture, and a button to go on. */
import { act, screen, waitFor } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { place, toldOf } from '../src/games/Film'
import { FACTS, LONG, SCENES, type Fact } from '../src/games/dinofilm'
import { LIVING } from '../src/games/dinopics'
import { DINOS, FOOD, KINDS } from '../src/games/dinos'
import { lately, saw } from '../src/games/lately'
import { moreLinesOf } from '../src/games/lines'
import { WORDS } from '../src/games/words'
import { click, games, open, pass, PLAY, quick, start } from './games'
import { FINN } from './kids'

const SCREENS = [['tablet', 1180, 640], ['upright', 820, 1000], ['phone', 390, 690], ['small', 360, 486], ['sideways', 844, 250]] as const
const ALL = DINOS.flatMap(d => FACTS[d].map(fact => ({ d, fact: fact as Fact })))

describe('what is told', () => {
  it('four things of each, three at a time, and each time another one is left out', () => {
    for (const d of DINOS) {
      expect(new Set(FACTS[d]).size, d).toBe(4); const left: string[] = [], times = [0, 1, 2, 3, 4].map(() => { const t = toldOf<string>(d, FACTS[d], left); left.push(`${d}.${t.left}`); return t.told }); for (const t of times) expect(t, d).toHaveLength(3)
      expect(new Set(times.map(t => FACTS[d].find(f => !t.includes(f)))).size, d).toBe(4); expect(times[4]).toEqual(times[0])
    }
  })
  it('in both languages, and the voice says every one of them', () => { for (const l of ['en', 'nl'] as const) { const said = moreLinesOf.film(l); expect(said).toHaveLength(new Set(ALL.map(a => a.fact)).size + 2 * DINOS.length); for (const { fact } of ALL) expect(said).toContain(WORDS[l].dinos.film[fact]) } })
  it('nobody eats leaves that eats meat, and only who eats fish catches them', () => { for (const { d, fact } of ALL) { if (fact === 'leaves' || fact === 'beak') expect(FOOD[d]).toBe('plants'); if (fact === 'snout') expect(FOOD[d]).toBe('fish') } })
})
describe('how large they were', () => {
  it('beside something a child knows, each at its true size', () => {
    for (const { d, fact } of ALL) { const scene = SCENES[fact]?.(d); if (!scene) continue; const where = `${d}, ${fact}`, it = scene.pieces.find(p => p.what === 'dino' && p.of === d)!
      expect(it.w, where).toBeCloseTo(LONG[d]); expect(it.h, where).toBeCloseTo(LONG[d] / LIVING[d].wide)
      for (const p of scene.pieces) { expect(p.x, where).toBeGreaterThanOrEqual(0); expect(p.y, where).toBeGreaterThanOrEqual(0); expect(p.x + p.w, where).toBeLessThanOrEqual(scene.wide + .001); expect(p.y + p.h, where).toBeLessThanOrEqual(scene.high + .001) } }
  })
  it('and what is said about it is so', () => {
    const of = (d: typeof DINOS[number], fact: Fact) => { const s = SCENES[fact]!(d), its = s.pieces.find(p => p.of === d)!, other = s.pieces.filter(p => p !== its); return { its, other } }
    const bus = of('trex', 'bus'); expect(Math.abs(bus.its.w - bus.other[0]!.w)).toBeLessThan(.5)
    const cars = of('tri', 'cars'); expect(cars.other).toHaveLength(2); expect(Math.abs(cars.its.w - cars.other[0]!.w - cars.other[1]!.w)).toBeLessThan(.5)
    for (const d of ['stego', 'ankylo', 'styraco'] as const) { const car = of(d, 'car'); expect(car.its.w).toBeGreaterThan(car.other[0]!.w) }
    const house = of('brachio', 'house'); expect(house.its.h).toBeGreaterThan(house.other[0]!.h); const person = of('raptor', 'person'); expect(person.its.h).toBeLessThan(person.other[0]!.h)
    const longest = of('spino', 'longest'); expect(longest.other[0]!.of).toBe('trex'); expect(longest.its.w).toBeGreaterThan(longest.other[0]!.w); const wide = (all: { x: number; w: number }[]) => Math.max(...all.map(p => p.x + p.w)) - Math.min(...all.map(p => p.x)); const buses = of('diplo', 'buses'); expect(buses.other).toHaveLength(2); expect(buses.its.w).toBeGreaterThan(wide(buses.other)); const acar = of('pachy', 'acar'); expect(Math.abs(acar.its.w - acar.other[0]!.w)).toBeLessThan(.5)
    const tall = of('dilo', 'tall'); expect(tall.its.h).toBeGreaterThan(tall.other[0]!.h); const hen = of('compso', 'chicken'); expect(Math.abs(hen.its.h - hen.other[0]!.h)).toBeLessThan(.15); const home = of('theri', 'upstairs'); expect(home.its.h).toBeGreaterThan(3.4 + 1.5 * .8); expect(home.its.h).toBeLessThan(home.other[0]!.h)
    const neck = of('brachio', 'neck'); expect(neck.its.h).toBeGreaterThan(2 * neck.other[0]!.h)
  })
  it('all of it can be seen on every screen, beside the button to go on', () => {
    for (const [name, w, h] of SCREENS) for (const [wide, high] of [...ALL.filter(a => SCENES[a.fact]).map(a => { const s = SCENES[a.fact]!(a.d); return [s.wide, s.high] as const }), [2.44, 1], [1.5, 1], [1.7, 1], [1.3, 1]] as const) {
      const r = place({ w, h }, wide, high), where = `${name}, ${wide} by ${high}`; expect(r.w / r.h, where).toBeCloseTo(wide / high); expect(r.x, where).toBeGreaterThanOrEqual(0); expect(r.y, where).toBeGreaterThanOrEqual(0); expect(r.x + r.w, where).toBeLessThanOrEqual(w); expect(r.y + r.h, where).toBeLessThanOrEqual(h)
      expect(r.x + r.w <= w - 80 || r.y + r.h <= h - 80, where).toBe(true); expect(Math.min(r.w, r.h), where).toBeGreaterThan(90)
    }
  })
})

/** A level with one dinosaur under the sand. */
const SAND = KINDS.indexOf('sand') + 1
const film = () => document.querySelector<HTMLElement>('.g-film'), task = () => screen.getByRole('heading').textContent, on = (dutch = false) => screen.getByRole('button', { name: dutch ? 'Verder' : 'Go on' })
const begins = async (more: object = {}) => { const s = await open(games({}, { dinos: SAND }), more), game = await start('dinos', 'language' in more); for (let i = 0; i < 12 && game.querySelector('.dino-sand'); i++) { click(game.querySelector('.dino-sand')!); await pass(60) } return { s, game } }
describe('the film', () => {
  afterEach(() => { vi.useRealTimers() })
  it('comes after the last one was found, tells three things, and ends by itself', async () => {
    quick(); const { s } = await begins(), told = () => s.sent.filter(([w]) => w === 'dinos').length, seen: string[] = [], shots: string[] = []; expect(film()).toBeNull()
    await waitFor(() => expect(film()).not.toBeNull(), { timeout: 5000 }); expect(told()).toBe(1); const d = film()!.dataset.of as typeof DINOS[number]; await waitFor(() => expect(task()).toBe(WORDS.en.dinos.name[d]))
    for (let i = 0; i < 90 && !screen.queryByRole('dialog'); i++) { if (seen.at(-1) !== task()) { seen.push(task()!); shots.push(film()!.dataset.shot!) } await pass(250) }
    const w = WORDS.en.dinos, facts = shots.filter(x => (FACTS[d] as readonly string[]).includes(x)) as Fact[]; expect(facts).toHaveLength(3); expect(seen).toEqual([w.name[d], ...facts.map(f => w.film[f]), w.name[d]]); screen.getByRole('dialog'); expect(told()).toBe(1)
  }, 20_000)
  it('its voice is fetched with the game, before it is needed, and only when a child hears it', async () => {
    const asked: string[] = [], listen = () => { const real = globalThis.fetch; vi.stubGlobal('fetch', (...a: Parameters<typeof fetch>) => { asked.push(`${a[0] as string}`); return real(...a) }) }
    await open(games({ aloud: false }, { dinos: SAND })); listen(); await start('dinos'); expect(asked.filter(a => a.includes('film-'))).toEqual([]); document.body.innerHTML = ''
    await open(games({ aloud: true }, { dinos: SAND })); listen(); await start('dinos'); await waitFor(() => expect(asked.filter(a => a.includes('film-en'))).toHaveLength(1))
  }, 12_000)
  it('is about the one whose film was away the longest, also when another one came last: the top and the light say who', async () => {
    await open(games({}, { dinos: KINDS.indexOf('shadow') + 1 })); const game = await start('dinos'), shown = [...game.querySelectorAll<HTMLElement>('.g-goal[data-dino]')].map(g => g.dataset.dino as typeof DINOS[number]); expect(shown.length).toBeGreaterThan(1)
    const last = [...game.querySelectorAll<HTMLElement>('.g-carry')].at(-1)!.getAttribute('aria-label'), star = shown.find(d => WORDS.en.dinos.name[d] !== last)!; for (const child of [FINN.id]) saw(child, 'dinos.film', DINOS.filter(d => d !== star))
    await PLAY.carry!(game as HTMLElement); await waitFor(() => expect(task()).toBe(WORDS.en.dinos.about[star]), { timeout: 5000 }); await waitFor(() => expect(game.querySelector<HTMLElement>('[data-star]')?.dataset.dino).toBe(star))
    await waitFor(() => expect(film()).not.toBeNull(), { timeout: 8000 }); expect(film()!.dataset.of).toBe(star); expect(lately(FINN.id, 'dinos.film').at(-1)).toBe(star)
  }, 15_000)
  it('the button goes on at once', async () => { await begins(); await waitFor(() => expect(film()).not.toBeNull(), { timeout: 5000 }); click(on()); await waitFor(() => screen.getByRole('dialog'), { timeout: 2000 }) }, 12_000)
  it('nobody in it makes a sound of its own, and nothing of the game is left to tap', async () => { const { game } = await begins(); await waitFor(() => expect(film()).not.toBeNull(), { timeout: 5000 }); expect(film()!.dataset.asleep).toBe(''); expect(game.querySelectorAll('.g-field button')).toHaveLength(1); act(() => {}) }, 12_000)
  it('in Dutch', async () => { quick(); await begins({ language: 'nl' }); await waitFor(() => expect(film()).not.toBeNull(), { timeout: 5000 }); on(true); const d = film()!.dataset.of as typeof DINOS[number]; await pass(2400); expect(FACTS[d].map(f => WORDS.nl.dinos.film[f])).toContain(task()) }, 12_000)
  it('a level is played with it to the end', async () => { const { game } = await begins(); await PLAY.dinos!(game as HTMLElement); screen.getByRole('dialog') }, 20_000)
})
