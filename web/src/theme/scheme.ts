/**
 * Colour maths. Only the build script and `custom.ts` import this, so the
 * colour library stays out of the code every visitor loads.
 */
import { DynamicScheme, Hct, MaterialDynamicColors, TonalPalette, Variant, argbFromHex, hexFromArgb } from '@material/material-color-utilities'
import { ACCENTS, ROLES, type Accent, type Role, type Tokens } from './accents'

export { ACCENTS, type Role }

type HueChroma = readonly [hue: number, chroma: number]
export interface Seeds { primary: HueChroma; neutral: HueChroma; secondary: HueChroma; tertiary: HueChroma }

const seeds = (primary: HueChroma, neutral: HueChroma, secondary: HueChroma, tertiary: HueChroma): Seeds => ({ primary, neutral, secondary, tertiary })

export const PALETTES: Record<Accent, Seeds> = {
  blue: seeds([272, 62], [272, 5], [272, 26], [165, 48]),
  red: seeds([22, 84], [265, 1.6], [265, 9], [82, 56]),
  teal: seeds([178, 46], [200, 3], [195, 20], [40, 60]),
  amber: seeds([74, 66], [70, 1.8], [70, 12], [245, 48]),
  violet: seeds([302, 60], [300, 3], [300, 18], [88, 58]),
  green: seeds([138, 58], [140, 2], [140, 14], [310, 44]),
  pink: seeds([352, 62], [300, 2.4], [330, 14], [205, 44]),
  none: seeds([270, 3], [270, 1.4], [270, 4], [270, 6]),
}

/** Any picked colour gives a usable set: only its hue and strength are taken. */
export function seedsFromHex(hex: string): Seeds {
  const { hue, chroma } = Hct.fromInt(argbFromHex(hex))
  return seeds([hue, Math.min(84, Math.max(24, chroma))], [hue, 2], [hue, 16], [(hue + 120) % 360, 48])
}

const colours = new MaterialDynamicColors()

export function tokens(s: Seeds, dark: boolean): Tokens {
  const palette = ([hue, chroma]: HueChroma) => TonalPalette.fromHueAndChroma(hue, chroma)
  const scheme = new DynamicScheme({
    sourceColorHct: Hct.from(s.primary[0], s.primary[1], 60),
    variant: Variant.VIBRANT, contrastLevel: 0, isDark: dark, platform: 'phone', specVersion: '2025',
    primaryPalette: palette(s.primary), secondaryPalette: palette(s.secondary), tertiaryPalette: palette(s.tertiary),
    neutralPalette: palette(s.neutral), neutralVariantPalette: palette([s.neutral[0], s.neutral[1] * 1.6]),
  })
  return Object.fromEntries(Object.entries(ROLES).map(([k, role]) => [k, hexFromArgb(colours[role]().getArgb(scheme))])) as Tokens
}

const declare = (t: Tokens) => Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';')

/** The eight colours as plain CSS, written to a file by scripts/palettes.mjs. */
export function cssFor(): string {
  const rules = ACCENTS.flatMap(a => (['light', 'dark'] as const).map(t =>
    `:root[data-accent=${a}][data-theme=${t}]{${declare(tokens(PALETTES[a], t === 'dark'))}}`))
  return `/* Written by "npm run palettes". Do not edit. */\n${rules.join('\n')}\n`
}

/** The few colours the app needs in code: picker swatches and the browser bar. */
export function swatchesFor(): string {
  const rows = ACCENTS.map(a => {
    const dark = tokens(PALETTES[a], true), light = tokens(PALETTES[a], false)
    return `  ${a}: { main: '${dark.pc}', mark: '${dark.opc}', second: '${dark.tc}', dark: '${dark.c2}', light: '${light.c2}' },`
  })
  return `/* Written by "npm run palettes". Do not edit. */\nimport type { Accent } from './accents'\n\n`
    + `export const SWATCHES: Record<Accent, { main: string; mark: string; second: string; dark: string; light: string }> = {\n${rows.join('\n')}\n}\n`
}
