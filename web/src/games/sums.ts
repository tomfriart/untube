/** Adding up: so many and so many, how many is that together? First the answer is chosen, later the child writes it. */
import type { Chance } from './chance'
import type { About } from './game'
import { grid, sides, type Area, type Box, type Point } from './lay'
import type { ThingName } from './things'

/** `box`: this group is in a box with its number on it, and comes out when it is tapped; -1 without one. */
export interface Sum { parts: number[]; box: number; kind: 'friend' | ThingName; choices: number[] }
export interface Sums { sums: Sum[]; writes: boolean }
export const total = ({ parts }: Pick<Sum, 'parts'>) => parts.reduce((a, b) => a + b, 0)
/** From here on the child writes the answer, with three groups, and above ten. */
export const WRITES = 30, THREE = 41, TWENTY = 51
/** No more than this in a box, so that they have room beside it. */
const INSIDE = 5
const KINDS: Sum['kind'][] = ['friend', 'duck', 'apple', 'fish', 'car', 'friend', 'cat', 'ball', 'strawberry', 'frog', 'balloon'], between = (c: Chance, from: number, to: number) => from + c.int(to - from + 1)

/** From here to there, until the child writes them, there is a box; of a box with only one in it one learns nothing. */
const BOXES = 21, BOXED = 3
/** What there can be at most in a level, and at least. */
function range(level: number): [number, number] {
  if (level < 11) return [2, level < 4 ? 3 : level < 8 ? 4 : 5]
  if (level < 21) return [4, 5 + Math.ceil((level - 10) / 2)]
  if (level < WRITES) return [Math.min(6, level - 16), 6 + Math.ceil((level - 20) / 2.25)]
  if (level < THREE) return [3, Math.min(9, 4 + Math.ceil((level - 29) / 2))]
  if (level < TWENTY) return [4, Math.min(9, 5 + Math.ceil((level - 40) / 2.5))]
  return [10, Math.round(12 + (level - TWENTY) * 8 / 9)]
}
export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Sums {
  // As much as the child is used to, until it writes: then it begins anew with little.
  const writes = level >= WRITES, boxed = level >= BOXES && !writes || level > 55, [least, high] = range(writes ? level : Math.min(at, WRITES - 1)), low = boxed ? Math.max(BOXED, least) : least, sums: Sum[] = [], n = at < 4 ? 2 : writes || at < 11 ? 3 : 4, kinds = c.some([...new Set(KINDS)], n), most = level >= TWENTY ? 10 : 9
  for (let tries = 0; sums.length < n; tries++) {
    // Mostly in the upper half of what there can be.
    const all = between(c, Math.max(low, c.int(3) ? Math.ceil((low + high) / 2) : low), high), box = boxed && all - most <= INSIDE, parts = level >= THREE && level < TWENTY ? three(c, all) : two(c, all, box, most), before = sums.at(-1)
    if (before && tries < 40 && `${before.parts}` === `${parts}`) continue
    sums.push({ parts, box: box ? 1 : -1, kind: kinds[sums.length]!, choices: writes ? [] : choices(at, c, all) })
  }
  return { sums, writes }
}
/** The box has the smaller group: from the others one counts on. */
function two(c: Chance, all: number, boxed: boolean, most: number) { const b = between(c, Math.max(boxed ? 2 : 1, all - most), Math.min(all - 1, boxed ? Math.max(all - most, Math.min(INSIDE, Math.floor(all / 2))) : most)); return [all - b, b] }
function three(c: Chance, all: number) { const a = between(c, 1, Math.min(5, all - 2)), rest = all - a, b = between(c, Math.max(1, rest - 5), Math.min(5, rest - 1)); return [a, b, rest - b] }
/** The answer, and others that are near it. */
function choices(level: number, c: Chance, all: number) {
  const n = level < 4 ? 2 : level < 15 ? 3 : 4, near = c.mix([-3, -2, -1, 1, 2, 3].map(d => all + d).filter(x => x > 0)).sort((a, b) => Math.abs(a - all) - Math.abs(b - all) || a - b)
  return [all, ...c.mix(near.slice(0, n)).slice(0, n - 1)].sort((a, b) => a - b)
}

export interface Plate extends Area { at: (i: number) => Point }
/** The groups on their plates, the sum in digits below them, everybody together, and the cards or the slates. */
export function laySums(box: Box, { parts, choices, box: boxed }: Pick<Sum, 'parts' | 'choices' | 'box'>, writes: boolean) {
  const wide = box.w > box.h, all = total({ parts }), [a, b] = sides(box, wide ? .6 : writes ? .5 : .6), line = Math.min(120, Math.max(46, a.h * .2)), plus = Math.min(54, a.w * .07), w = (a.w - plus * (parts.length - 1)) / parts.length, h = a.h - line, edge = w < 120 ? 3 : 8
  const inner = parts.map((n, i) => { const x = a.x + i * (w + plus), top = i === boxed ? h * .42 : 0; return grid(n, { x: x + edge, y: a.y + top + edge, w: w - 2 * edge, h: h - top - 2 * edge }) }), size = Math.min(150, ...inner.map(g => g.size * .94)), joined = grid(all, { x: a.x + edge, y: a.y + edge, w: a.w - 2 * edge, h: h - 2 * edge })
  const lies = grid(Math.max(1, choices.length), b), digits = `${all}`.length, gap = 10, sw = Math.min((b.w - gap * (digits - 1)) / digits, b.h * .86, 420), sh = Math.min(b.h, sw * 1.3)
  return {
    a, line: { x: a.x, y: a.y + h, w: a.w, h: line }, plus, size, whole: { x: a.x, y: a.y, w: a.w, h }, together: joined.at, close: Math.min(size, joined.size * .94),
    plates: parts.map((_, i): Plate => ({ x: a.x + i * (w + plus), y: a.y, w, h, at: inner[i]!.at })), lid: { x: a.x + Math.max(0, boxed) * (w + plus) + w / 2, y: a.y + h * .23, size: Math.min(h * .4, w * .72, 170) },
    cards: writes ? [] : choices.map((_, i) => ({ ...lies.at(i), size: Math.min(lies.size * .88, 200) })),
    slates: writes ? Array.from({ length: digits }, (_, i): Area => ({ x: b.x + (b.w - digits * sw - (digits - 1) * gap) / 2 + i * (sw + gap), y: b.y + (b.h - sh) / 2, w: sw, h: sh })) : [],
  }
}
