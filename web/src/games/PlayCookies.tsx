/** Cookies: the dough is rolled, the shapes are pressed out, baked, and iced like in the picture. */
import { useState } from 'preact/hooks'
import { heaps } from './cooking'
import { boxed, Fire, Hold, middleOf, Order, over, Rub, useAsk, useNo } from './dish'
import { Tick } from './Food'
import type { Playing } from './game'
import { grid, inside, near, type Point } from './lay'
import { Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { Carry, useKept, useNow } from './scene'
import { sound, works } from './sounds'
import { Bag, Cookie, Cutter, Dough, Pin } from './treats-drawn'
import { counter, type Cookies, type Icing, type Shape } from './treats'

const WHO = 7, SERVED = 1200, BAKES = 675, COOLS = 1300
interface Pressed { shape: Shape; spot: number; icing?: Icing }
export function PlayCookies({ round, box, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Cookies>) {
  const { want, cutters, icings, hands } = round, later = useLater(), k = counter(box, false), [rolled, rolledNow, setRolled] = useNow(0, 'rolled'), [all, allNow, setAll] = useNow<Pressed[]>([], 'all'), [oven, setOven] = useKept<'' | 'in' | 'out' | 'cool'>('', 'oven'), [eats, setEats] = useState(false), [no, shake] = useNo(later), [asks, ask] = useAsk(later)
  const total = want.reduce((sum, b) => sum + b.n, 0), flat = rolled >= 1, cut = all.length === total, cool = oven === 'cool', done = cool && all.every(c => c.icing), sheet = inside(k.work, Math.min(1.5, Math.max(.7, k.work.w / k.work.h))), mid = middleOf(sheet), edge = Math.min(sheet.w, sheet.h) * .08, spots = grid(total, { x: sheet.x + edge, y: sheet.y + edge, w: sheet.w - 2 * edge, h: sheet.h - 2 * edge }), wide = Math.min(spots.size * .92, 170)
  const things = !cool, lies = grid(things ? cutters.length : icings.length, k.side), size = Math.min(lies.size * .9, 130), wrong = () => { if (shake()) onMiss() }, of = (s: Shape) => want.find(b => b.shape === s), count = (s: Shape, from = all) => from.filter(c => c.shape === s).length
  const roll = (by: number) => { if (rolledNow.current >= 1) return; setRolled(Math.min(1, rolledNow.current + by)); works('towel'); if (rolledNow.current >= 1) { onGood(); onTurn(1) } }
  /** Where it is let go, or at the first free place. */
  const press = (shape: Shape, p?: Point) => {
    const now = allNow.current; if (rolledNow.current < 1 || now.length >= total) return
    if (count(shape, now) >= (of(shape)?.n ?? 0)) { wrong(); return }
    const free = Array.from({ length: total }, (_, i) => i).filter(i => !now.some(c => c.spot === i)), spot = p ? free.reduce((a, b) => near(spots.at(b), p) < near(spots.at(a), p) ? b : a) : free[0]!
    setAll([...now, { shape, spot }]); sound('plop'); onGood(); if (allNow.current.length === total) onTurn(2)
  }
  const bake = () => { onGood(); setOven('in'); later.after(BAKES, () => { setOven('out'); sound('ding') }); later.after(BAKES + COOLS, () => { setOven('cool'); onTurn(3) }) }
  const coat = (which: (c: Pressed) => boolean, icing: Icing) => { const now = allNow.current, c = now.find(c => !c.icing && of(c.shape)!.icing === icing && which(c)); if (!c) return false; setAll(now.map(x => x === c ? { ...c, icing } : x)); sound('foam'); onGood(); if (allNow.current.every(x => x.icing)) { onEarn(); later.after(SERVED, () => { setEats(true); onSay(w.cooking.eat) }) } return true }
  const under = (p: Point) => (c: Pressed) => near(spots.at(c.spot), p) < wide * .55
  if (eats) return <Meal box={box} w={w} who={WHO} eats="crisp" hands={hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} pieces={plate => { const in_ = grid(total, { x: plate * .12, y: plate * .12, w: plate * .76, h: plate * .76 }); return all.map(c => ({ at: in_.at(c.spot), size: in_.size * .94, grip: in_.at(c.spot), draw: <Cookie shape={c.shape} icing={c.icing} baked /> })) }} />
  const row = heaps(want.map(b => b.n), { w: k.card.w - 24, h: k.card.h - 24 }), cell = Math.min(row.size, 104), short = want.find(b => count(b.shape) < b.n), bare = all.find(c => !c.icing), hot: Point = { x: Math.min(k.work.x + k.work.w - 46, sheet.x + sheet.w * .94), y: Math.min(k.work.y + k.work.h - 46, sheet.y + sheet.h * .92) }, heat = Math.max(72, Math.min(108, sheet.w * .24))
  return (
    <>
      <i class="g-counter ck-cloth" aria-hidden="true" style={{ top: `${k.work.y + k.work.h * .3}px` }} />
      <Order k={k} cell={cell} no={no} glad={done} who={WHO}><div class="g-heaps" style={{ gridTemplateColumns: `repeat(${row.cols}, auto)` }}>{want.map(b => { const there = cool ? all.filter(c => c.shape === b.shape && c.icing).length : count(b.shape); return <span key={b.shape} class="g-heap" role="img" aria-label={`${w.dish.shape[b.shape]}, ${w.dish.icing[b.icing]}: ${b.n}`}>{Array.from({ length: b.n }, (_, i) => <span key={i} data-on={i < there || undefined}><Cookie shape={b.shape} icing={b.icing} baked />{i < there && <Tick />}</span>)}</span> })}</div></Order>
      {oven ? <i class="ck-tray" aria-hidden="true" style={boxed(sheet)} /> : <span class="ck-dough" aria-hidden="true" style={{ ...boxed(sheet), scale: `${.42 + .58 * rolled}` }}><Dough /></span>}
      <div class={oven && !cool ? 'ck-bakes' : ''}>{all.map(c => <span key={c.spot} data-cookie={c.shape} class="ck-spot" aria-hidden="true" style={at(spots.at(c.spot), wide)}><Cookie shape={c.shape} icing={c.icing} baked={oven === 'out' || cool} /></span>)}</div>
      {!flat && <Rub at={sheet} far={sheet.w * 5} label={w.dish.roll} onPart={roll} {...(hands && { onStill: () => ask({ x: mid.x, y: mid.y - sheet.h * .3 }, { x: mid.x, y: mid.y + sheet.h * .3 }) })}><span class="ck-pin" style={{ translate: `0 ${Math.sin(rolled * 22) * 60}%` }}><Pin /></span></Rub>}
      {flat && !cut && cutters.map((s, i) => <Carry key={s} at={lies.at(i)} size={size} label={w.dish.shape[s]} kind="ck-cutter" onTap={() => press(s)} {...(hands && { onStill: () => ask(lies.at(i), mid) })} onDrop={p => { if (over(p, sheet)) press(s, p) }}><Cutter shape={s} /></Carry>)}
      {cut && !oven && <Hold at={hot} size={heat} label={w.cooking.bake} hands={hands} kind="ck-calls" onFull={bake}><Fire /></Hold>}
      {cool && !done && icings.map((c, i) => <Carry key={c} at={lies.at(i)} size={size} label={w.dish.icing[c]} kind="ck-bag" onMove={p => { if (p) coat(under(p), c) }} onTap={() => { if (!coat(() => true, c)) wrong() }} {...(hands && { onStill: () => ask(lies.at(i), mid) })} onDrop={p => { if (allNow.current.some(x => !x.icing && under(p)(x) && of(x.shape)!.icing !== c)) wrong() }}><Bag icing={c} /></Carry>)}
      {asks ? <Hand {...asks} /> : hint && (!flat ? <Hand from={{ x: mid.x, y: mid.y - sheet.h * .3 }} to={{ x: mid.x, y: mid.y + sheet.h * .3 }} /> : !cut ? short && <Hand from={lies.at(cutters.indexOf(short.shape))} to={mid} /> : !oven ? <Hand from={hot} /> : cool && bare && <Hand from={lies.at(icings.indexOf(of(bare.shape)!.icing))} to={spots.at(bare.spot)} />)}
    </>
  )
}
