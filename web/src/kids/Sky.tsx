import type { ComponentChildren } from 'preact'
import { hill, lost, words, type Time } from './state'

/** The sun has gone so far on its way, 0 to 1. */
const gone = ({ left, most, watched }: Time) => 1 - left / Math.max(most, watched + left, 1)

const DOTS = Array.from({ length: 30 }, (_, i) => i / 29)
const FLOWERS = [[2, 62, '#fff'], [17, 2, '#ffcb2e'], [49, 1, '#fff'], [84, 3, '#fff'], [95, 68, '#ff8ccb']] as const

/** The hills with the sky above them; everything stands before it. */
export const Land = ({ children }: { children?: ComponentChildren }) => (
  <div class="land" aria-hidden="true">
    <svg class="haze" viewBox="0 0 1180 410" preserveAspectRatio="none"><path d="M0 40Q295 0 590 40T1180 40V410H0Z" /></svg>
    <svg class="hills" viewBox="0 624 1180 196" preserveAspectRatio="none"><path class="far" d="M0 682.8Q259.6 625 649 686.2T1180 659V820H0Z" /><path d="M0 723.6Q590 652.2 1180 723.6V820H0Z" /></svg>
    <div class="meadow">{FLOWERS.map(([x, y, c]) => <i key={x} style={{ left: `${x}%`, bottom: `${y}%`, background: c }} />)}</div>
    {children}
  </div>
)

/** Walks from one side of the sky to the other while there is time, and gets sleepy at the end. */
export function Sun() {
  const { time } = hill.value!, w = words.value, at = gone(time), tired = time.part !== 'day', minutes = Math.ceil(time.left / 60)
  return (
    <div class="sky">
      {DOTS.map(p => <i key={p} class={p < at ? 'past' : ''} style={{ '--at': p }} aria-hidden="true" />)}
      <div class={`sun ${at > .5 ? 'late' : ''}`} style={{ '--at': at }}>
        <span class="disc" aria-hidden="true"><i /><i /><svg viewBox="0 0 120 120">
          <g fill="none" stroke="var(--lines)" stroke-width="4.6" stroke-linecap="round">{tired ? <><path d="M37 58q7 5 14 0M69 58q7 5 14 0" /><ellipse cx="60" cy="76" rx="4.6" ry="6" fill="var(--lines)" stroke="none" /></> : <><path d="M46 70q14 14 28 0" /><path d="M45 52v3M75 52v3" stroke-width="10" /></>}</g>
          <g fill="#ff9a5c" opacity=".75"><circle cx="32" cy="69" r="6" /><circle cx="88" cy="69" r="6" /></g>
        </svg></span>
        <span class="sun-says" role="status">{lost.value ? w.lost : tired ? w.oneMore : w.left(minutes)}</span>
      </div>
    </div>
  )
}
