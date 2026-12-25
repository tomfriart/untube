/** Chance that is the same again for the same number, so that a level can be looked at twice and be tested. */
export interface Chance { (): number; /** 0 to n - 1. */ int: (n: number) => number; pick: <T>(list: readonly T[]) => T; mix: <T>(list: readonly T[]) => T[]; /** So many different ones. */ some: <T>(list: readonly T[], n: number) => T[] }

export function chance(seed: number): Chance {
  let a = Math.imul(seed + 1, 0x9e3779b1) >>> 0
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const int = (n: number) => Math.floor(next() * n)
  const mix = <T>(list: readonly T[]) => { const all = [...list]; for (let i = all.length - 1; i > 0; i--) { const j = int(i + 1); [all[i], all[j]] = [all[j]!, all[i]!] } return all }
  return Object.assign(next, { int, mix, pick: <T>(list: readonly T[]) => list[int(list.length)]!, some: <T>(list: readonly T[], n: number) => mix(list).slice(0, n) })
}

export const LEVELS = 60
/** From `first` at level 1 to `last` at the last one. `bend` above 1: slowly at first. */
export const rise = (level: number, first: number, last: number, bend = 1) => first + (last - first) * ((level - 1) / (LEVELS - 1)) ** bend
export const count = (level: number, first: number, last: number, bend = 1) => Math.round(rise(level, first, last, bend))
