/** Sorting waste: which bins and things there are, taking apart, the belt, and what becomes of it. */
import { act, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { BIN_OF, BINS, COLOURS, hurry, layTrash, make, onBelt, WHOLES } from '../src/games/trash'
import { buttons, click, games, open, start } from './games'

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
const rounds = LEVELS.flatMap(l => [0, 1, 2, 3].map(t => ({ l, r: make(l, chance(l * 100 + t), { name: 'Finn', language: 'en', pictures: [] }) })))
describe('the levels', () => {
  it('two bins at first, all five in the end, and each of them gets something', () => {
    for (const { l, r } of rounds) { expect(r.bins.length, `level ${l}`).toBe(l < 6 ? 2 : l < 11 ? 3 : l < 21 ? 4 : l < 26 ? 3 : l < 31 ? 4 : 5); expect(new Set(r.bins).size).toBe(r.bins.length); for (const b of r.bins) expect(r.pieces.some(p => BIN_OF[p.what] === b), `level ${l}, ${b}`).toBe(true); for (const p of r.pieces) expect(r.bins).toContain(BIN_OF[p.what]); if (l < 11) expect(r.bins).not.toContain('rest') }
  })
  it('more and more things, a belt from 21 to 30 and from 41 on, and from 31 on some that come apart', () => {
    const n = (l: number) => rounds.find(r => r.l === l)!.r.pieces.length; expect(n(1)).toBe(4); expect(n(10)).toBeGreaterThan(5); expect(n(60)).toBe(15)
    for (const { l, r } of rounds) { expect(r.belt, `level ${l}`).toBe(l < 21 ? l % 4 === 0 : l < 31 || l > 40); expect(r.wholes.length > 0, `level ${l}`).toBe(l < 21 ? l > 6 && l % 4 === 3 : l > 30); for (const h of r.wholes) { expect(h.pieces.map(i => r.pieces[i]!.what)).toEqual(WHOLES[h.what]); expect(h.pieces[1]).toBe(h.pieces[0]! + 1); const [a, b] = WHOLES[h.what]; expect(BIN_OF[a]).not.toBe(BIN_OF[b]) } expect(new Set(r.wholes.flatMap(h => h.pieces)).size).toBe(r.wholes.length * 2) }
  })
  it('on every screen the bins stand beside each other, below what lies there', () => {
    for (const [name, [w, h]] of Object.entries(SCREENS)) for (const { l, r } of rounds) {
      const lay = layTrash({ w, h }, r), where = `${name}, level ${l}`; expect(lay.size, where).toBeGreaterThanOrEqual(44); lay.bins.forEach((b, i) => { expect(b.w, where).toBeGreaterThanOrEqual(56); expect(b.y + b.h, where).toBeLessThanOrEqual(h); expect(b.x, where).toBeGreaterThanOrEqual(i ? lay.bins[i - 1]!.x + lay.bins[i - 1]!.w : 0); expect(b.x + b.w).toBeLessThanOrEqual(w) })
      r.pieces.forEach((_, i) => { const p = lay.at(i); expect(p.y - lay.size / 2, where).toBeGreaterThanOrEqual(0); expect(p.y + lay.size / 2, where).toBeLessThanOrEqual(lay.bins[0]!.y); if (!r.belt) { expect(p.x - lay.size / 2, where).toBeGreaterThanOrEqual(0); expect(p.x + lay.size / 2, where).toBeLessThanOrEqual(w); for (let k = 0; k < i; k++) { const q = lay.at(k); expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)), where).toBeGreaterThanOrEqual(lay.size) } } })
    }
  })
  it('the belt goes round: everything comes by, never on top of each other', () => {
    for (const [, [w]] of Object.entries(SCREENS)) for (const n of [8, 15]) { const size = 80, seen = new Set<number>(); for (let run = 0; run < 9000; run += 10) { const xs = Array.from({ length: n }, (_, i) => onBelt(i, n, run, size, w)); xs.forEach((x, i) => { if (x > size / 2 && x < w - size / 2) seen.add(i) }); if (run % 500 === 0) xs.forEach((x, i) => xs.slice(0, i).forEach(y => expect(Math.abs(x - y)).toBeGreaterThan(size))) } expect(seen.size).toBe(n) }
  })
})

