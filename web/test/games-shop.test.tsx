/** Shopping: what is on the list, how many of each, the list that turns over, the till, and paying with coins. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { GROCERIES, layShop, layTill, make, MOST, PLAYTHINGS, type Ware } from '../src/games/shop'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3, 4, 5].map(t => ({ l, r: make(l, chance(l * 100 + t)) }))), things = (r: ReturnType<typeof make>) => r.list.reduce((n, x) => n + x.n, 0)
/** The fewest coins with which it can be paid. */
const fewest = (total: number, coins: number[]) => { let n = 0; for (const c of [...coins].sort((a, b) => b - a)) { n += Math.floor(total / c); total %= c } expect(total).toBe(0); return n }
describe('the levels', () => {
  it('all that is on the list is on the shelves, once, with food and with toys', () => {
    for (const { l, r } of rounds) { const where = `level ${l}`; expect(new Set(r.shelf).size, where).toBe(r.shelf.length); for (const x of r.list) expect(r.shelf, where).toContain(x.what); expect(new Set(r.list.map(x => x.what)).size, where).toBe(r.list.length); expect(r.shelf.length, where).toBeGreaterThan(r.list.length + 1); expect(r.shelf.length).toBeLessThanOrEqual(12); expect(r.list.some(x => (GROCERIES as readonly Ware[]).includes(x.what)), where).toBe(true); expect(r.list.some(x => (PLAYTHINGS as readonly Ware[]).includes(x.what)), where).toBe(true) }
  })
  it('first one of each, then so many, then paying: with coins of 1, for all of it together, with 2, and with 5', () => {
    for (const { l, r } of rounds) {
      const where = `level ${l}`, many = l > 10 && l < 21 || l > 50; expect(r.list.some(x => x.n > 1), where).toBe(many); expect(things(r), where).toBeLessThanOrEqual(9); expect(r.turns, where).toBe(l > 50); expect(!!r.pay, where).toBe(l > 20); if (!r.pay) continue
      const { total, coins, slots, adds } = r.pay; expect(total, where).toBe(r.list.reduce((n, x) => n + x.n * x.price, 0)); expect(coins, where).toEqual(l < 41 ? [1] : l < 51 ? [1, 2] : [1, 2, 5]); expect(total, where).toBeLessThanOrEqual(l < 26 ? 5 : l < 51 ? 10 : 20); expect(slots, where).toBe(l < 26); expect(adds, where).toBe(l > 30 && l < 41); expect(fewest(total, coins), where).toBeLessThanOrEqual(MOST); for (const x of r.list) expect(x.price, where).toBeGreaterThan(0)
    }
    const top = (l: number, f: (r: ReturnType<typeof make>) => number) => Math.max(...rounds.filter(x => x.l === l).map(x => f(x.r))); expect(top(1, things)).toBe(2); expect(top(10, things)).toBe(4); expect(top(20, things)).toBeGreaterThan(6); expect(top(60, r => r.pay!.total)).toBeGreaterThan(15)
  })
  it('on every screen a finger can take all of it, and nothing lies over something else', () => {
    const apart = (a: { x: number; y: number }, b: { x: number; y: number }, size: number, where: string) => expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), where).toBeGreaterThanOrEqual(size)
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const { l, r } of rounds) {
      const where = `${name}, level ${l}`, inside = (p: { x: number; y: number }, s: number) => { expect(p.x - s / 2, where).toBeGreaterThanOrEqual(0); expect(p.x + s / 2, where).toBeLessThanOrEqual(w); expect(p.y - s / 2, where).toBeGreaterThanOrEqual(0); expect(p.y + s / 2, where).toBeLessThanOrEqual(h) }
      const s = layShop({ w, h }, r); expect(s.size, where).toBeGreaterThanOrEqual(56); r.shelf.forEach((_, i) => { inside(s.at(i), s.size); for (let k = 0; k < i; k++) apart(s.at(i), s.at(k), s.size, where) }); for (const a of [s.list, s.basket]) { expect(a.w, where).toBeGreaterThanOrEqual(130); expect(a.h, where).toBeGreaterThanOrEqual(110) }
      const t = layTill({ w, h }, things(r), r.pay?.coins.length ?? 1); expect(t.size, where).toBeGreaterThanOrEqual(44); expect(Math.min(t.bag.w, t.bag.h), where).toBeGreaterThanOrEqual(90); expect(s.pic, where).toBeGreaterThanOrEqual(30); for (let i = 0; i < things(r); i++) { inside(t.at(i), t.size); expect(w > h ? t.at(i).x + t.size / 2 - t.beam.x : t.at(i).y + t.size / 2 - t.beam.y, where).toBeLessThanOrEqual(1); for (let k = 0; k < i; k++) apart(t.at(i), t.at(k), t.size, where) }
      expect(t.coin, where).toBeGreaterThanOrEqual(40); expect(t.pile, where).toBeGreaterThanOrEqual(56); for (let i = 0; i < MOST; i++) { inside(t.coinAt(i), t.coin); for (let k = 0; k < i; k++) apart(t.coinAt(i), t.coinAt(k), t.coin, where) }
      for (let i = 0; i <= (r.pay?.coins.length ?? 1); i++) { inside(t.pileAt(i), t.pile); for (let k = 0; k < i; k++) apart(t.pileAt(i), t.pileAt(k), t.pile, where); for (let k = 0; k < MOST; k++) apart(t.pileAt(i), t.coinAt(k), (t.pile + t.coin) / 2 - 1, where) }
    }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { shop: level }), more), game = await start('shop', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const list = (game: Element) => [...game.querySelectorAll<HTMLElement>('.shop-wish')].map(x => ({ what: x.dataset.what!, n: Number(x.dataset.n), got: Number(x.dataset.got) })), ware = (game: Element, what: string) => buttons(game, '.shop-ware').find(b => b.dataset.name === what)!
const shopAll = (game: Element) => { for (const { what, n } of list(game)) for (let i = 0; i < n; i++) click(ware(game, what)) }
const toTill = async (game: Element) => { shopAll(game); await waitFor(() => expect(game.querySelector('.shop-buy')).not.toBeNull(), { timeout: 3000 }) }, scanAll = async (game: Element) => { for (const b of buttons(game, '.shop-buy')) { click(b); await pause(20) } }
const toPay = async (game: Element) => { await toTill(game); await scanAll(game); await waitFor(() => expect(game.querySelector('.shop-pile')).not.toBeNull(), { timeout: 3000 }) }, lay = (game: Element, value: number) => click(buttons(game, '.shop-pile').find(b => Number(b.dataset.name) === value)!), laid = (game: Element) => buttons(game, '.shop-coin'), total = (game: Element) => Number(game.querySelector<HTMLElement>('.shop-shows')!.dataset.total)

describe('shopping', () => {
  it('what is on the list goes in the basket, something else stays on the shelf', async () => {
    const { s, game } = await at(1), wants = list(game), other = buttons(game, '.shop-ware').find(b => !wants.some(x => x.what === b.dataset.name))!; expect(task()).toBe('Get what is on the list')
    click(other); expect(task()).toBe('That is not on the list'); expect(game.querySelectorAll('.shop-in').length).toBe(0); click(ware(game, wants[0]!.what)); expect(list(game)[0]!.got).toBe(1); expect(game.querySelectorAll('.shop-in').length).toBe(1)
    click(ware(game, wants[0]!.what)); expect(task()).toBe('We have enough of those'); expect(game.querySelectorAll('.shop-in').length).toBe(1); expect(s.sent.some(([w]) => w === 'shop')).toBe(false); click(ware(game, wants[1]!.what)); await waitFor(() => expect(s.sent.filter(([w]) => w === 'shop').length).toBe(1))
  })
  it('then everything goes over the beam, and it is done without paying in the first levels', async () => {
    const { game } = await at(12); await toTill(game); expect(task()).toBe('Slide everything over the scanner'); const n = buttons(game, '.shop-buy').length; expect(n).toBeGreaterThan(2); await scanAll(game); expect(game.querySelectorAll('.shop-buy:disabled').length).toBe(n); await waitFor(() => screen.getByRole('dialog'), { timeout: 5000 }); expect(game.querySelector('.shop-pile')).toBeNull()
  }, 12_000)
  it('paying: with places for the coins it is paid as soon as they are full', async () => {
    const { s, game } = await at(22); await toPay(game); expect(task()).toBe('Lay down the money'); expect(s.sent.some(([w]) => w === 'shop')).toBe(false); const n = total(game); expect(game.querySelectorAll('.shop-slot').length).toBe(n); expect(game.querySelector('.shop-give')).toBeNull(); for (let i = 0; i < n; i++) lay(game, 1); await waitFor(() => expect(s.sent.filter(([w]) => w === 'shop').length).toBe(1)); await waitFor(() => screen.getByRole('dialog'), { timeout: 4000 })
  }, 12_000)
  it('without them one says oneself when it is enough; too little and too much are said, and a coin can be taken back', async () => {
    const { s, game } = await at(27); await toPay(game); const n = total(game), give = () => click(game.querySelector('.shop-give')!); expect(game.querySelectorAll('.shop-slot').length).toBe(0); lay(game, 1); expect(task()).toBe('Lay down the money'); give(); expect(task()).toBe('That is not enough yet'); for (let i = 0; i < n; i++) lay(game, 1); give(); expect(task()).toBe('That is too much. Take some back'); expect(s.sent.some(([w]) => w === 'shop')).toBe(false)
    expect(laid(game).length).toBe(n + 1); click(laid(game)[0]!); expect(laid(game).length).toBe(n); give(); await waitFor(() => expect(s.sent.filter(([w]) => w === 'shop').length).toBe(1))
  }, 12_000)
  it('a price for each: the till shows the sum, and not the answer', async () => {
    const { game } = await at(35); await toPay(game); const shows = game.querySelector('.shop-shows')!; expect(shows.textContent).toMatch(/^\d( \+ \d)+ = \?$/); expect(task()).toBe('How much is it together?')
  }, 12_000)
  it('coins of 1, 2 and 5; when no more fits it says to use larger money', async () => {
    const { game } = await at(58); await toPay(game); expect(buttons(game, '.shop-pile').map(b => Number(b.dataset.name))).toEqual([1, 2, 5]); for (let i = 0; i <= MOST; i++) lay(game, 1); expect(laid(game).length).toBe(MOST); expect(task()).toBe('No more fits. Use larger money')
  }, 15_000)
  it('from 51 on the list turns over with the first thing, and a tap shows it again', async () => {
    const { game } = await at(52), paper = () => game.querySelector<HTMLElement>('.shop-list')!; expect(task()).toBe('Look well: the list turns over'); expect(paper().dataset.over).toBeUndefined(); click(ware(game, list(game)[0]!.what)); expect(paper().dataset.over).toBe(''); click(paper()); expect(paper().dataset.over).toBeUndefined()
  })
  it('in Dutch', async () => { const { game } = await at(1, { language: 'nl' }); expect(task()).toBe('Haal wat er op het lijstje staat'); click(buttons(game, '.shop-ware').find(b => !list(game).some(x => x.what === b.dataset.name))!); expect(task()).toBe('Dat staat niet op het lijstje') })
})
