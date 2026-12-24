import { describe, expect, it } from 'vitest'
import { BRIGHT, COATS, coatOf, type Coat } from '../src/door/coat'
import { ACCENTS } from '../src/theme/accents'

const part = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const light = (hex: string) => { const [r, g, b] = part(hex).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r! + .7152 * g! + .0722 * b! }
const against = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
const all: [string, Coat][] = Object.entries(COATS).flatMap(([name, c]) => [[`${name} dark`, c.dark], [`${name} light`, c.light]] as [string, Coat][])

describe.each(all)('the coloured sign-in page: %s', (_, c) => {
  const behind = [c.sf, ...c.soft]
  it('every text can be read, also where a large shape lies behind it', () => { for (const back of behind) for (const text of [c.on, c.ov, c.e]) expect(against(text, back), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5) })
  it('a text box stands out: itself or its edge', () => { for (const back of behind) expect(Math.max(against(c.c1, back), against(c.ol, back)), back).toBeGreaterThanOrEqual(3); expect(against(c.ink, c.c1)).toBeGreaterThanOrEqual(7) })
  it('so do the keys and the button', () => {
    for (const back of behind) for (const it of [c.c4, c.p]) expect(against(it, back), `${it} on ${back}`).toBeGreaterThanOrEqual(3)
    expect(against(c['key-ink'], c.c4)).toBeGreaterThanOrEqual(4.5); expect(against(c.op, c.p)).toBeGreaterThanOrEqual(4.5)
  })
  it('and the circles for the digits', () => { for (const back of behind) expect(against(c.ol, back), back).toBeGreaterThanOrEqual(3) })
  it('is not the colour of wine', () => { for (const back of behind) { const [r, g, b] = part(back); expect(r! > Math.max(g!, b!), back).toBe(false) } })
  it('no bright shape has the colour of the page', () => { for (const back of behind) for (const hue of BRIGHT.filter(h => !c.not.includes(h))) expect(Math.hypot(...part(hue).map((x, i) => x - part(back)[i]!)), `${hue} on ${back}`).toBeGreaterThan(50) })
})

describe('which colour the page has', () => {
  it('that of the theme, and violet where a dark one would be wine or brown', () => expect(ACCENTS.map(a => [a, coatOf(a, '', true)] as const).map(([a, c]) => `${a} ${Object.keys(COATS).find(k => COATS[k as keyof typeof COATS].dark === c)}`)).toEqual(['blue blue', 'red violet', 'teal teal', 'amber violet', 'violet violet', 'green green', 'pink violet', 'none violet']))
  it('of an own colour the nearest', () => { for (const [hex, name] of [['#3366ff', 'blue'], ['#22aacc', 'teal'], ['#33aa44', 'green'], ['#8844ff', 'violet'], ['#cc2244', 'violet'], ['#888888', 'violet']] as const) expect(coatOf('custom', hex, false), hex).toBe(COATS[name].light) })
})
