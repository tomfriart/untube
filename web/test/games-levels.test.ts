/** All 60 levels of the games: they can be done, they get harder, and nothing is too small to tap on any screen. */
import { describe, expect, it } from 'vitest'
import { chance, type Chance } from '../src/games/chance'
import type { About } from '../src/games/game'
import { make as counting } from '../src/games/counting'
import { make as differences } from '../src/games/differences'
import { make as drawing } from '../src/games/drawing'
import { make as dressing } from '../src/games/dressing'
import { crawl, grid, sides } from '../src/games/lay'
import { make as makeHiding, placesOf } from '../src/games/hiding'
import { stage } from '../src/games/list'
import { make as music } from '../src/games/music'
import { make as next, same } from '../src/games/next'
import { make as makePairs, type Card } from '../src/games/pairs'
import { lay as layDoors } from '../src/games/PlayPairs'
import { layRoads } from '../src/games/PlayTracing'
import { make as puzzle, shows } from '../src/games/puzzle'
import { fits, make as makeShapes } from '../src/games/shapes'
import { make as trash } from '../src/games/trash'
import { make as dinos } from '../src/games/dinos'
import { make as planets } from '../src/games/planets'
import { make as baby } from '../src/games/baby'
import { make as caring } from '../src/games/caring'
import { make as hairdresser } from '../src/games/hairdresser'
import { make as dentist } from '../src/games/dentist'
import { make as shop } from '../src/games/shop'
import { make as tracing } from '../src/games/tracing'
import { make as sums } from '../src/games/sums'
import { make as train } from '../src/games/train'
/** All of them are asked in the same way. */
const pairs = (l: number, c: Chance, _?: About) => makePairs(l, c), hiding = (l: number, c: Chance, _?: About) => makeHiding(l, c), shapes = (l: number, c: Chance, _?: About) => makeShapes(l, c)

const LEVELS = Array.from({ length: 60 }, (_, i) => i + 1), ABOUT = { name: 'Zoë', language: 'en' as const, pictures: ['/a', '/b', '/c'] }
/** What is left for the game below its bar: a tablet on its side and upright, phones upright, and a phone on its side. */
const SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322] } as const
type Make<R> = (level: number, c: ReturnType<typeof chance>, about: typeof ABOUT) => R
const byPair = (cards: Card[]) => { const by = new Map<number, Card[]>(); for (const c of cards) by.set(c.pair, [...by.get(c.pair) ?? [], c]); return by }
const all = <R>(make: Make<R>, turn = 0) => LEVELS.map(l => make(l, chance(l * 100 + turn), ABOUT))
const grows = (of: number[]) => { for (let i = 1; i < of.length; i++) expect(of[i], `level ${i + 1}`).toBeGreaterThanOrEqual(of[i - 1]!) }
const each = (check: (screen: string, w: number, h: number) => void) => { for (const [name, [w, h]] of Object.entries(SCREENS)) check(name, w, h) }

it('every ten levels another plant, six in all', () => { expect([1, 10, 11, 20, 21, 31, 41, 51, 60, 61].map(stage)).toEqual([0, 0, 1, 1, 2, 3, 4, 5, 5, 5]) })
it('the same number gives the same level, another one another', () => {
  for (const make of [puzzle, differences, drawing, dressing, shop, dentist, hairdresser, caring, baby, planets, dinos, trash, shapes, train, pairs, counting, sums, tracing, next, music, hiding] as Make<unknown>[]) for (const l of [1, 17, 60]) expect(make(l, chance(5), ABOUT)).toEqual(make(l, chance(5), ABOUT))
  expect(pairs(20, chance(1), ABOUT)).not.toEqual(pairs(20, chance(2), ABOUT))
})
it('chance is fair and stays inside', () => {
  const c = chance(3), n = Array.from({ length: 4000 }, () => c.int(4)); for (const k of [0, 1, 2, 3]) expect(n.filter(x => x === k).length).toBeGreaterThan(850)
  expect([...c.mix([1, 2, 3, 4, 5])].sort()).toEqual([1, 2, 3, 4, 5]); expect(new Set(c.some([1, 2, 3, 4, 5], 3)).size).toBe(3)
})

