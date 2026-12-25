/** Building whatever one likes: blocks fall until they stand on something. */
import type { Kind } from './building'
import { grid, type Area, type Box, type Point } from './lay'

export const KINDS: readonly (readonly [Kind, number, number])[] = [['block', 1, 1], ['block', 2, 1], ['block', 3, 1], ['window', 1, 1], ['door', 1, 2], ['arch', 3, 2], ['roof', 2, 1], ['dome', 2, 1], ['flag', 1, 1]]
/** `kind`: which of those. `hue`: one of six. `row`: from the ground. */
export interface Loose { id: number; kind: number; hue: number; col: number; row: number }
const over = (a: Loose, b: Loose) => a.col < b.col + KINDS[b.kind]![1] && b.col < a.col + KINDS[a.kind]![1]

/** All of them where they come to rest, from low to high. What would lie beside the screen is moved onto it. */
export function settle(all: readonly Loose[], cols: number): Loose[] {
  const done: Loose[] = []
  for (const b of [...all].sort((a, b) => a.row - b.row)) { const at = { ...b, col: Math.max(0, Math.min(cols - KINDS[b.kind]![1], b.col)) }; at.row = Math.max(0, ...done.filter(o => over(o, at)).map(o => o.row + KINDS[o.kind]![2])); done.push(at) }
  return done
}
/** Where a new one comes to lie lowest, and then nearest to the middle. */
export function drops(all: readonly Loose[], kind: number, cols: number) {
  const w = KINDS[kind]![1], at = Array.from({ length: cols - w + 1 }, (_, col) => ({ col, row: settle([...all, { id: -1, kind, hue: 0, col, row: Infinity }], cols).find(b => b.id === -1)!.row })), far = (col: number) => Math.abs(col + w / 2 - cols / 2)
  return at.reduce((a, b) => b.row < a.row || (b.row === a.row && far(b.col) < far(a.col)) ? b : a).col
}
export const height = (all: readonly Loose[]) => Math.max(0, ...all.map(b => b.row + KINDS[b.kind]![2]))
/** What was kept on the device, as far as it is right. */
export const known = (v: unknown): v is Loose[] => Array.isArray(v) && v.length < 400 && v.every(b => typeof b === 'object' && b !== null && ['id', 'kind', 'hue', 'col', 'row'].every(k => Number.isInteger((b as Record<string, unknown>)[k]) && (b as Record<string, number>)[k]! >= 0) && (b as Loose).kind < KINDS.length && (b as Loose).hue < 6)

const GAP = 12
export interface Room { /** The six colours. */ hues: ReturnType<typeof grid>; /** What throws it over. */ knock: Point & { size: number }; tray: Area; lies: ReturnType<typeof grid>; unit: number; cols: number; rows: number; /** Where the first column begins, and where the ground is. */ left: number; ground: number }
export function room({ w, h }: Box): Room {
  if (h > w) {
    const t = Math.round(h * .22), c = Math.min((w - 2 * GAP) / 7, 88), row = grid(7, { x: GAP, y: h - t - c - 2 * GAP, w: w - 2 * GAP, h: c }, 1, 1), ground = h - t - c - 3 * GAP, target = w < 500 ? 41 : 62, cols = Math.floor((w - 2 * GAP) / target), unit = (w - 2 * GAP) / cols, tray = { x: GAP, y: h - t - GAP, w: w - 2 * GAP, h: t }
    return { hues: row, knock: { ...row.at(6), size: row.size }, tray, lies: grid(KINDS.length, tray), unit, cols, rows: Math.floor((ground - GAP) / unit), left: GAP, ground }
  }
  const t = Math.max(52, Math.round(h * .17)), ground = h - t - 3 * GAP, c = Math.min(ground / 4.2, 84), side = 2 * c + GAP, unit = Math.min(64, (ground - GAP) / 5), cols = Math.floor((w - side - 3 * GAP) / unit), tray = { x: GAP, y: h - t - GAP, w: w - 2 * GAP, h: t }, area = { x: GAP, y: GAP, w: side, h: 3 * c }, hues = grid(6, area, 1, 3)
  return { hues, knock: { x: GAP + side / 2, y: GAP + 3 * c + (ground - GAP - 3 * c) / 2, size: Math.min(ground - GAP - 3 * c, c * 1.15) }, tray, lies: grid(KINDS.length, tray), unit, cols, rows: Math.floor((ground - GAP) / unit), left: side + 2 * GAP + (w - side - 3 * GAP - cols * unit) / 2, ground }
}
