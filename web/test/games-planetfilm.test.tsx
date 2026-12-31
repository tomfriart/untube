/** The short film after a level with the planets: what it tells, what one sees with it, and that nothing in it is left to do. */
import { screen, waitFor } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { moreLinesOf } from '../src/games/lines'
import { ACROSS, PLANETS, type Planet } from '../src/games/planets'
import { SHOTS } from '../src/games/PlanetFilm'
import { beside, FACTS, SIZES, type Fact } from '../src/games/skyfilm'
import { WORDS } from '../src/games/words'
import { click, games, open, pass, PLAY, quick, start } from './games'

const ALL = PLANETS.flatMap(p => FACTS[p].map(fact => ({ p, fact })))
describe('what the film tells', () => {
  it('four things of every planet, none of them twice, in both languages, and each with a picture of its own', () => {
    expect(new Set(ALL.map(a => a.fact)).size).toBe(4 * PLANETS.length)
    for (const { p, fact } of ALL) { for (const l of ['en', 'nl'] as const) { const line = WORDS[l].planets.film[fact]; expect(line, `${p} ${fact}`).toMatch(/^[A-Z0-9’].{8,60}[^.!?]$/) } expect(SHOTS[fact], `${p} ${fact}`).toBeTypeOf('function') }
    for (const l of ['en', 'nl'] as const) { const said = moreLinesOf.sky(l); expect(new Set(said).size).toBe(said.length); expect(said).toContain(WORDS[l].planets.round); for (const p of PLANETS) expect(said).toContain(WORDS[l].planets.about[p]) }
  })
  it('sizes beside each other are the true ones', () => {
    const wide = (fact: Fact) => beside(SIZES[fact]!), of = (fact: Fact, p: Planet | 'moon') => wide(fact).pieces.filter(x => x.of === p)
    const eleven = wide('eleven'), row = of('eleven', 'earth'); expect(row).toHaveLength(11); expect(row.reduce((n, x) => n + x.w, 0) / of('eleven', 'jupiter')[0]!.w).toBeCloseTo(11 * ACROSS.earth / ACROSS.jupiter, 2); expect(eleven.wide).toBeGreaterThan(0)
    expect(of('nine', 'earth')).toHaveLength(9); expect(of('four', 'earth')).toHaveLength(4)
    expect(of('half', 'mars')[0]!.w / of('half', 'earth')[0]!.w).toBeCloseTo(ACROSS.mars / ACROSS.earth, 2); expect(of('twin', 'venus')[0]!.w / of('twin', 'earth')[0]!.w).toBeCloseTo(.95, 2); expect(of('moonlike', 'mercury')[0]!.w / of('moonlike', 'moon')[0]!.w).toBeCloseTo(1.4, 1)
    // They fit: the row is never longer than the planet it lies on.
    for (const [fact, p] of [['eleven', 'jupiter'], ['nine', 'saturn'], ['four', 'uranus']] as const) expect(of(fact, 'earth').reduce((n, x) => n + x.w, 0), fact).toBeLessThan(ACROSS[p] * 1.01)
    for (const fact of Object.keys(SIZES) as Fact[]) for (const x of wide(fact).pieces) { const by = wide(fact).wide * .005; expect(x.x, fact).toBeGreaterThanOrEqual(-by); expect(x.x + x.w, fact).toBeLessThanOrEqual(wide(fact).wide + by); expect(x.y + x.h, fact).toBeLessThanOrEqual(wide(fact).high + 1) }
  })
})

const film = () => document.querySelector<HTMLElement>('.g-film'), task = () => screen.getByRole('heading').textContent, w = WORDS.en.planets
const begins = async (more: object = {}) => { const s = await open(games({}, { planets: 1 }), more), game = await start('planets', 'language' in more); await PLAY.carry!(game as HTMLElement); return { s, game } }
const comes = () => waitFor(() => expect(film()).not.toBeNull(), { timeout: 5000 })
describe('the film of a planet', () => {
  afterEach(() => { vi.useRealTimers() })
  it('comes at the end, about one that was in the level, tells three things, and then all go round the sun', async () => {
    quick(); const { s, game } = await begins(), had = [...game.querySelectorAll<HTMLElement>('.g-carry')].map(b => b.getAttribute('aria-label')); await comes(); const p = film()!.dataset.of as Planet, seen: string[] = [], shots: string[] = []; expect(had).toContain(w.name[p])
    for (let i = 0; i < 90 && !screen.queryByRole('dialog'); i++) { if (seen.at(-1) !== task()) { seen.push(task()!); shots.push(film()?.dataset.shot ?? ''); if (film()?.dataset.shot === 'calls') expect(film()!.querySelectorAll('.sky-together .sky-goes')).toHaveLength(8) } await pass(250) }
    const facts = shots.filter(x => (FACTS[p] as readonly string[]).includes(x)) as Fact[]; expect(facts).toHaveLength(3); expect(seen).toEqual([w.about[p], ...facts.map(f => w.film[f]), w.round]); screen.getByRole('dialog'); expect(s.sent.filter(([x]) => x === 'planets')).toHaveLength(1)
  }, 20_000)
  it('is about another one the next time, as long as there is one whose film was not there yet', async () => {
    const said: string[] = []; localStorage.removeItem('kids_lately')
    for (let i = 0; i < 3; i++) { await begins(); await comes(); said.push(film()!.dataset.of!); document.body.innerHTML = '' } expect(new Set(said).size).toBe(3)
  }, 25_000)
  it('the button goes on at once, and nothing else is left to tap', async () => { const { game } = await begins(); await comes(); expect(film()!.dataset.asleep).toBe(''); expect(game.querySelectorAll('.g-field button')).toHaveLength(1); click(screen.getByRole('button', { name: 'Go on' })); await waitFor(() => screen.getByRole('dialog'), { timeout: 2000 }) }, 12_000)
  it('its voice is fetched with the game, and only when a child hears it', async () => {
    const asked: string[] = [], listen = () => { const real = globalThis.fetch; vi.stubGlobal('fetch', (...a: Parameters<typeof fetch>) => { asked.push(`${a[0] as string}`); return real(...a) }) }
    await open(games({ aloud: false }, { planets: 1 })); listen(); await start('planets'); expect(asked.filter(a => a.includes('sky-'))).toEqual([]); document.body.innerHTML = ''
    await open(games({ aloud: true }, { planets: 1 })); listen(); await start('planets'); await waitFor(() => expect(asked.filter(a => a.includes('sky-en'))).toHaveLength(1))
  }, 12_000)
  it('in Dutch', async () => { quick(); await begins({ language: 'nl' }); await comes(); screen.getByRole('button', { name: 'Verder' }); const p = film()!.dataset.of as Planet; expect(task()).toBe(WORDS.nl.planets.about[p]) }, 12_000)
})
