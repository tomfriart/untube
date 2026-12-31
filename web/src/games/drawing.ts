import { LEVELS, type Chance } from './chance'
import { PICTURES, SHEET, type Picture } from './pictures'

/** All colours there are to paint with; the last two are only for a sheet of one's own. */
export const PAINT = ['#f2543d', '#ffcb2e', '#5b9dff', '#33bd74', '#ff9d42', '#8a5cf6', '#ff8ccb', '#8a5a34', '#a9e2ff', '#9aa3b5', '#1b2236', '#ffffff'] as const
/** For the first levels, and an empty sheet. */
export const FREE = [0, 4, 1, 3, 2, 5, 6, 7, 10, 11]

export interface Place { id: string; path: string; /** The one it should get. */ colour?: number; /** Part of the picture, not of what lies behind it. */ of: boolean }
export interface Drawing { picture: Picture; /** The picture is smaller, inside a frame. */ framed: boolean; areas: Place[]; how: 'free' | 'dots' | 'like'; colours: number[] }

const { w: W, h: H } = SHEET
const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}H${x}z`
/** Behind the picture: one area, bands, or rays; each of them can be seen at the edge. */
const bands = (n: number) => Array.from({ length: n }, (_, i) => i ? `M0 ${i * H / n}Q${W / 4} ${i * H / n - 34} ${W / 2} ${i * H / n}T${W} ${i * H / n}V${H}H0z` : box(0, 0, W, H))
const rays = (n: number) => Array.from({ length: n }, (_, i) => { const at = (k: number) => { const a = (k * 360 / n) * Math.PI / 180; return `${(W / 2 + 480 * Math.sin(a)).toFixed(0)} ${(H / 2 - 480 * Math.cos(a)).toFixed(0)}` }; return `M${W / 2} ${H / 2}L${at(i)}L${at(i + .5)}L${at(i + 1)}z` })
const COLS = 8, ROWS = 5, TILE = [W / COLS, H / ROWS] as const
/** The tiles of the frame, one after another around. */
const frame = () => [...Array.from({ length: COLS }, (_, x) => [x, 0]), ...Array.from({ length: ROWS - 2 }, (_, y) => [COLS - 1, y + 1]), ...Array.from({ length: COLS }, (_, x) => [COLS - 1 - x, ROWS - 1]), ...Array.from({ length: ROWS - 2 }, (_, y) => [0, ROWS - 2 - y])].map(([x, y]) => box(x! * TILE[0], y! * TILE[1], TILE[0], TILE[1]))

/** From here on the dots say which colour. */
const DOTS = 8
export function make(level: number, c: Chance): Drawing {
  const n = PICTURES.length, part = Math.floor((level - 1) / n), k = (level - 1) % n, picture = PICTURES[k]!, free = level < DOTS && level % 3 > 0, how = free ? 'free' : part < 2 ? 'dots' : 'like', framed = part === 3
  const behind = free ? [box(0, 0, W, H)] : part < 2 ? bands(part ? 3 + Math.floor(k / 4) : 2) : part === 2 ? rays(9 + Math.floor(k / 3)) : [...rays(4), ...frame()]
  const colours = how === 'free' ? FREE : Array.from({ length: 3 + Math.floor(Math.max(0, level - DOTS) * 7 / (LEVELS - DOTS)) }, (_, i) => i), areas: Place[] = [...behind.map((path, i) => ({ id: `back${i}`, path, of: false })), ...picture.areas.map(([id, path]) => ({ id, path, of: true }))]
  if (how !== 'free') {
    // Each colour as often as the others, and none beside itself.
    let bag: number[] = []
    areas.forEach((a, i) => { if (!bag.length || bag.every(x => x === areas[i - 1]?.colour)) bag = [...bag, ...c.mix(colours)]; const at = bag.findIndex(x => x !== areas[i - 1]?.colour); a.colour = bag.splice(at, 1)[0]! })
  }
  return { picture, framed, areas, how, colours }
}