describe('places', () => {
  it('a grid holds everything inside, and nothing lies over another', () => {
    for (const n of [1, 2, 3, 5, 7, 12, 28, 48]) for (const [w, h] of Object.values(SCREENS)) {
      const g = grid(n, { x: 10, y: 20, w, h }), at = Array.from({ length: n }, (_, i) => g.at(i))
      for (const p of at) { expect(p.x - g.size / 2).toBeGreaterThanOrEqual(9.9); expect(p.x + g.size / 2).toBeLessThanOrEqual(w + 10.1); expect(p.y - g.size / 2).toBeGreaterThanOrEqual(19.9); expect(p.y + g.size / 2).toBeLessThanOrEqual(h + 20.1) }
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(Math.max(Math.abs(at[i]!.x - at[j]!.x), Math.abs(at[i]!.y - at[j]!.y))).toBeGreaterThanOrEqual(g.size - .1)
    }
  })
  it('two parts beside each other on a wide screen, below each other on a high one', () => {
    const [a, b] = sides({ w: 1000, h: 500 }, .6); expect([a.w > a.h * .9, b.x >= a.x + a.w, b.y]).toEqual([true, true, a.y])
    const [c, d] = sides({ w: 400, h: 800 }, .6); expect([d.y >= c.y + c.h, d.x]).toEqual([true, c.x])
  })
})

describe('puzzle', () => {
  const rounds = all(puzzle), n = rounds.map(r => r.cols * r.rows)
  it('from 4 pieces to 48', () => { expect([n[0], n[3], n[59]]).toEqual([4, 6, 48]); grows(n) })
  it('the picture below gets fainter while the pieces stay as many', () => { for (let i = 1; i < 60; i++) if (n[i] === n[i - 1]) expect(rounds[i]!.faint).toBeLessThan(rounds[i - 1]!.faint) })
  const ids = (r: ReturnType<typeof puzzle>) => r.choices.map(c => c.picture || c.scene)
  it('the child chooses out of four: drawings and pictures of its own videos, all different', () => {
    rounds.forEach((r, i) => { expect(new Set(ids(r)).size, `level ${i + 1}`).toBe(4); expect(r.choices.filter(c => ABOUT.pictures.includes(c.picture)).length).toBe(2); expect(new Set(r.choices.map(c => c.scene)).size).toBe(4) })
    for (const pictures of [[], ['/a']]) { const r = puzzle(5, chance(5), { ...ABOUT, pictures }); expect(new Set(ids(r)).size).toBe(4); expect(r.choices.filter(c => c.picture)).toHaveLength(pictures.length) }
  })
  it('with pictures that a grown-up chose: only those, at most four; a single one is not a choice', () => {
    const chosen = ['/x', '/y', '/z', '/u', '/v', '/w']; for (const l of LEVELS) { const got = ids(puzzle(l, chance(l), { ...ABOUT, chosen })); expect(new Set(got).size).toBe(4); expect(got.every(p => chosen.includes(p))).toBe(true) }
    expect(ids(puzzle(3, chance(3), { ...ABOUT, chosen: ['/x', '/y'] })).sort()).toEqual(['/x', '/y']); expect(ids(puzzle(3, chance(3), { ...ABOUT, chosen: ['/x'] }))).toEqual(['/x'])
  })
  it('another time others: what was not on offer for the longest time', () => {
    const chosen = ['/x', '/y', '/z', '/u', '/v', '/w', '/s', '/t'], one = puzzle(1, chance(1), { ...ABOUT, chosen }), two = puzzle(1, chance(2), { ...ABOUT, chosen, lately: shows!(one) }); expect(new Set([...ids(one), ...ids(two)]).size).toBe(8)
    const pictures = ['/a', '/b', '/c', '/d'], a = puzzle(1, chance(1), { ...ABOUT, pictures }), b = puzzle(1, chance(2), { ...ABOUT, pictures, lately: shows!(a) }); expect(new Set([...ids(a), ...ids(b)]).size).toBe(8)
  })
  it('from level 41 some pieces lie upside down, and more of them later', () => { expect(rounds.slice(0, 40).every(r => !r.turned.length)).toBe(true); const t = rounds.slice(40).map(r => r.turned.length); expect(t[0]).toBeGreaterThan(1); grows(t); for (const r of rounds.slice(40)) { expect(new Set(r.turned).size).toBe(r.turned.length); expect(Math.max(...r.turned)).toBeLessThan(r.cols * r.rows); expect(r.turned.length).toBeLessThan(r.cols * r.rows / 2 + 1) } })
})

