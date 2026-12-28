/** Find the differences: what is different, where it all lies, tapping in either picture, and the curtain. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { layPictures, make, PLACES, type Put } from '../src/games/differences'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), all = rounds.flatMap(({ l, r }) => r.pictures.map(p => ({ l, r, p }))), text = (p: Put | null) => JSON.stringify(p)
/** What is not the same between these two. */
const kind = (a: Put | null, b: Put | null) => !a || !b ? 'gone' : a.k !== b.k ? 'size' : a.turn !== b.turn ? 'turn' : 'friend' in a.item !== 'friend' in b.item ? 'other' : 'friend' in a.item || 'friend' in b.item ? 'friend' : a.item.what !== b.item.what ? 'other' : 'colour'
describe('the levels', () => {
  it('from two differences to seven, and more and more things in it', () => {
    const n = (l: number) => all.filter(x => x.l === l).map(x => x.p.different.length), things = (l: number) => all.filter(x => x.l === l).map(x => x.p.spots.length); expect([Math.min(...n(1)), Math.max(...n(1))]).toEqual([2, 2]); expect(Math.min(...n(60))).toBe(7); expect(Math.max(...things(1))).toBeLessThan(7); expect(Math.min(...things(60))).toBeGreaterThan(10)
    for (const { l, r, p } of all) { expect(r.curtain, `level ${l}`).toBe(l > 40 && l < 51); if (r.curtain) { expect(p.different.length).toBeLessThan(4); expect(p.spots.length).toBeLessThan(9) } }
  })
  it('exactly those are different, in the ways that go with the level', () => {
    const may = (l: number) => l < 11 ? ['gone', 'other'] : l < 21 ? ['gone', 'other', 'colour'] : l < 31 ? ['gone', 'other', 'colour', 'size', 'turn'] : l < 41 ? ['gone', 'friend'] : l < 51 ? ['gone', 'other', 'colour'] : ['gone', 'other', 'colour', 'size', 'turn', 'friend'], seen = new Map<number, Set<string>>()
    for (const { l, p } of all) p.spots.forEach((s, i) => { const other = text(s.was) !== text(s.is); expect(other, `level ${l}, spot ${i}`).toBe(p.different.includes(i)); if (!other) { expect(s.was).not.toBeNull(); return } const k = kind(s.was, s.is); expect(may(l), `level ${l}`).toContain(k); const t = Math.floor((l - 1) / 10); seen.set(t, (seen.get(t) ?? new Set()).add(k)) })
    expect([...seen].map(([t, s]) => [t, s.size])).toEqual([[0, 2], [1, 3], [2, 5], [3, 2], [4, 3], [5, 6]])
  })
  it('friends come in all colours, and what is on them can be seen', () => { const pals = all.filter(x => x.l > 30 && x.l < 41).flatMap(x => x.p.spots.flatMap(s => s.was && 'friend' in s.was.item ? [s.was.item] : [])); expect(new Set(pals.map(p => p.friend)).size).toBe(8); expect(pals.filter(p => p.belly === 'fish' && p.friend === 5 || p.belly === 'banana' && p.friend === 7)).toEqual([]) })
  it('one sun in a picture, and everything where it belongs', () => { for (const { l, p } of all) for (const side of ['was', 'is'] as const) { const names = p.spots.flatMap(s => { const x = s[side]; return x && 'what' in x.item ? [x.item.what] : [] }); expect(names.filter(n => n === 'sun').length, `level ${l}`).toBeLessThan(2); p.spots.forEach(s => { const x = s[side]; if (x && 'what' in x.item) expect(PLACES[p.place].find(q => q.x === s.x && q.y === s.y)!.has, `${p.place}`).toContain(x.item.what) }) } })
  it('nothing lies over something else, and a finger can tap all of it on every screen', () => {
    for (const spots of Object.values(PLACES)) spots.forEach((a, i) => { expect(a.x - a.s / 2).toBeGreaterThanOrEqual(0); expect(a.x + a.s / 2).toBeLessThanOrEqual(120); expect(a.y - a.s).toBeGreaterThanOrEqual(0); expect(a.y).toBeLessThanOrEqual(90); spots.slice(0, i).forEach(b => expect(Math.abs(a.x - b.x) >= (a.s + b.s) / 2 || a.y <= b.y - b.s || b.y <= a.y - a.s, `${a.x},${a.y} and ${b.x},${b.y}`).toBe(true)) })
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const curtain of [false, true]) { const lay = layPictures({ w, h }, curtain); expect(lay.pictures.length).toBe(curtain ? 1 : 2); for (const p of lay.pictures) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x + p.w).toBeLessThanOrEqual(w); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y + p.h, name).toBeLessThanOrEqual(lay.pips.y + (h > w ? 1e4 : 0)); expect(p.w / 120 * 15.5, name).toBeGreaterThanOrEqual(40); expect(p.h / 90, name).toBeGreaterThanOrEqual(p.w / 120 - .001); expect(p.h, name).toBeLessThanOrEqual(p.w + 1) } if (name === 'tablet' && !curtain) expect(lay.pictures[0]!.h).toBeGreaterThan(560); expect(lay.pips.y + lay.pips.h).toBeLessThanOrEqual(h) }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { differences: level }), more), game = await start('differences', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const spots = (game: Element, picture: number) => buttons(game.querySelectorAll('.diff-picture')[picture]!, '.diff-spot'), looks = (b: Element) => b.querySelector('.diff-what')?.innerHTML ?? '', other = (game: Element) => spots(game, 0).map((b, i) => looks(b) === looks(spots(game, 1)[i]!) ? -1 : i).filter(i => i >= 0)

describe('looking', () => {
  it('a tap in either picture finds it, marks it in both, and makes it whole again', async () => {
    const { game } = await at(15), todo = other(game); expect(todo.length).toBeGreaterThan(1); expect(task()).toBe(`Find ${todo.length} differences`); expect(game.querySelectorAll('.diff-pips i').length).toBe(todo.length)
    click(spots(game, 0)[todo[0]!]!); click(spots(game, 1)[todo[1]!]!); expect(game.querySelectorAll('.diff-ring').length).toBe(4); expect(game.querySelectorAll('.diff-pips [data-on]').length).toBe(2); await waitFor(() => expect(other(game).length).toBe(todo.length - 2), { timeout: 3000 })
  })
  it('what is the same wiggles, and nothing is lost', async () => { const { game } = await at(15), n = other(game), same = spots(game, 0).findIndex((_, i) => !n.includes(i)); click(spots(game, 1)[same]!); expect(spots(game, 1)[same]!.className).toContain('g-no'); expect(task()).toBe('That one is the same. Look at both pictures'); expect(game.querySelector('.diff-ring')).toBeNull() })
  it('when all are found the next picture comes', async () => { const { game } = await at(1), first = game.querySelector('.diff-picture')!.innerHTML; for (const i of other(game)) click(spots(game, 0)[i]!); await waitFor(() => { expect(game.querySelector('.diff-ring')).toBeNull(); expect(game.querySelector('.diff-picture')!.innerHTML).not.toBe(first) }, { timeout: 5000 }) }, 9000)
  it('with a curtain: look first, close it, and find what is different; and one may look again', async () => {
    const { game } = await at(45); expect(game.querySelectorAll('.diff-picture').length).toBe(1); expect(task()).toBe('Look well, and then tap the curtain'); const before = spots(game, 0).map(looks), curtain = () => screen.getByRole('button', { name: /curtain|how it was/i })
    click(curtain()); await waitFor(() => expect(task()).toBe('What has changed?'), { timeout: 3000 }); await pause(900); const now = spots(game, 0).map(looks), todo = now.map((x, i) => x === before[i] ? -1 : i).filter(i => i >= 0); expect(todo.length).toBeGreaterThan(0); click(curtain()); await waitFor(() => expect(spots(game, 0).map(looks)).toEqual(before), { timeout: 3000 }); await pause(500)
    click(curtain()); await waitFor(() => expect(spots(game, 0).map(looks)).toEqual(now), { timeout: 3000 }); await pause(900); click(spots(game, 0)[todo[0]!]!); expect(game.querySelectorAll('.diff-ring').length).toBe(1)
  }, 15_000)
  it('in Dutch', async () => { await at(1, { language: 'nl' }); expect(task()).toBe('Zoek 2 verschillen') })
})
