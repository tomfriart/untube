import { count, rise, type Chance } from './chance'
import { ALIKE, FORMS, type Form } from './forms'
import type { About } from './game'
import type { Box } from './lay'

/** What is on a gate: one of the eight colours, a number, or a shape. */
export type Sign = number | Form
export type Asks = 'colour' | 'shape' | 'number' | 'sum'
/** What comes at once: a star in one lane with puddles in others, or a gate in each lane, of which one opens. */
export interface Row { star: number | null; puddles: number[]; gates: Sign[] | null; asks: Sign | null; /** A sum, as it is written. */ says: string | null; right: number | null; /** Ducks that walk over the road, in every lane. */ ducks: boolean; /** Here the car jumps. */ bump: number | null }
/** Where it goes through: somewhere else at every level. */
export const LANDS = ['meadow', 'desert', 'snow', 'evening'] as const
export type Land = typeof LANDS[number]
export interface Racing { land: Land; asks: Asks | null; /** After so many stars the finish comes. */ need: number; /** Seconds from one row to the next. */ gap: number; /** So many seconds one sees something coming. */ ahead: number; /** They begin anew at the end. */ rows: Row[] }

const ROWS = 48, GATE = 4, DUCKS = 12, FIRST = 5, BUMPS = 4
const EMPTY: Row = { star: null, puddles: [], gates: null, asks: null, says: null, right: null, ducks: false, bump: null }
/** Those that look too much like each other for a gate that comes nearer. */
const NEAR = [[1, 4], [3, 7], [4, 6]]
const three = (c: Chance, level: number, asks: Asks): { gates: Sign[]; says: string | null } => {
  if (asks === 'colour') for (;;) { const all = c.some(level < 21 ? [0, 4, 5, 7] : [0, 1, 2, 3, 4, 5, 6, 7], 3); if (!NEAR.some(two => two.every(n => all.includes(n)))) return { gates: all, says: null } }
  if (asks === 'shape') { if (level < 33) return { gates: c.some(FORMS.slice(0, 6), 3), says: null }; const i = c.int(ALIKE.length - 2); return { gates: c.mix(ALIKE.slice(i, i + 3)), says: null } }
  if (asks === 'number') { const least = level < 45 ? 1 : 4, first = least + c.int(3); return { gates: c.mix([first, first + 1, first + 2 + c.int(2)]), says: null } }
  const sum = 2 + c.int(level < 56 ? 5 : 9), a = 1 + c.int(sum - 1), others = c.some([-2, -1, 1, 2].map(d => sum + d).filter(n => n > 0 && n < 12), 2)
  return { gates: [sum, ...others], says: `${a} + ${sum - a}` }
}
/** Each lane as often as the others. */
const lanes = (c: Chance) => { let bag: number[] = []; return () => { if (!bag.length) bag = c.mix([0, 1, 2]); return bag.pop()! } }

export function make(level: number, c: Chance, { at = level }: Partial<About> = {}): Racing {
  const asks: Asks | null = level < 15 ? null : level < 27 ? 'colour' : level < 39 ? 'shape' : level < 51 ? 'number' : 'sum', star = lanes(c), gate = lanes(c)
  const rows = Array.from({ length: ROWS }, (_, i): Row => {
    if (asks && i % GATE === GATE - 1) { const right = gate(), { gates: [good, ...others], says } = three(c, level, asks), gates = [...others]; gates.splice(right, 0, good!); return { ...EMPTY, gates, asks: good!, says, right } }
    if (i % DUCKS === FIRST) return { ...EMPTY, ducks: true }
    const lane = star(), wet = at < 7 ? 0 : at < 20 ? c.int(2) : 1 + (c() < rise(at, 0, .5) ? 1 : 0)
    const puddles = c.some([0, 1, 2].filter(l => l !== lane), wet), dry = [0, 1, 2].filter(l => l !== lane && !puddles.includes(l))
    return { ...EMPTY, star: lane, puddles, bump: at >= BUMPS && dry.length && c() < .6 ? dry[c.int(dry.length - 1)]! : null }
  })
  return { land: LANDS[(at - 1) % LANDS.length]!, asks, need: count(at, 12, 40), gap: rise(at, 1.5, 1), ahead: rise(at, 3, 1.7), rows }
}

