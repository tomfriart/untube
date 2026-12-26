/** A time of day, chosen on the face of a clock or typed. */
import { useRef, useState } from 'preact/hooks'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Icon } from '../../ui/Icon'
import { msg } from '../../lib/words'

const two = (n: number) => String(n).padStart(2, '0')
/** Of the face's width: its two rings of hours; minutes use the outer one. */
const OUTER = 0.41, INNER = 0.265
const place = (turn: number, far: number) => ({ left: `${50 + 100 * far * Math.sin(turn * Math.PI / 180)}%`, top: `${50 - 100 * far * Math.cos(turn * Math.PI / 180)}%` })
type Part = 'h' | 'm'
const MOST = { h: 23, m: 59 }
const HOURS = Array.from({ length: 24 }, (_, n) => ({ n, turn: n % 12 * 30, far: n === 0 || n > 12 ? INNER : OUTER }))
const MINUTES = Array.from({ length: 12 }, (_, i) => ({ n: i * 5, turn: i * 30, far: OUTER }))

export function Clock({ title, value, onClose, onPick }: { title: string; value: string; onClose: () => void; onPick: (time: string) => void }) {
  const [time, setTime] = useState(() => { const [h, m] = value.split(':').map(Number); return { h: h || 0, m: m || 0 } }), [part, setPart] = useState<Part>('h'), [held, setHeld] = useState(false)
  const parts = { h: useRef<HTMLDivElement>(null), m: useRef<HTMLDivElement>(null) }, typed = useRef(''), from = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const n = time[part], set = (v: number) => setTime(t => ({ ...t, [part]: v })), go = (p: Part) => { typed.current = ''; setPart(p) }

  // The hand takes the short way round, so its turn is counted on beyond a full circle.
  const goal = part === 'h' ? n % 12 * 30 : n * 6, turn = useRef(goal)
  turn.current += ((goal - turn.current) % 360 + 540) % 360 - 180
  const far = part === 'h' && (n === 0 || n > 12) ? INNER : OUTER

  const point = (e: PointerEvent, exact: boolean) => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), x = e.clientX - b.x - b.width / 2, y = e.clientY - b.y - b.height / 2, at = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360
    if (part === 'm') { set(exact ? Math.round(at / 6) % 60 : Math.round(at / 30) % 12 * 5); return }
    const i = Math.round(at / 30) % 12
    set(Math.hypot(x, y) < (OUTER + INNER) / 2 * b.width ? i && i + 12 : i || 12)
  }
  const down = (e: PointerEvent) => {
    from.current = { x: e.clientX, y: e.clientY, moved: false }; point(e, false)
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* let go already: then a finger that leaves the face just stops moving the hand */ }
  }
  const move = (e: PointerEvent) => {
    const f = from.current
    if (!f || (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 8)) return
    f.moved = true; setHeld(true); point(e, true)
  }
  const up = () => { if (!from.current) return; from.current = null; setHeld(false); if (part === 'h') go('m') }

  const save = () => onPick(`${two(time.h)}:${two(time.m)}`)
  const keys = (e: KeyboardEvent) => {
    const most = MOST[part], step = { ArrowUp: 1, ArrowDown: -1, PageUp: part === 'h' ? 1 : 10, PageDown: part === 'h' ? -1 : -10 }[e.key]
    if (step) { e.preventDefault(); set((n + step + most + 1) % (most + 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); save() }
    else if (/^\d$/.test(e.key)) {
      const both = Number(typed.current + e.key), v = both <= most ? both : Number(e.key), done = (typed.current !== '' && both <= most) || v * 10 > most
      set(v); typed.current = done ? '' : e.key
      if (done && part === 'h') parts.m.current?.focus()
    }
  }
  const box = (p: Part, label: string) => (
    <div ref={parts[p]} tabIndex={0} role="spinbutton" aria-label={label} aria-valuenow={time[p]} aria-valuemin={0} aria-valuemax={MOST[p]} aria-valuetext={two(time[p])} data-now={part === p ? '' : undefined}
      {...(p === 'h' && { 'data-first': true })} onFocus={() => { if (part !== p) go(p) }} onClick={() => go(p)} onKeyDown={keys}>{two(time[p])}</div>
  )
  return (
    <Dialog open title={title} onClose={onClose}>
      <div class="dial-time">{box('h', msg`Hour`)}<b aria-hidden="true">:</b>{box('m', msg`Minutes`)}</div>
      <div class={`dial ${held ? 'held' : ''}`} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <i class="dial-hand" style={{ transform: `rotate(${turn.current}deg)`, height: `${far * 100}%` }} />
        {(part === 'h' ? HOURS : MINUTES).map(p => <span key={`${part}${p.n}`} style={place(p.turn, p.far)} data-now={p.n === n ? '' : undefined} data-in={p.far === INNER ? '' : undefined}>{part === 'h' && p.n ? p.n : two(p.n)}</span>)}
      </div>
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" onClick={save}>{msg`Save`}</Button></div>
    </Dialog>
  )
}

/** Shows a time, and the clock when it is tapped. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" class="sel" aria-haspopup="dialog" aria-label={`${label}: ${value || msg`not set`}`} onClick={() => setOpen(true)}><Icon name="schedule" size={20} />{value || msg`Choose`}</button>
    {open && <Clock title={label} value={value} onClose={() => setOpen(false)} onPick={v => { setOpen(false); if (v !== value) onChange(v) }} />}
  </>
}
