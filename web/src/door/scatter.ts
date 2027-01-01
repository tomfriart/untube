/** Where the things in the background of the sign-in page lie: at random, but never on what one reads or taps. */
import type { ShapeName } from '../lib/shapes'

export interface Box { x: number; y: number; w: number; h: number }
export type Kind = ShapeName | 'play' | 'wave' | 'pill' | 'dots' | 'half' | 'ring'
/** x and y are its middle; whatever it is, it stays within a circle of its size. */
export interface Thing { id: number; kind: Kind; colour: number; /** 0 when there is no place for it now. */ size: number; /** As large as it came. */ full?: number; x: number; y: number; turn: number }

/** So many colours are there for them. */
export const COLOURS = 7
const KINDS: Kind[] = ['c9', 'play', 'sun', 'pill', 'c4', 'wave', 'clover', 'ring', 'c6', 'dots', 'c12', 'half', 'circle', 'play', 'sq', 'wave']
/** Free space around everything; and what is smaller than this is not worth drawing. */
const GAP = 12, LEAST = 16, TRIES = 60

/** From the middle of a thing to the nearest point of a box. */
export const far = ({ x, y }: { x: number; y: number }, b: Box) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h))

function shuffled<T>(all: readonly T[], random: () => number): T[] {
  const out = [...all]
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!] }
  return out
}

/** `before`: how they lay until now. What is not in the way stays; the others go to a free place nearby, as large as they came when there is room for that. `top`: nothing comes higher. */
export function scatter(w: number, h: number, keep: readonly Box[], random: () => number, before: readonly Thing[] = [], top = -Infinity): Thing[] {
  const n = Math.round(Math.min(15, Math.max(9, w * h / 110_000))), large = Math.min(w, h, 700), kinds = shuffled(KINDS, random), first = Math.floor(random() * COLOURS)
  // The largest first, as they are the hardest to place. Each next one has another colour.
  const wanted: Thing[] = before.length ? [...before] : Array.from({ length: n }, (_, id) => ({ id, kind: kinds[id % kinds.length]!, colour: (first + id * 3) % COLOURS, size: large * (.32 * (1 - id / n) ** 1.7 + .045) * (.85 + random() * .3), x: NaN, y: NaN, turn: Math.round(random() * 360) }))
  const placed: Thing[] = []
  const fits = (t: Thing) => t.x >= 0 && t.x <= w && t.y >= 0 && t.y <= h && t.y - t.size / 2 >= top && keep.every(b => far(t, b) >= t.size / 2 + GAP) && placed.every(o => Math.hypot(o.x - t.x, o.y - t.y) >= (o.size + t.size) / 2 + GAP)
  // Whoever moves may not take the place of who can stay.
  for (const t of wanted) if (t.size && fits(t)) placed.push(t)
  for (const t of wanted) {
    if (placed.includes(t)) continue
    for (let size = t.full ?? t.size; size >= LEAST; size *= .8) {
      let best: Thing | undefined
      for (let i = 0; i < TRIES; i++) {
        const at = { ...t, size, x: random() * w, y: random() * h }
        if (!fits(at)) continue
        if (Number.isNaN(t.x)) { best = at; break }
        if (!best || Math.hypot(at.x - t.x, at.y - t.y) < Math.hypot(best.x - t.x, best.y - t.y)) best = at
      }
      if (best) { placed.push(best); break }
    }
    if (before.length && !placed.some(o => o.id === t.id)) placed.push({ ...t, size: 0 })
  }
  return placed.sort((a, b) => a.id - b.id).map(t => ({ ...t, full: t.full ?? t.size }))
}

/** Three large ones that may lie behind the words: one above, one below, one in between. */
export function soft(w: number, h: number, random: () => number, top = -Infinity): Thing[] {
  const kinds = shuffled<Kind>(['c9', 'sun', 'clover', 'c4', 'c6', 'c12'], random), side = random() < .5 ? 0 : 1
  return [0, 1, 2].map(id => {
    const size = Math.min(w, h) * (.75 + random() * .45), left = (id + side) % 2 === 0
    return { id, kind: kinds[id]!, colour: id, size, x: w * (left ? .02 + random() * .22 : .76 + random() * .22), y: Math.max(h * (.12 + id * .38 + random() * .1), top + size / 2), turn: Math.round(random() * 360) }
  })
}
