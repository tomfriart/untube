/** Shopping: from the shelves into the basket, over the beam, and paying by laying down coins. */
import { nth } from '../kids/looks'
import { Tick } from './Food'
import type { Game, Playing } from './game'
import { Bag, Basket, Goods, Money } from './Goods'
import type { Area, Point } from './lay'
import { Hand, useLater } from './parts'
import { Carry, Friend, Tap, useNow } from './scene'
import { layShop, layTill, make, MOST, OWN, worth, type Coin, type Shop, type Ware } from './shop'
import './shop.css'
import { sound } from './sounds'
import type { Words } from './words'

/** One looks at the full basket; at the last thing in the bag; and at who says thank you. After so many times wrong there are places for the coins. */
const LOOKS = 1000, BAGS = 700, THANKS = 1500, HELPS = 2
const box_ = ({ x, y, w, h }: Area) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }), mid = ({ x, y, w, h }: Area): Point => ({ x: x + w / 2, y: y + h / 2 }), within = (p: Point, a: Area, more = 14) => p.x > a.x - more && p.x < a.x + a.w + more && p.y > a.y - more && p.y < a.y + a.h + more
const nameOf = (w: Words, what: Ware) => (OWN as readonly string[]).includes(what) ? w.shop.ware[what as typeof OWN[number]] : what in w.thing ? w.thing[what as keyof Words['thing']] : w.food[what as keyof Words['food']]

function Play(p: Playing<Shop>) {
  const { round, w, onEarn, onSay, onDone } = p, later = useLater(), [till, , setTill] = useNow(false, 'till')
  const full = () => { if (!round.pay) onEarn(); later.after(LOOKS, () => { setTill(true); onSay(w.shop.beam) }) }
  return till ? <Till {...p} onDone={onDone} /> : <Shelves {...p} onFull={full} />
}

function Shelves({ round, box, w, hint, idle, onGood, onMiss, onSay, onFull }: Playing<Shop> & { onFull: () => void }) {
  const t = w.shop, later = useLater(), lay = layShop(box, round), { list, shelf, turns } = round, [taken, takenNow, setTaken] = useNow<Ware[]>([], 'taken'), [no, , setNo] = useNow(-1), [over, , setOver] = useNow(false, 'over')
  const got = (what: Ware) => takenNow.current.filter(x => x === what).length, all = worth(list.map(x => x.n)), ready = taken.length === all
  const take = (i: number) => {
    const what = shelf[i]!, wish = list.find(x => x.what === what); if (takenNow.current.length === all) return
    if (turns) setOver(true)
    if (!wish || got(what) >= wish.n) { setNo(-1); requestAnimationFrame(() => setNo(i)); later.after(500, () => setNo(-1), true); onSay(wish ? t.enough : t.not); onMiss(); return }
    setTaken([...takenNow.current, what]); sound('plop'); onSay(''); onGood()
    if (takenNow.current.length === all) { setOver(false); onFull() }
  }
  const { basket } = lay, small = Math.min(basket.w * .3, basket.h * .44), inBasket = (k: number): Point => ({ x: basket.x + basket.w * (.2 + .15 * (k % 5)) + (k > 4 ? basket.w * .07 : 0), y: basket.y + basket.h * (k > 4 ? .24 : .36) })
  const next = shelf.findIndex(x => list.some(y => y.what === x && got(x) < y.n))
  const paper = <>{list.map(({ what, n }) => { const have = got(what); return (
    <span key={what} class="shop-wish" data-what={what} data-n={n} data-got={have} data-done={have >= n ? '' : undefined}><span><Goods name={what} />{have >= n && <Tick />}</span>{list.some(x => x.n > 1) && <b><em>{n}</em><small>{Array.from({ length: n }, (_, k) => <i key={k} data-on={k < have ? '' : undefined} />)}</small></b>}</span>
  ) })}<span class="shop-back" aria-hidden="true">?</span></>
  const look = { class: 'shop-list', 'data-over': over ? '' : undefined, 'aria-label': `${t.list}: ${over ? '?' : list.map(x => `${x.n} ${nameOf(w, x.what)}`).join(', ')}`, style: { ...box_(lay.list), '--cols': lay.cols, '--pic': `${lay.pic}px` } }
  return (
    <div class="act-all">
      <span class="shop-floor" aria-hidden="true" /><span class="shop-rack" aria-hidden="true" style={box_(lay.rack)} />
      {lay.rows.map(y => <span key={y} class="shop-plank" aria-hidden="true" style={{ left: `${lay.rack.x}px`, width: `${lay.rack.w}px`, top: `${y + lay.size * .5}px` }} />)}
      {turns ? <button type="button" {...look} onClick={() => setOver(!over)}>{paper}</button> : <div role="img" {...look}>{paper}</div>}
      <span class="shop-holds" role="img" aria-label={`${t.basket}: ${taken.length}`} style={box_(basket)}><Basket part="back" /></span>
      {[...taken.keys()].sort((a, b) => Number(b > 4) - Number(a > 4)).map(k => { const what = taken[k]!, to = inBasket(k), from = lay.at(shelf.indexOf(what)); return <span key={k} class="shop-in" aria-hidden="true" style={{ left: `${to.x - small / 2}px`, top: `${to.y - small / 2}px`, width: `${small}px`, height: `${small}px`, '--dx': `${from.x - to.x}px`, '--dy': `${from.y - to.y}px` }}><Goods name={what} /></span> })}
      <span class="shop-holds" aria-hidden="true" style={box_(basket)}><Basket part="front" /></span>
      {shelf.map((what, i) => <Carry key={what} name={what} at={lay.at(i)} size={lay.size} kind={`shop-ware ${no === i ? 'g-no' : ''}`} label={nameOf(w, what)} off={ready} onDrop={q => { if (within(q, basket, 24)) take(i) }} onTap={() => take(i)}><Goods name={what} /></Carry>)}
      {!ready && next >= 0 && (hint ? <Hand from={lay.at(next)} to={mid(basket)} /> : idle && <Hand from={turns && over ? mid(lay.list) : lay.at(next)} />)}
    </div>
  )
}

