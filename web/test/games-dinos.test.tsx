/** Learning the dinosaurs: from under the sand, what each has, what it eats, its little one, its bones, and digging those up. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { DINOS, FOOD, layDinos, make, PART } from '../src/games/dinos'
import { buttons, click, games, open, PLAY, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) })))
const SCREENS = [['tablet', 1180, 716], ['upright', 820, 1076], ['phone', 390, 760], ['small', 360, 556], ['sideways', 844, 322]] as const
it('what is true: who eats what, and what each has', () => {
  expect(DINOS.length).toBe(7); expect(DINOS.filter(d => FOOD[d] === 'meat').sort()).toEqual(['raptor', 'trex']); expect(DINOS.filter(d => FOOD[d] === 'fish')).toEqual(['spino'])
  expect(PART).toEqual({ tri: 'horns', stego: 'plates', ankylo: 'club', raptor: 'feathers', spino: 'sail' })
})
describe('the levels', () => {
  it('every ten levels something else, and more of it', () => {
    for (const { l, r } of rounds) { const where = `level ${l}`; expect(r.kind, where).toBe(['sand', 'part', 'eat', 'eggs', 'bones', 'build'][Math.ceil(l / 10) - 1]); expect(new Set(r.shown).size, where).toBe(r.shown.length); expect(new Set(r.things.map(t => t.id)).size, where).toBe(r.things.length); for (const t of r.things) expect(r.shown, where).toContain(t.of) }
    const n = (l: number) => { const r = make(l, chance(l)); return [r.shown.length, r.things.length] }; expect([1, 10, 11, 20, 31, 40, 41, 50].map(n)).toEqual([[1, 0], [3, 0], [2, 2], [5, 5], [2, 2], [5, 5], [3, 3], [6, 6]]); expect(n(51)).toEqual([1, 4]); expect(n(60)[1]).toBeGreaterThan(4)
  })
  it('who misses something has something to miss', () => { for (const { r } of rounds) if (r.kind === 'part') for (const d of r.shown) expect(Object.keys(PART)).toContain(d) })
  it('there is food for everybody, of two kinds at least', () => { for (const { l, r } of rounds) if (r.kind === 'eat') { expect(new Set(r.shown.map(d => FOOD[d])).size, `level ${l}`).toBeGreaterThan(1); for (const d of r.shown) expect(r.things.filter(t => t.of === d).length).toBe(r.bites); for (const t of r.things) expect(t.what).toBe(FOOD[t.of]); expect(r.tells).toBe(l < 26) } })
  it('large enough for a finger, and inside, on every screen', () => {
    for (const { l, r } of rounds) for (const [name, w, h] of SCREENS) { const lay = layDinos({ w, h }, r), where = `level ${l}, ${name}`
      expect(Math.min(lay.wide, lay.high), where).toBeGreaterThan(r.shown.length > 4 && h < 400 ? 60 : 64); if (r.things.length) expect(lay.lies, where).toBeGreaterThan(44)
      const all = [...lay.places.map(p => [p, lay.wide, lay.high] as const), ...r.things.map((_, i) => [lay.tray(i), lay.lies, lay.lies] as const)]
      for (const [p, a, b] of all) { expect(p.x - a / 2, where).toBeGreaterThan(-2); expect(p.x + a / 2, where).toBeLessThan(w + 2); expect(p.y - b / 2, where).toBeGreaterThan(-2); expect(p.y + b / 2, where).toBeLessThan(h + 2) }
      all.forEach(([p, a, b], i) => all.slice(i + 1).forEach(([q, c, d]) => expect(Math.max(Math.abs(p.x - q.x) / ((a + c) / 2), Math.abs(p.y - q.y) / ((b + d) / 2)), where).toBeGreaterThan(.92)))
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { dinos: level }), more), game = await start('dinos', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, told = (s: Awaited<ReturnType<typeof at>>['s']) => s.sent.filter(([w]) => w === 'dinos').length, ends = async (s: Awaited<ReturnType<typeof at>>['s']) => { await waitFor(() => expect(told(s)).toBe(1), { timeout: 4000 }); await waitFor(() => screen.getByRole('dialog'), { timeout: 7000 }) }
const pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))

describe('with the dinosaurs', () => {
  it('under the sand: it sleeps until it is brushed free, and then says who it is', async () => {
    const { s, game } = await at(1); expect(task()).toBe('Brush the sand away'); const sand = game.querySelector<HTMLElement>('.dino-sand')!, dino = () => game.querySelector<HTMLElement>('.dino-one')!, grains = () => game.querySelectorAll('.dino-grain').length, before = grains(); expect(dino().dataset.awake).toBeUndefined(); expect(before).toBeGreaterThan(15)
    click(sand); expect(grains()).toBeLessThan(before); expect(grains()).toBeGreaterThan(0); for (let i = 0; i < 12 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!); expect(dino().dataset.awake).toBe(''); expect(task()).not.toBe('Brush the sand away'); await ends(s)
  }, 15_000)
  it('a quick finger that came down beside it sweeps all that lies on its way, and going over it twice is needed from level 6', async () => {
    const { game } = await at(1), sand = game.querySelector<HTMLElement>('.dino-sand')!, left = () => game.querySelectorAll('.dino-grain').length, px = (k: 'left' | 'top' | 'width' | 'height') => parseFloat(sand.style[k]), y = px('top') + px('height') / 2, n = left(), field = game.querySelector('.dino-all')!, finger = (type: string, x: number, y: number) => act(() => { field.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, clientX: x, clientY: y })) })
    await finger('pointerdown', px('left') - 30, y); await finger('pointermove', px('left') + px('width') + 30, y); await finger('pointerup', px('left') + px('width') + 30, y); expect(n - left()).toBeGreaterThanOrEqual(8); document.body.innerHTML = ''
    const later = (await at(6)).game, m = later.querySelectorAll('.dino-grain').length; click(later.querySelector('.dino-sand')!); expect(later.querySelectorAll('.dino-grain').length).toBe(m); expect(later.querySelectorAll('.dino-grain[data-thin]').length).toBeGreaterThan(0)
  })
  it('what is missing: the wrong part does not stay', async () => {
    const { s, game } = await at(13); expect(task()).toBe('What is missing?'); const [first] = buttons(game, '.g-carry'), name = first!.getAttribute('aria-label')!; click(first!); click(buttons(game, '.g-goal').find(g => !g.getAttribute('aria-label')!.endsWith(`: ${name}`))!); expect(first!.dataset.placed).toBeUndefined(); await PLAY.carry!(game); await ends(s)
  }, 15_000)
  it('what they eat: one that does not like it says what it does eat, and shows it', async () => {
    const { s, game } = await at(28); expect(task()).toBe('What do they eat?'); expect(game.querySelector('.dino-thinks')).toBeNull(); const goals = buttons(game, '.g-goal'), [first] = buttons(game, '.g-carry'), food = first!.getAttribute('aria-label')!, other = goals.find(g => !g.getAttribute('aria-label')!.endsWith(`: ${food}`))!
    click(first!); click(other); expect(task()).toMatch(/eats (plants|meat|fish)/); expect(game.querySelector('.dino-thinks')).toBeTruthy(); expect([...game.querySelectorAll('[data-bites]')].map(e => e.getAttribute('data-bites'))).toEqual(goals.map(() => '0')); await PLAY.carry!(game); expect([...game.querySelectorAll('[data-bites]')].map(e => e.getAttribute('data-bites'))).toEqual(goals.map(() => '2')); await ends(s); document.body.innerHTML = ''; expect((await at(22)).game.querySelectorAll('.dino-thinks').length).toBeGreaterThan(1)
  }, 20_000)
  it('the little ones: an egg that is shut has to be opened first', async () => {
    const { s, game } = await at(37), eggs = () => buttons(game, '.g-carry'); expect(task()).toBe('Whose little one is it?'); click(eggs()[0]!); expect(eggs()[0]!.getAttribute('aria-pressed')).toBe('false'); expect(eggs()[0]!.dataset.cracks).toBe('1'); for (const e of eggs()) for (let i = 0; i < 4 && e.dataset.cracks !== '3'; i++) click(e); for (const e of eggs()) expect(e.dataset.cracks).toBe('3'); if (eggs().some(e => e.getAttribute('aria-pressed') === 'true')) throw new Error('picked up by opening'); await PLAY.carry!(game); await ends(s)
  }, 15_000)
  it('whose bones', async () => { const { s, game } = await at(43); expect(task()).toBe('Whose bones are these?'); expect(game.querySelectorAll('[data-bones]').length).toBe(buttons(game, '.g-goal').length); await PLAY.carry!(game); await ends(s) }, 15_000)
  it('bones are dug up, and only then put together; at the end it is alive again', async () => {
    const { s, game } = await at(51); expect(buttons(game, '.g-carry').length).toBe(0); expect(game.querySelectorAll('.dino-sand').length).toBe(4); const one = game.querySelector('.dino-sand')!; for (let i = 0; i < 9 && one.isConnected; i++) click(one); expect(buttons(game, '.g-carry').length).toBe(1)
    for (let i = 0; i < 60 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!); expect(buttons(game, '.g-carry').length).toBe(4); await PLAY.carry!(game); await waitFor(() => expect(game.querySelector('.dino-one[data-awake]')).toBeTruthy(), { timeout: 3000 }); await ends(s)
  }, 15_000)
  it('the name a child knows, and where there is room the real one below it in small letters', async () => {
    const { WORDS: { en, nl } } = await import('../src/games/words'); expect(Object.values(en.dinos.name)).toEqual(['T. rex', 'Three-horn', 'Stegosaurus', 'Long-neck', 'Club-tail', 'Raptor', 'Sail-back']); expect(Object.values(nl.dinos.name)).toEqual(['T. rex', 'Driehoorn', 'Stegosaurus', 'Langnek', 'Knotsstaart', 'Raptor', 'Zeilrug'])
    for (const w of [en, nl]) for (const [d, told] of Object.entries(w.dinos.about)) expect(told.toLowerCase(), d).toContain(w.dinos.name[d as keyof typeof w.dinos.name].toLowerCase())
    const { game } = await at(13), names = [...game.querySelectorAll('.dino-name')]; expect(names.length).toBeGreaterThan(1); for (const x of names) { const real = { 'Three-horn': 'Triceratops', 'Club-tail': 'Ankylosaurus', Raptor: 'Velociraptor', 'Sail-back': 'Spinosaurus' }[x.firstChild!.textContent!]; expect(x.querySelector('small')?.textContent).toBe(real) }
  })
  it('in Dutch', async () => { const { game } = await at(45, { language: 'nl' }); expect(task()).toBe('Van wie zijn deze botten?'); expect(buttons(game, '.g-carry').length).toBe(4); await pause(10) })
})