describe('shapes', () => {
  const rounds = all(shapes), n = rounds.map(r => r.holes.length)
  it('from 4 holes to 30', () => { expect([n[0], n[59]]).toEqual([4, 30]); grows(n) })
  it('every shape has its hole', () => { for (const r of rounds) { const free = [...r.holes]; for (const p of r.pieces) { const i = free.findIndex(h => fits(p, h)); expect(i).toBeGreaterThan(-1); free.splice(i, 1) } expect(free).toEqual([]) } })
  it('the first ones are all different, unless there are two sizes', () => { for (const r of rounds.slice(0, 17)) if (new Set(r.holes.map(h => h.size)).size === 1) expect(new Set(r.holes.map(h => h.form)).size).toBe(r.holes.length) })
  it('then one flies it: first stars, then only one shape, then only one in one colour; to four places in turns', () => {
    const at = (l: number) => { const f = rounds[l - 1]!.flight; return [f.only, f.colour !== null, f.from] }
    expect([at(1), at(20), at(21), at(40), at(41), at(60)]).toEqual([[false, false, 3], [false, false, 3], [true, false, 5], [true, false, 5], [true, true, 10], [true, true, 10]]); grows(rounds.map(r => r.flight.need)); grows(rounds.map(r => r.flight.speed)); expect(new Set(rounds.slice(0, 4).map(r => r.flight.to)).size).toBe(4)
    for (const r of rounds) for (const o of r.flight.others) expect(o.form === r.flight.form && (r.flight.colour === null || o.colour === r.flight.colour)).toBe(false)
    for (const r of rounds) expect(r.flight.others.length > 0).toBe(r.flight.only)
  })
  it('later always without colours to go by, in two sizes, and turned', () => {
    const has = (l: number) => { const r = rounds[l - 1]!; return [new Set(r.pieces.map(p => p.colour)).size > 1, new Set(r.holes.map(h => h.size)).size > 1, r.holes.some(h => h.turn)] }
    expect([has(1), has(13), has(22), has(36)]).toEqual([[true, false, false], [false, false, false], [false, true, false], [false, true, true]])
  })
})

describe('train', () => {
  const rounds = all(train), n = rounds.map(r => r.cargo.length)
  it('from 6 things in 3 wagons to 24 in 6', () => { expect([n[0], rounds[0]!.wagons.length, n[59], rounds[59]!.wagons.length]).toEqual([6, 3, 24, 6]); grows(n) })
  it('every wagon gets something, about as much as the others', () => { for (const r of rounds) { const k = r.wagons.map(w => r.cargo.filter(c => c.wagon === w.id).length); expect(Math.min(...k)).toBeGreaterThan(0); expect(Math.max(...k) - Math.min(...k)).toBeLessThan(2) } })
  it('by colour, by kind, by form, by size, and by two things at once', () => { expect([...new Set(rounds.map(r => r.by))]).toEqual(['colour', 'kind', 'form', 'size', 'both']) })
  it('what is in one wagon is never like what belongs in another', () => {
    for (const r of rounds) for (const c of r.cargo) { const like = r.wagons.filter(w => r.by === 'colour' ? w.sign.colour === c.colour : r.by === 'kind' ? w.sign.kind === c.kind : r.by === 'form' ? w.sign.form === c.form : r.by === 'size' ? w.sign.size === c.size : w.sign.form === c.form && w.sign.colour === c.colour); expect(like.map(w => w.id)).toEqual([c.wagon]) }
  })
})

