/** A burger: the meat is fried on both sides, and everything is laid on the bun in the order of the picture. */
import { useState } from 'preact/hooks'
import { boxed, middleOf, Order, over, Peek, useAsk, useHides, useNo } from './dish'
import { Frying, panIn, useFry } from './Frying'
import type { Playing } from './game'
import { grid, inside } from './lay'
import { BITES, Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { Carry, useNow } from './scene'
import { sound } from './sounds'
import { useTake } from './take'
import { Bun, Fried, LayerOf, Stack, tallOf } from './treats-drawn'
import { counter, twice, type Burger, type Layer } from './treats'

const WHO = 0, SERVED = 1200
const fries = (l: Layer) => l === 'patty' || l === 'egg'
export function PlayBurger({ round, box, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Burger>) {
  const { layers, shelf, hands } = round, later = useLater(), k = counter(box, true), [pan, plate] = twice(k.work), [put, putNow, setPut] = useNow(0, 'put'), [closed, closedNow, setClosed] = useNow(false), [eats, setEats] = useState(false), [no, shake] = useNo(later), [asks, ask] = useAsk(later), [open, look] = useHides(round.hides, later)
  const full = put === layers.length
  const p = panIn(pan), stack = inside(plate, 120 / tallOf(layers)), on = middleOf(plate), lies = grid(full ? 1 : shelf.length, k.side), size = Math.min(lies.size * .94, full ? 190 : 150)
  const lay = () => { setPut(putNow.current + 1); sound('plop'); onGood(); if (putNow.current === layers.length) onTurn(1) }
  const f = useFry<Layer>(lay), goal = (l: Layer) => fries(l) ? p.hob : on
  const take = (l: Layer) => {
    if (putNow.current >= layers.length) return
    // What is in the pan is next.
    if (f.busy()) { ask(p.hob, f.ready ? on : p.up); return }
    if (layers[putNow.current] !== l) { if (shake()) onMiss(); return }
    if (fries(l)) f.lay(l); else lay()
  }
  const close = () => { if (closedNow.current) return; setClosed(true); sound('plop'); onGood(); onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.cooking.eat) }) }
  const { held, from, copy } = useTake<Layer>({ onTap: take, onDrop: (l, q) => { if (over(q, k.work)) take(l) }, ...(hands && { onStill: (l: Layer) => ask(lies.at(shelf.indexOf(l)), goal(l)) }) })
  if (eats) return <Meal box={box} w={w} who={WHO} eats="munch" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={left => <span class="ck-whole" style={{ scale: `${.4 + .6 * left / BITES}` }}><Stack layers={layers} lid /></span>} />
  const next = full ? lies.at(0) : lies.at(shelf.indexOf(layers[put]!))
  return (
    <>
      <i class="g-counter ck-cloth" aria-hidden="true" style={{ top: `${k.work.y + k.work.h * .5}px` }} />
      <Order k={k} no={no} glad={full} who={WHO}>{open || full ? <Stack layers={layers} lid apart={7} label={layers.map(l => w.dish.layer[l]).join(', ')} /> : <Peek w={w} onLook={look} />}</Order>
      <Frying f={f} pan={p} plate={plate} hands={hands} w={w} ask={ask} to={on}>{(l, heat) => <Fried of={l} heat={heat} />}</Frying>
      <div class="ck-plate" style={boxed(stack)}><Stack layers={layers.slice(0, put)} of={layers} lid={closed} /></div>
      {!full && shelf.map((l, i) => <button type="button" key={l} class="ck-tub" aria-label={w.dish.layer[l]} style={at(lies.at(i), size)} {...from(l)}><LayerOf of={l} /></button>)}
      {full && !closed && <Carry at={next} size={size} label={w.dish.bun} kind="ck-calls" onTap={close} {...(hands && { onStill: () => ask(next, on) })} onDrop={q => { if (over(q, plate)) close() }}><Bun /></Carry>}
      {held && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, size)}><LayerOf of={held.what} /></span>}
      {asks ? <Hand {...asks} /> : hint && !held && !closed && (f.fry ? f.hot && <Hand from={p.hob} to={f.ready ? on : p.up} /> : <Hand from={next} to={full ? on : goal(layers[put]!)} />)}
    </>
  )
}
