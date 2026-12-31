/** What one hears while playing: tools, the till, animals, and the tune at the end. */
import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { silence } from '../src/games/sounds'
import { asked, audio, clock, heard, names, tones } from './audio'
import { buttons, click, games, IDS, NAMES, open, over, pass, play, quick, start, type Id } from './games'

beforeEach(() => { localStorage.clear(); silence() })
const kinds = () => [...new Set(names().map(n => n.replace(/\d+$/, '')))], pause = (ms = 20) => act(() => new Promise(r => setTimeout(r, ms))), loud = () => screen.queryByRole('button', { name: 'Sound' })
/** Into the game with sound, as after a tap. */
const into = async (id: Id, level = 1, more: object = {}) => { const s = await open(games({ sounds: true, ...more }, { [id]: level })); audio(); const game = await start(id); fireEvent.pointerUp(window); await pause(); return Object.assign(s, { game }) }
const tool = (game: Element, id: string) => buttons(game, '.bench-tool').find(b => b.dataset.with === id)!, task = () => screen.getByRole('heading').textContent
/** With this tool until something else has to be done; every stroke is a while after the one before it. */
const work = async (game: Element, id: string) => { const was = task(); heard.length = 0; click(tool(game, id)); for (let i = 0; i < 90 && task() === was && !over(); i++) { clock.now += 2; click(game.querySelector('.bench-thing')!); await pause(4) } return kinds() }

