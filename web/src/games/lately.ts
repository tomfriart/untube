/** What a child saw last in a game, on this device: so that others come first the next time. */
import { read, write } from '../lib/storage'

/** So many are kept of each. */
const MOST = 120, KEY = 'kids_lately'
type Kept = Record<string, Record<string, unknown>>
const all = () => read<Kept>(KEY, {}, (v): v is Kept => typeof v === 'object' && v !== null && !Array.isArray(v))
/** The last one last. `what`: a game, or something in it. */
export function lately(who: number, what: string): string[] { const mine = all()[who], got = mine && typeof mine === 'object' ? mine[what] : undefined; return Array.isArray(got) && got.every(x => typeof x === 'string') ? got : [] }
export function saw(who: number, what: string, ids: readonly string[]): void {
  if (!ids.length) return
  const kept = all(), mine = kept[who]
  write(KEY, { ...kept, [who]: { ...(typeof mine === 'object' ? mine : {}), [what]: [...lately(who, what).filter(x => !ids.includes(x)), ...ids].slice(-MOST) } })
}
/** So many of them that were not seen for the longest time: first those that never were, in the order in which they are given. */
export function longAgo<T extends string>(from: readonly T[], seen: readonly string[], n: number): T[] { return [...from].sort((a, b) => seen.lastIndexOf(a) - seen.lastIndexOf(b)).slice(0, n) }