const at = async (level: number, more: object = {}) => { const s = await open(games({}, { trash: level }), more), game = await start('trash', 'language' in more); return { s, game } }
const task = () => screen.getByRole('heading').textContent, pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const pieces = (game: Element) => buttons(game, '.trash-piece:not(:disabled)'), bins = (game: Element) => buttons(game, '.trash-bin')
/** Into the bin that wants it, or into one that does not. */
const put = (game: Element, p: HTMLElement, right = true) => { const bin = bins(game).find(b => (b.dataset.bin === BIN_OF[[...p.classList].find(c => c in BIN_OF) as keyof typeof BIN_OF]) === right)!; click(p); click(bin); return bin }

describe('sorting', () => {
  it('a right one is eaten, a wrong one comes back, and the bin says what it eats', async () => {
    const { game } = await at(3), n = pieces(game).length; expect(task()).toBe('What goes in which bin?'); put(game, pieces(game)[0]!); expect(pieces(game).length).toBe(n - 1); const bin = put(game, pieces(game)[0]!, false); expect(pieces(game).length).toBe(n - 1); expect(task()).toMatch(/^I only eat/); expect(bin.querySelector('.trash-face')!.getAttribute('data-mood')).toBe('no')
  })
  it('something that hangs together comes apart first', async () => {
    const { game } = await at(35), whole = buttons(game, '.trash-whole')[0]!, n = pieces(game).length; expect(task()).toBe('Which bin? Take things apart first'); click(whole); expect(pieces(game).length).toBe(n + 2); expect(game.contains(whole)).toBe(false)
  })
  it('the belt moves, and waits as long as something is held', async () => {
    const { game } = await at(25), where = () => pieces(game).map(p => parseFloat(p.style.left)), before = where(); await pause(400); expect(where()[0]).not.toBe(before[0]); click(pieces(game)[0]!); await pause(60); const held = where(); await pause(300); expect(where()).toEqual(held); click(pieces(game)[0]!); await pause(300); expect(where()).not.toEqual(held)
  })
  it('the belt does not run empty for long', () => { expect(hurry(0)).toBeGreaterThan(4); expect(hurry(1)).toBeGreaterThan(1); expect(hurry(2)).toBe(1); expect(hurry(6)).toBe(1) })
  it('in the end all bins are happy by themselves, and nobody has to open them', async () => {
    const { s, game } = await at(1); for (const p of pieces(game)) put(game, p); await waitFor(() => expect(bins(game).map(b => b.querySelector('.trash-face')!.getAttribute('data-mood'))).toEqual(['glad', 'glad']), { timeout: 2000 }); expect(s.sent.filter(([w]) => w === 'trash').length).toBe(1); expect(bins(game).every(b => b.disabled && b.dataset.open === undefined)).toBe(true); await waitFor(() => screen.getByRole('dialog'), { timeout: 4000 })
  }, 12_000)
  it('in English the bins have the colours of most countries, in Dutch those of Belgium', async () => {
    const body = (game: Element, b: string) => game.querySelector(`[data-bin=${b}] .trash-body`)?.getAttribute('fill'), { game } = await at(35); expect(BINS.map(b => body(game, b))).toEqual(BINS.map(b => COLOURS.world[b][0])); expect(COLOURS.world.paper).toEqual(COLOURS.belgium.packaging); document.body.innerHTML = ''; const nl = await at(35, { language: 'nl' }); expect(BINS.map(b => body(nl.game, b))).toEqual(BINS.map(b => COLOURS.belgium[b][0]))
    for (const look of Object.values(COLOURS)) expect(new Set(Object.values(look).map(c => c[0])).size).toBe(5)
  })
  it('in Dutch', async () => { const { game } = await at(3, { language: 'nl' }); expect(task()).toBe('Wat hoort in welke bak?'); put(game, pieces(game)[0]!, false); expect(task()).toMatch(/^Ik eet alleen/) })
})
