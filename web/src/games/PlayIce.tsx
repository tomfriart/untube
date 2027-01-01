/** Ice cream: ball after ball out of the tubs, in the order of the picture, and something shaken over it. */
import { Fragment } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { around, boxed, middleOf, Order, over, Peek, Rub, useAsk, useHides, useNo } from './dish'
import type { Playing } from './game'
import { grid, inside, type Point } from './lay'
import { BITES, Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { Carry, useNow } from './scene'
import { sound, works } from './sounds'
import { useTake } from './take'
import { Ball, Cone, highOf, Jar, Tub } from './treats-drawn'
import { counter, type Flavour, type IceCream, type Strew } from './treats'

const WHO = 6, SERVED = 1200, TAPPED = 1 / 3
export function PlayIce({ round, box, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<IceCream>) {
  const { scoops, tubs, strew, jars, hands } = round, later = useLater(), k = counter(box, true), [put, putNow, setPut] = useNow(0, 'put'), [dug, dugNow, setDug] = useNow<{ f: Flavour; part: number } | null>(null, 'dug'), [strewn, strewnNow, setStrewn] = useNow(0, 'strewn'), [pours, setPours] = useState<Strew | null>(null), [eats, setEats] = useState(false), [no, shake] = useNo(later), [asks, ask] = useAsk(later), [open, look] = useHides(round.hides, later), last = useRef<Point | null>(null)
  const n = scoops.length, full = put === n, done = strewn >= 1, cone = inside(k.work, 100 / highOf(n)), mid = middleOf(k.work), lies = grid(full ? jars.length : tubs.length, k.side), size = Math.min(lies.size * .94, 170), wrong = () => { if (shake()) onMiss() }
  const land = (f: Flavour) => {
    if (putNow.current >= n) return
    if (scoops[putNow.current] !== f) { wrong(); return }
    setPut(putNow.current + 1); setDug(null); sound('plop'); onGood(); if (putNow.current === n) onTurn(1)
  }
  const dig = (f: Flavour, by: number) => { const was = dugNow.current?.f === f ? dugNow.current.part : 0; if (was < 1) { setDug({ f, part: Math.min(1, was + by) }); works('towel') } }
  const pour = (j: Strew, by: number) => {
    if (strewnNow.current >= 1) return
    if (j !== strew) { wrong(); return }
    setStrewn(Math.min(1, strewnNow.current + by)); works('shaker'); if (strewnNow.current < 1) return
    onGood(); onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.cooking.eat) })
  }
  /** A jar only gives something while it moves above the ice. */
  const above = (j: Strew, p: Point | null) => {
    const on = !!p && over(p, k.work), was = last.current; last.current = on ? p : null; setPours(on ? j : null)
    if (on && was) pour(j, Math.hypot(p.x - was.x, p.y - was.y) / (Math.min(box.w, box.h) * 1.4))
  }
  const tub = useTake<Flavour>({ onTap: land, onDrop: (f, p) => { if (over(p, k.work)) land(f) } })
  if (eats) return <Meal box={box} w={w} who={WHO} eats="lick" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={left => <span class="ck-whole"><Cone scoops={scoops.slice(0, Math.ceil(n * left / BITES))} of={n} strew={strew} part={1} /></span>} />
  const next = lies.at(full ? jars.indexOf(strew) : tubs.indexOf(scoops[put]!)), top = { x: mid.x, y: cone.y + cone.h * .25 }, ready = !!dug && dug.part >= 1
  return (
    <>
      <i class="g-counter ck-cloth" aria-hidden="true" style={{ top: `${cone.y + cone.h * .8}px` }} />
      <Order k={k} no={no} glad={full} who={WHO}>{open || full ? <Cone scoops={scoops} strew={strew} part={1} label={[...scoops.map(f => w.dish.flavour[f]), w.dish.jar[strew]].join(', ')} /> : <Peek w={w} onLook={look} />}</Order>
      <div class="ck-plate" style={boxed(cone)}><Cone scoops={scoops.slice(0, put)} of={n} strew={strew} part={strewn} stands /></div>
      {!full && tubs.map((f, i) => { const p = lies.at(i), name = w.dish.flavour[f], has = ready && dug.f === f, ball = { x: p.x, y: p.y - size * .16 }; return hands ? <Fragment key={f}>
        <Rub at={around(p, size)} far={size * 5} label={`${w.dish.dig}: ${name}`} off={has} onPart={by => dig(f, by)} onStill={() => ask({ x: p.x - size * .3, y: p.y }, { x: p.x + size * .3, y: p.y })}><Tub f={f} dug={has ? 0 : dug?.f === f ? dug.part : 0} /></Rub>
        {has && <Carry at={ball} size={size * .7} label={name} kind="ck-ball" onTap={() => land(f)} onStill={() => ask(ball, top)} onDrop={q => { if (over(q, k.work)) land(f) }}><Ball f={f} /></Carry>}
      </Fragment> : <button type="button" key={f} class="ck-tub" aria-label={name} style={at(p, size)} {...tub.from(f)}><Tub f={f} dug={0} /></button> })}
      {tub.held && <span ref={tub.copy} class="g-copy" aria-hidden="true" style={at(tub.held.at, size * .7)}><Ball f={tub.held.what} /></span>}
      {full && !done && jars.map((j, i) => <Carry key={j} at={lies.at(i)} size={size} label={w.dish.jar[j]} kind={`ck-jar${pours === j ? ' ck-pours' : ''}`} onMove={p => above(j, p)} onTap={() => pour(j, TAPPED)} {...(hands && { onStill: () => ask(lies.at(i), top) })} onDrop={p => { if (!hands && over(p, k.work)) pour(j, 1) }}><Jar of={j} /></Carry>)}
      {asks ? <Hand {...asks} /> : hint && !done && !tub.held && !pours && (hands && !full && !(ready && dug.f === scoops[put]) ? <Hand from={{ x: next.x - size * .3, y: next.y }} to={{ x: next.x + size * .3, y: next.y }} /> : <Hand from={next} to={top} />)}
    </>
  )
}
