/** How busy the graphics card is, live: all of it and what UnTube takes of it, or its encoder and decoder. The server reads it while somebody looks (cardload.py). */
import { useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { msg } from '../../lib/words'
import './cardload.css'

type Point = [first: number | null, second: number | null]
type Line = 'whole' | 'own' | 'encoder' | 'decoder' | 'video'
interface Load {
  name: string | null; /** Seconds between two. */ every: number; /** How many there were so far. */ n: number; /** The newest last. */ points: Point[]
  /** What the two of a point are: a card tells of all of it, or of its parts. */ lines: [Line, Line]
  /** What converts at this moment. */ now: 'chip' | 'processor' | ''
}
const NAMES: Record<Line, string> = { whole: msg`The whole chip`, own: msg`Of which UnTube`, encoder: msg`Encoder`, decoder: msg`Decoder`, video: msg`Encoder and decoder` }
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
  const { points, n, every, lines, now } = got, last = points.at(-1), knows = (which: 0 | 1) => !last || last[which] !== null
  if (!knows(0) && !knows(1)) return says ? <p class="mut use-none">{msg`This card does not tell UnTube how busy it is.`}</p> : null
  const back = at === null ? 0 : Math.round((1 - at) * STEPS), shown = points[points.length - 1 - back], both = ([0, 1] as const).filter(knows)
  // What is new slides in from the right in the time until the next one comes.
  const by = was.current && n > was.current ? Math.min(3, n - was.current) : 0
  if (n !== was.current) was.current = n
  const [a, b] = last ?? [], one = a ?? b
  const label = typeof one !== 'number' ? msg`How busy the graphics chip is` : typeof a !== 'number' || typeof b !== 'number' ? msg`How busy the graphics chip is: ${one}%` : lines[1] === 'own' ? msg`How busy the graphics chip is: ${a}%, of which UnTube ${b}%` : msg`How busy the graphics chip is: encoder ${a}%, decoder ${b}%`
  const follow = (e: PointerEvent) => { const r = plot.current!.getBoundingClientRect(); if (r.width) look(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))) }
  return (
    <div class="use">
      <div class="use-keys">{both.map(which => <span key={which} class="use-key"><i class={which ? 'use-dot-own' : 'use-dot-all'} />{NAMES[lines[which]]}<b>{percent(shown?.[which])}</b></span>)}</div>
      <div class="use-plot" ref={plot} role="img" aria-label={label} onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => look(null)}>
        <span class="use-most">100%</span>
        <svg key={n} viewBox={`0 0 ${STEPS} 100`} preserveAspectRatio="none" aria-hidden="true" style={{ '--by': `${by / STEPS * 100}%`, '--long': `${by * every}s` }}>
          {both.map(which => <path key={`g${which}`} class={which ? 'use-ground-own' : 'use-ground-all'} d={path(points, which, true)} />)}
          {both.map(which => <path key={which} class={which ? 'use-line-own' : 'use-line-all'} d={path(points, which)} />)}
        </svg>
        {at !== null && <i class="use-at" style={{ left: `${(STEPS - back) / STEPS * 100}%` }} />}
      </div>
      <div class="use-time mut"><span>{msg`2 minutes ago`}</span><span>{back ? msg`${back * every} seconds ago` : msg`now`}</span></div>
      <p class="mut use-now">{now === 'chip' ? msg`UnTube is converting now.` : now ? msg`The processor is converting now, not this chip.` : msg`UnTube has nothing to convert now. What it made stays ready for a while.`}</p>
    </div>
  )
}
