/** The dentist: what there is to do in a mouth, in which order, and that every tool does only its own work. */
import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { layBench, toolFor, type Job } from '../src/games/bench'
import { chance } from '../src/games/chance'
import { make, onTeeth, stagesOf, TEETH, toothAt, trayOf } from '../src/games/dentist'
import { points } from '../src/games/washing'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), jobs = (r: ReturnType<typeof make>) => stagesOf(r).flat(), has = (r: ReturnType<typeof make>, id: string) => jobs(r).some(j => j.id === id)
describe('the levels', () => {
  it('brushing always, and every ten levels something else', () => {
    for (const { l, r } of rounds) {
      const where = `level ${l}`; expect(has(r, 'stain'), where).toBe(true); expect(has(r, 'rinse'), where).toBe(l > 3); if (l < 11) expect(jobs(r).length, where).toBeLessThan(3); if (l > 10 && l < 21) expect(has(r, 'bits'), where).toBe(true); if (l > 20 && l < 31) expect(has(r, 'drill') && has(r, 'fill'), where).toBe(true); if (l > 30 && l < 41) expect(has(r, 'gap'), where).toBe(true); if (l > 40 && l < 51) expect(has(r, 'brace'), where).toBe(true)
      if (l > 50) expect(['bits', 'drill', 'gap', 'brace'].filter(id => has(r, id)).length, where).toBeGreaterThan(1); expect(stagesOf(r).length, where).toBeLessThan(9)
    }
  })
  it('first out what is stuck, then drill, fill, a new tooth, brush, rinse, and the brace last', () => { const order = ['bits', 'drill', 'fill', 'gap', 'stain', 'rinse', 'brace']; for (const { l, r } of rounds) { const ids = jobs(r).map(j => j.id); expect(ids, `level ${l}`).toEqual(order.filter(x => ids.includes(x))) } })
  it('no tooth has two things at once, and none is where another is gone', () => { for (const { l, r } of rounds) { const all = [...r.holes, ...r.gaps.map(g => g.tooth)]; expect(new Set(all).size, `level ${l}`).toBe(all.length); for (const g of r.gaps) { expect(r.stains).not.toContain(g.tooth); expect(trayOf(r).filter(f => f === g.form).length).toBe(1) } } })
  it('the brace goes on as it began', () => { for (const { l, r } of rounds) if (r.brace) { const { colours, from, unit } = r.brace; expect(from, `level ${l}`).toBeGreaterThanOrEqual(unit * 2 > 5 ? unit + 1 : unit * 2 - 1); expect(from).toBeLessThan(6); colours.forEach((c, i) => expect(c).toBe(colours[i % unit])); expect(new Set(colours).size).toBeGreaterThan(1) } })
  it('there is something to brush on every tooth that is dirty, and nothing beside them', () => { for (const { l, r } of rounds.filter(x => x.l % 7 === 0)) { const on = onTeeth(r.stains); for (const t of r.stains) { const { x, y } = toothAt(t); expect(on(x, y), `level ${l}`).toBe(true) } expect(on(50, 63)).toBe(false); expect(points('all', on).length).toBeGreaterThan(r.stains.length * 3) } expect(TEETH).toBe(12) })
  it('on every screen the mouth is large, and a finger can take every tool', () => {
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const n of [1, 3, 5, 6, 8]) for (const aside of [true, false]) { const lay = layBench({ w, h }, n, aside), where = `${name}, ${n} tools`; expect(lay.big, where).toBeGreaterThanOrEqual(44); expect(lay.size, where).toBeGreaterThanOrEqual(250); expect(lay.x - lay.size * .12, where).toBeGreaterThanOrEqual(-1); expect(lay.x + lay.size * 1.12, where).toBeLessThanOrEqual(w + 1); expect(lay.y + lay.size * 1.12, where).toBeLessThanOrEqual(h + 1)
      for (let i = 0; i < n; i++) { const p = lay.at(i); expect(p.x - lay.big / 2, where).toBeGreaterThanOrEqual(0); expect(p.x + lay.big / 2, where).toBeLessThanOrEqual(w); expect(p.y + lay.big / 2, where).toBeLessThanOrEqual(h); expect(p.x + lay.big / 2 <= lay.x - lay.size * .1 || p.y - lay.big / 2 >= lay.y + lay.size * 1.1, `${where}: beside the mouth`).toBe(true) } }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { dentist: level }), more), game = await start('dentist', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const tool = (game: Element, id: string) => buttons(game, '.bench-tool').find(b => b.dataset.with === id)!, mouth = (game: Element) => game.querySelector<HTMLElement>('.bench-thing')!, on = (game: Element) => buttons(game, '.bench-tool').find(b => b.getAttribute('aria-checked') === 'true')?.dataset.with
/** Again and again with the same tool, until the task is another one or it is over. */
const work = async (game: Element, id: string) => { const was = task(); click(tool(game, id)); for (let i = 0; i < 60 && task() === was && !screen.queryByRole('dialog'); i++) { click(mouth(game)); await pause(5) } }

describe('at the dentist', () => {
  it('the brush takes off the dirt, the water the foam, and nobody changes what is in the hand', async () => {
    const { s, game } = await at(6); expect(task()).toBe('Brush the teeth clean'); await work(game, 'brush'); expect(task()).toBe('Rinse off the foam'); expect(on(game)).toBe('brush'); expect(s.sent.some(([w]) => w === 'dentist')).toBe(false)
    click(mouth(game)); expect(task()).toBe('Rinse off the foam'); expect(tool(game, 'water').dataset.calls).toBe(''); await work(game, 'water'); expect(task()).toBe('How they shine!'); await waitFor(() => expect(s.sent.filter(([w]) => w === 'dentist').length).toBe(1)); await waitFor(() => screen.getByRole('dialog'), { timeout: 5000 })
  }, 15_000)
  it('what is stuck comes out first; brushing does nothing until then', async () => { const { game } = await at(12); expect(task()).toBe('Take out what is stuck'); const n = game.querySelectorAll('.tooth-bit:not([data-out])').length; expect(n).toBeGreaterThan(1); click(tool(game, 'brush')); click(mouth(game)); expect(game.querySelectorAll('.tooth-bit:not([data-out])').length).toBe(n); await work(game, 'tweezers'); expect(task()).toBe('Brush the teeth clean') })
  it('a hole is drilled clean and then filled', async () => { const { game } = await at(22); expect(task()).toBe('A hole! Hold the drill on it'); await work(game, 'drill'); expect(task()).toBe('Now fill the hole'); await work(game, 'fill'); expect(game.querySelectorAll('.tooth-hole[data-filled]').length).toBeGreaterThan(0) })
  it('which tooth fits: another one comes back', async () => { const { game } = await at(32), r = game.querySelector<HTMLElement>('.tooth-gap')!.dataset.form!, other = buttons(game, '.bench-tool').find(b => b.dataset.with !== r)!; expect(task()).toBe('Which tooth fits here?'); click(other); click(mouth(game)); expect(task()).toBe('That one does not fit'); expect(game.querySelector('.tooth-gap')).not.toBeNull(); click(tool(game, r)); click(mouth(game)); await pause(50); expect(game.querySelector(`.tooth-gap[data-form=${r}]`)).toBeNull(); expect(task()).not.toBe('That one does not fit') })
  it('the brace: the next colour', async () => { const { game } = await at(41); await work(game, 'brush'); await work(game, 'water'); expect(task()).toBe('Which colour comes next?'); expect(game.querySelectorAll('.tooth-block[data-empty]').length).toBeGreaterThan(0) }, 15_000)
  it('with a finger: holding the drill still is enough', async () => { const { game } = await at(22), t = tool(game, 'drill'), field = game.querySelector<HTMLElement>('.bench')!, spot = game.querySelector<HTMLElement>('.tooth-hole')!.dataset.at!.split(' ').map(Number), lay = layBench({ w: 1180, h: 716 }, buttons(game, '.bench-tool').length, false), x = lay.x + spot[0]! / 100 * lay.size, y = lay.y + spot[1]! / 100 * lay.size
    fireEvent.pointerDown(t, { pointerId: 1, button: 0, clientX: 20, clientY: 20 }); fireEvent.pointerMove(field, { pointerId: 1, clientX: x, clientY: y }); await pause(1900); expect(game.querySelector('.tooth-hole[data-clean]')).not.toBeNull(); fireEvent.pointerUp(field, { pointerId: 1, clientX: x, clientY: y }) }, 10_000)
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toBe('Poets de tanden schoon') })
  it('every job has a tool that is there', () => { for (const { l, r } of rounds) for (const j of jobs(r) as Job[]) for (const i of j.how === 'rub' ? [0] : j.spots.keys()) expect(toolFor(j, i), `level ${l}, ${j.id}`).toBeTruthy() })
})
