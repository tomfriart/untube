import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS, SHAPES } from '../kids/looks'
import type { Game, Playing } from './game'
import { make, type Hiding } from './hiding'
import { grid } from './lay'
import { at, Hand, Hills, useLater } from './parts'

const GREENS = ['#1f9a59', '#27a864', '#1d8a50'], BLOOMS = ['#ff8ccb', '#ffcb2e', '#fff'], EDGE = 10
const look = (shape: number, colour: number) => ({ shape: SHAPES[shape]!, colour: COLOURS[colour]![0], ink: COLOURS[colour]![1] })

function Play({ round: { hidden, like, ducks, peeks }, box, w, hint, onGood, onMiss, onDone }: Playing<Hiding>) {
  const [found, setFound] = useState<string[]>([]), [no, setNo] = useState(''), later = useLater(), top = Math.min(92, box.h * .17), lay = grid(hidden.length, { x: EDGE, y: top + EDGE, w: box.w - 2 * EDGE, h: box.h - top - 2 * EDGE }, 1.08), size = Math.min(lay.size, 240), all = hidden.filter(h => h.wanted), first = all.find(h => !found.includes(h.id))
  const tap = (id: string, wanted: boolean) => {
    if (found.includes(id) || !first) return
    if (!wanted) { setNo(id); later.after(700, () => setNo('')); onMiss(); return }
    const now = [...found, id]
    setFound(now); onGood()
    if (now.length === all.length) onDone()
  }
  // Of one colour in several shapes, or the other way round, when only that counts.
  const those = !like ? [] : like.shape !== undefined && like.colour !== undefined ? [look(like.shape, like.colour)] : [0, 3, 6].map(i => like.shape !== undefined ? look(like.shape, i) : look(i, like.colour!))
  return (
    <>
      <Hills />
      <div class="g-wanted" role="img" aria-label={w.found(found.length, all.length)} style={{ height: `${top}px`, '--figure': `${top * .66}px` }}>
        {those.length > 0 && <span class="g-those">{those.map((l, i) => <Figure key={i} look={l} glad />)}</span>}
        <span class="g-count">{all.map((_, i) => <i key={i} data-on={i < found.length || undefined} />)}</span>
      </div>
      {hidden.map((h, i) => { const there = found.includes(h.id), p = lay.at(i), k = i % 3; return (
        <button type="button" key={h.id} class={`g-bush ${no === h.id ? 'g-no' : ''}`} data-found={there || undefined} data-ducks={(ducks && !there && !!first) || undefined} aria-label={there ? `${w.form.heart}` : w.bush(i + 1)} style={{ ...at(p, size * 1.08, size), '--figure': `${size * .62}px`, '--peek': peeks, animationDelay: `${-i * 1.7}s` }} onClick={() => tap(h.id, h.wanted)}>
          <span style={{ animationDelay: `${-(i * 7 % 10) * .62}s` }}><Figure look={look(h.shape, h.colour)} glad={there} /></span>
          <svg viewBox="0 0 260 150" preserveAspectRatio="none" aria-hidden="true"><path d="M10 150c-20-40 6-74 44-68 6-42 62-56 88-26 34-22 78-4 78 32 36 0 46 34 28 62z" fill={GREENS[k]} /><g fill={BLOOMS[k]}><circle cx="70" cy="112" r="8" /><circle cx="142" cy="92" r="8" /><circle cx="198" cy="122" r="8" /></g></svg>
        </button>
      ) })}
      {hint && first && <Hand from={lay.at(hidden.indexOf(first))} />}
    </>
  )
}
export const hiding: Game<Hiding> = { id: 'hiding', make, task: (r, w) => r.like ? w.hiding.like : w.hiding.all, end: w => w.everyone, back: ['#8edcff', '#8edcff'], Play }