describe('pairs', () => {
  const rounds = all(pairs), n = rounds.map(r => r.cards.length)
  it('from 3 pairs to 12: more doors than that is only more work', () => { expect([n[0], n[59]]).toEqual([6, 24]); grows(n) })
  it('exactly two of each, and no two pairs look the same', () => { for (const r of rounds) { const by = byPair(r.cards); for (const two of by.values()) expect(two.length).toBe(2); expect(new Set([...by.values()].flat().map(c => JSON.stringify(c.face))).size).toBe(r.together ? r.cards.length : by.size) } })
  it('every ten levels something else: first a look, then things, what belongs together, shapes, doors that swap, and numbers with dots', () => {
    const at = (l: number) => { const r = rounds[l - 1]!; return [r.peek > 0, r.together, r.swaps, Object.keys(r.cards[0]!.face)[0]] }
    expect([at(1), at(10), at(11), at(21), at(30), at(31)]).toEqual([[true, false, false, 'figure'], [true, false, false, 'figure'], [false, false, false, 'thing'], [false, true, false, 'thing'], [false, true, false, 'thing'], [false, false, false, 'form']]); for (const l of [41, 50]) expect(at(l).slice(0, 3)).toEqual([false, false, true])
    for (const l of [51, 60]) expect([rounds[l - 1]!.together, rounds[l - 1]!.swaps]).toEqual([true, true]); expect(rounds[9]!.peek).toBeLessThan(rounds[0]!.peek)
  })
  it('at the end a number goes with so many dots, or a letter with its small one', () => { for (const two of byPair(rounds[59]!.cards).values()) { const [x, y] = two.map(c => c.face).sort((p, q) => Object.keys(p)[0]! < Object.keys(q)[0]! ? -1 : 1); if ('dots' in x!) expect('number' in y! && y.number).toBe(x.dots); else expect('letter' in x! && 'letter' in y! && x.letter.toLowerCase() === y.letter.toLowerCase()).toBe(true) } })
})

describe('counting', () => {
  const rounds = all(counting)
  it('every question has an answer on the tree', () => { for (const r of rounds) for (const t of r.asks) { expect(t.want).toBeGreaterThan(0); expect(t.want).toBeLessThan(r.tree[0] + r.tree[1]); if (t.how === 'both') expect([t.a! < r.tree[0], t.b! < r.tree[1]]).toEqual([true, true]); else expect(r.tree[1]).toBe(r.asks.some(a => a.how === 'both') ? r.tree[1] : 0); expect(t.how === 'plus' || t.how === 'both' ? t.a! + t.b! : t.how === 'minus' ? t.a! - t.b! : t.how === 'missing' ? t.b! - t.a! : t.want).toBe(t.want) } })
  it('higher, then sums, and more of them', () => { expect([rounds[0]!.asks.length, rounds[59]!.asks.length]).toEqual([1, 4]); expect(Math.max(...rounds[0]!.asks.map(t => t.want))).toBeLessThan(4); expect(Math.min(...rounds[0]!.asks.map(t => t.want))).toBeGreaterThan(1); expect([...new Set(rounds.map(r => r.asks[0]!.how))]).toEqual(['dots', 'number', 'both', 'plus', 'minus', 'missing']); grows(rounds.map(r => r.asks.length)) })
  it('at most 28 apples; at first one hears when there are enough', () => { for (const r of rounds) expect(r.tree[0] + r.tree[1]).toBeLessThanOrEqual(28); expect(rounds.map(r => r.easy).lastIndexOf(true)).toBe(5) })
})

