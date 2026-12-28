/** Caring for an animal: what it needs, and what is done about it. An animal is drawn in a box of 100 of its own; all places here are in the box of 100 of the workbench. */
import type { Job, Spot } from './bench'
import { rise, type Chance } from './chance'
import { bubble, drop } from './dirt'
import type { Point } from './lay'

export const EATS = { dog: 'bone', cat: 'fish', rabbit: 'carrot', mouse: 'cheese' } as const
export type Pet = keyof typeof EATS
export const PETS = Object.keys(EATS) as Pet[]
export type Meal = typeof EATS[Pet]
export type Item = Meal | 'water' | 'ball' | 'blanket'
export const PATCHES = ['long', 'round', 'cross'] as const
export type Patch = typeof PATCHES[number]
export type Care = 'burrs' | 'mud' | 'foam' | 'wet' | 'brush' | 'sore' | 'food' | 'wish' | 'bed'
export interface Stay {
  pets: Pet[]; /** Places in its fur that stand up, that have a burr, and that hurt. */ tufts: number[]; burrs: number[]; sores: { at: number; patch: Patch }[]; patches: Patch[]; washes: boolean
  /** It gets its food as a thing of its own, or among what it wants. */ meal: boolean; wishes: Item[]; /** One sees what it is thinking of. */ shows: boolean; tray: Item[]; bed: boolean; times: number; reach: number; helps: boolean
}
const TUFTS: [number, number][] = [[50, 13], [28, 21], [72, 21], [33, 63], [67, 63], [50, 62], [41, 80], [60, 80]], BURRS: [number, number][] = [[37, 18], [63, 18], [28, 42], [72, 42], [41, 69], [60, 70], [50, 88]], SORES: [number, number][] = [[33, 76], [67, 76], [66, 19]]
/** Where an animal is, and how large, when there are so many. */
export const standOf = (many: number, i: number) => many === 1 ? { x: -5, y: 12, s: .9 } : { x: i ? 46 : -8, y: 37, s: .62 }
const put = (many: number, i: number, [x, y]: [number, number]): Point => { const p = standOf(many, i); return { x: p.x + x * p.s, y: p.y + y * p.s } }
export const tuftAt = (many: number, i: number, k: number) => put(many, i, TUFTS[k]!)
export const burrAt = (k: number) => put(1, 0, BURRS[k]!)
export const soreAt = (k: number) => put(1, 0, SORES[k]!)
/** The fur, without the face. */
export const onFur = (many: number) => (x: number, y: number) => Array.from({ length: many }, (_, i) => standOf(many, i)).some(p => { const u = (x - p.x) / p.s, v = (y - p.y) / p.s; return Math.hypot(u - 50, v - 35) < 25 && ((u - 50) / 18) ** 2 + ((v - 37) / 14) ** 2 > 1 || ((u - 50) / 25) ** 2 + ((v - 73) / 23) ** 2 < 1 })

