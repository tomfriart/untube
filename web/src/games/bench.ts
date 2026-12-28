/** A workbench: somebody on it, tools beside it that stay in the hand, and jobs. The dentist, the hairdresser and the animals all work like this. All places are in a box of 100 of who one works on. */
import { EDGE } from './dirt'
import { grid, type Area, type Box, type Point } from './lay'
import type { Points } from './washing'

export interface Spot extends Point { r: number; /** Another one than that of the job. */ tool?: string; /** And how much it needs. */ needs?: number }
/** Something lies on it and is rubbed off. */
export interface Rub { id: string; how: 'rub'; tool: string; on: (x: number, y: number) => boolean; draw: (pen: CanvasRenderingContext2D, all: Points) => void; /** One sees it from the beginning, not only when it is its turn. */ shows?: boolean; times: number; reach: number; /** Bubbles for that job come where this one was done. */ makes?: string; /** Of those bubbles. */ tint?: string }
/** Places that each need something: so far to be rubbed over, so many milliseconds to be held on, so often to be gone into, or so far to be pulled down. */
export interface Touch { id: string; how: 'touch'; tool: string; spots: Spot[]; by: 'rub' | 'hold' | 'enter' | 'down'; needs: number; reach: number }
/** Places where something is put down. */
export interface Put { id: string; how: 'put'; tool?: string; spots: Spot[] }
export type Job = Rub | Touch | Put
export const toolFor = (j: Job, i = 0) => j.how === 'rub' ? j.tool : j.spots[i]?.tool ?? j.tool ?? ''

/** How far a point lies from the way between two others. */
export function away(p: Point, from: Point, to: Point) {
  const dx = to.x - from.x, dy = to.y - from.y, long = dx * dx + dy * dy, t = long ? Math.max(0, Math.min(1, ((p.x - from.x) * dx + (p.y - from.y) * dy) / long)) : 0
  return Math.hypot(p.x - from.x - t * dx, p.y - from.y - t * dy)
}

const G = 10
/** The tools beside it, or below on a high screen; and a place for a picture on the other side, or above. */
export function layBench({ w, h }: Box, tools: number, aside: boolean) {
  const wide = w > h, room = 1 + 2 * EDGE / 100
  let tray: Area, stage: Area, side: Area
  if (wide) { const a = Math.max(w * .2, 128); tray = { x: G, y: G, w: a, h: h - 2 * G }; side = { x: w - a - G, y: G, w: a, h: h - 2 * G }; stage = { x: a + 2 * G, y: 0, w: w - a - 2 * G - (aside ? a + 2 * G : 0), h } }
  else { const low = Math.max(h * .2, 108), top = aside ? h * .17 : 0; tray = { x: G, y: h - low - G, w: w - 2 * G, h: low }; side = { x: G, y: G, w: w - 2 * G, h: top }; stage = { x: 0, y: top + (aside ? G : 0), w, h: h - low - top - G - (aside ? G : 0) } }
  const size = Math.min(stage.w, stage.h) / room, lies = grid(tools, tray)
  return { wide, tray, aside: side, size, x: stage.x + (stage.w - size) / 2, y: stage.y + (stage.h - size) / 2, big: Math.min(lies.size * .88, 132), at: (i: number): Point => lies.at(i) }
}
