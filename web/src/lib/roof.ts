import { signal } from '@preact/signals'

/** The colour of the page along its top edge, while that is not one of the theme: for the strip of iPhones and iPads (shell/Roof.tsx). */
export const roof = signal('')

const STEP = 140
let now: readonly number[] = [], t: ReturnType<typeof setInterval> | undefined

/** To another colour, along with a page that fades in `ms`. In steps, as each of them gives a new strip. */
export function turnRoof(to: readonly number[], ms = 0) {
  clearInterval(t)
  const from = now, begun = performance.now()
  const step = () => {
    const at = from.length && ms ? Math.min(1, (performance.now() - begun) / ms) : 1, soft = at * at * (3 - 2 * at)
    now = to.map((c, i) => at < 1 ? from[i]! + (c - from[i]!) * soft : c); roof.value = `rgb(${now.map(Math.round).join(' ')})`
    if (at === 1) clearInterval(t)
    return at
  }
  if (step() < 1) t = setInterval(step, STEP)
}

/** The page has a colour of the theme again. */
export function noRoof() { clearInterval(t); now = []; roof.value = '' }
