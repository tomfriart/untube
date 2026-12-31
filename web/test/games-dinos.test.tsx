/** Learning the dinosaurs, with real pictures: from under the sand, by their shadow, their little one, what they eat, what they have, in halves, and by their bones. */
import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { ALL_BONES, BONES, DINOS, FOOD, KINDS, layDinos, make, PART, type Kind } from '../src/games/dinos'
import { BONE_AT, boxOf, LIVING, PART_AT, SKELETON } from '../src/games/dinopics'
import { WORDS } from '../src/games/words'
import { buttons, click, games, open, PLAY, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) })))
const SCREENS = [['tablet', 1180, 716], ['upright', 820, 1076], ['phone', 390, 760], ['small', 360, 556], ['sideways', 844, 322]] as const
/** At which level a kind comes for the n-th time. */
const levelOf = (kind: Kind, nth = 1) => (nth - 1) * KINDS.length + KINDS.indexOf(kind) + 1
it('what is true: who eats what, and what each has', () => {
  expect(DINOS.length).toBe(15); expect(DINOS.filter(d => FOOD[d] === 'meat').sort()).toEqual(['carno', 'compso', 'dilo', 'raptor', 'trex']); expect(DINOS.filter(d => FOOD[d] === 'fish')).toEqual(['spino'])
  expect(PART).toEqual({ tri: 'horns', stego: 'plates', ankylo: 'club', raptor: 'feathers', spino: 'sail', styraco: 'crown', pachy: 'dome', theri: 'claws', dilo: 'crest' })
})
it('each by its own name, as it is called', () => {
  const NAMES = ['Tyrannosaurus rex', 'Triceratops', 'Stegosaurus', 'Brachiosaurus', 'Ankylosaurus', 'Velociraptor', 'Spinosaurus', 'Iguanodon', 'Diplodocus', 'Carnotaurus', 'Styracosaurus', 'Pachycephalosaurus', 'Therizinosaurus', 'Dilophosaurus', 'Compsognathus']
  for (const w of [WORDS.en, WORDS.nl]) { expect(DINOS.map(d => w.dinos.name[d])).toEqual(NAMES); for (const d of DINOS) for (const say of [w.dinos.that[d], w.dinos.about[d], w.dinos.eats[d]]) expect(say).toContain(w.dinos.name[d]) }
  expect(JSON.stringify([WORDS.en.dinos, WORDS.nl.dinos])).not.toMatch(/langnek|driehoorn|knotsstaart|zeilrug|long-neck|three-horn|club-tail|sail-back|parasaurolophus/i)
})
describe('the pictures', () => {
  const inside = (all: readonly string[]) => { const b = boxOf(all); expect(b.w).toBeGreaterThan(3); expect(b.h).toBeGreaterThan(5); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(100); expect(b.y + b.h).toBeLessThanOrEqual(100) }
  it('there is one of each, and of seven of them their bones', () => {
    for (const d of DINOS) { expect(LIVING[d].src, d).toMatch(/\.webp/); expect(LIVING[d].wide).toBeGreaterThan(1.4); expect(LIVING[d].wide).toBeLessThan(4.1) }
    expect(Object.keys(SKELETON).sort()).toEqual(['carno', 'compso', 'raptor', 'spino', 'stego', 'trex', 'tri']); expect(Object.keys(BONES).sort()).toEqual(Object.keys(SKELETON).sort())
  })
  it('what one can take off lies within the picture, and so do the bones', () => {
    for (const d of Object.keys(PART) as (keyof typeof PART)[]) inside(PART_AT[d])
    for (const [d, bones] of Object.entries(BONES)) for (const b of bones) if (b !== 'ribs') inside(BONE_AT[d as keyof typeof BONE_AT][b]!)
  })
})
describe('the levels', () => {
  it('another thing to do in every level, eight of them, and each time they come a little more', () => {
    for (const { l, r } of rounds) { const where = `level ${l}`; expect(r.kind, where).toBe(KINDS[(l - 1) % 8]); expect(new Set(r.shown).size, where).toBe(r.shown.length); expect(new Set(r.things.map(t => t.id)).size, where).toBe(r.things.length); for (const t of r.things) expect(r.shown, where).toContain(t.of) }
    expect(new Set(KINDS).size).toBe(8); const n = (k: Kind, nth: number) => make(levelOf(k, nth), chance(nth)).shown.length
    for (const k of ['shadow', 'eggs', 'part', 'half', 'bones'] as const) expect([n(k, 1), n(k, 7)], k).toEqual([2, 5]); expect([n('sand', 1), n('sand', 2), n('sand', 7)]).toEqual([1, 2, 3]); expect([n('eat', 1), n('eat', 7)]).toEqual([2, 4]); expect([n('build', 1), n('build', 7)]).toEqual([1, 1])
  })
  it('who misses something has something to miss, and bones are only asked of who has a skeleton', () => { for (const { r } of rounds) { if (r.kind === 'part') for (const d of r.shown) expect(Object.keys(PART)).toContain(d); if (r.kind === 'bones' || r.kind === 'build') for (const d of r.shown) expect(Object.keys(SKELETON)).toContain(d) } })
  it('there is food for everybody, of two kinds at least', () => { for (const { l, r } of rounds) if (r.kind === 'eat') { expect(new Set(r.shown.map(d => FOOD[d])).size, `level ${l}`).toBeGreaterThan(1); for (const d of r.shown) expect(r.things.filter(t => t.of === d).length).toBe(r.bites); for (const t of r.things) expect(t.what).toBe(FOOD[t.of]); expect(r.helps).toBe(l < 25) } })
  it('a skeleton comes apart: first in four, later all there is', () => { for (const { l, r } of rounds) if (r.kind === 'build') { const all = r.things.map(t => t.what), d = r.shown[0] as keyof typeof BONES; expect(all).toEqual(expect.arrayContaining(['skull', 'ribs', 'tail', 'legs'])); expect(all.length, `level ${l}`).toBe(l < 25 ? 4 : BONES[d].length); for (const b of all) expect(ALL_BONES).toContain(b) } })
  it('only an egg can be shut', () => { for (const { l, r } of rounds) expect(r.shut, `level ${l}`).toBe(r.kind === 'eggs' && l > 16) })
  it('in halves: by turns the head and the tail are missing', () => { expect([1, 2, 3, 4].map(n => make(levelOf('half', n), chance(n)).brings)).toEqual(['tail', 'head', 'tail', 'head']) })
  it('large enough for a finger, and inside, on every screen', () => {
    for (const { l, r } of rounds) for (const [name, w, h] of SCREENS) { const lay = layDinos({ w, h }, r), where = `level ${l}, ${r.kind}, ${name}`
      expect(Math.min(lay.wide, lay.high), where).toBeGreaterThan(h < 400 ? 54 : 64); if (r.things.length) { expect(lay.lies, where).toBeGreaterThan(41); expect(lay.long, where).toBeGreaterThanOrEqual(lay.lies) }
      const all = [...lay.places.map(p => [p, lay.wide, lay.high] as const), ...r.things.map((_, i) => [lay.tray(i), lay.long, lay.lies] as const)]
      for (const [p, a, b] of all) { expect(p.x - a / 2, where).toBeGreaterThan(-2); expect(p.x + a / 2, where).toBeLessThan(w + 2); expect(p.y - b / 2, where).toBeGreaterThan(-2); expect(p.y + b / 2, where).toBeLessThan(h + 2) }
      all.forEach(([p, a, b], i) => all.slice(i + 1).forEach(([q, c, d]) => expect(Math.max(Math.abs(p.x - q.x) / ((a + c) / 2), Math.abs(p.y - q.y) / ((b + d) / 2)), where).toBeGreaterThan(.92)))
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { dinos: level }), more), game = await start('dinos', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, told = (s: Awaited<ReturnType<typeof at>>['s']) => s.sent.filter(([w]) => w === 'dinos').length, ends = async (s: Awaited<ReturnType<typeof at>>['s']) => { await waitFor(() => expect(told(s)).toBe(1), { timeout: 4000 }); let said = ''; const on = await waitFor(() => { const b = document.querySelector('.film-on'); if (!b) { said = task()!; throw new Error('no film yet') } return b }, { timeout: 7000 }); click(on); await waitFor(() => screen.getByRole('dialog'), { timeout: 3000 }); return said }
const pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))

/** The pictures that are seen whole, those that are a shadow, and those of which something is not there. */
const photos = (e: Element) => [...e.querySelectorAll<HTMLImageElement>('img')], dark = (e: Element) => photos(e).filter(i => i.dataset.dark !== undefined).length
const ABOUT = Object.values(WORDS.en.dinos.about), EATS = Object.values(WORDS.en.dinos.eats)

describe('with the dinosaurs', () => {
  it('under the sand: it is brushed free, and then says who it is', async () => {
    const { s, game } = await at(1); expect(task()).toBe('Brush the sand away'); const sand = game.querySelector<HTMLElement>('.dino-sand')!, dino = () => game.querySelector<HTMLElement>('.dino-one')!, grains = () => game.querySelectorAll('.dino-grain').length, before = grains(); expect(dino().dataset.awake).toBeUndefined(); expect(game.querySelector('.dino-name')).toBeNull(); expect(before).toBeGreaterThan(15); expect(photos(dino()).length).toBe(1)
    click(sand); expect(grains()).toBeLessThan(before); expect(grains()).toBeGreaterThan(0); for (let i = 0; i < 12 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!); expect(dino().dataset.awake).toBe(''); expect(game.querySelector('.dino-name')).toBeTruthy(); expect(ABOUT).toContain(await ends(s))
  }, 15_000)
  it('a quick finger that came down beside it sweeps all that lies on its way, and going over it twice is needed later', async () => {
    const { game } = await at(1), sand = game.querySelector<HTMLElement>('.dino-sand')!, left = () => game.querySelectorAll('.dino-grain').length, px = (k: 'left' | 'top' | 'width' | 'height') => parseFloat(sand.style[k]), y = px('top') + px('height') / 2, n = left(), field = game.querySelector('.dino-all')!, finger = (type: string, x: number, y: number) => act(() => { field.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, clientX: x, clientY: y })) })
    await finger('pointerdown', px('left') - 30, y); await finger('pointermove', px('left') + px('width') + 30, y); await finger('pointerup', px('left') + px('width') + 30, y); expect(n - left()).toBeGreaterThanOrEqual(8); document.body.innerHTML = ''
    const later = (await at(levelOf('sand', 4))).game, m = later.querySelectorAll('.dino-grain').length; click(later.querySelector('.dino-sand')!); expect(later.querySelectorAll('.dino-grain').length).toBe(m); expect(later.querySelectorAll('.dino-grain[data-thin]').length).toBeGreaterThan(0)
  })
  it('whose shadow: it is dark until the right one comes, and says its name only then', async () => {
    const { s, game } = await at(levelOf('shadow')), goals = buttons(game, '.g-goal'), [first] = buttons(game, '.g-carry'), name = first!.getAttribute('aria-label')!; expect(task()).toBe('Whose shadow is this?'); expect(goals.map(dark)).toEqual(goals.map(() => 1)); expect(game.querySelector('.dino-goal .dino-name')).toBeNull(); expect(game.querySelectorAll('.dino-name').length).toBe(0)
    click(first!); click(goals.find(g => !g.getAttribute('aria-label')!.endsWith(name))!); expect(first!.dataset.placed).toBeUndefined(); expect(goals.map(dark)).toEqual(goals.map(() => 1)); await PLAY.carry!(game); expect(goals.map(dark)).toEqual(goals.map(() => 0)); expect(game.querySelectorAll('.dino-name').length).toBe(goals.length); await ends(s)
  }, 15_000)
  it('what is missing: the wrong part does not stay', async () => {
    const { s, game } = await at(levelOf('part', 2)); expect(task()).toBe('What is missing?'); expect(buttons(game, '.g-goal').map(dark)).toEqual(buttons(game, '.g-goal').map(() => 1)); const [first] = buttons(game, '.g-carry'), name = first!.getAttribute('aria-label')!; click(first!); click(buttons(game, '.g-goal').find(g => !g.getAttribute('aria-label')!.endsWith(`: ${name}`))!); expect(first!.dataset.placed).toBeUndefined(); await PLAY.carry!(game); expect(buttons(game, '.g-goal').map(dark)).toEqual(buttons(game, '.g-goal').map(() => 0)); await ends(s)
  }, 15_000)
  it('in halves: the other half belongs to one of them only', async () => {
    const { s, game } = await at(levelOf('half')); expect(task()).toBe('Which halves go together?'); const goals = buttons(game, '.g-goal'), [first] = buttons(game, '.g-carry'); expect(goals.length).toBe(2); click(first!); const wrong = goals.find(g => g.dataset.dino !== first!.dataset.of)!; click(wrong); expect(first!.dataset.placed).toBeUndefined(); await PLAY.carry!(game); expect(goals.map(dark)).toEqual([0, 0]); await ends(s)
  }, 15_000)
  it('what they eat: one that does not like it says what it does eat, and shows it', async () => {
    const { s, game } = await at(levelOf('eat', 5)); expect(task()).toBe('What do they eat?'); expect(game.querySelector('.dino-thinks')).toBeNull(); const goals = buttons(game, '.g-goal'), [first] = buttons(game, '.g-carry'), food = first!.getAttribute('aria-label')!, other = goals.find(g => !g.getAttribute('aria-label')!.endsWith(`: ${food}`))!
    click(first!); click(other); expect(task()).toMatch(/eats (plants|meat|fish)/); expect(game.querySelector('.dino-thinks')).toBeTruthy(); expect([...game.querySelectorAll('[data-bites]')].map(e => e.getAttribute('data-bites'))).toEqual(goals.map(() => '0')); await PLAY.carry!(game); expect([...game.querySelectorAll('[data-bites]')].map(e => e.getAttribute('data-bites'))).toEqual(goals.map(() => '2')); expect(EATS).toContain(await ends(s)); document.body.innerHTML = ''; expect((await at(levelOf('eat'))).game.querySelector('.dino-thinks')).toBeTruthy()
  }, 20_000)
  it('the little ones: an egg that is shut has to be opened first', async () => {
    const { s, game } = await at(levelOf('eggs', 5)), eggs = () => buttons(game, '.g-carry'); expect(task()).toBe('Whose little one is it?'); expect(game.querySelector('.dino-carry img')).toBeNull(); click(eggs()[0]!); expect(eggs()[0]!.getAttribute('aria-pressed')).toBe('false'); expect(eggs()[0]!.dataset.cracks).toBe('1'); for (const e of eggs()) for (let i = 0; i < 4 && e.dataset.cracks !== '3'; i++) click(e); for (const e of eggs()) expect(e.dataset.cracks).toBe('3'); await PLAY.carry!(game); expect(game.querySelectorAll('.dino-child').length).toBe(buttons(game, '.g-goal').length); await ends(s)
  }, 15_000)
  it('whose bones', async () => { const { s, game } = await at(levelOf('bones', 2)); expect(task()).toBe('Whose bones are these?'); expect(game.querySelectorAll('[data-bones]').length).toBe(buttons(game, '.g-goal').length); await PLAY.carry!(game); expect(game.querySelectorAll('[data-bones]').length).toBe(0); await ends(s) }, 15_000)
  it('bones are dug up, and only then put together; at the end it is alive again', async () => {
    const { s, game } = await at(levelOf('build')); expect(task()).toBe('Dig up the bones'); expect(buttons(game, '.g-carry').length).toBe(0); expect(game.querySelectorAll('.dino-sand').length).toBe(4); const one = game.querySelector('.dino-sand')!; for (let i = 0; i < 9 && one.isConnected; i++) click(one); expect(buttons(game, '.g-carry').length).toBe(1)
    for (let i = 0; i < 60 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!); expect(task()).toBe('Put the bones together'); expect(buttons(game, '.g-carry').length).toBe(4); await PLAY.carry!(game); await waitFor(() => expect(game.querySelector('.dino-one[data-awake]')).toBeTruthy(), { timeout: 3000 }); await ends(s)
  }, 15_000)
  it.each(KINDS.map(k => [k]))('%s: at the end the top says something about the last one, and stays until the film', async kind => {
    const { s, game } = await at(levelOf(kind)); for (let i = 0; i < 60 && game.querySelector('.dino-sand'); i++) click(game.querySelector('.dino-sand')!); if (kind !== 'sand') await PLAY.carry!(game); await waitFor(() => expect(kind === 'eat' ? EATS : ABOUT).toContain(task()), { timeout: 2500 }); const told_ = task(); expect(screen.queryByRole('dialog')).toBeNull(); expect(await ends(s)).toBe(told_)
  }, 15_000)
  it('a picture that does not come: its name stands there instead', async () => { const { game } = await at(levelOf('bones')); for (const b of buttons(game, '.g-carry')) { const [pic] = photos(b); expect(pic!.alt).toBe(b.getAttribute('aria-label')); fireEvent.error(pic!) } await PLAY.carry!(game); expect(game.querySelectorAll('.dino-name').length).toBe(2) })
  it('in Dutch', async () => { const { game } = await at(levelOf('shadow', 3), { language: 'nl' }); expect(task()).toBe('Van wie is deze schaduw?'); expect(buttons(game, '.g-carry').map(b => b.getAttribute('aria-label')).every(n => Object.values(WORDS.nl.dinos.name).includes(n!))).toBe(true); await pause(10) })
})
