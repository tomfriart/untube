/** The short film after a level with the planets: what is told about each of them, and how large things are beside each other. */
import { ACROSS, type Planet } from './planets'

/** Four things of each; three of them are told at a time. */
export const FACTS = {
  mercury: ['craters', 'moonlike', 'quick', 'hotcold'], venus: ['oven', 'twin', 'clouds', 'evening'], earth: ['sea', 'moon', 'life', 'station'], mars: ['rover', 'volcano', 'half', 'potatoes'],
  jupiter: ['storm', 'eleven', 'gas', 'moons'], saturn: ['pieces', 'bath', 'nine', 'most'], uranus: ['eggs', 'four', 'freezer', 'faint'], neptune: ['wind', 'years', 'probe', 'smallsun'],
} as const satisfies Record<Planet, readonly string[]>
export type Fact = typeof FACTS[Planet][number]

export type Round = Planet | 'moon'
/** In kilometres, as the planets are; and how much wider its rings are than itself. */
const KM: Record<Round, number> = { ...ACROSS, moon: 3_475 }
export const RINGS = 2.27
/** One and so many Earths across it, or two beside each other. */
export type Sizes = { across: Planet; many: number } | { pair: readonly [Round, Round] }
export const SIZES: Partial<Record<Fact, Sizes>> = {
  moonlike: { pair: ['mercury', 'moon'] }, twin: { pair: ['venus', 'earth'] }, half: { pair: ['mars', 'earth'] }, eleven: { across: 'jupiter', many: 11 }, nine: { across: 'saturn', many: 9 }, four: { across: 'uranus', many: 4 },
}
export interface Ball { of: Round; x: number; y: number; w: number; h: number }
/** Where they stand, in kilometres from the left and from the top. */
export function beside(s: Sizes): { wide: number; high: number; pieces: Ball[] } {
  const ball = (of: Round, x: number, y: number): Ball => ({ of, x: x - KM[of] / 2, y: y - KM[of] / 2, w: KM[of], h: KM[of] })
  if ('pair' in s) { const [a, b] = s.pair, high = Math.max(KM[a], KM[b]), gap = high * .14; return { wide: KM[a] + gap + KM[b], high, pieces: [ball(a, KM[a] / 2, high / 2), ball(b, KM[a] + gap + KM[b] / 2, high / 2)] } }
  const high = KM[s.across], wide = high * (s.across === 'saturn' ? RINGS : 1), from = (wide - s.many * KM.earth) / 2
  return { wide, high, pieces: [ball(s.across, wide / 2, high / 2), ...Array.from({ length: s.many }, (_, i) => ball('earth', from + (i + .5) * KM.earth, high / 2))] }
}
