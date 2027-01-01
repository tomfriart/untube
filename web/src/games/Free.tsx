/** Building whatever one likes. What stands there stays on this device until it is knocked down. */
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { read, write } from '../lib/storage'
import { Roof } from '../shell/Roof'
import { Brick, TINTS } from './Blocks'
import { drops, height, KINDS, known, room, settle, type Loose } from './free'
import type { Point } from './lay'
import { Bar } from './Level'
import { at, useBox, useLater } from './parts'
import { nameOf } from './PlayBuilding'
import { useTake } from './take'
import type { Words } from './words'

const KEY = 'kids_buildings', FALLS = 900
type Kept = Record<string, Loose[]>
const kept = () => read<Kept>(KEY, {}, (v): v is Kept => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every(known))
/** A new one of this kind, or one that stands there already. */
type Taken = { kind: number; id?: number }

export function Free({ who, w, over, onHome }: { who: Me; w: Words; /** The time is up. */ over: boolean; onHome: () => void }) {
  const [ref, box] = useBox(), later = useLater(), [all, show] = useState<Loose[]>(() => kept()[who.id] ?? []), [hue, setHue] = useState(0), [falls, setFalls] = useState(false), [no, setNo] = useState(-1), ids = useRef(Math.max(0, ...all.map(b => b.id)) + 1)
  /** Kept at once: a tablet can be put away any moment. */
  const setAll = (now: Loose[]) => { show(now); write(KEY, { ...kept(), [who.id]: now }) }
  useEffect(() => { if (over) onHome() }, [over])
  const r = room(box), lies = settle(all, r.cols), unit = Math.min(r.unit, (r.ground - 12) / Math.max(1, height(lies))), left = r.left + (r.unit - unit) * r.cols / 2
  const spot = (b: Loose): Point => { const [, w, h] = KINDS[b.kind]!; return { x: left + (b.col + w / 2) * unit, y: r.ground - (b.row + h / 2) * unit } }
  const put = (b: Loose) => { const now = settle([...lies.filter(o => o.id !== b.id), b], r.cols); if (height(now) > r.rows && now.length > lies.length) { setNo(b.kind); later.after(450, () => setNo(-1)); return } setAll(now) }
  const { held, from, copy } = useTake<Taken>({
    onTap: ({ kind, id }) => { if (falls) return; if (id === undefined) put({ id: ids.current++, kind, hue, col: drops(lies, kind, r.cols), row: 9e5 }); else setAll(lies.map(b => b.id === id ? { ...b, hue } : b)) },
    onDrop: ({ kind, id }, p) => {
      const [, w, h] = KINDS[kind]!, was = lies.find(b => b.id === id)
      if (p.y > r.ground + unit * .7) { if (p.y > 0) setAll(lies.filter(b => b.id !== id)); return }
      if (p.y < -1e3) return
      put({ id: id ?? ids.current++, kind, hue: was?.hue ?? hue, col: Math.max(0, Math.round((p.x - left) / unit - w / 2)), row: Math.max(0, Math.round(((r.ground - p.y) / unit - h / 2 + .25) * 10)) / 10 })
    },
  })
  const cell = Math.min(r.lies.size * .92, 116), knock = () => { if (falls || !lies.length) return; setFalls(true); later.after(FALLS, () => { setFalls(false); setAll([]) }) }
  const keys = (b: Loose) => (e: KeyboardEvent) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); put({ ...b, col: Math.max(0, b.col + by), row: b.row + .5 }) } if (e.key === 'Delete' || e.key === 'Backspace') setAll(lies.filter(o => o !== b)) }
  const look = (kind: number, hue: number) => { const [k, w, h] = KINDS[kind]!; return { kind: k, w, h, hue } }, one = held && (held.what.id === undefined ? { kind: held.what.kind, hue } : lies.find(b => b.id === held.what.id))
  return (
    <section class="g-game" style={{ '--back': '#8edcff', '--deco': '#8edcff' }} aria-label={w.building.free} data-game="free">
      <Roof sheet of="#8edcff" />
      <Bar w={w} onHome={onHome}><h1 class="g-task">{w.building.free}</h1></Bar>
      <div class="g-field" ref={ref}>{box.w > 0 && <>
        <i class="g-ground" aria-hidden="true" style={{ top: `${r.ground - 2}px` }} />
        <div role="radiogroup" aria-label={w.paints}>{TINTS.map(([c], i) => <button type="button" key={i} class="g-paint" role="radio" aria-checked={hue === i} aria-label={w.paint[i]!} style={{ ...at(r.hues.at(i), Math.min(r.hues.size * .86, 72)), '--c': c }} onClick={() => setHue(i)} />)}</div>
        <button type="button" class="g-tool hang g-knock" aria-label={w.building.knock} disabled={!lies.length || falls} style={at(r.knock, Math.min(r.knock.size * .94, 104))} onClick={knock}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="34" cy="62" r="26" fill="#f2543d" /><path d="M18 46q16 6 32 0M22 82q12-6 24 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" /><rect x="66" y="30" width="22" height="22" rx="5" fill="#ffcb2e" transform="rotate(24 77 41)" /><rect x="70" y="66" width="22" height="22" rx="5" fill="#5b9dff" transform="rotate(-18 81 77)" /></svg></button>
        {[...lies].sort((a, b) => a.id - b.id).map(b => { const [, bw, bh] = KINDS[b.kind]!, what = look(b.kind, b.hue); return <button type="button" key={b.id} class="g-loose" data-falls={falls || undefined} data-taken={held?.what.id === b.id || undefined} aria-label={nameOf(what, w)} style={{ ...at(spot(b), bw * unit, bh * unit), '--way': b.id % 2 ? 1 : -1, '--late': `${b.col * 25}ms` }} onKeyDown={keys(b)} {...from({ kind: b.kind, id: b.id })}><Brick of={what} unit={unit} /></button> })}
        {falls && <span class="g-ball" aria-hidden="true" style={{ top: `${r.ground - 90}px` }}><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="28" fill="#f2543d" /><path d="M8 16q22 9 44 0M8 44q22-9 44 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" /></svg></span>}
        {KINDS.map(([, bw, bh], i) => { const u = Math.min(cell / Math.max(bw, bh), 46), what = look(i, hue); return <button type="button" key={i} class={`g-take${no === i ? ' g-no' : ''}`} aria-label={w.building.kind[what.kind]} disabled={falls} style={at(r.lies.at(i), cell)} {...from({ kind: i })}><Brick of={what} unit={u} /></button> })}
        {held && one && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, KINDS[one.kind]![1] * unit, KINDS[one.kind]![2] * unit)}><Brick of={look(one.kind, one.hue)} unit={unit} /></span>}
      </>}</div>
    </section>
  )
}