describe('tracing', () => {
  const rounds = all(tracing), at = (l: number, name = 'Zoë', language: 'en' | 'nl' = 'en') => tracing(l, chance(1), { ...ABOUT, name, language }).sheets.map(s => s.sign).join('')
  it('roads, digits, numbers, letters and words', () => { expect([at(1), at(15), at(16), at(25), at(26), at(31), at(43), at(43, 'Lou', 'nl')]).toEqual(['', '', '1', '0', '12', 'LI', 'CAT', 'KAT']) })
  it('its own name, also with letters that are written differently', () => { expect([at(60), at(60, 'Åsa-Lïn'), at(60, 'Weiß'), at(41), at(60, '李'), at(60, 'Maximiliaantje')]).toEqual(['ZOE', 'ASALIN', 'WEISS', 'ZOE', 'FRIEND', 'MAXIMILIAA']); expect(at(60, '李', 'nl')).toBe('VRIEND') })
  it('the road gets narrower and longer', () => { const w = rounds.map(r => -r.wide); grows(w); expect(rounds[0]!.wide / rounds[59]!.wide).toBeCloseTo(2, 0); expect(rounds[0]!.wide).toBeLessThan(1); expect([rounds[0]!.sheets.length, rounds[2]!.sheets.length]).toEqual([1, 2]) })
  it('no road or word comes twice', () => { expect(new Set(rounds.slice(0, 15).map(r => JSON.stringify(r.sheets.at(-1)))).size).toBe(15); expect(new Set(rounds.slice(41, 59).map(r => r.sheets.map(s => s.sign).join(''))).size).toBe(18) })
  it('every road stays on its sheet and goes in small steps', () => { for (const r of rounds) for (const s of r.sheets) for (const road of s.roads) { expect(road.length).toBeGreaterThan(20); for (const [i, [x, y]] of road.entries()) { expect(x).toBeGreaterThanOrEqual(-.001); expect(x).toBeLessThanOrEqual(1.001); expect(y).toBeGreaterThanOrEqual(-.001); expect(y).toBeLessThanOrEqual(1.001); if (i) expect(Math.hypot(x - road[i - 1]![0], y - road[i - 1]![1])).toBeLessThan(.09) } } })
})

describe('what comes next', () => {
  const rounds = all(next)
  it('longer, with more gaps and more to choose from', () => { const len = rounds.map(r => r.row.length); expect([len[0], len[59], rounds[0]!.gaps.length, rounds[59]!.gaps.length, rounds[0]!.choices.length, rounds[59]!.choices.length]).toEqual([6, 15, 1, 6, 3, 6]); grows(len); grows(rounds.map(r => r.gaps.length)) })
  it('what is missing can be chosen, once', () => { for (const r of rounds) { for (const g of r.gaps) expect(r.choices.filter(c => same(c, r.row[g]!)).length).toBe(1); for (let i = 0; i < r.choices.length; i++) for (let j = 0; j < i; j++) expect(same(r.choices[i]!, r.choices[j]!)).toBe(false) } })
  it('one round of the pattern is there before the first gap', () => { for (const r of rounds) { expect(Math.min(...r.gaps)).toBeGreaterThanOrEqual(r.cycle); if (!('n' in r.row[0]!)) for (let i = r.cycle; i < r.row.length; i++) expect(same(r.row[i]!, r.row[i - r.cycle]!)).toBe(true) } })
})

