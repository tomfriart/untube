/** The dentist: what is wrong in a mouth, and what is done about it. All places are in the box of 100 of the head. */
import type { Job } from './bench'
import { rise, type Chance } from './chance'
import { bubble } from './dirt'
import type { About } from './game'
import type { Point } from './lay'

export const PATIENTS = ['hippo', 'croc', 'lion', 'bear'] as const
export type Patient = typeof PATIENTS[number]
export const FORMS = ['flat', 'sharp', 'twin', 'round'] as const
export type Form = typeof FORMS[number]
export type Problem = 'bits' | 'drill' | 'fill' | 'gap' | 'stain' | 'rinse' | 'brace'
export interface Mouth {
  who: Patient; /** Teeth that are dirty, that have a hole, and that are gone. 0 to 5 are above, 6 to 11 below. */ stains: number[]; holes: number[]; gaps: { tooth: number; form: Form }[]; /** Which teeth one can choose from. */ tray: Form[]
  /** Between which teeth something is stuck, and what. */ bits: { after: number; what: number }[]; /** The colours on the upper teeth; from this one on they still have to come. */ brace: { colours: number[]; from: number; unit: number } | null
  rinses: boolean; times: number; reach: number; helps: boolean
}
const ROW = 6
export const TEETH = 2 * ROW, WIDE = 11, HIGH = 17
export const toothAt = (i: number): Point => ({ x: 20 + i % ROW * 12, y: i < ROW ? 42 : 85 })
export const onTeeth = (teeth: readonly number[]) => (x: number, y: number) => teeth.some(i => { const p = toothAt(i); return Math.abs(x - p.x) <= WIDE / 2 + .3 && Math.abs(y - p.y) <= HIGH / 2 })
/** Where something sticks: between this tooth and the next. */
export const bitAt = (after: number): Point => { const p = toothAt(after); return { x: p.x + 6, y: p.y + (after < ROW ? 4 : -4) } }
/** Of the eight colours those that nobody takes for each other. */
const CLEAR = [0, 1, 2, 5, 7, 6]

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Mouth {
  const band = Math.ceil(level / 10), on = (level - 1) % 10, all = Array.from({ length: TEETH }, (_, i) => i)
  const has = band === 2 ? ['bits'] : band === 3 ? ['holes'] : band === 4 ? ['gaps'] : band === 5 ? ['brace'] : band === 6 ? c.some(['bits', 'holes', 'gaps', 'brace'], on < 5 ? 2 : 3) : [], mixed = c.mix(all)
  const holes = has.includes('holes') ? mixed.splice(0, band === 6 ? 2 : 1 + Math.floor(on / 4)) : [], forms = c.mix(FORMS), gaps = has.includes('gaps') ? mixed.splice(0, on < 5 ? 1 : 2).map((tooth, i) => ({ tooth, form: forms[i]! })) : []
  const unit = band === 5 && on < 5 ? 2 : 3, colours = c.some(CLEAR, unit), spaces = all.filter(i => i % ROW < ROW - 1 && !gaps.some(g => g.tooth === i || g.tooth === i + 1))
  return {
    who: c.pick(PATIENTS), holes, gaps, tray: gaps.length ? c.mix(forms.slice(0, gaps.length + 2)) : [], stains: c.some(all.filter(i => !gaps.some(g => g.tooth === i)), band === 1 ? 3 + Math.floor(on / 2) : Math.min(5 + band, 10)).sort((a, b) => a - b),
    bits: has.includes('bits') ? c.some(spaces, band === 2 ? 2 + Math.floor(on / 3) : 3).map((after, i) => ({ after, what: i % 3 })) : [], brace: has.includes('brace') ? { colours: Array.from({ length: ROW }, (_, i) => colours[i % unit]!), from: unit + 1, unit } : null,
    rinses: at > 3, times: band === 1 ? on < 5 ? 3 : 4 : band === 6 ? 3 : 4, reach: rise(at, 10, 7), helps: at < 31,
  }
}
export const trayOf = (r: Mouth) => r.tray
/** White foam does not show on white teeth. */
const FOAM = 'rgb(120 195 255 / .5)'
const STAIN = ['#8f9e3c', '#a8743a', '#7d6a2a']
function dirt(pen: CanvasRenderingContext2D, teeth: readonly number[]) {
  for (const i of teeth) {
    const { x, y } = toothAt(i); pen.fillStyle = '#e3c552'; pen.beginPath(); pen.roundRect(x - WIDE / 2 + .3, y - HIGH / 2 + .3, WIDE - .6, HIGH - .6, 4); pen.fill()
    for (let k = 0; k < 5; k++) { pen.fillStyle = STAIN[(i + k) % 3]!; pen.beginPath(); pen.arc(x - 3.4 + (i * 5 + k * 7) % 7, y - 6 + k * 3, 1 + (i + k) % 3 * .45, 0, Math.PI * 2); pen.fill() }
  }
}
/** What there is to do, one after another. */
export function stagesOf(r: Mouth): Job[][] {
  const on = onTeeth(r.stains), all: Job[] = []
  if (r.bits.length) all.push({ id: 'bits', how: 'touch', tool: 'tweezers', by: 'rub', needs: 9, reach: 2, spots: r.bits.map(b => ({ ...bitAt(b.after), r: 5 })) })
  if (r.holes.length) { const spots = r.holes.map(i => ({ ...toothAt(i), r: 5 })); all.push({ id: 'drill', how: 'touch', tool: 'drill', by: 'hold', needs: 1400, reach: 2.5, spots }, { id: 'fill', how: 'touch', tool: 'fill', by: 'hold', needs: 1100, reach: 2.5, spots }) }
  if (r.gaps.length) all.push({ id: 'gap', how: 'put', spots: r.gaps.map(g => ({ ...toothAt(g.tooth), r: 7, tool: g.form })) })
  all.push({ id: 'stain', how: 'rub', tool: 'brush', on, draw: pen => dirt(pen, r.stains), shows: true, times: r.times, reach: r.reach, ...(r.rinses && { makes: 'rinse', tint: FOAM }) })
  if (r.rinses) all.push({ id: 'rinse', how: 'rub', tool: 'water', on, draw: (pen, points) => points.forEach((p, i) => bubble(pen, p.x + i * 7 % 3 - 1, p.y + i * 11 % 3 - 1, 2.4 + i * 13 % 3 * .7, FOAM)), times: 2, reach: r.reach * 1.3 })
  const { brace } = r; if (brace) all.push({ id: 'brace', how: 'put', spots: brace.colours.map((c, i) => ({ ...toothAt(i), r: 5, tool: `c${c}` })).slice(brace.from) })
  return all.map(j => [j])
}
