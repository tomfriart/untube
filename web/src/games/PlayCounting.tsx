import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { nth } from '../kids/looks'
import { Pic } from '../kids/Pic'
import { make, type Asked, type Counting } from './counting'
import type { Game, Playing } from './game'
import { grid, sides, type Area } from './lay'
import { at, Hand, Hills, useLater } from './parts'
import { Thing } from './Thing'

/** Between two guests. */
const PAUSE = 1100
const said = ({ how, want, a, b }: Asked) => how === 'plus' ? `${a} + ${b}` : how === 'minus' ? `${a} − ${b}` : how === 'missing' ? `${a} + ? = ${b}` : `${want}`

function Play({ round: { asks, apples, easy }, box, w, hint, onGood, onMiss, onDone }: Playing<Counting>) {
  const [turn, setTurn] = useState(0), [picked, setPicked] = useState<number[]>([]), [glad, setGlad] = useState(false), [no, setNo] = useState(false), later = useLater()
  const ask = asks[turn]!, [tree, side] = sides(box, box.w > box.h ? .56 : .5), lay = grid(apples, { x: tree.x + tree.w * .07, y: tree.y + tree.h * .06, w: tree.w * .86, h: tree.h * .72 }), size = Math.min(lay.size * .92, 124)
  // The guest says it above, and has the basket and the button beside it.
  const say: Area = { ...side, h: side.h * .42 }, low = { y: side.y + side.h * .46, h: side.h * .54 }, guest = Math.min(low.h, side.w * .36), basket = { x: side.x + side.w * .56, y: low.y + low.h * .5, w: side.w * .36, h: low.h * .8 }, give = Math.min(low.h * .5, side.w * .2, 104), rack = grid(Math.max(6, apples), { x: basket.x - basket.w * .42, y: basket.y - basket.h * .42, w: basket.w * .84, h: basket.h * .5 })
  const enough = (n: number) => {
    if (n !== ask.want) { setNo(true); later.after(600, () => setNo(false)); onMiss(); return }
    setGlad(true); onGood()
    if (turn === asks.length - 1) onDone()
    else later.after(PAUSE, () => { setTurn(turn + 1); setPicked([]); setGlad(false) })
  }
  const pick = (i: number) => { if (glad || picked.includes(i)) return; const all = [...picked, i]; setPicked(all); if (easy && all.length === ask.want) enough(all.length) }
  const back = () => { if (!glad) setPicked(picked.slice(0, -1)) }, free = Array.from({ length: apples }, (_, i) => i).find(i => !picked.includes(i))!, button = { x: side.x + side.w * .88, y: low.y + low.h * .5 }
  return (
    <>
      <Hills />
      <svg class="g-tree" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ left: `${tree.x}px`, top: `${tree.y}px`, width: `${tree.w}px`, height: `${tree.h}px` }}><path d="M44 100c3-10 3-20 0-34h12c-3 14-3 24 0 34z" fill="#7a4a20" /><path d="M12 14C22-2 38 4 50 2s30-4 39 11c12 6 11 22 8 31 4 17-3 34-19 35-9 8-20 4-28 3-9 3-20 4-29-3C5 79-2 62 3 46-1 32 1 20 12 14z" fill="#1f9a59" /><path d="M16 17c9-13 23-7 34-9s25-3 34 9c10 6 9 18 7 26 3 14-3 28-16 29-8 6-17 3-25 2-8 2-17 3-25-2C11 72 5 58 9 44 6 33 7 23 16 17z" fill="#33bd74" /></svg>
      <div class="g-say" style={{ left: `${say.x}px`, top: `${say.y}px`, width: `${say.w}px`, height: `${say.h}px`, '--h': `${Math.min(say.h, say.w * .6)}px`, '--long': said(ask).length }} role="img" aria-label={w.wants(said(ask))}>
        <strong>{said(ask)}</strong>
        {ask.how === 'dots' && <span class="g-dots" style={{ '--n': Math.min(5, Math.ceil(ask.want / 2)) }}>{Array.from({ length: ask.want }, (_, i) => <i key={i} data-on={i < picked.length || undefined} />)}</span>}
        {asks.length > 1 && <span class="g-turns">{asks.map((_, i) => <i key={i} data-on={i < turn || (i === turn && glad) || undefined} />)}</span>}
      </div>
      <span class={`g-guest ${no ? 'g-no' : ''}`} style={{ ...at({ x: side.x + side.w * .19, y: low.y + low.h * .5 }, guest), '--figure': `${guest * .9}px` }}><Figure look={nth(turn * 3 + 1)} glad={glad} /></span>
      <button type="button" class="g-basket" aria-label={w.picked} disabled={!picked.length} onClick={back} style={at(basket, basket.w, basket.h)}><svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true"><path d="M8 48h104l-11 46a7 7 0 0 1-7 5H26a7 7 0 0 1-7-5z" fill="#d98a3d" /><path d="M14 64h92M18 79h84" stroke="#a8621f" stroke-width="3.500" /><rect x="2" y="42" width="116" height="11" rx="5.500" fill="#a8621f" /></svg></button>
      {Array.from({ length: apples }, (_, i) => { const k = picked.indexOf(i), there = k < 0 ? lay.at(i) : rack.at(k); return <button type="button" key={i} class="g-apple" aria-label={w.apple} data-placed={k < 0 ? undefined : ''} disabled={k >= 0} onClick={() => pick(i)} style={{ ...at(there, size), '--scale': k < 0 ? 1 : Math.min(1, rack.size / size) }}><Thing name="apple" /></button> })}
      {!easy && <button type="button" class="g-ok" aria-label={w.enough} onClick={() => { if (!glad) enough(picked.length) }} style={at(button, give)}><Pic name="check" size={give * .6} /></button>}
      {hint && !glad && <Hand from={picked.length > ask.want ? basket : picked.length === ask.want ? button : lay.at(free)} to={picked.length < ask.want ? { x: basket.x, y: basket.y } : undefined} />}
    </>
  )
}
export const counting: Game<Counting> = { id: 'counting', make, task: (_, w) => w.counting, end: w => w.thanks, back: ['#8edcff', '#8edcff'], Play }
