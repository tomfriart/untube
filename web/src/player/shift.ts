/** The subtitles of a film, moved by hand on top of the times they came with. */
export interface Fit { /** Seconds later; below 0 earlier. */ by: number; /** By 4%, as television runs that much faster than a cinema. */ speed: '' | 'slower' | 'faster' }

export const AS_IT_CAME: Fit = { by: 0, speed: '' }
/** Seconds for one tap, for each beat while one holds it, and at most. */
export const TAP = .25, HOLD = 1, FAR = 600
export const isMoved = (f: Fit) => f.by !== 0 || f.speed !== ''
const TIMES = { '': 1, slower: 25 / 24, faster: 24 / 25 }

interface Line { startTime: number; endTime: number }
/** Counted from here each time, so nothing adds up. */
const came = new WeakMap<object, [number, number]>()

export function fitCues(cues: ArrayLike<Line> | null | undefined, { by, speed }: Fit) {
  const to = (t: number) => Math.max(0, t * TIMES[speed] + by) // below 0 Safari leaves it as it was
  for (const c of Array.from(cues ?? [])) {
    const first = came.get(c)
    if (!first && !by && !speed) continue
    const [start, end] = first ?? [c.startTime, c.endTime]
    if (!first) came.set(c, [start, end])
    if (c.startTime !== to(start)) c.startTime = to(start)
    if (c.endTime !== to(end)) c.endTime = to(end)
  }
}
