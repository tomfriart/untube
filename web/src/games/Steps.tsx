import { useEffect, useRef } from 'preact/hooks'
import type { Me } from '../data/me'
import { Figure } from '../kids/Figure'
import { ofChild } from '../kids/looks'
import { Pic } from '../kids/Pic'
import { Roof } from '../shell/Roof'
import { LEVELS } from './chance'
import { Badge, Grown, type GameId } from './list'
import { Bricks } from './PlayBuilding'
import type { Words } from './words'

/** The way of all stones. All up to the one that is open can be played again. */
export function Steps({ id, open, who, w, at, onPick, onBack, onSheet }: { id: GameId; open: number; who: Me; w: Words; at: number; onPick: (level: number) => void; onBack: () => void; onSheet?: (() => void) | undefined }) {
  const here = useRef<HTMLButtonElement>(null), top = Math.min(open, LEVELS)
  useEffect(() => { here.current?.focus({ preventScroll: true }); here.current?.scrollIntoView?.({ block: 'center' }) }, [])
  return (
    <section class="g-steps" aria-label={w.levels}>
      <Roof sheet of="#5dd88b" />
      <header class="g-bar"><button type="button" class="g-round" aria-label={w.names[id]} onClick={onBack}><Pic name="back" size={36} /></button><Badge of={id} />{onSheet ? <button type="button" class="g-round" aria-label={id === 'building' ? w.building.free : w.blank} onClick={onSheet}>{id === 'building' ? <Bricks /> : <svg viewBox="0 0 40 40" width="36" aria-hidden="true"><path d="M9 5h15l7 7v23H9z" fill="#fff" stroke="#0e2350" stroke-width="3.500" stroke-linejoin="round" /><path d="M14 27q5-9 9-3t5-5" fill="none" stroke="#f2543d" stroke-width="3.500" stroke-linecap="round" /></svg>}</button> : <span class="g-round none" />}</header>
      <ol class="g-way">{Array.from({ length: LEVELS }, (_, i) => i + 1).map(n => (
        <li key={n}><button type="button" ref={n === at ? here : undefined} disabled={n > open} class={n < open ? 'past' : ''} aria-current={n === at || undefined} aria-label={n > open ? w.closed(n) : w.level(n)} onClick={() => onPick(n)}>
          {n === top ? <Figure look={ofChild(who)} glad /> : n % 10 === 0 ? <Grown level={n} /> : null}<b>{n}</b>
        </button></li>
      ))}</ol>
    </section>
  )
}
