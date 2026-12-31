/** The voice says which planet or dinosaur it is once a child got it right, and nothing else in those games. */
import { act, screen, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KINDS, type Kind } from '../src/games/dinos'
import { WORDS } from '../src/games/words'
import { buttons, click, games, open, PLAY, start } from './games'

const said: string[] = []
/** What the next line waits for: how long it takes to say it. */
let takes: Promise<void> = Promise.resolve()
const listen = () => vi.doMock('../src/kids/sound', async original => { const real = await original<typeof import('../src/kids/sound')>(); return { ...real, wake: () => {}, loadVoice: () => Promise.resolve(), say: (...l: string[]) => { if (!real.speaks.value) return Promise.resolve(); said.push(...l); return takes } } })
beforeEach(() => { listen(); said.length = 0; takes = Promise.resolve(); localStorage.clear() })
type Id = 'planets' | 'dinos'
const wait = (ms: number) => act(() => new Promise(r => setTimeout(r, ms))), nameOf = (e: Element) => e.getAttribute('aria-label')!, loud = () => screen.queryByRole('button', { name: 'Geluid' })
const into = async (id: Id, level = 1, aloud = true) => { await open(games({ aloud }, { [id]: level }), { language: 'nl' }); const game = await start(id, true); await wait(30); return game }
/** All where it belongs; so many of them get something. */
const carried = async (game: HTMLElement) => { const n = buttons(game, '.g-goal').length; await PLAY.carry!(game); await wait(60); return n }
const brushed = (game: Element) => { for (let i = 0; i < 60 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!) }

describe('a planet', () => {
  const planet = (name: string) => `Dit is ${name === 'Aarde' ? 'de aarde' : name}`, next = (game: Element) => game.querySelector<HTMLElement>('[data-next]')?.dataset.next, on = (game: Element) => game.querySelector<HTMLElement>(`button[data-planet=${next(game)}]`)!
  it('once it lies in its place: not when a level begins, and not in a wrong place', async () => {
    const game = await into('planets'); expect(said).toEqual([]); const first = buttons(game, '.g-carry')[0]!, name = nameOf(first), goal = (right: boolean) => buttons(game, '.g-goal').find(g => nameOf(g).endsWith(name) === right)!
    click(first); click(goal(false)); expect(said).toEqual([]); if (first.getAttribute('aria-pressed') !== 'true') click(first); click(goal(true)); expect(said).toEqual([planet(name)])
  })
  it('that is the answer: the next question waits until it is said, but not for ever', async () => {
    let end = () => {}; const game = await into('planets', 25), right = on(game), one = next(game)!; click(buttons(game, 'button[data-planet]').find(b => b !== right)!); expect(said).toEqual([]); takes = new Promise(r => { end = r })
    click(right); await wait(700); expect(said).toEqual([planet(nameOf(right))]); await wait(1200); expect(right.dataset.glad).toBe(''); end(); await wait(60); expect(next(game)).toBeTruthy(); expect(next(game)).not.toBe(one)
    takes = new Promise(() => {}); const two = next(game); click(on(game)); await waitFor(() => { expect(next(game)).toBeTruthy(); expect(next(game)).not.toBe(two) }, { timeout: 5000 })
  }, 12_000)
  it('to which the rocket comes', async () => { const game = await into('planets', 35), both = []; for (let i = 0; i < 2; i++) { both.push(planet(nameOf(on(game)))); click(game.querySelector('.sky-rocket')!) } expect(said).toEqual(both) })
})

describe('a dinosaur: its name, and of the last one what stands at the top', () => {
  const { name, about, eats } = WORDS.nl.dinos, NAMES = Object.values(name) as string[], task = () => screen.getByRole('heading').textContent!, last = () => said.at(-1)!
  /** At which level a kind comes for the n-th time. */
  const levelOf = (kind: Kind, nth = 1) => (nth - 1) * KINDS.length + KINDS.indexOf(kind) + 1
  it('that comes from under the sand', async () => { const game = await into('dinos', levelOf('sand', 2)); expect(said).toEqual([]); brushed(game); expect(said).toHaveLength(2); expect(NAMES).toContain(said[0]); expect(Object.values(about)).toContain(said[1]); expect(said[1]).not.toContain(said[0]) })
  it.each(['shadow', 'eggs', 'part', 'half', 'bones'] as const)('of each that was right: %s', async kind => { const n = await carried(await into('dinos', levelOf(kind, 2))); await waitFor(() => expect(said).toHaveLength(n)); for (const l of said.slice(0, -1)) expect(NAMES).toContain(l); expect(new Set(said).size).toBe(n); expect(Object.values(about)).toContain(last()); expect(task()).toContain(last()) })
  it('that has had enough to eat, so once, and not with its mouth full', async () => { const game = await into('dinos', levelOf('eat', 5)); expect(buttons(game, '.g-carry').length).toBe(2 * buttons(game, '.g-goal').length); const n = await carried(game); expect(said).toEqual([]); await waitFor(() => expect(said).toHaveLength(n), { timeout: 2000 }); expect(new Set(said).size).toBe(n); expect(Object.values(eats)).toContain(last()) })
  it('whose bones were put together, when it is alive again', async () => { const game = await into('dinos', levelOf('build')); brushed(game); await wait(30); await carried(game); expect(said).toEqual([]); await waitFor(() => expect(said).toEqual([Object.values(about).find(a => a.includes(labelOf(game)))]), { timeout: 2000 }) })
  it('in English', async () => { await open(games({ aloud: true }, { dinos: levelOf('bones', 7) })); await carried(await start('dinos')); expect(said.length).toBe(5); for (const l of said.slice(0, -1)) expect(Object.values(WORDS.en.dinos.name)).toContain(l); expect(Object.values(WORDS.en.dinos.about)).toContain(last()) })
  it('and it is said to its end before the film, but nobody waits for ever', async () => {
    let end = () => {}; const game = await into('dinos', levelOf('shadow')); takes = new Promise(r => { end = r }); await PLAY.carry!(game); await wait(4200); expect(document.querySelector('.film-on')).toBeNull(); expect(Object.values(about)).toContain(last()); end(); await waitFor(() => expect(document.querySelector('.film-on')).toBeTruthy(), { timeout: 4000 })
  }, 12_000)
  const labelOf = (game: Element) => game.querySelector('.dino-name')!.firstChild!.textContent!
})

describe('both', () => {
  // Without a voice the film of the planets is there after 0.9 s, and that of the dinosaurs after some 4 s.
  it.each([['planets', 1, 2400, '.g-film'], ['dinos', 5, 5200, '.film-on']] as const)('a level is over only after the last name: %s', async (id, level, ms, over) => {
    let end = () => {}; const game = await into(id, level); takes = new Promise(r => { end = r }); await PLAY.carry!(game); await wait(ms); expect(document.querySelector(over)).toBeNull(); end(); await waitFor(() => expect(document.querySelector(over)).toBeTruthy(), { timeout: 4000 })
  }, 12_000)
  it.each([['planets', 1], ['dinos', 5]] as const)('the loudspeaker turns it off, also for a child without sounds: %s', async (id, level) => {
    const game = await into(id, level); expect(loud()).toHaveAttribute('aria-pressed', 'true'); click(loud()!); await waitFor(() => expect(loud()).toHaveAttribute('aria-pressed', 'false')); await carried(game); expect(said).toEqual([])
  })
  it.each([['planets', 1], ['dinos', 5]] as const)('and a grown-up, and then there is no loudspeaker: %s', async (id, level) => { const game = await into(id, level, false); expect(loud()).toBeNull(); await carried(game); expect(said).toEqual([]) })
})
