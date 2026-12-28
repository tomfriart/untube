/** Whether what was written looks like the letter. Everything is measured in the height of a capital. */
import type { Road } from './roads'

type At = readonly [number, number]
const STEP = .04
/** So far beside it is still on it, for a letter as high as a capital, and so much of every stroke has to be there. Of what was written this much has to belong to it. */
const REACH = .13, THERE = .8, BELONGS = .82
/** So much of the distance to what was asked is left when it is another sign. */
const CLEARLY = .7
/** Shorter is a dot, which is one of its own and not a piece of another stroke. */
const DOT = .15

const far = (a: At, b: At) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const long = (way: Road) => way.reduce((n, p, i) => i ? n + far(p, way[i - 1]!) : 0, 0)
/** Points that lie as far from each other as they can be compared, also where a finger was fast or trembled. */
function steps(way: Road): Road {
  const found: Road = [way[0]!]
  for (const p of way) { const a = found.at(-1)!, d = far(a, p), n = Math.floor(d / STEP); for (let i = 1; i <= n; i++) found.push([a[0] + (p[0] - a[0]) * i * STEP / d, a[1] + (p[1] - a[1]) * i * STEP / d]) }
  return found
}
const middle = (way: Road): At => [way.reduce((n, p) => n + p[0], 0) / way.length, way.reduce((n, p) => n + p[1], 0) / way.length]
const share = (all: Road, on: Road, reach: number) => all.filter(p => on.some(q => far(p, q) < reach)).length / all.length
const size = (ways: Road[]) => { const all = ways.flat(), of = (j: 0 | 1) => { const n = all.map(p => p[j]), low = Math.min(...n); return [low, Math.max(...n) - low] as const }; return [of(0), of(1)] as const }

/** Whether this stroke of a letter is in what was written. */
const there = (ink: Road[], w: Road, reach: number) => long(w) < DOT ? ink.some(l => long(l) < DOT * 3 && far(middle(l), middle(w)) < DOT * 1.7) : share(steps(w), ink.flat(), reach) >= THERE
export const has = (ink: Road[], stroke: Road) => ink.length > 0 && there(ink.map(steps), stroke, REACH)
function covers(ink: Road[], want: Road[]) {
  const [[, w], [, h]] = size(want), reach = REACH * Math.min(1, Math.max(.74, w, h))
  return want.every(w => there(ink, w, reach)) && share(ink.flat(), want.flatMap(steps), reach * 1.3) >= BELONGS
}
/** What was written, moved and made as large as the letter; null when it is far too small to be one. */
function laid(ink: Road[], want: Road[]): Road[] | null {
  const [[ax, aw], [ay, ah]] = size(ink), [[bx, bw], [by, bh]] = size(want), whole = Math.max(aw, ah)
  if (whole < Math.max(bw, bh) * .35) return null
  // A letter may be a little too wide or too narrow; one that is a line stays one.
  const k = Math.max(bw, bh) / whole, fit = (a: number, b: number) => a > .1 && b > .1 ? Math.min(k * 1.6, Math.max(k / 1.6, b / a)) : k, x = fit(aw, bw), y = fit(ah, bh)
  return ink.map(l => l.map(([p, q]) => [(p - ax - aw / 2) * x + bx + bw / 2, (q - ay - ah / 2) * y + by + bh / 2]))
}
/** `free`: also when it stands somewhere else, or is larger or smaller. */
export function written(ink: Road[], want: Road[], free: boolean): boolean {
  if (!ink.length) return false
  const lines = ink.map(steps), have = lines.reduce((n, l) => n + long(l), 0), need = want.reduce((n, w) => n + long(w), 0)
  if (covers(lines, want) && (lines.length >= want.length || have > need * .92)) return true
  if (!free) return false
  const moved = laid(lines, want)
  return !!moved && covers(moved, want) && (lines.length >= want.length || moved.reduce((n, l) => n + long(l), 0) > need * .92)
}
/** How far it lies beside this sign on average, laid over it: what was written from the sign, and the sign from what was written. */
function beside(ink: Road[], want: Road[]): number {
  const moved = laid(ink.map(steps), want)?.flat(), ways = want.map(steps).flat(), mean = (all: Road, on: Road) => all.reduce((n, p) => n + Math.min(...on.map(q => far(p, q))), 0) / all.length
  return moved ? mean(moved, ways) + mean(ways, moved) : Infinity
}
/** The same, for a sign one does not know yet: with far more or less ink than it takes, it is not that one. */
export function apart(ink: Road[], want: Road[]): number {
  const all = (ways: Road[]) => ways.reduce((n, w) => n + long(steps(w)), 0), moved = laid(ink, want), much = moved ? all(moved) / all(want) : 0
  return much > .6 && much < 1.6 ? beside(ink, want) : Infinity
}
/** It looks clearly more like one of the others. */
export const rather = (ink: Road[], want: Road[], others: Road[][]) => { const n = beside(ink, want) * CLEARLY; return others.some(o => o !== want && beside(ink, o) < n) }
/** It was tried, and this does not become the letter any more. */
export const spent = (ink: Road[], want: Road[]) => ink.length > want.length + 2 || ink.reduce((n, l) => n + long(steps(l)), 0) > 2.4 * want.reduce((n, w) => n + long(w), 0) + .4

/** Whether one can go straight from here to there and stay on the letter. */
export const joins = (from: At, to: At, roads: Road[], reach: number) => steps([[from[0], from[1]], [to[0], to[1]]]).every(p => roads.some(r => r.some(q => far(p, q) <= reach)))
/** The same place when it is on the road, or the nearest one that is; null when it is nowhere near. */
export function keep(p: At, roads: Road[], reach: number): [number, number] | null {
  let best: At = p, d = Infinity
  for (const r of roads) for (const q of r) { const n = far(p, q); if (n < d) { d = n; best = q } }
  return d <= reach ? [p[0], p[1]] : d > .45 ? null : [best[0] + (p[0] - best[0]) * reach / d, best[1] + (p[1] - best[1]) * reach / d]
}