// ── On the way ──
/** The first row lies so many rows ahead. */
export const LEAD = 1.7
/** So long the wheels are wet, and so far from a gate that is shut the car waits. */
const WET = .9, WAITS = .2, SLOW = .4, GATE_STARS = 3
/** So long the ducks take when nobody asks them to go. */
const PATIENT = 7
/** `p`: how far, in rows. `next`: the row that comes. */
export interface Trip { p: number; next: number; stars: number; slow: number; shut: boolean; /** The row whose ducks went aside, and so long one waits for them already. */ away: number; waits: number; /** Where the finish lies, once there are enough stars. */ end: number | null }
export type Happens = 'star' | 'puddle' | 'ducks' | 'bump' | 'gate' | 'shut' | 'finish'
export const begin = (): Trip => ({ p: 0, next: 0, stars: 0, slow: 0, shut: false, away: -1, waits: 0, end: null })
/** The horn: the ducks that one sees go aside. */
export const honk = (t: Trip, r: Racing): Trip => r.rows[t.next % r.rows.length]!.ducks && (t.next + LEAD - t.p) * r.gap < r.ahead ? { ...t, away: t.next } : t
/** One small step in time. A page that was away does not jump. */
export function go(t: Trip, seconds: number, lane: number, r: Racing): [Trip, Happens | null] {
  const dt = Math.min(seconds, .1), at = t.next + LEAD, row = r.rows[t.next % r.rows.length]!, now = { ...t, p: t.p + dt / r.gap * (t.slow > 0 ? SLOW : 1), slow: Math.max(0, t.slow - dt) }
  if (t.end !== null && at > t.end) return now.p >= t.end ? [{ ...now, p: t.end }, 'finish'] : [now, null]
  if (row.gates && lane !== row.right && now.p >= at - WAITS) return [{ ...now, p: Math.max(t.p, at - WAITS), shut: true }, t.shut ? null : 'shut']
  if (row.ducks && t.away !== t.next && now.p >= at - WAITS) { const waits = t.waits + dt; return waits < PATIENT ? [{ ...now, p: Math.max(t.p, at - WAITS), waits }, t.waits ? null : 'ducks'] : [{ ...now, p: Math.max(t.p, at - WAITS), waits, away: t.next }, null] }
  if (now.p < at) return [now, null]
  const got = row.gates ? GATE_STARS : lane === row.star ? 1 : 0, wet = row.puddles.includes(lane), stars = t.stars + got
  return [{ ...now, next: t.next + 1, shut: false, waits: 0, stars, slow: wet ? WET : now.slow, end: t.end ?? (stars >= r.need ? Math.ceil(now.p + r.ahead / r.gap - LEAD) + LEAD + .5 : null) }, row.gates ? 'gate' : got ? 'star' : wet ? 'puddle' : lane === row.bump ? 'bump' : null]
}

// ── On the screen ──
/** The road goes up on a high screen and to the right on a wide one. `side`: where its first lane begins; `car`: how long the car is, `from`: its middle, from the edge it comes from; `far`: from its nose to the other edge. */
export interface Road { up: boolean; lane: number; side: number; car: number; from: number; far: number; thing: number; /** Above it: the stars, how far one is, and what is asked. */ top: number }
export function road({ w, h }: Box): Road {
  if (h > w) { const lane = Math.min(Math.floor((w - 48) / 3), 168), car = lane * 1.12, from = car / 2 + Math.max(16, h * .05); return { up: true, lane, side: (w - 3 * lane) / 2, car, from, far: h - from - car / 2, thing: lane * .7, top: 60 } }
  const top = h < 480 ? 56 : 72, lane = Math.min(Math.floor((h - top - (h < 480 ? 10 : 90)) / 3), 140), car = Math.min(lane * 1.5, w * .19), from = car / 2 + Math.max(14, w * .04)
  return { up: false, lane, side: top + (h - top - 3 * lane) * (h < 480 ? .4 : .55), car, from, far: w - from - car / 2, thing: lane * .7, top }
}
/** So far from one row to the next, in pixels. */
export const lies = (r: Racing, o: Road) => o.far * r.gap / r.ahead