describe('the flowers along the road', () => {
  it.each(Object.entries({ tablet: [1164, 700], upright: [804, 1060], phone: [374, 744], small: [344, 540], sideways: [828, 306] }))('%s: they stand beside every road and never on it, inside the screen', (_, [w, h]) => {
    for (let l = 1; l <= 60; l++) for (const s of tracing(l, chance(l), ABOUT).sheets) {
      const { wide } = tracing(l, chance(l), ABOUT), r = layRoads(s, { w: w!, h: h! }, false, wide), all = r.roads.flat()
      for (const f of r.flowers) { expect(Math.min(...all.map(p => Math.hypot(p.x - f.x, p.y - f.y))), `level ${l}`).toBeGreaterThan(r.thick * .7); expect([f.x > 0, f.y > 0, f.x < w!, f.y < h!]).toEqual([true, true, true, true]) }
      if (!s.sign) expect(r.flowers.length, `level ${l}`).toBeGreaterThan(1)
    }
  })
})

describe('music', () => {
  const rounds = all(music)
  it('from 3 notes of 3 voices to 9 of 8', () => { const n = rounds.map(r => r.song.length); expect([n[0], rounds[0]!.voices, n[59], rounds[59]!.voices]).toEqual([3, 3, 9, 8]); grows(n); grows(rounds.map(r => r.voices)) })
  it('only voices that are there, and later without the colours', () => { for (const r of rounds) for (const v of r.song) expect(v).toBeLessThan(r.voices); expect([rounds[0]!.shows, rounds[59]!.shows]).toEqual([true, false]); expect(rounds[59]!.pace).toBeLessThan(rounds[0]!.pace) })
  it('after it a whole old song for the concert, that these voices can sing', () => { for (const r of rounds) { expect(r.concert.length).toBeGreaterThan(10); expect(r.concert.length).toBeLessThan(28); expect(Math.max(...r.concert)).toBeLessThan(r.voices) } expect(new Set(rounds.map(r => r.concert.join(''))).size).toBeGreaterThan(4) })
  it('more than one voice in every tune', () => { for (let turn = 0; turn < 5; turn++) for (const r of all(music, turn)) expect(new Set(r.song).size).toBeGreaterThan(1) })
})

describe('hide and seek', () => {
  const rounds = all(hiding), n = rounds.map(r => r.friends.length)
  it('from 3 friends in 4 places to 5 in 7, each in its own', () => {
    expect([n[0], rounds[0]!.spots.length, n[59], rounds.at(-1)!.spots.length]).toEqual([3, 4, 5, 7]); grows(n)
    for (const r of rounds) { expect(new Set(r.friends.map(f => f.look)).size).toBe(r.friends.length); expect(new Set(r.friends.map(f => f.spot)).size).toBe(r.friends.length); for (const f of r.friends) expect(r.spots[f.spot]).toBeDefined(); expect(r.spots.length).toBeGreaterThan(r.friends.length); expect(r.others.length).toBe(r.spots.length) }
  })
  it('every ten levels something else: seen, eyes closed, one at a time, somebody moves, in the dark, and all of it', () => {
    const how = (l: number) => { const r = rounds[l - 1]!; return [r.closed, r.order, r.sneaks, r.night] }
    for (const l of [1, 10]) expect(how(l)).toEqual([false, false, false, false]); for (const l of [11, 20]) expect(how(l)).toEqual([true, false, false, false]); for (const l of [21, 30]) expect(how(l)).toEqual([true, true, false, false])
    for (const l of [31, 40]) expect(how(l)).toEqual([true, false, true, false]); for (const l of [41, 50]) expect(how(l)).toEqual([true, false, false, true])
    for (let l = 51; l <= 60; l++) expect(how(l).filter(Boolean).length, `${l}`).toBe(3)
  })
  it('three places to be, in turns', () => { expect(rounds.slice(0, 4).map(r => r.scene)).toEqual(['garden', 'room', 'wood', 'garden']) })
  it('every place stands on the screen, can be tapped, and none hides another', () => {
    each((screen, w, h) => { for (const r of rounds) {
      const at = placesOf({ w, h }, r.spots)
      for (const [i, p] of at.entries()) { const what = `${screen} ${r.scene} ${r.spots[i]!.kind}`; expect(p.size, what).toBeGreaterThan(64); expect(p.x - p.size / 2, what).toBeGreaterThanOrEqual(0); expect(p.x + p.size / 2, what).toBeLessThanOrEqual(w); expect(p.y + p.size * .05, what).toBeLessThanOrEqual(h); expect(p.y - p.size * .95, what).toBeGreaterThan(30)
        for (const q of at.slice(0, i)) expect(Math.hypot((p.x - q.x) * 1.1, p.y - q.y), `${what} and another`).toBeGreaterThan(Math.min(p.size, q.size) * .62) }
    } })
  })
})

