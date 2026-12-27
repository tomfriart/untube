/** The levels of the three games about letters. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { CONFUSED, make as makeFirst, type Ask } from '../src/games/first'
import { known } from '../src/games/letters'
import { layFeast } from '../src/games/PlayMonster'
import { areaOf, pensAt } from '../src/games/pens'
import { HELP, LESS, makeName, makeNumbers, makeWriting, sheetsOf, type Writing } from '../src/games/writing'
import { WORDS } from '../src/games/words'

const ABOUT = { name: 'Finn', language: 'en' as const, pictures: [] }, LEVELS = Array.from({ length: 60 }, (_, i) => i + 1)
const SCREENS = { tablet: [1180, 716], upright: [820, 1076], phone: [390, 760], small: [360, 556], sideways: [844, 322], safari: [750, 270] } as const
const text = (w: Writing) => w.signs.map(s => s.sign).join(''), helps = (all: Writing[]) => all.map(r => HELP.indexOf(r.help))

describe('my name', () => {
  const rounds = LEVELS.map(l => makeName(l, chance(l), ABOUT))
  it('three rounds of twenty: capitals, as one writes it, and joined-up', () => { expect([0, 19, 20, 39, 40, 59].map(i => rounds[i]!.hand)).toEqual(['capitals', 'capitals', 'print', 'print', 'joined', 'joined']); expect(rounds.every(r => text(r) === 'Finn')).toBe(true) })
  it('each round begins with a road and ends by heart, and never gets easier in between', () => { for (const from of [0, 20, 40]) { const h = helps(rounds.slice(from, from + 20)); expect([h[0], h[19]]).toEqual([0, HELP.length - 1]); expect(new Set(h).size).toBe(HELP.length); for (let i = 1; i < 20; i++) expect(h[i]).toBeGreaterThanOrEqual(h[i - 1]!) } })
  it('within a step less is shown as well', () => { for (let i = 1; i < 60; i++) if (i % 20 && rounds[i]!.help === rounds[i - 1]!.help) { expect(rounds[i]!.shows, `level ${i + 1}`).toBeLessThan(rounds[i - 1]!.shows); expect(rounds[i]!.wide).toBeLessThan(rounds[i - 1]!.wide) } })
  it('in another script it is a friend', () => { expect(text(makeName(1, chance(1), { ...ABOUT, name: '李', language: 'nl' as never }))).toBe('Vriend') })
})

describe('writing', () => {
  const rounds = LEVELS.map(l => makeWriting(l, chance(l), ABOUT))
  it('all letters beside their capital, then two that are easily mixed up, then joined-up, then words', () => {
    expect(rounds.slice(0, 26).map(text).map(t => t[0]).sort().join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ'); expect(rounds.slice(0, 26).every(r => text(r)[1] === text(r)[0]!.toLowerCase() && r.hand === 'print')).toBe(true)
    expect([...rounds.slice(26, 39).map(text).join('')].sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz'); expect([...rounds.slice(39, 52).map(text).join('').replaceAll(' ', '')].sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz'); expect(rounds.slice(39).every(r => r.hand === 'joined')).toBe(true)
    expect(rounds.slice(52).map(text)).toEqual(['sun', 'cat', 'moon', 'fish', 'tree', 'star', 'house', 'flower']); expect(text(makeWriting(54, chance(1), { ...ABOUT, language: 'nl' as never }))).toBe('kat')
  })
  it('in each part there is less help in the end', () => { for (const [a, b] of [[0, 26], [26, 39], [39, 52], [52, 60]] as const) { const h = helps(rounds.slice(a, b)); for (let i = 1; i < h.length; i++) expect(h[i]).toBeGreaterThanOrEqual(h[i - 1]!); expect(h.at(-1)).toBeGreaterThan(h[0]!) } })
})

describe('numbers', () => {
  const rounds = LEVELS.map(l => makeNumbers(l))
  it('from 1 to 100, each once and in the order of counting: one, and later two in a level', () => { expect(rounds.flatMap(r => text(r).split(' ').map(Number))).toEqual(Array.from({ length: 100 }, (_, i) => i + 1)); expect([1, 10, 20, 21, 60].map(l => text(rounds[l - 1]!))).toEqual(['1', '10', '20', '21 22', '99 100']); expect(rounds.every(r => r.hand === 'print')).toBe(true) })
  it('begins with a road for all digits, ends by heart, and never gets easier in between', () => { const h = helps(rounds); expect(h.slice(0, 10)).toEqual(Array(10).fill(0)); expect(h[59]).toBe(HELP.length - 1); expect(new Set(h).size).toBe(HELP.length); for (let i = 1; i < 60; i++) { expect(h[i]).toBeGreaterThanOrEqual(h[i - 1]!); expect(rounds[i]!.wide).toBeLessThan(rounds[i - 1]!.wide) } })
  it.each(Object.entries(SCREENS))('%s: large enough to write, inside, and every number on a sheet of its own', (_, [w, h]) => {
    for (const r of rounds) { const sheets = sheetsOf(r, areaOf({ w, h })); expect(sheets.map(s => s.items.map(i => i.signs).join(''))).toEqual(text(r).split(' ')); for (const s of sheets) { expect(s.unit, text(r)).toBeGreaterThan(110); for (const i of s.items) for (const [x] of i.glyph.strokes.flat()) { expect(s.x + (i.x + x) * s.unit).toBeGreaterThanOrEqual(14); expect(s.x + (i.x + x) * s.unit).toBeLessThanOrEqual(w - 14) } } }
  })
})

it('what does not work out gets more help, in the end a road on which nothing can go wrong', () => { for (const h of HELP) { let now = h, n = 0; while (now !== 'road') { const next = LESS[now]; expect(HELP.indexOf(next)).toBeLessThan(HELP.indexOf(now)); now = next; expect(++n).toBeLessThan(8) } } })

describe('on the screen', () => {
  const NAMES = ['Finn', 'Bo', 'Maximiliaan', 'Anne-Sofie', 'Zoë', 'Guus', 'Jo']
  it.each(Object.entries(SCREENS))('%s: every letter is there once, large enough for a finger, and inside', (_, [w, h]) => {
    const all = [...LEVELS.map(l => makeWriting(l, chance(l), ABOUT)), ...NAMES.flatMap(name => [1, 21, 41, 60].map(l => makeName(l, chance(l), { ...ABOUT, name })))]
    for (const r of all) {
      const sheets = sheetsOf(r, areaOf({ w, h })), what = `${text(r)} ${r.hand}`
      expect(sheets.flatMap(s => s.items.map(i => i.signs)).join('').normalize('NFD').replace(/[^a-z-]/gi, '').toLowerCase(), what).toBe(text(r).replace(/[^a-z-]/gi, '').toLowerCase())
      for (const s of sheets) { expect(s.unit, what).toBeGreaterThan(r.hand === 'joined' ? 74 : 88); for (const i of s.items) for (const [x, y] of i.glyph.strokes.flat()) { const px = s.x + (i.x + x) * s.unit, py = s.y + y * s.unit; expect(px, what).toBeGreaterThanOrEqual(12); expect(px, what).toBeLessThanOrEqual(w - 12); expect(py, what).toBeGreaterThanOrEqual(60); expect(py, what).toBeLessThanOrEqual(h - 12) } }
      expect(new Set(sheets.map(s => Math.round(s.unit))).size, 'all sheets as large').toBe(1)
    }
  })
  it.each(Object.entries(SCREENS))('%s: what one writes with lies beside the letters, large enough and never on them', (_, [w, h]) => { const a = areaOf({ w, h }), { size, at } = pensAt({ w, h }); expect(size).toBeGreaterThanOrEqual(44); for (let i = 0; i < 4; i++) { const p = at(i); expect(p.x + size / 2 <= a.x || p.y - size / 2 >= a.y + a.h, `${i}`).toBe(true); expect([p.x - size / 2 >= 0, p.y - size / 2 >= 0, p.x + size / 2 <= w, p.y + size / 2 <= h]).toEqual([true, true, true, true]) } })
  it('a short name fits on one sheet of a tablet', () => { expect(sheetsOf(makeName(21, chance(1), ABOUT), { x: 12, y: 60, w: 1156, h: 640 }).length).toBe(1) })
})

describe('a letter and its word', () => {
  for (const language of ['en', 'nl'] as const) {
    const rounds = LEVELS.map(l => makeFirst(l, chance(l * 7), { ...ABOUT, language })), asks = rounds.flatMap(r => r.asks), wordOf = (a: Ask) => WORDS[language].thing[a.thing].toLowerCase()
    it(`${language}: first the picture; from level 31 the monsters in turns with the letter that is missing and the whole word`, () => { expect([1, 10, 11, 20, 21, 30].map(l => rounds[l - 1]!.what)).toEqual(['letter', 'letter', 'small', 'small', 'sound', 'sound']); expect([31, 32, 40, 41, 42, 50, 51, 52, 60].map(l => rounds[l - 1]!.what)).toEqual(['monster', 'first', 'first', 'monster', 'inside', 'inside', 'monster', 'word', 'word']); expect(rounds.every((r, i) => (r.what === 'monster') === (i >= 30 && i % 2 === 0) && !!r.feast === (r.what === 'monster'))).toBe(true) })
    it(`${language}: one monster, then two, then three, and each finds enough to eat`, () => {
      expect([31, 39, 41, 49, 51, 59].map(l => rounds[l - 1]!.feast!.letters.length)).toEqual([1, 1, 2, 2, 3, 3])
      for (let seed = 0; seed < 20; seed++) for (let l = 31; l < 60; l += 2) {
        const { letters, food } = makeFirst(l, chance(seed * 100 + l), { ...ABOUT, language }).feast!, begins = food.map(t => WORDS[language].thing[t][0]!.toLowerCase()), what = `${l}: ${letters} ${food}`
        expect(new Set(food).size, what).toBe(food.length); expect(food.length, what).toBeLessThanOrEqual(10); for (const x of letters) expect(begins.filter(b => b === x).length, what).toBeGreaterThanOrEqual(2)
        for (const x of letters) for (const b of [...begins, ...letters]) if (b !== x) expect(CONFUSED.some(c => c.includes(x) && c.includes(b)), what).toBe(false)
        if (letters.length === 1) expect(begins.some(b => b !== letters[0]), what).toBe(true)
      }
    })
    it.each(Object.entries(SCREENS))(`${language}, %s: monsters and food are large enough for a finger`, (_, [w, h]) => { for (const r of rounds) if (r.feast) { const f = layFeast({ w: w - 16, h: h - 16 }, r.feast.letters.length, r.feast.food.length); expect(f.meal).toBeGreaterThanOrEqual(48); expect(f.high).toBeGreaterThanOrEqual(84) } })
    it(`${language}: exactly one picture begins with the letter, and none that sounds like it`, () => {
      for (const r of rounds) for (const a of r.asks) if (a.pictures) { expect(a.letter).toBe(wordOf(a)[0]); expect(a.pictures.filter(p => p === a.thing).length).toBe(1); expect(new Set(a.pictures).size).toBe(a.pictures.length); for (const p of a.pictures) if (p !== a.thing) { const first = WORDS[language].thing[p].toLowerCase()[0]!; expect(first).not.toBe(a.letter); if (r.what === 'sound') expect(CONFUSED.some(c => c.includes(first) && c.includes(a.letter!))).toBe(false) } }
    })
    it(`${language}: the letter that is missing can be chosen once, and it makes the word`, () => { for (const a of asks) if (a.gaps) { const word = wordOf(a); for (const g of a.gaps) expect(a.choices!.filter(c => c === word[g]).length).toBe(a.gaps.filter(x => word[x] === word[g]).length); if (a.gaps.length === 1) expect(new Set(a.choices).size).toBe(a.choices!.length) } })
    it(`${language}: more pictures, more letters and longer words`, () => {
      const most = (from: number, to: number, f: (a: Ask) => number) => Math.max(...rounds.slice(from - 1, to).flatMap(r => r.asks.map(f))); expect([most(1, 1, a => a.pictures!.length), most(20, 20, a => a.pictures!.length)]).toEqual([3, 6]); expect(most(51, 52, a => wordOf(a).length)).toBeLessThan(5); expect(most(59, 60, a => wordOf(a).length)).toBeGreaterThan(5); expect(rounds[0]!.asks.length).toBe(2); expect(Math.min(...rounds.slice(20).filter(r => !r.feast).map(r => r.asks.length))).toBeGreaterThan(2)
    })
    it(`${language}: another thing each time, and most of the alphabet in the end`, () => { for (const r of rounds) expect(new Set(r.asks.map(a => a.thing)).size).toBe(r.asks.length); expect(new Set(Object.values(WORDS[language].thing).map(w => w[0]!.toLowerCase())).size).toBeGreaterThan(17); for (const w of Object.values(WORDS[language].thing)) for (const l of w.toLowerCase()) expect(known(l), w).toBe(true) })
  }
})
