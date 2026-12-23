/** Follows a figure that comes in steps, at an even pace instead of in jumps. */
import { signal, type ReadonlySignal } from '@preact/signals'
import { useEffect, useMemo } from 'preact/hooks'

/** Time to the next step: a little longer than between two answers of the server. */
const UNTIL_NEXT = 1200
/** Of 100, per ms. A download of a moment still takes about two seconds to fill the ring. */
const FASTEST = 0.05
/** The pace itself changes softly, so there is no jolt at a step, a start or an end. */
const SOFT = 180, NEAR = 0.05

export function glide(from: number) {
  const at = signal(from)
  let target = from, wanted = 0, pace = 0, last = 0, frame = 0
  const step = (now: number) => {
    const ms = Math.min(64, now - last); last = now
    const left = target - at.peek()
    pace += (Math.min(wanted, left / SOFT) - pace) * (1 - Math.exp(-ms / SOFT * 2))
    if (left <= NEAR) { at.value = target; pace = frame = 0; return }
    at.value = Math.min(target, at.peek() + Math.max(pace, NEAR / 100) * ms)
    frame = requestAnimationFrame(step)
  }
  return {
    at: at as ReadonlySignal<number>,
    to(next: number) {
      target = next
      const left = target - at.peek()
      if (left <= NEAR || matchMedia('(prefers-reduced-motion: reduce)').matches) { cancelAnimationFrame(frame); frame = pace = 0; at.value = target; return }
      wanted = Math.min(FASTEST, left / UNTIL_NEXT)
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step) }
    },
    stop() { cancelAnimationFrame(frame); frame = 0 },
  }
}

export function useGlide(value: number): ReadonlySignal<number> {
  const g = useMemo(() => glide(value), [])
  useEffect(() => { g.to(value) }, [value])
  useEffect(() => g.stop, [])
  return g.at
}
