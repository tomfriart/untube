/** A smoothie: the fruit is cut into the mixer, the button is held, and the jug is emptied into the glass. */
import { useEffect, useState } from 'preact/hooks'
import type { Cooking } from './cooking'
import { useCut } from './Cutting'
import { boxed, Hold, middleOf, over } from './dish'
import type { Playing } from './game'
import { inside, type Area } from './lay'
import { BITES, Meal } from './Meal'
import { Hand } from './parts'
import { Carry, useEvery, useKept, useNow } from './scene'
import { runs } from './sounds'
import { Glass, JUICE, MixFoot, MixJar } from './treats-drawn'

const WHO = 4, SERVED = 1200, /** Seconds until the glass is full. */ POURS = 1.2, TICK = 60
/** The jug on its foot, and the glass beside it. */
function placesIn(work: Area) { const { x, y, w, h } = inside(work, 1.25), wide = h * .56; return { jar: { x: x + w * .06, y, w: wide, h: h * .7 }, foot: { x: x + w * .06, y: y + h * .69, w: wide, h: h * .28 }, glass: { x: x + w - h * .42, y: y + h * .43, w: h * .385, h: h * .54 } } }
export function PlaySmoothie({ round, box, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Cooking>) {
  const { want, parts, hands } = round, [mixes, setMixes] = useState(false), [mixed, setMixed] = useKept(false, 'mixed'), [poured, pouredNow, setPoured] = useNow(0, 'poured'), [above, setAbove] = useState(false), [eats, setEats] = useState(false)
  const c = useCut({ round, field: box, w, onGood, onMiss, onFull: () => onTurn(1), to: k => middleOf(placesIn(k.work).jar), near: (k, p) => over(p, k.work, 0) }), { k, later, put, full, ask } = c, { jar, foot, glass } = placesIn(k.work), juice = JUICE[[...want].sort((a, b) => b.n - a.n)[0]!.food] ?? '#ffb04a', from = middleOf(jar), to = { x: glass.x + glass.w * .3, y: glass.y }, button = middleOf(foot), done = poured >= 1, flows = above && mixed && !done
  const pour = (by: number) => { if (pouredNow.current >= 1) return; setPoured(Math.min(1, pouredNow.current + by)); if (pouredNow.current >= 1) { onGood(); onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.dish.thirst) }) } }
  useEvery(TICK, () => pour(TICK / 1000 / POURS), flows && hands); useEffect(() => mixes ? runs('mixer') : undefined, [mixes]); useEffect(() => flows ? runs('pour') : undefined, [flows])
  if (eats) return <Meal box={box} w={w} who={WHO} eats="sip" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={left => <span class="ck-whole"><Glass juice={juice} full={left / BITES} /></span>} />
  const inside_ = <MixJar foods={put.flatMap(f => Array.from({ length: parts }, () => f))} juice={juice} full={mixed ? 1 - poured : null} />
  return (
    <>
      <i class="g-counter" aria-hidden="true" style={{ top: `${foot.y + foot.h * .8}px` }} />{k.table && <i class="g-counter g-table" aria-hidden="true" style={{ left: `${k.table.x}px` }} />}
      {c.order(WHO)}
      <span class="ck-pan" aria-hidden="true" style={boxed(foot)}><MixFoot /></span><span class="ck-pan" aria-hidden="true" style={boxed(glass)}><Glass juice={juice} full={poured} /></span>
      {mixed && !done ? <Carry at={from} size={jar.w} high={jar.h} label={w.dish.jug} kind={`ck-jug${flows ? ' ck-tips' : ' ck-calls'}`} onMove={p => setAbove(!!p && over(p, glass, glass.w * .5))} onTap={() => pour(1)} {...(hands && { onStill: () => ask(from, to) })} onDrop={p => { if (!hands && over(p, glass, glass.w * .5)) pour(1) }}>{inside_}</Carry> : <span class={`ck-pan${mixes ? ' ck-mixes' : ''}`} aria-hidden="true" style={boxed(jar)}>{inside_}</span>}
      {full && !mixed && <Hold at={button} size={Math.max(64, foot.h * .8)} label={w.dish.mix} hands={hands} kind="ck-calls" onHold={setMixes} onFull={() => { onGood(); setMixed(true); onTurn(2) }}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14v34M26 28a34 34 0 1 0 48 0" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" /></svg></Hold>}
      {c.things}
      {c.asks ? <Hand {...c.asks} /> : hint && !c.held && !mixes && !above && !done && (!full ? c.hand() : !mixed ? <Hand from={button} /> : <Hand from={from} to={to} />)}
    </>
  )
}
