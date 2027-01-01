import { count, type Chance } from './chance'
import type { About } from './game'
import { longAgo } from './lately'
import { SCENES, type SceneName } from './Living'

/** Pieces beside each other and below each other; with more of them they are too small for a finger on a phone. */
const SIZES = [[2, 2], [3, 2], [4, 2], [3, 3], [4, 3], [5, 3], [4, 4], [6, 3], [5, 4], [7, 3], [6, 4], [5, 5], [7, 4], [6, 5], [8, 4], [7, 5], [6, 6], [8, 5], [7, 6], [8, 6]] as const
/** How well the picture can be seen where it has to come: less and less while the pieces stay as many. */
const FAINT = [.42, .2, 0]
export const WIDE = 4 / 3

/** `picture`: of a video; '' is the drawing, which is also there for a picture that does not come. */
export interface Choice { picture: string; scene: SceneName }
/** So many pictures a child chooses from. */
const FOUR = 4
export interface Puzzle { cols: number; rows: number; faint: number; /** One of these it will be; a single one is not a choice. */ choices: Choice[]; /** In which order they lie there. */ order: number[]; /** Which of them lie upside down. */ turned: number[] }
/** From here on some do. */
const TURNED = 41
/** What was not on offer for the longest time; what a grown-up chose goes before all else. */
function choose(c: Chance, { pictures, chosen = [], lately = [] }: About): Choice[] {
  const drawn = longAgo(c.mix(SCENES), lately, FOUR), some = (from: readonly string[], n: number) => longAgo(c.mix([...new Set(from)]), lately, n)
  if (chosen.length) return some(chosen, FOUR).map((picture, i) => ({ picture, scene: drawn[i]! }))
  const films = some(pictures, FOUR / 2); return c.mix(drawn.map((scene, i) => ({ picture: films[FOUR - 1 - i] ?? '', scene })))
}
/** What was on offer, for `lately`. */
export const shows = (r: Puzzle) => r.choices.map(c => c.picture || c.scene)
export function make(level: number, c: Chance, about: About): Puzzle {
  const [cols, rows] = SIZES[Math.floor((level - 1) / FAINT.length)]!, all = Array.from({ length: cols * rows }, (_, i) => i)
  return { cols, rows, faint: FAINT[(level - 1) % FAINT.length]!, choices: choose(c, about), order: c.mix(all), turned: level < TURNED ? [] : c.some(all, count(level - TURNED + 1, 3, 30)) }
}

type At = readonly [number, number]
/** One side of a piece: straight, or with a knob to the left of the way (1) or to the right (-1). */
function side([ax, ay]: At, [bx, by]: At, knob: number, size: number) {
  const dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy), ux = dx / long, uy = dy / long
  const p = (along: number, out: number) => `${(ax + ux * (long / 2 + along * size) + uy * out * size * knob).toFixed(1)} ${(ay + uy * (long / 2 + along * size) - ux * out * size * knob).toFixed(1)}`
  return `${knob ? `L${p(-.16, 0)}C${p(-.06, .02)} ${p(-.2, .09)} ${p(-.17, .16)}C${p(-.13, .29)} ${p(.13, .29)} ${p(.17, .16)}C${p(.2, .09)} ${p(.06, .02)} ${p(.16, 0)}` : ''}L${bx.toFixed(1)} ${by.toFixed(1)}`
}
/** The outline of a piece that is `w` by `h`, from its own corner; what sticks out goes beyond it. Two neighbours fit. */
export function outline(i: number, { cols, rows }: Pick<Puzzle, 'cols' | 'rows'>, w: number, h: number, x = 0, y = 0) {
  const c = i % cols, r = Math.floor(i / cols), size = Math.min(w, h) * .92, upright = (a: number, b: number) => (a * 3 + b * 5) % 2 ? 1 : -1, flat = (a: number, b: number) => (a + b * 3) % 2 ? 1 : -1
  const [a, b, d, e]: At[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const
  return `M${a!.map(n => n.toFixed(1)).join(' ')}${side(a!, b!, r ? -flat(c, r) : 0, size)}${side(b!, d!, c < cols - 1 ? upright(c + 1, r) : 0, size)}${side(d!, e!, r < rows - 1 ? flat(c, r + 1) : 0, size)}${side(e!, a!, c ? -upright(c, r) : 0, size)}Z`
}
/** So far a knob sticks out, in parts of the smaller side. */
export const KNOB = .28
