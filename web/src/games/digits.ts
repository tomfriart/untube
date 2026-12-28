/** Which digit a child wrote. People write some of them in more than one way. */
import { apart, written } from './ink'
import { glyph } from './letters'
import { drawn, type Road } from './roads'

const MORE: Partial<Record<number, string[]>> = {
  0: ['e 50 50 36 50 40 400'],
  1: ['l 50 0 50 100', 'l 22 28 50 0 50 100', 'l 26 24 50 0 50 100|l 24 100 76 100'],
  2: ['e 48 28 34 28 -70 110 + l 72 52 12 100 88 100'],
  4: ['l 62 0 10 66 90 66|l 62 0 62 100', 'l 22 0 14 56 88 56|l 66 22 66 100', 'l 22 0 14 56 88 56|l 74 0 74 100'],
  6: ['l 62 0 22 52 + e 48 70 -32 30 -60 300'],
  7: ['l 12 0 86 0 38 100|l 28 50 78 50', 'l 12 0 86 0 38 100'],
  9: ['e 48 28 32 28 60 420 + l 78 26 74 100', 'e 48 28 32 28 60 420 + l 80 26 44 100'],
}
/** Of each digit the way in which the app itself writes it, and then the others. */
export const FORMS: Road[][][] = [...'0123456789'].map((d, i) => [glyph(d).strokes, ...(MORE[i] ?? []).map(drawn)])
/** Not on every spot of it, but as a whole still nearer than this: a hand of four years is not steady. */
const LIKE = .16

/** So much nearer another digit has to be than the one that was asked for. */
const DOUBT = .72
/** The digit it looks most like, in doubt the one that was asked for; null when it does not look like one. */
export function read(ink: Road[], want = -1): number | null {
  if (!ink.length) return null
  let best: number | null = null, least = Infinity
  FORMS.forEach((forms, d) => { for (const f of forms) { const off = apart(ink, f) * (d === want ? DOUBT : 1); if (off < least && (off < LIKE || written(ink, f, true))) { least = off; best = d } } })
  return best
}
