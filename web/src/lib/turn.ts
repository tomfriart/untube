/** A device that is being turned: nothing glides to its new place then, and on an iPhone the top of the page is even for that long, as iOS has its own blur over it. The styles do that (styles/shell.css).
    iOS lays the page out in its new shape before it tells a script, so they look at the shape themselves, and at `data-held`: how the device was held until it has been still for a moment. */
const STILL = 450

export function startTurning() {
  const up = matchMedia('(orientation: portrait)'), hold = () => { document.documentElement.dataset.held = up.matches ? 'up' : 'side' }
  let t: ReturnType<typeof setTimeout> | undefined
  hold(); up.addEventListener('change', () => { clearTimeout(t); t = setTimeout(hold, STILL) })
}
