/** Fruit on a stick: the order shows how it begins, and the child finds out how it goes on. */
import { useState } from 'preact/hooks'
import { boxed, middleOf, Order, over, useAsk, useNo } from './dish'
import { Slice } from './Food'
import type { Playing } from './game'
import { grid, inside, type Area } from './lay'
import { BITES, Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { useNow } from './scene'
import { sound } from './sounds'
import { useTake } from './take'
import { counter, type Skewer } from './treats'
import type { Food } from './cooking'

const WHO = 5, SERVED = 1200, /** For the point and the ring at the ends. */ ENDS = 1.1
/** So wide is one with so many pieces, for a height of 1. */
const long = (n: number) => n * .86 + ENDS
/** `asks`: after what lies there comes a question mark. */
function Stick({ foods, of, area, asks, label }: { foods: readonly Food[]; of: number; area: Area; asks?: boolean; label?: string }) {
  const lies = area.w >= area.h, box = inside(area, lies ? long(of) : 1 / long(of)), size = lies ? box.h : box.w, step = size * .86, first = size * (ENDS / 2 + .43), y = (i: number) => lies ? { x: first + i * step, y: size / 2 } : { x: size / 2, y: box.h - first - i * step }
  return <span class="ck-stick" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })} style={boxed(box)}><i class="ck-wood" data-lies={lies ? '' : undefined} />{foods.map((f, i) => <span key={i} data-fruit={f} class="ck-spot ck-new" style={at(y(i), size * .94)}><Slice name={f} /></span>)}{asks && foods.length < of && <b class="ck-spot" style={{ ...at(y(foods.length), size * .9), fontSize: `${size * .62}px` }}>?</b>}</span>
}
export function PlaySkewer({ round, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Skewer>) {
  const { want, shown, shelf, hands } = round, later = useLater(), k = counter(box, true), [put, putNow, setPut] = useNow(0, 'put'), [eats, setEats] = useState(false), [no, shake] = useNo(later), [asks, ask] = useAsk(later)
  const n = want.length, full = put === n, lies = grid(shelf.length, k.side), size = Math.min(lies.size * .9, 140), to = middleOf(k.work), card: Area = { x: 10, y: 10, w: k.card.w - 20, h: k.card.h - 20 }
  const slide = (f: Food) => {
    if (putNow.current >= n) return
    if (want[putNow.current] !== f) { if (shake()) onMiss(); return }
    setPut(putNow.current + 1); sound('plop'); onGood(); if (putNow.current === n) { onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.cooking.eat) }) }
  }
  const { held, from, copy } = useTake<Food>({ onTap: slide, onDrop: (f, p) => { if (over(p, k.work)) slide(f) }, ...(hands && { onStill: (f: Food) => ask(lies.at(shelf.indexOf(f)), to) }) })
  if (eats) return <Meal box={box} w={w} who={WHO} eats="munch" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={(left, size) => <Stick foods={want.slice(0, Math.ceil(n * left / BITES))} of={n} area={{ x: 0, y: 0, w: size, h: size * .999 }} />} />
  return (
    <>
      <i class="g-counter ck-cloth" aria-hidden="true" style={{ top: `${k.work.y + k.work.h * .5}px` }} />
      <Order k={k} no={no} glad={full} who={WHO}><Stick foods={want.slice(0, shown)} of={Math.min(n, shown + 1)} area={card} asks label={want.slice(0, shown).map(f => w.food[f]).join(', ')} /></Order>
      <i class="ck-tray" aria-hidden="true" style={boxed(k.work)} /><Stick foods={want.slice(0, put)} of={n} area={{ x: k.work.x + 14, y: k.work.y + 14, w: k.work.w - 28, h: k.work.h - 28 }} />
      {!full && shelf.map((f, i) => <button type="button" key={f} class="ck-tub" aria-label={w.food[f]} style={at(lies.at(i), size)} {...from(f)}><Slice name={f} /></button>)}
      {held && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, size)}><Slice name={held.what} /></span>}
      {asks ? <Hand {...asks} /> : hint && !held && !full && <Hand from={lies.at(shelf.indexOf(want[put]!))} to={to} />}
    </>
  )
}
