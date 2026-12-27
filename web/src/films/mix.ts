/** A series in a random order, which is the same again for the same number. */
import { chance } from '../games/chance'
import type { Which } from './list'

/** Every episode once. The specials only when there is nothing else. */
export function mixed<T extends Which>(parts: readonly T[], mix: number): T[] {
  const real = parts.filter(p => p.season !== 0)
  return chance(mix).mix(real.length ? real : parts)
}
export const newMix = () => 1 + Math.floor(Math.random() * 999_999)
