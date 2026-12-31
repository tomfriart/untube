/** How busy the graphics card is, live: all of it, and what UnTube takes of it. The server reads it while somebody looks (cardload.py). */
import { useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { msg } from '../../lib/words'
import './cardload.css'

type Point = [whole: number | null, own: number | null]
interface Load { name: string | null; /** Seconds between two. */ every: number; /** How many there were so far. */ n: number; /** The newest last. */ points: Point[] }
const STEPS = 60, EVERY = 2000

/** A line through what is known; where nothing is known it begins anew. `ground`: closed below, for the colour under it. */
function path(points: Point[], which: 0 | 1, ground = false) {
  let d = '', from = -1
  const x = (i: number) => STEPS - (points.length - 1 - i), close = (to: number) => { if (ground && from >= 0) d += `L${x(to)} 100L${x(from)} 100Z`; from = -1 }
  points.forEach((p, i) => { const v = p[which]; if (v === null) { close(i - 1); return } d += `${from < 0 ? 'M' : 'L'}${x(i)} ${100 - v}`; if (from < 0) from = i })
  close(points.length - 1)
  return d
}
const percent = (v: number | null | undefined) => typeof v === 'number' ? `${v}%` : '–'

/** `says`: tells it when the card does not say how busy it is, instead of showing nothing. */
export function CardLoad({ says = false }: { says?: boolean }) {
  const got = useGet<Load>('/api/now/card', { every: EVERY }).data.value, plot = useRef<HTMLDivElement>(null), [at, look] = useState<number | null>(null), was = useRef(0)
  if (!got || got.name === null) return null
  const { points, n, every } = got, last = points.at(-1), knows = (which: 0 | 1) => !last || last[which] !== null
  if (!knows(0) && !knows(1)) return says ? <p class="mut use-none">{msg`This card does not tell UnTube how busy it is.`}</p> : null
  const back = at === null ? 0 : Math.round((1 - at) * STEPS), shown = points[points.length - 1 - back], both = ([0, 1] as const).filter(knows)
  // What is new slides in from the right in the time until the next one comes.
  const by = was.current && n > was.current ? Math.min(3, n - was.current) : 0
  if (n !== was.current) was.current = n
  const names = [msg`The whole chip`, msg`Of which UnTube`], whole = last?.[0], own = last?.[1]
  const label = typeof whole !== 'number' ? msg`How busy the graphics chip is` : typeof own === 'number' ? msg`How busy the graphics chip is: ${whole}%, of which UnTube ${own}%` : msg`How busy the graphics chip is: ${whole}%`
  const follow = (e: PointerEvent) => { const r = plot.current!.getBoundingClientRect(); if (r.width) look(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))) }
  return (
    <div class="use">
      <div class="use-keys">{both.map(which => <span key={which} class="use-key"><i class={which ? 'use-dot-own' : 'use-dot-all'} />{names[which]}<b>{percent(shown?.[which])}</b></span>)}</div>
      <div class="use-plot" ref={plot} role="img" aria-label={label} onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => look(null)}>
        <span class="use-most">100%</span>
        <svg key={n} viewBox={`0 0 ${STEPS} 100`} preserveAspectRatio="none" aria-hidden="true" style={{ '--by': `${by / STEPS * 100}%`, '--long': `${by * every}s` }}>
          {both.map(which => <path key={`g${which}`} class={which ? 'use-ground-own' : 'use-ground-all'} d={path(points, which, true)} />)}
          {both.map(which => <path key={which} class={which ? 'use-line-own' : 'use-line-all'} d={path(points, which)} />)}
        </svg>
        {at !== null && <i class="use-at" style={{ left: `${(STEPS - back) / STEPS * 100}%` }} />}
      </div>
      <div class="use-time mut"><span>{msg`2 minutes ago`}</span><span>{back ? msg`${back * every} seconds ago` : msg`now`}</span></div>
    </div>
  )
}