describe('what one works with', () => {
  it('at the hairdresser: foam, water, the dryer, the comb', async () => { const { game } = await into('hairdresser', 11); expect(await work(game, 'shampoo')).toEqual(['foam']); expect(await work(game, 'shower')).toEqual(['shower']); expect(await work(game, 'dryer')).toEqual(['dryer']); expect(await work(game, 'comb')).toEqual(['comb']) }, 20_000)
  it('the scissors snip once for every cut', async () => {
    const { game } = await into('hairdresser', 6); await work(game, 'comb'); heard.length = 0; const long = () => [...game.querySelectorAll<SVGElement>('.hair-lock')].reduce((n, l) => n + Number(l.dataset.long), 0), was = long(); click(tool(game, 'scissors')); for (let i = 0; i < 4; i++) { click(game.querySelector('.bench-thing')!); await pause(6) }
    expect(was - long()).toBe(4); expect(heard).toHaveLength(4); expect(kinds()).toEqual(['snip'])
  }, 20_000)
  it('colours are sprayed', async () => { const { game } = await into('hairdresser', 21); await work(game, 'comb'); heard.length = 0; for (const b of buttons(game, '.bench-tool')) { click(b); click(game.querySelector('.bench-thing')!); await pause(6) } expect(kinds()).toContain('spray') }, 20_000)
  it('a dryer runs for as long as one holds it, a comb only where it does something', async () => {
    const { game } = await into('hairdresser', 11); await work(game, 'shampoo'); await work(game, 'shower'); heard.length = 0; fireEvent.pointerDown(tool(game, 'dryer'), { button: 0, pointerId: 1 }); await pause(450); expect(names()).toEqual(['dryer']); expect(heard[0]!.stopped).toBe(false)
    fireEvent.pointerUp(game.querySelector('.bench')!, { pointerId: 1 }); await pause(); expect(heard[0]!.stopped).toBe(true); await work(game, 'dryer'); heard.length = 0; fireEvent.pointerDown(tool(game, 'comb'), { button: 0, pointerId: 1 }); await pause(100); expect(heard).toEqual([])
  }, 20_000)
  it('at the dentist: the toothbrush and water', async () => { const { game } = await into('dentist', 1); expect(await work(game, 'brush')).toEqual(['teeth']); if (!over() && tool(game, 'water')) expect(await work(game, 'water')).toEqual(['shower']) }, 20_000)
  it('for an animal: a brush, and what it eats', async () => { quick(); const { game } = await into('caring', 1); await play('caring', game); vi.useRealTimers(); expect(kinds().some(k => ['comb', 'foam', 'crunch', 'nibble', 'plop'].includes(k))).toBe(true) }, 20_000)
  it('washing toys: the brush, the sponge, the cloth and the shower, at a level where one toy has every kind of dirt', async () => { quick(); const { game } = await into('washing', 16); const n = setInterval(() => { clock.now += 2 }, 5); await play('washing', game); clearInterval(n); vi.useRealTimers(); expect(kinds()).toEqual(expect.arrayContaining(['comb', 'foam', 'towel', 'shower'])) }, 30_000)
  it('cooking: the knife', async () => { const { game } = await into('cooking', 1); await play('cooking', game); expect(kinds()).toContain('chop') }, 30_000)
})
describe('in the shop', () => {
  it('everything that goes over the beam beeps, once, and a coin rings', async () => {
    quick(); const { game } = await into('shop', 21); const take = async () => { while (!game.querySelector('.shop-buy')) { for (const b of buttons(game, '.shop-ware:not(:disabled)')) click(b); await pass(300) } }; await take(); heard.length = 0
    const buy = buttons(game, '.shop-buy:not(:disabled)'); for (const b of buy) { click(b); await pass(30) } expect(names()).toEqual(buy.map(() => 'beep')); click(buy[0]!); await pass(30); expect(heard).toHaveLength(buy.length)
    await pass(900); const pile = game.querySelector('.shop-pile'); expect(pile).not.toBeNull(); heard.length = 0; click(pile!); await pass(30); expect(kinds()).toEqual(['coin']); vi.useRealTimers()
  }, 20_000)
})
describe('the end of a level', () => {
  it.each(['puzzle', 'music', 'tracing'] as const)('is festive: %s', async id => { quick(); const { game } = await into(id); expect(tones.length === 0 || id === 'music').toBe(true); await play(id, game); await screen.findByRole('dialog', {}, { timeout: 9000 }); await pass(50); vi.useRealTimers(); expect(tones.length).toBeGreaterThan(20); expect(kinds().some(k => ['yeah', 'horn'].includes(k))).toBe(true) }, 30_000)
  it('and quiet when the sounds are off: nothing is even fetched', async () => { quick(); const { game } = await into('puzzle', 1, { sounds: false }); await play('puzzle', game); await screen.findByRole('dialog', {}, { timeout: 9000 }); await pass(50); vi.useRealTimers(); expect([tones, heard, asked]).toEqual([[], [], []]); expect(loud()).toBeNull() }, 30_000)
})
describe('the loudspeaker', () => {
  it('is in every game with sounds, but not in Music: there the notes are the game', async () => {
    await open(games({ sounds: true })); audio(); click(await screen.findByRole('button', { name: 'Games' })); await screen.findByRole('heading', { name: 'What shall we play?' })
    for (const id of IDS) { click(await screen.findByRole('button', { name: NAMES[id][0] })); await screen.findByRole('region', { name: NAMES[id][0] }); if (id === 'music') expect(loud(), id).toBeNull(); else expect(loud(), id).toHaveAttribute('aria-pressed', 'true'); click(screen.getByRole('button', { name: 'Back to the games' })); await screen.findByRole('heading', { name: 'What shall we play?' }) }
  }, 30_000)
  it('turns them off for this child, for the next time too, and on again with a small sound', async () => {
    const { game } = await into('hairdresser', 11); click(loud()!); await waitFor(() => expect(loud()).toHaveAttribute('aria-pressed', 'false')); expect(await work(game, 'shampoo')).toEqual([]); expect(localStorage.getItem('kids_quiet')).toBe('[4]')
    click(loud()!); await waitFor(() => expect(kinds()).toEqual(['plop'])); expect(localStorage.getItem('kids_quiet')).toBe('[]')
  }, 20_000)
})
describe('who is in the game', () => {
  it('says something now and then, but not through the voice, and not when it is off', async () => {
    quick(); await into('counting'); await pass(400); heard.length = 0; await pass(12_200); expect(heard.length).toBe(1); expect(kinds().every(k => ['yay', 'hehe', 'haha', 'woohoo', 'wow', 'yes', 'ooh'].includes(k)), kinds().join()).toBe(true); heard.length = 0; await pass(60_000); expect(heard.length).toBeGreaterThan(0); expect(heard.length).toBeLessThan(5)
    click(loud()!); await pass(50); heard.length = 0; await pass(40_000); expect(heard).toEqual([]); vi.useRealTimers()
  }, 20_000)
  it('an animal barks, meows, nibbles or squeaks', async () => { quick(); const { game } = await into('caring'); const pet = game.querySelector<SVGElement>('[data-voice]')!.dataset.voice!; heard.length = 0; await pass(30_000); vi.useRealTimers(); expect(kinds().length).toBeGreaterThan(0); expect(kinds().every(k => ({ dog: ['dog'], cat: ['cat', 'purr'], rabbit: ['nibble'], mouse: ['squeak'] })[pet]!.includes(k)), `${pet}: ${kinds().join()}`).toBe(true) }, 20_000)
  it.each([1, 9, 25])('a dinosaur that is brushed free has the voice of its own kind (level %i)', async level => {
    const { game } = await into('dinos', level), { DINOS } = await import('../src/games/dinos'); while (game.querySelector('.dino-sand')) { const before = game.querySelectorAll('.dino-one[data-awake]').length; heard.length = 0; for (let i = 0; i < 24 && game.querySelectorAll('.dino-one[data-awake]').length === before; i++) click(game.querySelector('.dino-sand')!); await pause(); const who = kinds().filter(k => (DINOS as readonly string[]).includes(k)); expect(who).toHaveLength(1); expect([...game.querySelectorAll('.dino-one[data-awake] [data-voice]')].map(e => (e as SVGElement).dataset.voice)).toContain(who[0]) }
  }, 20_000)
  it('and a little one that comes out of its egg chirps', async () => { const { game } = await into('dinos', 35), egg = game.querySelector<HTMLElement>('.g-carry')!; heard.length = 0; for (let i = 0; i < 3; i++) { click(egg); await pause() } expect(kinds()).toEqual(['chop', 'chirp']) })
  it('nobody once the level is done', async () => { quick(); const { game } = await into('counting'); await play('counting', game); await screen.findByRole('dialog', {}, { timeout: 9000 }); await pass(3000); heard.length = 0; await pass(40_000); vi.useRealTimers(); expect(heard).toEqual([]) }, 30_000)
})
describe('who may say something', () => {
  const field = (html: string) => { const f = document.createElement('div'); f.innerHTML = html; document.body.append(f); return f }
  it.each([['a friend', '<span class="fig awake" style="--c:#f00"></span>', true], ['a sleeping one', '<span class="fig asleep"></span>', false], ['one behind a tree', '<span class="act-in"><span class="fig awake"></span></span>', false], ['one that is behind its door', '<span class="act-walker"><span class="fig awake"></span></span>', false], ['one that came out', '<span class="act-walker" data-out=""><span class="fig awake"></span></span>', true], ['the photo of the hairdresser', '<div class="hair-photo"><g data-voice="client"></g></div>', false], ['nobody', '<p></p>', false]])('%s', async (_, html, does) => {
    await open(games({ sounds: true })); audio(); fireEvent.pointerUp(await screen.findByRole('button', { name: 'Games' })); const { wake } = await import('../src/kids/sound'), { somebody } = await import('../src/games/chatter'); wake(); await pause(); somebody(field(html)); await pause(); expect(heard).toHaveLength(does ? 1 : 0)
  })
  it('softly: what the child does itself is heard above it', async () => {
    await open(games({ sounds: true })); audio(); await screen.findByRole('button', { name: 'Games' }); const { wake } = await import('../src/kids/sound'), { somebody } = await import('../src/games/chatter'), { sound } = await import('../src/games/sounds'); wake(); await pause()
    for (const c of ['#f2543d', '#2f6bff', '#33b679', '#ffcc33', '#9b5de5', '#ff8fab']) { somebody(field(`<span class="fig awake" style="--c:${c}"></span>`)); await pause(4) } expect(heard).toHaveLength(6); expect(new Set(kinds()).size).toBeGreaterThan(1); const most = Math.max(...heard.map(h => h.loud)); expect(most).toBeGreaterThan(0); heard.length = 0
    for (const k of ['comb', 'snip', 'foam', 'beep', 'plop'] as const) sound(k); await pause(); expect(heard).toHaveLength(5); for (const h of heard) expect(h.loud / most, h.name).toBeGreaterThan(1.7)
  })
  it('each creature has its own voice, and always the same one', async () => { await open(games({ sounds: true })); audio(); await screen.findByRole('button', { name: 'Games' }); const { wake } = await import('../src/kids/sound'), { somebody } = await import('../src/games/chatter'); wake(); await pause(); for (const c of ['#f2543d', '#f2543d', '#2f6bff']) { somebody(field(`<span class="fig awake" style="--c:${c}"></span>`)); await pause() } const [a, b, c] = heard.map(h => h.rate); expect(heard).toHaveLength(3); expect(a).toBe(b); expect(a).not.toBe(c); for (const r of [a!, c!]) { expect(r).toBeGreaterThan(.9); expect(r).toBeLessThan(1.35) } })
})
