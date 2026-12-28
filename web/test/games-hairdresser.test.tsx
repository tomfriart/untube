/** The hairdresser: what is done to the hair and in which order, how long and which colour, the pattern, and the photo that turns over. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { inHair, lockAt, LOCKS, make, stagesOf } from '../src/games/hairdresser'
import { points } from '../src/games/washing'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), ids = (r: ReturnType<typeof make>) => stagesOf(r).flat().map(j => j.id)
describe('the levels', () => {
  it('every ten levels something else, and always in an order that works', () => {
    const order = ['dirt', 'foam', 'drops', 'comb', 'cut', 'colour', 'decor']
    for (const { l, r } of rounds) { const has = ids(r), where = `level ${l}`; expect(has, where).toEqual(order.filter(x => has.includes(x))); expect(has, where).toContain('comb'); if (l > 3 && l < 11) expect(has, where).toContain('cut'); expect(has.includes('dirt'), where).toBe(l > 10 && l < 21 || l > 55); expect(has.includes('colour'), where).toBe(l > 20); expect(has.includes('decor'), where).toBe(l > 30 && l < 41 || l > 50); expect(r.photo, where).toBe(l < 21 || l > 40 && l < 51 ? 'none' : l < 51 ? 'hangs' : 'turns') }
  })
  it('all of the hair stays in the drawing, however long', () => { for (let i = 0; i < LOCKS; i++) for (const long of [1, 2, 3]) for (const p of Object.values(lockAt(i, long))) { expect(p.x).toBeGreaterThan(-5); expect(p.x).toBeLessThan(105); expect(p.y).toBeGreaterThan(-5); expect(p.y).toBeLessThan(105) } expect(points('all', inHair(2)).length).toBeGreaterThan(60); expect(inHair(2)(50, 58)).toBe(false) })
  it('it is cut to a length that is shorter, and the colours are other ones than its own', () => { for (const { l, r } of rounds) { if (ids(r).includes('cut')) { expect(r.want, `level ${l}`).toBeLessThan(r.long); expect(r.want).toBeGreaterThan(0) } else expect(r.want).toBe(r.long); if (r.colours.length) { expect(r.colours.length).toBe(LOCKS); expect(r.cans.length, `level ${l}`).toBeGreaterThan(new Set(r.colours).size - 1); for (const c of r.colours) { expect(r.cans).toContain(c); expect(c).not.toBe(r.face) } } if (r.decor) expect(r.decors).toContain(r.decor) } })
  it('a pattern shows itself first', () => { for (const { l, r } of rounds.filter(x => x.l > 40)) { const kinds = new Set(r.colours).size; expect(kinds, `level ${l}`).toBeGreaterThan(1); r.colours.forEach((c, i) => expect(c).toBe(r.colours[i % kinds])); expect(r.given, `level ${l}`).toBe(l < 51 ? kinds * 2 : 0) } })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { hairdresser: level }), more), game = await start('hairdresser', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const tool = (game: Element, id: string) => buttons(game, '.bench-tool').find(b => b.dataset.with === id)!, head = (game: Element) => game.querySelector<HTMLElement>('.bench-thing')!, locks = (game: Element) => [...head(game).querySelectorAll<SVGElement>('.hair-lock')]
const work = async (game: Element, id: string) => { const was = task(); click(tool(game, id)); for (let i = 0; i < 90 && task() === was && !screen.queryByRole('dialog'); i++) { click(head(game)); await pause(4) } }

describe('at the hairdresser', () => {
  it('the comb takes the tangles out, the scissors cut at the line', async () => {
    const { s, game } = await at(6); expect(task()).toBe('Comb the tangles out'); expect(locks(game).every(x => x.dataset.tangled === '')).toBe(true); expect(head(game).querySelector('.hair-line')).toBeNull(); await work(game, 'comb'); expect(locks(game).some(x => x.dataset.tangled === '')).toBe(false); expect(task()).toBe('Cut off what is too long'); expect(head(game).querySelector('.hair-line')).not.toBeNull()
    const long = Number(locks(game)[0]!.dataset.long); await work(game, 'scissors'); expect(locks(game).every(x => Number(x.dataset.long) < long)).toBe(true); expect(task()).toBe('How pretty!'); expect(s.sent.filter(([w]) => w === 'hairdresser').length).toBe(1); await waitFor(() => screen.getByRole('dialog'), { timeout: 5000 })
  }, 15_000)
  it('washing: shampoo, rinse, blow dry, and then comb', async () => { const { game } = await at(11); expect(task()).toBe('Wash the hair'); await work(game, 'shampoo'); expect(task()).toBe('Rinse out the foam'); await work(game, 'shower'); expect(task()).toBe('Blow it dry'); await work(game, 'dryer'); expect(task()).toBe('Comb the tangles out') }, 15_000)
  it('colour as on the photo: another colour does nothing', async () => { const { game } = await at(25); await work(game, 'comb'); expect(task()).toBe('Colour it like the photo'); const right = head(game).querySelector<SVGElement>('[data-spot]')!.dataset.spot!.split(' ')[2]!, other = buttons(game, '.bench-tool').find(b => b.dataset.with !== right)!; click(other); click(head(game)); expect(task()).toBe('Look at the photo'); expect(locks(game).some(x => x.dataset.dyed === '')).toBe(false); click(tool(game, right)); click(head(game)); expect(task()).toBe('Colour it like the photo'); await work(game, right); expect(locks(game).every(x => x.dataset.dyed === '')).toBe(true) }, 15_000)
  it('a pattern: which colour is next', async () => { const { game } = await at(45); await work(game, 'comb'); expect(task()).toBe('Which colour comes next?'); expect(locks(game).filter(x => x.dataset.dyed === '').length).toBeGreaterThan(3); expect(game.querySelector('.hair-photo')).toBeNull() }, 15_000)
  it('from 51 on the photo turns over when one begins, and a tap shows it', async () => { const { game } = await at(51), photo = () => game.querySelector<HTMLElement>('.hair-photo')!; expect(photo().dataset.over).toBeUndefined(); click(tool(game, 'comb')); click(head(game)); expect(photo().dataset.over).toBe(''); click(photo()); expect(photo().dataset.over).toBeUndefined(); click(head(game)); expect(photo().dataset.over).toBe('') })
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toBe('Kam de knopen eruit') })
})
