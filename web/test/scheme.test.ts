import { readFileSync } from 'node:fs'
import { argbFromHex, Hct } from '@material/material-color-utilities'
import { describe, expect, it } from 'vitest'
import { ACCENTS, PALETTES, cssFor, seedsFromHex, tokens, type Role } from '../src/theme/scheme'

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number]; return (x + 0.05) / (y + 0.05) }

const PAIRS: [Role, Role][] = [
  ['on', 'sf'], ['on', 'c0'], ['on', 'c1'], ['on', 'c2'], ['on', 'c3'], ['on', 'c4'],
  ['ov', 'sf'], ['ov', 'c1'], ['ov', 'c2'], ['ov', 'c3'], ['ov', 'c4'], ['p', 'sf'], ['p', 'c2'], ['e', 'c4'],
  ['op', 'p'], ['opc', 'pc'], ['os', 's'], ['osc', 'sc'], ['ot', 't'], ['otc', 'tc'], ['oec', 'ec'], ['oinv', 'inv'],
]
const all = [
  ...ACCENTS.map(a => [a, PALETTES[a]] as const),
  ...['#ff0000', '#ffff00', '#00ff00', '#000000', '#ffffff', '#5a0a1e'].map(h => [h, seedsFromHex(h)] as const),
]

describe.each(all)('%s', (_name, seeds) => {
  it.each([['dark', true], ['light', false]] as const)('has readable text (%s)', (_t, dark) => {
    const c = tokens(seeds, dark)
    const low = PAIRS.map(([a, b]) => [`${a}/${b}`, +contrast(c[a], c[b]).toFixed(2)] as const).filter(([, r]) => r < 4.5)
    expect(low).toEqual([])
  })
  it('keeps dark surfaces near neutral', () => {
    const c = tokens(seeds, true)
    const chroma = (['sf', 'c0', 'c1', 'c2', 'c3', 'c4'] as Role[]).map(r => Hct.fromInt(argbFromHex(c[r])).chroma)
    expect(Math.max(...chroma)).toBeLessThanOrEqual(7) // the rejected bordeaux measured 28 to 36
  })
})

it('the generated css is up to date', () => {
  expect(readFileSync('src/theme/palettes.generated.css', 'utf8')).toBe(cssFor())
})
