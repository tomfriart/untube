import type { ComponentChildren } from 'preact'
import { LINE, sized } from '../lib/images'
import { SHAPE_OF, type Look } from './looks'
import { HAT, MOUTH, TOY } from './wear'
import './figure.css'

export type Mood = 'awake' | 'sleepy' | 'asleep'
interface Props { look: Look; picture?: string; /** A small drawing below its eyes. */ on?: ComponentChildren; mood?: Mood; /** An open mouth. */ glad?: boolean }

/** A little creature: a shape with feet and eyes, and a channel's own picture on it when there is one. Decoration only. */
export function Figure({ look: { shape, colour, ink, hat, mouth, toy }, picture, on, mood = 'awake', glad }: Props) {
  const { turn, eyes } = SHAPE_OF[shape], open = mood !== 'asleep', own = mouth && open && !on && !picture ? MOUTH[mouth] : undefined
  return (
    <span class={`fig ${mood}`} style={{ '--c': colour, '--ink': ink }} aria-hidden="true">
      <svg class="feet" viewBox="0 0 120 132"><ellipse cx="43" cy="121" rx="13" ry="7.5" /><ellipse cx="77" cy="121" rx="13" ry="7.5" /></svg>
      <span class="skin" style={{ clipPath: `var(--x-${shape})`, rotate: `${turn}deg` }}>{picture && <img src={sized(picture, LINE)} alt="" draggable={false} style={{ rotate: `${-turn}deg` }} onError={e => { e.currentTarget.hidden = true }} />}</span>
      {on && <span class="belly">{on}</span>}
      <svg viewBox="0 0 120 132">
        {hat && <g transform={`translate(0 ${eyes - 4})`}><g class="me-hat" data-hat={hat}>{HAT[hat]}</g></g>}
        <g transform={`translate(0 ${eyes})`}><g class="eyes">
          {[43, 77].map(x => <g key={x}>
            <circle cx={x} r="13.5" fill={open ? '#fff' : 'var(--c)'} />{!open && <circle cx={x} r="13.5" fill="#000" opacity=".14" />}
            {open ? <><circle cx={x + 2} cy="1" r="7.2" fill="#141a33" /><circle cx={x + 4.6} cy="-1.8" r="2.3" fill="#fff" /></> : <path d={`M${x - 7} 0q7 6 14 0`} fill="none" stroke="var(--ink)" stroke-width="3.4" stroke-linecap="round" />}
            {mood === 'sleepy' && <><path d={`M${x - 13.5} 0a13.5 13.5 0 0 1 27 0z`} fill="var(--c)" /><path d={`M${x - 13.5} 0a13.5 13.5 0 0 1 27 0z`} opacity=".14" /></>}
          </g>)}
        </g></g>
        {own ? <g data-mouth={mouth}>{own}</g> : glad ? <><path d="M42 68h36a18 18 0 0 1-36 0z" fill="var(--ink)" /><path d="M50 81a13 9 0 0 1 20 0 18 18 0 0 1-20 0z" fill="#ff8f8f" /></>
          : mood === 'asleep' ? !on && <circle cx="60" cy="76" r="5" fill="var(--ink)" /> : !picture && !on && <path d="M44 70q16 17 32 0" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" />}
        {toy && <><g class="me-toy" data-toy={toy}>{TOY[toy].draw}</g><ellipse class="me-hand" cx="104" cy="90" rx="8" ry="7" /></>}
      </svg>
    </span>
  )
}
