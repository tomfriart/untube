/** Getting dressed: what goes with which weather, what comes first, two friends, the photo, and going out. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { FIRST, layDressing, make, NEVER, SLOT, SUITS, unseen, type Garment } from '../src/games/dressing'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), wants = (r: ReturnType<typeof make>, doll: number) => r.hangs.filter(h => h.for === doll)
describe('the levels', () => {
  it('everybody gets what goes with the weather, and never two things in the same place', () => {
    for (const { l, r } of rounds) r.dolls.forEach((d, i) => { const on = wants(r, i); expect(on.length, `level ${l}`).toBeGreaterThan(1); for (const h of on) expect(SUITS[d.weather], `level ${l}, ${d.weather}`).toContain(h.name); expect(new Set(on.map(h => SLOT[h.name])).size, `level ${l}: ${on.map(h => h.name)}`).toBe(on.length) })
  })
  it('first all of it, then in an order, then with some that stay, two friends, and a photo', () => {
    for (const { l, r } of rounds) {
      const stays = r.hangs.filter(h => h.for < 0), names = r.hangs.map(h => h.name), waits = r.hangs.some(h => (FIRST[h.name] ?? []).some(f => names.includes(f))), where = `level ${l}`
      expect(r.dolls.length, where).toBe(l > 30 && l < 41 ? 2 : 1); expect(r.photo, where).toBe(l < 41 ? 'none' : l < 51 ? 'hangs' : 'turns'); expect(stays.length > 0, where).toBe(l > 20 && l < 31 || l > 40); if (l < 11) expect(waits, where).toBe(false); if (l > 10 && l < 21) expect(waits, where).toBe(true)
      if (l > 20 && l < 31) for (const h of stays) expect(NEVER[r.dolls[0]!.weather], where).toContain(h.name)
      // With a photo there is something else for a place, or the same in another colour.
      if (l > 40) for (const h of stays) expect(r.hangs.some(x => x.for === 0 && SLOT[x.name] === SLOT[h.name] && (x.name !== h.name || x.colour !== h.colour)), where).toBe(true)
      if (r.dolls.length === 2) { const [a, b] = r.dolls; expect(a!.who).not.toBe(b!.who); expect(SUITS[a!.weather].filter(g => SUITS[b!.weather].includes(g)), `${a!.weather} and ${b!.weather}`).toEqual([]) }
    }
    const n = (l: number) => Math.max(...rounds.filter(x => x.l === l).map(x => x.r.hangs.length)); expect(n(1)).toBe(2); expect(n(20)).toBeGreaterThan(5); expect(n(60)).toBeGreaterThan(9)
  })
  it('a photo only asks for what one sees on it: no socks in boots, no jumper under a coat', () => {
    expect(unseen(['socks', 'wellies'])).toEqual(['socks']); expect(unseen(['raincoat', 'jumper'])).toEqual(['jumper']); expect(unseen(['trousers', 'wintercoat', 'snowboots'])).toEqual(['trousers']); expect(unseen(['trousers', 'raincoat', 'socks'])).toEqual([]); expect(unseen(['socks', 'sandals'])).toEqual([])
    for (let l = 41; l <= 60; l++) for (let t = 0; t < 60; t++) { const r = make(l, chance(l * 977 + t)), on = wants(r, 0).map(h => h.name), where = `level ${l}: ${on}`; expect(unseen(on), where).toEqual([]); expect(on.length, where).toBeGreaterThanOrEqual(3) }
    // It still becomes more to look at.
    const most = (l: number) => Math.max(...Array.from({ length: 60 }, (_, t) => wants(make(l, chance(t)), 0).length)); expect(most(41)).toBe(3); expect(most(60)).toBe(6)
  })
  it('what never goes with a weather is not among what does', () => { for (const w of Object.keys(SUITS) as (keyof typeof SUITS)[]) { expect(NEVER[w].filter(g => SUITS[w].includes(g))).toEqual([]); expect(NEVER[w].length).toBeGreaterThan(4) } })
  it('on every screen the friends are large, and a finger can take all that hangs there', () => {
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const { l, r } of rounds) {
      const lay = layDressing({ w, h }, r), where = `${name}, level ${l}`; expect(lay.size, where).toBeGreaterThanOrEqual(46); for (const d of lay.dolls) { expect(d.h, where).toBeGreaterThanOrEqual(190); expect(d.x, where).toBeGreaterThanOrEqual(0); expect(d.x + d.w, where).toBeLessThanOrEqual(w); expect(d.y + d.h).toBeLessThanOrEqual(h) }
      r.hangs.forEach((_, i) => { const p = lay.at(i); expect(p.x - lay.size / 2, where).toBeGreaterThanOrEqual(0); expect(p.x + lay.size / 2, where).toBeLessThanOrEqual(w); expect(p.y + lay.size / 2, where).toBeLessThanOrEqual(h); for (const d of lay.dolls) expect(p.x - lay.size / 2 >= d.x + d.w * .86 || p.y - lay.size / 2 >= d.y + d.h - 1, where).toBe(true); for (let k = 0; k < i; k++) { const q = lay.at(k); expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)), where).toBeGreaterThanOrEqual(lay.size) } })
      // Where one goes is seen well: at most half of the window is behind somebody, and with two of them none of it when there is room above.
      lay.windows.forEach((p, i) => { const d = lay.dolls[i]!, head = d.x + d.w * .3; expect(p.x + p.w <= head + p.w * .5 || p.y + p.h <= d.y + d.h * .06, `${where}: the window`).toBe(true); expect(p.w, where).toBeGreaterThanOrEqual(78); expect(p.y, where).toBeGreaterThanOrEqual(0) })
      if (r.photo !== 'none') { expect(lay.photo.w, where).toBeGreaterThanOrEqual(84); expect(lay.photo.x, where).toBeGreaterThanOrEqual(lay.dolls[0]!.x + lay.dolls[0]!.w * .8); expect(lay.photo.x + lay.photo.w, where).toBeLessThanOrEqual(w) }
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { dressing: level }), more), game = await start('dressing', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const hangs = (game: Element) => buttons(game, '.dress-hangs'), nameOf = (b: HTMLElement) => b.dataset.name as Garment, on = (game: Element, doll = 0) => [...game.querySelectorAll('.dress-doll')[doll]!.querySelectorAll<HTMLElement>('[data-on]')].map(g => g.dataset.on), weatherOf = (game: Element, i = 0) => game.querySelectorAll<HTMLElement>('.dress-window')[i]!.dataset.weather as keyof typeof SUITS

describe('getting dressed', () => {
  it('a tap puts it on, and outside one jumps', async () => {
    const { s, game } = await at(1), all = hangs(game).map(nameOf); expect(task()).toMatch(/^Dress me for the /); for (const b of hangs(game)) click(b); expect(on(game).sort()).toEqual([...all].sort()); await waitFor(() => expect(game.querySelector('.dress-out')).toBeTruthy(), { timeout: 3000 }); expect(s.sent.filter(([w]) => w === 'dressing').length).toBe(1)
    for (let i = 0; i < 3; i++) { click(game.querySelector('.dress-jumps')!); await pause(700) } await waitFor(() => screen.getByRole('dialog'), { timeout: 4000 })
  }, 12_000)
  it('what goes over it waits for what is under it', async () => {
    const { game } = await at(15), late = hangs(game).find(b => (FIRST[nameOf(b)] ?? []).some(f => hangs(game).some(x => nameOf(x) === f)))!; click(late); expect(on(game)).toEqual([]); expect(task()).toMatch(/^First the/); for (let i = 0; i < 8; i++) for (const b of hangs(game)) click(b); expect(hangs(game).length).toBe(0)
  })
  it('what does not go with the weather stays, and one hears why', async () => { const { game } = await at(25), w = weatherOf(game), no = hangs(game).find(b => NEVER[w].includes(nameOf(b)))!, n = hangs(game).length; click(no); expect(hangs(game).length).toBe(n); expect(game.querySelector('.dress-doll')!.getAttribute('data-mood')).toMatch(/hot|cold|no/); expect(task()).toMatch(/!$/) })
  it('with two friends one picks it up, and gives it to the right one', async () => {
    const { game } = await at(35), [a, b] = [weatherOf(game, 0), weatherOf(game, 1)], dolls = () => buttons(game, '.dress-doll'), mine = hangs(game).find(h => SUITS[a].includes(nameOf(h)) && !(FIRST[nameOf(h)] ?? []).length)!, name = nameOf(mine); expect(a).not.toBe(b); click(mine); expect(mine.getAttribute('aria-pressed')).toBe('true'); expect(on(game, 0)).toEqual([]); click(dolls()[1]!); expect(on(game, 1)).toEqual([]); click(mine); click(dolls()[0]!); expect(on(game, 0)).toEqual([name])
  })
  it('the photo turns over with the first thing, and a tap shows it again', async () => { const { game } = await at(55), photo = screen.getByRole('button', { name: 'The photo' }); expect(task()).toBe('Look well, and dress me like the photo'); expect(photo.dataset.over).toBeUndefined(); click(hangs(game)[0]!); expect(photo.dataset.over).toBe(''); click(photo); expect(photo.dataset.over).toBeUndefined() })
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toMatch(/^Kleed mij aan voor /) })
})
