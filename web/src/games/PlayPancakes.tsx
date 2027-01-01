/** Pancakes: the batter is poured, turned and stacked, and then the fruit is counted out on top. */
import { useEffect, useState } from 'preact/hooks'
import { heaps, PAIR, type Food } from './cooking'
import { boxed, Counted, middleOf, Order, over, useAsk, useNo } from './dish'
import { Slice } from './Food'
import { Frying, panIn, useFry } from './Frying'
import type { Playing } from './game'
import { grid, inside } from './lay'
import { BITES, Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { Carry, useEvery, useNow } from './scene'
import { runs, sound } from './sounds'
import { useTake } from './take'
import { Batter, Cakes, cakesHigh, Jug } from './treats-drawn'
import { counter, twice, type Pancakes } from './treats'

const WHO = 2, SERVED = 1200, /** Seconds until there is enough in the pan. */ POURS = 1.2, TICK = 60
export function PlayPancakes({ round, box, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Pancakes>) {
  const { stack, want, shelf, hands } = round, later = useLater(), k = counter(box, false), [pan, plate] = twice(k.work), [laid, laidNow, setLaid] = useNow(0, 'laid'), [tops, topsNow, setTops] = useNow<Food[]>([], 'tops'), [batter, batterNow, setBatter] = useNow(0, 'batter'), [above, setAbove] = useState(false), [eats, setEats] = useState(false), [no, shake] = useNo(later), [asks, ask] = useAsk(later)
  const p = panIn(pan), on = middleOf(plate), full = laid === stack, has = (f: Food) => tops.filter(t => t === f).length, misses = want.find(a => has(a.food) < a.n), lies = grid(full ? shelf.length : 1, k.side), size = Math.min(lies.size * .92, full ? 130 : 190), dish = inside(plate, 160 / cakesHigh(stack))
  const f = useFry<'cake'>(() => { setLaid(laidNow.current + 1); sound('plop'); onGood(); if (laidNow.current === stack) onTurn(1) }), flows = above && !f.fry && !full
  const pour = (by: number) => { if (f.busy() || laidNow.current >= stack) return; setBatter(Math.min(1, batterNow.current + by)); if (batterNow.current >= 1) { setBatter(0); f.lay('cake') } }
  useEvery(TICK, () => pour(TICK / 1000 / POURS), flows && hands); useEffect(() => flows ? runs('pour') : undefined, [flows])
  const top = (food: Food) => {
    const now = topsNow.current, asked = want.find(a => a.food === food)?.n ?? 0
    if (now.length >= want.reduce((sum, a) => sum + a.n, 0)) return
    if (now.filter(t => t === food).length >= asked) { if (shake()) onMiss(); return }
    setTops([...now, food]); sound('plop'); onGood(); if (want.every(a => topsNow.current.filter(t => t === a.food).length === a.n)) { onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.cooking.eat) }) }
  }
  const { held, from, copy } = useTake<Food>({ onTap: top, onDrop: (food, q) => { if (over(q, plate)) top(food) }, ...(hands && { onStill: (food: Food) => ask(lies.at(shelf.indexOf(food)), on) }) })
  if (eats) return <Meal box={box} w={w} who={WHO} eats="munch" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={left => <span class="ck-whole" style={{ scale: `${.4 + .6 * left / BITES}` }}><Cakes n={stack} tops={tops} /></span>} />
  const inner = { w: k.card.w - 20, h: k.card.h - 26 }, beside = inner.w > inner.h * 1.3, cell = Math.min(64, heaps(want.map(() => PAIR), beside ? { w: inner.w * .58, h: inner.h } : { w: inner.w, h: inner.h * .5 }).size), jug = lies.at(0), next = misses && lies.at(shelf.indexOf(misses.food))
  return (
    <>
      <i class="g-counter ck-cloth" aria-hidden="true" style={{ top: `${k.work.y + k.work.h * .5}px` }} />
      <Order k={k} cell={cell} no={no} glad={full} who={WHO}><div class="ck-order" style={{ gridTemplate: beside ? '1fr / 4fr 6fr' : '1fr 1fr / 1fr' }}><Cakes n={stack} label={`${w.dish.pancakes}: ${stack}`} /><div class="g-heaps" style={{ gridTemplateColumns: `repeat(${heaps(want.map(() => PAIR), beside ? { w: inner.w * .58, h: inner.h } : { w: inner.w, h: inner.h * .5 }).cols}, auto)` }}>{want.map(a => <Counted key={a.food} a={a} w={w} tick={has(a.food) === a.n}><Slice name={a.food} /></Counted>)}</div></div></Order>
      <Frying f={f} pan={p} plate={plate} hands={hands} w={w} ask={ask} to={on}>{(_, heat) => <Batter heat={heat} />}</Frying>
      {batter > 0 && <span class="ck-pan" aria-hidden="true" style={at(p.hob, p.wide)}><Batter part={batter} heat={0} /></span>}
      <div class="ck-plate" style={boxed(dish)}><Cakes n={laid} of={stack} tops={tops} /></div>
      {!full && <Carry at={jug} size={size} label={w.dish.batter} kind={`ck-jug${flows ? ' ck-pours' : ''}`} off={!!f.fry} onMove={q => setAbove(!!q && over(q, p.all, 0))} onTap={() => pour(1)} {...(hands && { onStill: () => ask(jug, p.hob) })} onDrop={q => { if (!hands && over(q, p.all)) pour(1) }}><Jug /></Carry>}
      {full && misses && shelf.map((food, i) => <button type="button" key={food} class="ck-tub" aria-label={w.food[food]} style={at(lies.at(i), size)} {...from(food)}><Slice name={food} /></button>)}
      {held && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, size)}><Slice name={held.what} /></span>}
      {asks ? <Hand {...asks} /> : hint && !held && !above && (f.fry ? f.hot && <Hand from={p.hob} to={f.ready ? on : p.up} /> : full ? next && <Hand from={next} to={on} /> : <Hand from={jug} to={p.hob} />)}
    </>
  )
}
