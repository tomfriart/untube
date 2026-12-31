import { useEffect, useRef, useState } from 'preact/hooks'
import { LARGE, sized } from '../lib/images'
import { Pic } from './Pic'
import { at as middle, calls, cards, hill, initial, move as moveTo, ofChannel, only, STARS, watch, words } from './state'
import { say, voice } from './voice'

/** From so many pixels on it is a swipe. Less is a finger that does not hold still. */
const SWIPE = 50, MOVES = 8
/** How far a card lies from the next, in parts of its width: as in kids.css. */
const APART = .984

/** One video in the middle, and a bit of its neighbours. */
export function Cards() {
  const all = cards.value, w = words.value, at = middle.value, [pull, setPull] = useState(0), from = useRef<{ x: number; id: number; moved: boolean; wide: number } | null>(null), swiped = useRef(false)
  // While it is held this lies between two cards. Before the first and after the last it gives way only a little.
  const free = at - pull, last = all.length - 1, there = free < 0 ? free * .25 : free > last ? last + (free - last) * .25 : free, near = Math.round(there)
  const step = (by: number) => moveTo(at + by)
  const now = useRef(step)
  now.current = step
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') now.current(1); else if (e.key === 'ArrowLeft') now.current(-1) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  const down = (e: PointerEvent) => { if (e.button === 0) { from.current = { x: e.clientX, id: e.pointerId, moved: false, wide: ((e.currentTarget as Element).querySelector<HTMLElement>('.film')?.offsetWidth || innerWidth) * APART }; swiped.current = false } }
  const move = (e: PointerEvent) => {
    const start = from.current
    if (start?.id !== e.pointerId) return
    const dx = e.clientX - start.x
    if (!start.moved && Math.abs(dx) > MOVES) { start.moved = swiped.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId) }
    if (start.moved) setPull(dx / start.wide)
  }
  const up = (e: PointerEvent) => {
    const start = from.current
    from.current = null
    if (start?.id !== e.pointerId) return
    setPull(0)
    const dx = e.clientX - start.x, by = Math.round(at - dx / start.wide) - at
    // A short swipe is enough for the next one.
    if (Math.abs(dx) >= SWIPE) step(by || (dx < 0 ? 1 : -1))
  }
  const cancel = () => { from.current = null; setPull(0) }
  /** The finger that swiped is no tap. */
  const tapped = (e: MouseEvent) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false } }

  if (!all.length) return <p class="nothing">{only.value !== STARS ? hill.value?.present?.videos ? w.ready(hill.value.present.videos, hill.value.present.from.map(calls)) : hill.value?.coming ? w.coming(hill.value.coming.videos, hill.value.coming.from.map(calls)) : w.empty : hill.value?.time.part === 'evening' ? w.noShort : w.noStars}</p>
  return (
    <div class={`deck ${pull ? 'held' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onClickCapture={tapped}>
      {all.slice(Math.max(0, near - 2), near + 3).map(f => {
        const i = all.indexOf(f), d = i - at, lies = i - there, { colour, ink } = ofChannel(f.channel), here = d === 0
        return (
          <article key={f.id} class={`film ${f.series ? 'many' : ''}`} style={{ '--d': lies, '--off': Math.abs(lies), zIndex: 3 - Math.min(3, Math.round(Math.abs(lies))), '--c': colour, '--ink': ink }}>
            <span class="still"><img src={sized(f.picture, LARGE)} alt="" draggable={false} decoding="async" onError={e => { e.currentTarget.hidden = true }} />{f.film && f.time > 0 && f.duration > 0 && <i class="so-far" style={{ '--at': Math.min(1, f.time / f.duration) }} />}</span>
            {f.sent && <span class="gift"><b aria-hidden="true">{initial(f.sent.name)}</b>{w.from(calls(f.sent.name))}</span>}
            <span class="name">
              {voice.value && (here ? <button type="button" class="loud" aria-label={w.aloud} onClick={() => say(f.title)}><Pic name="loud" size={26} /></button> : <span class="loud"><Pic name="loud" size={26} /></span>)}
              <strong>{f.title}</strong>
            </span>
            {here ? <button type="button" class="begin" aria-label={f.series ? w.series(f.title, f.many!) : w.play(f.title)} onClick={() => watch(f)}><span><Pic name={f.series ? 'stack' : 'play'} size={40} /></span></button>
              : <button type="button" class="begin nearby" aria-label={d > 0 ? w.next : w.previous} tabIndex={Math.abs(d) > 1 ? -1 : undefined} aria-hidden={Math.abs(d) > 1 || undefined} onClick={() => step(d)}><span><Pic name={f.series ? 'stack' : 'play'} size={40} /></span></button>}
          </article>
        )
      })}
    </div>
  )
}
