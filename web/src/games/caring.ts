/** The animal doctor: what an animal needs, and what is done about it. An animal is drawn in a box of 100 of its own; all places here are in the box of 100 of the workbench. */
import type { Job, Spot } from './bench'
import { rise, type Chance } from './chance'
import { bubble, drop } from './dirt'
import type { About } from './game'
import type { Point } from './lay'

export const EATS = { dog: 'bone', cat: 'fish', rabbit: 'carrot', mouse: 'cheese' } as const
export type Pet = keyof typeof EATS
export const PETS = Object.keys(EATS) as Pet[]
export type Meal = typeof EATS[Pet]
export type Item = Meal | 'water' | 'ball' | 'blanket'
export const PATCHES = ['long', 'round', 'cross'] as const
export type Patch = typeof PATCHES[number]
/** What is in the cupboard, and one of them is on the note. */
export const DRUGS = ['syrup', 'pills', 'pipette', 'powder'] as const
export type Drug = typeof DRUGS[number]
export type Care = 'heart' | 'warm' | 'drug' | 'burrs' | 'mud' | 'foam' | 'wet' | 'ears' | 'xray' | 'bandage' | 'brush' | 'clean' | 'sore' | 'food' | 'wish' | 'bed'
export interface Stay {
  pets: Pet[]; /** Places in its fur that stand up, that have a burr, and that hurt. */ tufts: number[]; burrs: number[]; sores: { at: number; patch: Patch }[]; patches: Patch[]; washes: boolean
  /** It gets its food as a thing of its own, or among what it wants. */ meal: boolean; wishes: Item[]; /** One sees what it is thinking of. */ shows: boolean; tray: Item[]; bed: boolean; times: number; reach: number; helps: boolean
  /** The doctor listens to it. */ heart: boolean; /** It has a fever, and gets this. */ ill: boolean; drug: Drug; drugs: Drug[]; ears: boolean; /** The leg that is broken, 0 or 1; less than nothing: none. */ leg: number
}
const TUFTS: [number, number][] = [[50, 13], [28, 21], [72, 21], [33, 63], [67, 63], [50, 62], [41, 80], [60, 80]], BURRS: [number, number][] = [[37, 18], [63, 18], [28, 42], [72, 42], [41, 69], [60, 70], [50, 88]], SORES: [number, number][] = [[33, 76], [67, 76], [66, 19]]
/** Where an animal is, and how large, when there are so many. */
export const standOf = (many: number, i: number) => many === 1 ? { x: -5, y: 12, s: .9 } : { x: i ? 46 : -8, y: 37, s: .62 }
const put = (many: number, i: number, [x, y]: [number, number]): Point => { const p = standOf(many, i); return { x: p.x + x * p.s, y: p.y + y * p.s } }
export const tuftAt = (many: number, i: number, k: number) => put(many, i, TUFTS[k]!)
export const burrAt = (k: number) => put(1, 0, BURRS[k]!)
export const soreAt = (k: number) => put(1, 0, SORES[k]!)
/** Its mouth, its chest, its ears and its legs. */
const MOUTH: [number, number] = [50, 47], CHEST: [number, number] = [50, 74], RIBS: [number, number] = [50, 70], LEGS: [number, number][] = [[36, 91], [64, 91]], EARS: Record<Pet, [number, number]> = { dog: [20, 33], cat: [31, 13], rabbit: [38, 3], mouse: [26, 16] }
export const heartAt = (many: number, i: number) => put(many, i, CHEST)
export const legAt = (k: number) => put(1, 0, LEGS[k]!)
/** Both legs, and the chest between them. */
export const filmAt = (k: number) => k < 2 ? legAt(k) : put(1, 0, RIBS)
export const earAt = (pet: Pet, k: number) => { const [x, y] = EARS[pet]; return put(1, 0, [k ? 100 - x : x, y]) }
/** The fur, without the face. */
export const onFur = (many: number) => (x: number, y: number) => Array.from({ length: many }, (_, i) => standOf(many, i)).some(p => { const u = (x - p.x) / p.s, v = (y - p.y) / p.s; return Math.hypot(u - 50, v - 35) < 25 && ((u - 50) / 18) ** 2 + ((v - 37) / 14) ** 2 > 1 || ((u - 50) / 25) ** 2 + ((v - 73) / 23) ** 2 < 1 })

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Stay {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, all = c.mix(PETS), two = band === 5 && on > 4, pets = all.slice(0, two ? 2 : 1), own = EATS[pets[0]!], meals = all.slice(pets.length).map(p => EATS[p]), burrs = band === 4 && (on < 3 || on > 4), sore = band === 4 && on > 2, ill = band === 3 || band === 6 && on < 5, broken = band === 5 && !two || band === 6 && on > 4
  const forms = c.mix(PATCHES), sores = sore ? c.some([0, 1, 2], band === 4 && on > 6 ? 2 : 1).map((at, i) => ({ at, patch: forms[i]! })) : [], wishes: Item[] = band === 3 ? c.some([own, 'water', 'ball'] as const, on < 4 ? 2 : 3) : two ? c.mix(['water', 'ball'] as const) : [], bed = band === 6
  const need: Item[] = [...pets.map(p => EATS[p]), ...band === 3 || two ? ['water', 'ball'] as const : [], ...bed ? ['blanket'] as const : []], drugs = ill ? c.some(DRUGS, on < 5 && band === 3 ? 3 : 4) : [], many = band === 1 ? on < 3 ? 2 : on < 6 ? 3 : 4 : Math.max(need.length, 4)
  return {
    pets, tufts: c.some(TUFTS.map((_, i) => i), band === 1 ? 4 + Math.floor(on / 3) : two ? 4 : 5), burrs: burrs ? c.some(BURRS.map((_, i) => i), 3 + Math.floor(on / 3)) : [], sores, patches: sore ? c.mix(PATCHES) : [], washes: band === 2 || bed,
    meal: band !== 3, wishes, shows: band === 1 ? on < 5 : two ? on < 8 : band === 2 ? on < 3 : false, tray: c.mix([...need, ...meals.slice(0, Math.max(0, many - need.length))]), bed, times: band === 2 ? on < 5 ? 3 : 4 : 3, reach: rise(at, 12, 9), helps: at < 31,
    heart: band === 1 || two, ill, drug: ill ? c.pick(drugs) : 'syrup', drugs, ears: band === 2, leg: broken ? c.int(2) : -1,
  }
}
/** Anywhere on the animal, or beside it: it takes it from there. */
const anywhere = (r: Stay, i: number, tool: string): Spot => r.pets.length === 1 ? { x: 58, y: 70, r: 32, tool } : { x: i ? 77 : 23, y: 70, r: 14, tool }
/** What there is to do, one after another. */
export function stagesOf(r: Stay): Job[][] {
  const n = r.pets.length, on = onFur(n), jobs: Job[] = []
  if (r.heart) jobs.push({ id: 'heart', how: 'touch', tool: 'stethoscope', by: 'hold', needs: 2200, reach: 2, spots: r.pets.map((_, i) => ({ ...heartAt(n, i), r: n === 1 ? 14 : 10 })) })
  if (r.ill) jobs.push({ id: 'warm', how: 'touch', tool: 'thermometer', by: 'hold', needs: 2600, reach: 2, spots: [{ ...put(1, 0, MOUTH), r: 13 }] }, { id: 'drug', how: 'put', spots: [anywhere(r, 0, r.drug)] })
  if (r.burrs.length) jobs.push({ id: 'burrs', how: 'touch', tool: 'tweezers', by: 'rub', needs: 9, reach: 2.5, spots: r.burrs.map(k => ({ ...burrAt(k), r: 5 })) })
  if (r.washes) jobs.push(
    { id: 'mud', how: 'rub', tool: 'sponge', on, shows: true, times: r.times, reach: r.reach, makes: 'foam', draw: (pen, points) => points.forEach((p, i) => { pen.fillStyle = ['#6b4423', '#7f5430', '#99683f'][i % 3]!; pen.globalAlpha = .9; pen.beginPath(); pen.arc(p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 1.600 + i * 13 % 5 * .55, 0, Math.PI * 2); pen.fill(); pen.globalAlpha = 1 }) },
    { id: 'foam', how: 'rub', tool: 'shower', on, times: 2, reach: r.reach * 1.2, draw: (pen, points) => points.forEach((p, i) => bubble(pen, p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 3 + i * 13 % 4 * .8, 'rgb(255 255 255 / .5)')) },
    { id: 'wet', how: 'rub', tool: 'towel', on, times: 2, reach: r.reach * 1.2, draw: (pen, points) => points.forEach((p, i) => { if (i % 3 === 0) drop(pen, p.x, p.y, 1.900 + i % 4 * .4) }) })
  if (r.ears) jobs.push({ id: 'ears', how: 'touch', tool: 'drops', by: 'hold', needs: 1200, reach: 2, spots: [0, 1].map(k => ({ ...earAt(r.pets[0]!, k), r: 8 })) })
  if (r.leg >= 0) jobs.push({ id: 'xray', how: 'touch', tool: 'xray', by: 'hold', needs: 1100, reach: 1, spots: [0, 1, 2].map(k => ({ ...filmAt(k), r: 10 })) }, { id: 'bandage', how: 'touch', tool: 'bandage', by: 'rub', needs: 90, reach: 3, spots: [{ ...legAt(r.leg), r: 9 }] })
  jobs.push({ id: 'brush', how: 'touch', tool: 'brush', by: 'rub', needs: n === 1 ? 26 : 18, reach: 3, spots: r.pets.flatMap((_, i) => r.tufts.map(k => ({ ...tuftAt(n, i, k), r: n === 1 ? 6 : 4 }))) })
  if (r.sores.length) jobs.push({ id: 'clean', how: 'touch', tool: 'cotton', by: 'rub', needs: 34, reach: 2.5, spots: r.sores.map(s => ({ ...soreAt(s.at), r: 6 })) }, { id: 'sore', how: 'put', spots: r.sores.map(s => ({ ...soreAt(s.at), r: 6, tool: s.patch })) })
  if (r.meal) jobs.push({ id: 'food', how: 'put', spots: r.pets.map((p, i) => anywhere(r, i, EATS[p])) })
  if (n > 1) jobs.push({ id: 'wish0', how: 'put', spots: r.wishes.map((w, i) => anywhere(r, i, w)) }); else r.wishes.forEach((w, i) => jobs.push({ id: `wish${i}`, how: 'put', spots: [anywhere(r, 0, w)] }))
  if (r.bed) jobs.push({ id: 'bed', how: 'put', spots: [anywhere(r, 0, 'blanket')] })
  return jobs.map(j => [j])
}
export const careOf = (id: string) => id.replace(/\d+$/, '') as Care
