/** The alphabet beside everything there is: a tap or a finger that slides over it goes to that letter. */
import type { Signal } from '@preact/signals'
import { useRef, useState } from 'preact/hooks'
import { LETTERS } from '../../films/list'
import { msg } from '../../lib/words'

/** `there`: the letters that something begins with. `now`: the one on screen. */
export function Letters({ there, now, go }: { there: ReadonlySet<string>; now: Signal<string>; go: (letter: string) => void }) {
  const bar = useRef<HTMLElement>(null), [held, setHeld] = useState('')
  /** The letter under a finger, or the nearest one that has something. */
  const under = (y: number) => {
    const b = bar.current!.getBoundingClientRect(), i = Math.min(LETTERS.length - 1, Math.max(0, Math.floor((y - b.top) / b.height * LETTERS.length)))
    return LETTERS.map((l, n) => ({ l, far: Math.abs(n - i) })).filter(x => there.has(x.l)).sort((a, b) => a.far - b.far)[0]?.l ?? ''
  }
  const to = (y: number) => { const l = under(y); if (l && l !== held) { setHeld(l); go(l) } }
  const finger = (e: PointerEvent) => e.pointerType !== 'mouse'
  return (
    <nav class="ci-az" aria-label={msg`Letters`} ref={bar}
      onPointerDown={e => { if (finger(e)) { bar.current!.setPointerCapture?.(e.pointerId); to(e.clientY) } }} onPointerMove={e => { if (held && finger(e)) to(e.clientY) }}
      onPointerUp={() => setHeld('')} onPointerCancel={() => setHeld('')}>
      {LETTERS.map(l => <button key={l} type="button" aria-label={l === '#' ? msg`Digits and signs` : l} disabled={!there.has(l)} aria-current={now.value === l ? 'true' : undefined} onClick={() => go(l)}>{l}</button>)}
      {held && <span class="ci-bubble" aria-hidden="true">{held}</span>}
    </nav>
  )
}