export function make(level: number, c: Chance): Stay {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, all = c.mix(PETS), pets = all.slice(0, band === 5 ? 2 : 1), own = EATS[pets[0]!], meals = all.slice(pets.length).map(p => EATS[p]), burrs = band === 4 && on < 3 || band === 4 && on > 4 || band === 6 && on > 4, sore = band === 4 && on > 2 || band === 6 && on < 5
  const forms = c.mix(PATCHES), sores = sore ? c.some([0, 1, 2], band === 4 && on > 6 ? 2 : 1).map((at, i) => ({ at, patch: forms[i]! })) : [], wishes: Item[] = band === 3 ? c.some([own, 'water', 'ball'] as const, on < 4 ? 2 : 3) : band === 5 ? c.mix(['water', 'ball'] as const) : [], bed = band === 6
  const need: Item[] = [...pets.map(p => EATS[p]), ...band === 3 || band === 5 ? ['water', 'ball'] as const : [], ...bed ? ['blanket'] as const : []], many = band === 1 ? on < 3 ? 2 : on < 6 ? 3 : 4 : Math.max(need.length, 4)
  return {
    pets, tufts: c.some(TUFTS.map((_, i) => i), band === 1 ? 4 + Math.floor(on / 3) : band === 5 ? 4 : 5), burrs: burrs ? c.some(BURRS.map((_, i) => i), band === 4 ? 3 + Math.floor(on / 3) : 4) : [], sores, patches: sore ? c.mix(PATCHES) : [], washes: band === 2 || bed,
    meal: band !== 3, wishes, shows: band === 1 ? on < 5 : band === 5 ? on < 5 : band === 2 ? on < 3 : false, tray: c.mix([...need, ...meals.slice(0, Math.max(0, many - need.length))]), bed, times: band === 2 ? on < 5 ? 3 : 4 : 3, reach: rise(level, 12, 9), helps: level < 31,
  }
}
/** Anywhere on the animal, or beside it: it takes it from there. */
const anywhere = (r: Stay, i: number, tool: string): Spot => r.pets.length === 1 ? { x: 58, y: 70, r: 32, tool } : { x: i ? 77 : 23, y: 70, r: 14, tool }
/** What there is to do, one after another. */
export function stagesOf(r: Stay): Job[][] {
  const n = r.pets.length, on = onFur(n), jobs: Job[] = []
  if (r.burrs.length) jobs.push({ id: 'burrs', how: 'touch', tool: 'tweezers', by: 'rub', needs: 9, reach: 2.5, spots: r.burrs.map(k => ({ ...burrAt(k), r: 5 })) })
  if (r.washes) jobs.push(
    { id: 'mud', how: 'rub', tool: 'sponge', on, shows: true, times: r.times, reach: r.reach, makes: 'foam', draw: (pen, points) => points.forEach((p, i) => { pen.fillStyle = ['#6b4423', '#7f5430', '#99683f'][i % 3]!; pen.globalAlpha = .9; pen.beginPath(); pen.arc(p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 1.600 + i * 13 % 5 * .55, 0, Math.PI * 2); pen.fill(); pen.globalAlpha = 1 }) },
    { id: 'foam', how: 'rub', tool: 'shower', on, times: 2, reach: r.reach * 1.2, draw: (pen, points) => points.forEach((p, i) => bubble(pen, p.x + i * 7 % 5 - 2, p.y + i * 11 % 5 - 2, 3 + i * 13 % 4 * .8, 'rgb(255 255 255 / .5)')) },
    { id: 'wet', how: 'rub', tool: 'towel', on, times: 2, reach: r.reach * 1.2, draw: (pen, points) => points.forEach((p, i) => { if (i % 3 === 0) drop(pen, p.x, p.y, 1.900 + i % 4 * .4) }) })
  jobs.push({ id: 'brush', how: 'touch', tool: 'brush', by: 'rub', needs: n === 1 ? 26 : 18, reach: 3, spots: r.pets.flatMap((_, i) => r.tufts.map(k => ({ ...tuftAt(n, i, k), r: n === 1 ? 6 : 4 }))) })
  if (r.sores.length) jobs.push({ id: 'sore', how: 'put', spots: r.sores.map(s => ({ ...soreAt(s.at), r: 6, tool: s.patch })) })
  if (r.meal) jobs.push({ id: 'food', how: 'put', spots: r.pets.map((p, i) => anywhere(r, i, EATS[p])) })
  if (n > 1) jobs.push({ id: 'wish0', how: 'put', spots: r.wishes.map((w, i) => anywhere(r, i, w)) }); else r.wishes.forEach((w, i) => jobs.push({ id: `wish${i}`, how: 'put', spots: [anywhere(r, 0, w)] }))
  if (r.bed) jobs.push({ id: 'bed', how: 'put', spots: [anywhere(r, 0, 'blanket')] })
  return jobs.map(j => [j])
}
export const careOf = (id: string) => id.replace(/\d+$/, '') as Care