describe('drawing', () => {
  const rounds = all(drawing), n = rounds.map(r => r.areas.length)
  it('from a few areas to forty', () => { expect(n[0]).toBeGreaterThan(4); expect(n[0]).toBeLessThan(8); expect(n[59]).toBeGreaterThanOrEqual(38); expect(Math.min(...n.slice(45))).toBeGreaterThan(Math.max(...n.slice(0, 15))) })
  it('first as it likes, then as the dots say, then like the example', () => { expect([rounds[0]!.how, rounds[10]!.how, rounds[30]!.how, rounds[59]!.how]).toEqual(['free', 'dots', 'like', 'like']); for (const r of rounds) if (r.how !== 'free') expect(r.areas.every(a => a.colour !== undefined && r.colours.includes(a.colour))).toBe(true) })
  it('more colours', () => { expect([rounds[7]!.colours.length, rounds[59]!.colours.length]).toEqual([3, 10]) })
  it('fifteen pictures, each four times, and a level never has the one before', () => { const all = rounds.map(r => r.picture.name); expect(new Set(all).size).toBe(15); for (let i = 1; i < 60; i++) expect(all[i]).not.toBe(all[i - 1]) })
  it('no area has the name of another', () => { for (const r of rounds) expect(new Set(r.areas.map(a => a.id)).size).toBe(r.areas.length) })
})

it('everything is large enough to tap, on every screen', () => {
  each((screen, w, h) => {
    const least = (l: number, what: string, n: number, area: { w: number; h: number }, wide = 1) => expect(grid(n, { x: 0, y: 0, ...area }, wide).size, `${what} ${l} ${screen}`).toBeGreaterThanOrEqual(40)
    for (const l of [1, 10, 20, 30, 40, 50, 60]) {
      const [board, tray] = sides({ w, h }, .54), s = shapes(l, chance(l), ABOUT); least(l, 'holes', s.holes.length, board); least(l, 'shapes', s.pieces.length, tray)
      expect(layDoors({ w, h }, pairs(l, chance(l), ABOUT).cards.length).high * .84, `doors ${l} ${screen}`).toBeGreaterThanOrEqual(40)
    }
  })
})
it('the caterpillar crawls on: each part is beside the one before it or below it, and none lie over each other', () => {
  each((screen, w, h) => { for (let n = 7; n <= 16; n++) {
    const area = { x: 12, y: 12, w: w - 24, h: h * .5 }, g = crawl(n, area, 54), all = Array.from({ length: n }, (_, i) => g.at(i)); expect(g.size, `${n} ${screen}`).toBeGreaterThanOrEqual(40)
    for (let i = 0; i < n; i++) { const p = all[i]!; expect(p.x - g.size / 2, `${n} ${screen}`).toBeGreaterThanOrEqual(11); expect(p.x + g.size / 2).toBeLessThanOrEqual(w - 11); expect(p.y - g.size / 2).toBeGreaterThanOrEqual(11); expect(p.y + g.size / 2).toBeLessThanOrEqual(area.y + area.h + 1)
      if (i) { const q = all[i - 1]!, d = Math.hypot(p.x - q.x, p.y - q.y); expect(d, `${n} ${screen} ${i}`).toBeLessThan(g.size * 1.31); expect(d).toBeGreaterThanOrEqual(g.size * .99) } }
  } })
})
