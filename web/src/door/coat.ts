/** The colours of the sign-in page in the Expressive theme, where the page itself is coloured. test/coat.test.ts measures them. */
import type { Accent, AccentChoice } from '../theme/accents'
import { accent, customColour, painted, skin } from '../theme/theme'

/** The bright things on it: the same eight as in Kids. */
export const BRIGHT = ['#b394ff', '#ff9d42', '#35d6c7', '#ff8ccb', '#5b9dff', '#ffcb2e', '#ff8a6b', '#c4e84f']

export interface Coat {
  /** The page, and the large shapes on it, which may lie behind words. */
  sf: string; soft: [string, string, string]
  on: string; ov: string; e: string
  /** A text box and what stands in it; edges, and the circles of a PIN. */
  c1: string; ink: string; ol: string
  /** The keys of a PIN; the button. */
  c4: string; 'key-ink': string; p: string; op: string
  /** The bright ones that are too much like the page. */
  not: string[]
}
const dark = (sf: string, soft: Coat['soft'], ov: string, ol: string, c1: string, c4: string, ink: string, ...not: string[]): Coat => ({ sf, soft, ov, ol, c1, c4, ink, not, 'key-ink': ink, on: '#ffffff', e: '#ffb4a6', p: '#ffcb2e', op: '#3b2a00' })
const light = (sf: string, soft: Coat['soft'], on: string, ov: string, ol: string, c4: string, p: string, ...not: string[]): Coat => ({ sf, soft, on, ov, ol, c4, p, not, ink: on, 'key-ink': '#ffffff', op: '#ffffff', c1: '#ffffff', e: '#7a1200' })

export const COATS = {
  violet: {
    dark: dark('#2c1c66', ['#3a2783', '#251657', '#40309a'], '#cdbfff', '#a08cf0', '#efe8ff', '#cbb9ff', '#1f1050', BRIGHT[0]!),
    light: light('#cdbbff', ['#bfa8ff', '#dccfff', '#b8a0fb'], '#24104f', '#43307a', '#5a3fae', '#5b3cc4', '#4a22a8', BRIGHT[0]!),
  },
  blue: {
    dark: dark('#10286b', ['#17378c', '#0b1d52', '#1b409c'], '#bfd0ff', '#8fabff', '#e8eeff', '#b4caff', '#0a1d4f', BRIGHT[4]!),
    light: light('#b5ccff', ['#a0bdff', '#cbdbff', '#97b5fb'], '#0a1f52', '#24397a', '#2f55b5', '#2750b8', '#1c419c', BRIGHT[4]!, BRIGHT[0]!),
  },
  teal: {
    dark: dark('#00403f', ['#005654', '#003130', '#005a56'], '#a9e6df', '#5fc9bd', '#dcf7f3', '#8fe3d8', '#00302f', BRIGHT[2]!),
    light: light('#8ee3d8', ['#74d6ca', '#aeeee5', '#6accc0'], '#00302d', '#0d4f4a', '#0a6b63', '#00645d', '#00544e', BRIGHT[2]!),
  },
  green: {
    dark: dark('#123f1c', ['#1b5728', '#0c2f14', '#1f5a2b'], '#bfe6b8', '#8bcf74', '#e6f7df', '#b0e39c', '#0c2f14', BRIGHT[7]!),
    light: light('#b4e6a0', ['#9fda88', '#cbf0bc', '#95d17d'], '#10330c', '#2a5324', '#35702a', '#2c6a1f', '#1f5414', BRIGHT[7]!),
  },
}

/** For the element that wears it, together with the class "coat". */
export function dress(coat: Coat): Record<string, string> {
  const { soft: _, not: __, ...tones } = coat
  return Object.fromEntries(Object.entries(tones).map(([name, colour]) => [`--${name}`, colour]))
}

/** From 0 to 360, or nothing for a grey. */
function hueOf(hex: string): number | undefined {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], most = Math.max(r, g, b), d = most - Math.min(r, g, b)
  if (!(d > most * .15)) return undefined
  return (60 * (most === r ? (g - b) / d : most === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360
}
function nearest(hex: string): keyof typeof COATS {
  const hue = hueOf(hex) ?? 0
  return hue >= 80 && hue < 155 ? 'green' : hue >= 155 && hue < 200 ? 'teal' : hue >= 200 && hue < 245 ? 'blue' : 'violet'
}
const OWN: Partial<Record<Accent, keyof typeof COATS>> = { blue: 'blue', teal: 'teal', green: 'green' }

/** Red, pink and amber get violet: a dark page of those is the colour of wine, or brown. */
export const coatOf = (accent: AccentChoice, hex: string, isDark: boolean): Coat => COATS[accent === 'custom' ? nearest(hex) : OWN[accent] ?? 'violet'][isDark ? 'dark' : 'light']
/** The one of the look on screen; the other themes have none. */
export const coatNow = () => painted.value >= 0 && skin.value === 'expressive' ? coatOf(accent.value, customColour.value, document.documentElement.dataset.theme !== 'light') : undefined

/** Violet, teal and orange, for a page in Glass where nobody is known yet. */
export const NOBODY = [3, 6, 0]
