/** Outlines with the same number of points, so CSS can morph one into another. */
export type ShapeName = 'circle' | 'c4' | 'c6' | 'c9' | 'c12' | 'sun' | 'clover' | 'sq'

const POINTS = 96
type Radius = (angle: number) => number

function polygon(radius: Radius): string {
  const points = Array.from({ length: POINTS }, (_, i) => {
    const a = i / POINTS * 2 * Math.PI, r = radius(a) * 50
    const at = (n: number) => `${Math.min(100, Math.max(0, 50 + n)).toFixed(1)}%`
    return `${at(r * Math.sin(a))} ${at(-r * Math.cos(a))}`
  })
  return `polygon(${points.join(',')})`
}
const lobes = (n: number, depth: number): Radius => a => 1 - depth * (1 - Math.cos(n * a)) / 2
const squircle: Radius = a => 1 / (Math.abs(Math.cos(a)) ** 4.5 + Math.abs(Math.sin(a)) ** 4.5) ** (1 / 4.5)

export const SHAPES: Record<ShapeName, string> = {
  circle: polygon(() => 1), c4: polygon(lobes(4, 0.2)), c6: polygon(lobes(6, 0.14)), c9: polygon(lobes(9, 0.12)),
  c12: polygon(lobes(12, 0.12)), sun: polygon(lobes(8, 0.22)), clover: polygon(lobes(4, 0.36)), sq: polygon(squircle),
}
const NAMES = Object.keys(SHAPES) as ShapeName[]

function hash(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  // Stir well: ids often differ in one character only.
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b)
  h = Math.imul(h ^ h >>> 13, 0xc2b2ae35)
  return (h ^ h >>> 16) >>> 0
}
/** The same id always gives the same shape and the same tint (0 to 7). */
export const shapeFor = (id: string): ShapeName => NAMES[hash(id) % NAMES.length]!
export const tintFor = (id: string): number => (hash(id) >>> 8) % 8

/** The shape somebody chose, or one by number. */
export const shapeOf = (name: string, n: number): ShapeName => NAMES.find(s => s === name) ?? NAMES[n % NAMES.length]!

/** Puts the outlines in one place; elements refer to them as var(--x-c9). */
export function installShapes() {
  const style = document.createElement('style')
  style.textContent = `:root{${NAMES.map(n => `--x-${n}:${SHAPES[n]}`).join(';')}}`
  document.head.append(style)
}