function Till({ round, box, w, hint, idle, onGood, onMiss, onSign, onDone, onSay, onEarn }: Playing<Shop>) {
  const t = w.shop, later = useLater(), { pay } = round, things = round.list.flatMap(({ what, n, price }) => Array.from({ length: n }, () => ({ what, price }))), lay = layTill(box, things.length, pay?.coins.length ?? 1)
  const [over, overNow, setOver] = useNow<number[]>([], 'scanned'), [paying, , setPaying] = useNow(false, 'paying'), [laid, laidNow, setLaid] = useNow<Coin[]>([], 'laid'), [misses, missesNow, setMisses] = useNow(0, 'misses'), [paid, paidNow, setPaid] = useNow(false), [no, , setNo] = useNow(false), told = useNow(false, 'told')
  const asks = pay?.adds ? t.together : t.pay
  const thanks = () => { setPaid(true); onSay(t.thanks); later.after(THANKS, () => onDone()) }
  const scan = (i: number) => {
    if (overNow.current.includes(i)) return
    setOver([...overNow.current, i]); sound('beep'); onGood()
    if (overNow.current.length === things.length) later.after(BAGS, () => { if (!pay) { thanks(); return } setPaying(true); onSay(asks) })
  }
  const right = () => { onGood(); onEarn(); thanks() }
  const put = (coin: Coin) => {
    if (paidNow.current) return
    if (laidNow.current.length >= (pay!.slots ? pay!.total : MOST)) { onSay(t.full); return }
    setLaid([...laidNow.current, coin]); sound('coin'); onSay(asks)
    if (pay!.slots && laidNow.current.length === pay!.total) right()
  }
  const back = (i: number) => { if (!paidNow.current) { setLaid(laidNow.current.filter((_, k) => k !== i)); onSay(asks) } }
  const give = () => {
    if (paidNow.current) return
    const sum = worth(laidNow.current), good = sum === pay!.total
    // The number that is shown was counted, once for each time one plays.
    if (!told[1].current && !pay!.adds) { told[2](true); if (!hint) onSign(`${pay!.total}`, 'know', good) }
    if (good) { right(); return }
    setNo(true); later.after(500, () => setNo(false), true); setMisses(missesNow.current + 1); onSay(sum < pay!.total ? t.little : t.much); onMiss()
  }
  const prices = over.map(i => things[i]!.price), last = things[over.at(-1)!], left = pay ? pay.total - worth(laid) : 0, slots = pay && pay.coins.length === 1 && (pay.slots || misses >= HELPS) ? pay.total : 0, wants = pay?.coins.filter(c => c <= left).at(-1), next = things.findIndex((_, i) => !over.includes(i))
  const inBag = (k: number): Point => ({ x: lay.bag.x + lay.bag.w * (.3 + .2 * (k % 3)), y: lay.bag.y + lay.bag.h * .42 }), front = Math.min(lay.bag.h, lay.bag.w * 1.15), bag = { ...lay.bag, y: lay.bag.y + (lay.bag.h - front) / 2, h: front }
  return (
    <div class="act-all">
      <span class="shop-wall" aria-hidden="true" style={{ height: `${lay.counter}px` }} />
      <span class="shop-clerk" data-glad={paid ? '' : undefined} data-no={no ? '' : undefined} aria-hidden="true" style={{ left: `${lay.clerk.x - lay.clerk.size / 2}px`, top: `${lay.clerk.y - lay.clerk.size / 2}px` }}><Friend look={nth(round.shelf.length + things.length)} size={lay.clerk.size} glad={paid} /></span>
      <span class="shop-counter" aria-hidden="true" style={{ top: `${lay.counter}px` }} />
      <p class="shop-shows" data-total={pay?.total} data-paid={paid ? '' : undefined} aria-live="polite" style={{ ...box_(lay.shows), fontSize: `${Math.min(lay.shows.h * .62, pay?.adds ? lay.shows.w / (things.length * 4 + 3) * 1.75 : lay.shows.w * .34)}px` }}>
        {!pay ? last ? <span class="shop-last" key={over.length}><Goods name={last.what} /></span> : null : pay.adds ? `${prices.join(' + ')}${paying ? ` = ${paid ? pay.total : '?'}` : ''}` : <>{worth(prices)}<span class="shop-euro">€</span></>}{paid && <Tick />}
      </p>
      {!paying ? <>
        <span class="shop-belt" aria-hidden="true" style={box_(lay.belt)} /><span class="shop-beam" data-lies={lay.wide ? undefined : ''} aria-hidden="true" style={box_(lay.beam)}><i key={over.length} data-on={over.length ? '' : undefined} /></span>
        <span class="shop-holds" aria-hidden="true" style={box_(bag)}><Bag part="back" /></span>
        {things.map(({ what, price }, i) => { const k = over.indexOf(i); return <Carry key={i} name={what} at={k < 0 ? lay.at(i) : { ...inBag(k), y: bag.y + bag.h * .4 }} size={lay.size} scale={k < 0 ? 1 : .62} kind="shop-buy" label={pay ? `${nameOf(w, what)}, ${t.coin(price)}` : nameOf(w, what)} off={k >= 0} onDrop={q => { if (lay.wide ? q.x > lay.beam.x : q.y > lay.beam.y) scan(i) }} onTap={() => scan(i)}><Goods name={what} />{pay && k < 0 && <b class="shop-tag">{price}</b>}</Carry> })}
        <span class="shop-holds front" aria-hidden="true" style={box_(bag)}><Bag part="front" /></span>
        {(hint || idle) && next >= 0 && <Hand from={lay.at(next)} to={mid(lay.bag)} />}
      </> : <>
        <span class="shop-tray" aria-hidden="true" data-no={no ? '' : undefined} style={box_(lay.tray)} />
        {Array.from({ length: slots }, (_, i) => { const q = lay.coinAt(i); return <i key={i} class="shop-slot" aria-hidden="true" style={{ left: `${q.x - lay.coin / 2}px`, top: `${q.y - lay.coin / 2}px`, width: `${lay.coin}px`, height: `${lay.coin}px` }} /> })}
        {laid.map((c, i) => <Tap key={i} at={lay.coinAt(i)} size={lay.coin} kind="shop-coin" label={`${t.coin(c)}, ${t.back}`} off={paid || pay!.slots} onTap={() => back(i)}><Money of={c} /></Tap>)}
        {pay!.coins.map((c, k) => <Carry key={c} at={lay.pileAt(k)} size={lay.pile} kind="shop-pile" label={t.coin(c)} name={`${c}`} off={paid} onDrop={q => { if (within(q, lay.tray)) put(c) }} onTap={() => put(c)}><Money of={c} /></Carry>)}
        {!pay!.slots && <Tap at={lay.pileAt(pay!.coins.length)} size={lay.pile} kind="shop-give" label={t.give} off={paid || !laid.length} onTap={give}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#1f9a59" /><path d="M27 52l16 16 32-36" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" /></svg></Tap>}
        {!paid && (hint ? wants ? <Hand from={lay.pileAt(pay!.coins.indexOf(wants))} to={mid(lay.tray)} /> : <Hand from={left < 0 ? lay.coinAt(0) : lay.pileAt(pay!.coins.length)} /> : idle && <Hand from={lay.pileAt(0)} to={mid(lay.tray)} />)}
      </>}
    </div>
  )
}
export const shop: Game<Shop> = { id: 'shop', make, task: (r, w) => r.turns ? w.shop.remember : r.list.some(x => x.n > 1) ? w.shop.many : w.shop.ask, end: w => w.shop.done, back: ['#ffe9b8', '#ffdd96'], Play }
