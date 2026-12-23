import type { Tokens } from './accents'
import { seedsFromHex, tokens } from './scheme'

export const customTokens = (hex: string): { dark: Tokens; light: Tokens } => {
  const s = seedsFromHex(hex)
  return { dark: tokens(s, true), light: tokens(s, false) }
}
