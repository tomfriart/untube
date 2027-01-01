import type { ComponentType } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { Board, nextCut, pieceAt, useBoard } from './Board'
import { afloat, kitchen, make, MOST, sizeAfloat, spotOn, type Cooking, type Food, type Kitchen } from './cooking'
import { Shelf, useCut } from './Cutting'
import { boxed, Counted, Fire, Hold, middleOf, Order, over, useAsk, useNo } from './dish'
import { BROTH, pieceOf, Slice, Whole } from './Food'
import type { Game, Playing } from './game'
import { inside } from './lay'
import { BITES, Bowl, Meal, Spoon, wedges } from './Meal'
import { at, Hand, useLater } from './parts'
import { PlayBurger } from './PlayBurger'
import { PlayCookies } from './PlayCookies'
import { PlayIce } from './PlayIce'
import { PlayPancakes } from './PlayPancakes'
import { PlaySkewer } from './PlaySkewer'
import { PlaySmoothie } from './PlaySmoothie'
import { Carry, useKept } from './scene'
import { useTake } from './take'
import type { Dish, Treat } from './treats'
import type { Words } from './words'

// ── Soup ──
/** The pan in its own box: the middle of what is in it, and how wide and high that is. */
const PAN = { w: 520, h: 372, x: 260, y: 104, rx: 198, ry: 52 }
/** So far one stirs, in turns; a tap is a part of it. */
const ROUNDS = 3, TAP = 1 / 6
const FLAME = 'q-14-26 6-44 2 14 14 18 6 14-6 26z'
/** The edge of a pizza is never quite round. */
const CRUST = `M${Array.from({ length: 90 }, (_, i) => { const a = i / 45 * Math.PI, r = 226 + 5 * Math.sin(a * 9) + 3 * Math.sin(a * 4 + 1); return `${(236 + r * Math.cos(a)).toFixed(1)} ${(236 + r * Math.sin(a)).toFixed(1)}` }).join('L')}z`

function Soup({ round, box: field, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Cooking>) {
  const { want, hands } = round, [eats, setEats] = useState(false), [stirred, setStirred] = useKept({ turn: 0, angle: 0 }, 'stirred'), last = useRef<number | null>(null), ready = useRef(false)
  const place = (k: Kitchen) => { const pan = inside(k.work, PAN.w / PAN.h), scale = pan.w / PAN.w; return { pan, scale, mid: { x: pan.x + PAN.x * scale, y: pan.y + PAN.y * scale } } }
  const c = useCut({ round, field, w, onGood, onMiss, onFull: () => onTurn(1), to: k => place(k).mid, near: (k, { x, y }) => { const { pan, scale, mid } = place(k); return Math.abs(x - mid.x) < 250 * scale && y > pan.y - 80 && y < pan.y + pan.h } }), { k, later, put, full } = c, { pan, scale, mid } = place(k), done = stirred.turn >= 1, left = { x: mid.x - 130 * scale, y: mid.y }, right = { x: mid.x + 130 * scale, y: mid.y }
  const stir = (by: number, angle: number) => { if (ready.current) return; const turn = Math.min(1, stirred.turn + by); setStirred({ turn, angle }); if (turn >= 1) { ready.current = true; onGood(); onEarn(); later.after(1300, () => { setEats(true); onSay(w.cooking.eat) }) } }
  const round_ = (e: PointerEvent) => {
    const f = (e.currentTarget as HTMLElement).closest('.g-field')!.getBoundingClientRect(), a = Math.atan2((e.clientY - f.top - mid.y) * 3, e.clientX - f.left - mid.x), was = last.current; last.current = a
    if (was === null) return
    let d = a - was; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI
    stir(Math.min(.6, Math.abs(d)) / (2 * Math.PI * ROUNDS), a)
  }
  const main = [...want].sort((a, b) => b.n - a.n)[0]!.food, broth = `color-mix(in srgb, #ffd678, ${BROTH[main] ?? '#f0a045'} ${Math.round(stirred.turn * 100)}%)`, a = stirred.turn * 2 * Math.PI * ROUNDS
  const inPan = put.flatMap(f => Array.from({ length: round.parts }, () => f)).map((f, i) => { const [x, y] = afloat(i); return { f, i, x: PAN.x + (x * Math.cos(a) - y * Math.sin(a)) * PAN.rx, y: PAN.y - 8 + (y * Math.cos(a) + x * Math.sin(a)) * PAN.ry, turn: (i * 47) % 80 - 40 + stirred.turn * 200 } }).sort((p, q) => p.y - q.y)
  if (eats) return <Meal box={field} w={w} who={3} eats="slurp" hands={round.hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} bite={() => <Spoon broth={broth} />} plate={left => <Bowl broth={broth} part={left / BITES}>{put.slice(0, left).map((f, i) => { const a = i * 2.4, r = i ? 40 : 0; return <g key={i} transform={`translate(${100 + r * Math.cos(a)} ${100 + r * Math.sin(a)}) rotate(${i * 50}) scale(.34) translate(-50 -50)`}>{pieceOf(f)}</g> })}</Bowl>} />
  return (
    <>
      <i class="g-counter" aria-hidden="true" style={{ top: `${pan.y + pan.h * .93}px` }} />{k.table && <i class="g-counter g-table" aria-hidden="true" style={{ left: `${k.table.x}px` }} />}
      {c.order(3)}
      <svg class="g-pan" viewBox={`0 0 ${PAN.w} ${PAN.h}`} aria-hidden="true" style={boxed(pan)}>
        <rect x="70" y="346" width="380" height="26" rx="13" fill="#0e2350" />
        <path d="M52 126H30a30 30 0 0 0 0 60h30zM468 126h22a30 30 0 0 1 0 60h-30z" fill="#c23a26" /><path d="M46 104h428l-26 184a30 30 0 0 1-30 26H102a30 30 0 0 1-30-26z" fill="#f2543d" /><path d="M86 158l16 106" stroke="#ff9a86" stroke-width="16" stroke-linecap="round" /><g fill={full ? '#ff8a2b' : '#ffcb2e'} class="g-fire">{[134, 197, 260, 323, 386].map(x => <path key={x} d={`M${x} 350${FLAME}`} />)}</g><ellipse cx="260" cy="104" rx="222" ry="66" fill="#c23a26" /><ellipse cx="260" cy="104" rx="198" ry="52" style={{ fill: broth }} />
        {inPan.map(({ f, i, x, y, turn }) => <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${sizeAfloat(round)}) translate(-50 -50)`}><g class="g-falls">{pieceOf(f)}</g></g>)}
        <path d="M62 104a198 52 0 0 0 396 0q0 26-6 40a222 66 0 0 1-384 0q-6-14-6-40z" style={{ fill: broth }} opacity=".78" /><path d="M38 104a222 66 0 0 0 444 0 222 66 0 0 1-24 26 198 52 0 0 1-396 0 222 66 0 0 1-24-26z" fill="#c23a26" />
        {full && !done && <g transform={`translate(${PAN.x + Math.cos(stirred.angle) * 130} ${PAN.y + Math.sin(stirred.angle) * 30}) scale(.8)`}><path d="M-6-250a6 6 0 0 1 12 0l4 214h-20z" fill="#a8702f" /><ellipse cy="-14" rx="30" ry="40" fill="#8a5a24" /></g>}
        {done && <g class="g-steam" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"><path d="M190 40c-12-16 12-22 0-42M260 30c-12-16 12-22 0-42M330 40c-12-16 12-22 0-42" /></g>}
      </svg>
      {full && !done && <button type="button" class="g-stir" aria-label={w.cooking.stir} style={boxed({ ...pan, y: pan.y - 20, h: pan.h * .8 })} onPointerMove={round_} onPointerDown={() => { last.current = null }} onPointerLeave={() => { last.current = null }} onClick={e => { if (hands && e.detail) { if (!stirred.turn) c.ask(left, right) } else stir(TAP, stirred.angle + 1.6) }}><i style={{ '--part': stirred.turn }} /></button>}
      {c.things}
      {c.asks ? <Hand {...c.asks} /> : hint && !c.held && (full ? !done && <Hand from={left} to={right} /> : c.hand())}
    </>
  )
}

// ── Pizza ──
interface Piece { id: number; food: Food; x: number; y: number }
const BAKES = 675, SERVED = 1300
const halfOf = (x: number): 0 | 1 => x < 0 ? 0 : 1
/** Which half is meant. */
const Half = ({ half }: { half: 0 | 1 }) => <svg class="g-half" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="#ffe9b0" stroke="#eab163" stroke-width="9" /><path d={half ? 'M50 10a40 40 0 0 1 0 80z' : 'M50 10a40 40 0 0 0 0 80z'} fill="#f2543d" /></svg>

function Pizza({ round, box: field, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Cooking>) {
  const [eats, setEats] = useState(false)
  const { want, shelf, alone, hands } = round, later = useLater(), k = kitchen(field, round), b = useBoard(round, later), cut = b.on, halves = want[0]!.half !== undefined, [on, setOn] = useKept<Piece[]>([], 'on'), [no, shake] = useNo(later), [asks, ask] = useAsk(later), /** The oven begins anew. */ [tries, setTries] = useState(0), /** Which piece on the board. */ [picked, setPicked] = useState<number | null>(null), [baked, setBaked] = useState<'' | 'in' | 'out'>(''), n = useRef(Math.max(-1, ...on.map(p => p.id)) + 1)
  const plate = inside(k.work, 1), r = plate.w / 2 * .94, mid = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const has = (f: Food, half: number | undefined) => on.filter(p => p.food === f && (!halves || halfOf(p.x) === half)).length, asked = (f: Food, half: number | undefined) => want.find(a => a.food === f && (!halves || a.half === half))?.n ?? 0
  const tooMuch = on.find(p => { const h = halves ? halfOf(p.x) : undefined; return has(p.food, h) > asked(p.food, h) }), short = want.filter(a => has(a.food, a.half) < a.n), /** What lies cut on the board goes first. */ misses = short.find(a => cut?.pieces && a.food === cut.food) ?? short[0], right = !tooMuch && !misses
  const wrong = () => { if (shake()) onMiss() }
  /** Of all of the pizza. */
  const missing = (f: Food) => want.reduce((sum, a) => a.food === f ? sum + Math.max(0, a.n - has(f, a.half)) : sum, 0)
  const lay = (f: Food) => {
    if (baked) return
    // What is being cut is finished first, and so is what still has to go on; who counts itself may leave some.
    if (cut && (cut.pieces ? !alone && missing(cut.food) > 0 : cut.cuts.length > 0)) { b.wait(); return }
    if (alone ? on.length >= MOST : !missing(f)) { wrong(); return }
    setPicked(null); b.lay(f, missing(f))
  }
  const add = (i: number, x: number, y: number) => {
    setPicked(null); if (baked || !cut) return
    const { food } = cut, h = halves ? halfOf(x) : undefined, more = has(food, h) < asked(food, h)
    if (alone ? on.length >= MOST : !more) { wrong(); return }
    setOn([...on, { id: n.current++, food, x, y }]); if (more) onGood()
    // Nobody needs the rest any more.
    if (!alone && want.reduce((sum, a) => sum + a.n, 0) === on.length + 1) b.clear(); else b.take(i)
  }
  /** The first place where nothing lies yet. */
  const place = (piece: number, half: 0 | 1 | undefined) => { for (let i = 0; ; i++) { const [x, y] = spotOn(i, half); if (i >= MOST || !on.some(p => Math.hypot(p.x - x, p.y - y) < .17)) { add(piece, x, y); return } } }
  const there = () => misses?.half === undefined ? mid : { x: mid.x + (misses.half ? .4 : -.4) * r, y: mid.y }
  const whole = useTake<Food>({ onTap: lay, onDrop: (f, p) => { if (over(p, k.board) || Math.hypot(p.x - mid.x, p.y - mid.y) < r * 1.1) lay(f) }, ...(hands && { onStill: (f: Food) => ask(k.lies.at(shelf.indexOf(f)), middleOf(k.board)) }) })
  const { held, from, copy } = useTake<number>({ onTap: i => { if (baked) return; if (halves) setPicked(picked === i ? null : i); else place(i, undefined) }, onDrop: (i, p) => { const x = (p.x - mid.x) / r, y = (p.y - mid.y) / r, d = Math.hypot(x, y); if (d < 1.1) { const s = Math.min(1, .74 / d); add(i, x * s, y * s) } }, onTake: () => setPicked(null), ...(hands && { onStill: (i: number) => { if (cut) ask(pieceAt(k, cut, i).mid, there()) } }) })
  const bake = () => { if (baked) return; if (!right) { wrong(); setTries(tries + 1); return } onGood(); setBaked('in'); later.after(BAKES, () => setBaked('out')); onEarn(); later.after(BAKES + SERVED, () => { setEats(true); onSay(w.cooking.eat) }) }
  const oven = { x: Math.min(k.work.x + k.work.w - 40, mid.x + r * .94), y: Math.min(plate.y + plate.h - 40, mid.y + r * .8) }, heat = Math.max(64, Math.min(104, r * .42)), piece = Math.max(k.topping, 40)
  const dough = <svg viewBox="0 0 472 472" aria-hidden="true"><path d={CRUST} fill={baked === 'out' ? '#c9813a' : '#eab163'} /><circle cx="236" cy="236" r="204" fill="#e2492f" /><circle cx="236" cy="236" r="192" fill={baked === 'out' ? '#ffc94f' : '#ffd76a'} /><g fill={baked === 'out' ? '#e9a13a' : '#ffe7a3'}><circle cx="150" cy="160" r="30" /><circle cx="350" cy="130" r="24" /><circle cx="386" cy="300" r="28" /><circle cx="180" cy="376" r="28" /><circle cx="270" cy="258" r="22" /></g>{halves && !eats && <path d="M236 40v392" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 20" />}</svg>
  if (eats) return <Meal box={field} w={w} who={1} eats="munch" hands={round.hands} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} pieces={size => wedges(size, () => <span class="act-pizza">{dough}{on.map(p => <span key={p.id} class="g-topping" style={{ ...at({ x: size / 2 * (1 + p.x * .88), y: size / 2 * (1 + p.y * .88) }, piece * size * .44 / r), rotate: `${p.id * 53 % 360}deg` }}><Slice name={p.food} /></span>)}</span>)} />
  const list = (half?: 0 | 1) => <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }}>{want.filter(a => a.half === half).map(a => <Counted key={a.food} a={a} w={w} tick={!alone && has(a.food, a.half) === a.n}><Slice name={a.food} /></Counted>)}</div>
  const lies = misses ? k.lies.at(shelf.indexOf(misses.food)) : null
  return (
    <>
      <Order k={k} cell={k.row.size} no={no} glad={right} who={1}>{halves ? <div class="g-halves" data-below={k.below || undefined}>{([0, 1] as const).map(h => <section key={h} aria-label={w.cooking.half[h]!}><Half half={h} />{list(h)}</section>)}</div> : list()}</Order>
      <span class="g-plate" aria-hidden="true" style={at(mid, plate.w * 1.03)} />
      <div class="g-pizza" data-bakes={baked || undefined} style={at(mid, r * 2)}>
        {dough}
        {on.map(p => { const style = { ...at({ x: r + p.x * r, y: r + p.y * r }, piece), rotate: `${p.id * 53 % 360}deg` }; return alone && !baked ? <Carry key={p.id} at={{ x: r + p.x * r, y: r + p.y * r }} size={piece} kind="g-topping" label={`${w.food[p.food]}. ${w.cooking.off}`} onTap={() => setOn(on.filter(o => o !== p))} onStill={() => ask({ x: mid.x + p.x * r, y: mid.y + p.y * r }, { x: mid.x + (p.x < 0 ? -1.3 : 1.3) * r, y: mid.y + p.y * r })} onDrop={q => { const x = (q.x - mid.x) / r, y = (q.y - mid.y) / r, d = Math.hypot(x, y), s = Math.min(1, .74 / d); setOn(d < 1.1 ? on.map(o => o === p ? { ...p, x: x * s, y: y * s } : o) : on.filter(o => o !== p)) }}><span class="ck-fills" style={{ rotate: `${p.id * 53 % 360}deg` }}><Slice name={p.food} /></span></Carry> : <span key={p.id} class="g-topping" aria-hidden="true" style={style}><Slice name={p.food} /></span> })}
        {baked === 'out' && <svg class="g-steam" viewBox="0 0 100 40" aria-hidden="true"><path d="M34 36c-5-8 5-12 0-22M50 34c-5-8 5-12 0-22M66 36c-5-8 5-12 0-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" /></svg>}
      </div>
      {halves && ([0, 1] as const).map(h => <button type="button" key={h} class="g-goal g-side" aria-label={w.cooking.half[h]!} disabled={picked === null} onClick={() => { if (picked !== null) place(picked, h) }} style={{ ...boxed({ x: mid.x - (h ? 0 : r), y: mid.y - r, w: r, h: 2 * r }), borderRadius: h ? '0 999px 999px 0' : '999px 0 0 999px' }} />)}
      <Board k={k} b={b} w={w} {...(hands && cut && { onStill: () => ask(...nextCut(k, cut)) })}>{cut?.pieces?.map(i => { const { mid, size, ...style } = pieceAt(k, cut, i); return <button type="button" key={i} class="g-slice" aria-label={`${w.food[cut.food]}, ${w.cooking.piece}`} aria-pressed={halves ? picked === i : undefined} data-out={held?.what === i || undefined} style={style} {...from(i)}><Slice name={cut.food} /></button> })}</Board>
      <Shelf k={k} foods={shelf} off={!!baked || (right && !alone)} w={w} from={whole.from} />
      {whole.held && <span ref={whole.copy} class="g-copy" aria-hidden="true" style={at(whole.held.at, k.whole)}><Whole name={whole.held.what} /></span>}
      {(alone ? on.length > 0 : right) && !baked && <Hold key={tries} at={oven} size={heat} label={w.cooking.bake} hands={hands} calls={right && !alone} kind="g-oven" onFull={bake}><Fire /></Hold>}
      {held && cut && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, piece * 1.25)}><Slice name={cut.food} /></span>}
      {asks ? <Hand {...asks} /> : hint && !held && !whole.held && !baked && (right ? <Hand from={oven} /> : tooMuch ? <Hand from={{ x: mid.x + tooMuch.x * r, y: mid.y + tooMuch.y * r }} /> : picked !== null ? <Hand from={there()} /> : cut && !cut.pieces ? <Hand from={nextCut(k, cut)[0]} to={nextCut(k, cut)[1]} /> : cut?.pieces && cut.food === misses!.food ? <Hand from={pieceAt(k, cut, cut.pieces[0]!).mid} to={there()} /> : <Hand from={lies!} to={middleOf(k.board)} />)}
    </>
  )
}
const PLAY = { soup: Soup, pizza: Pizza, icecream: PlayIce, burger: PlayBurger, smoothie: PlaySmoothie, cookies: PlayCookies, pancakes: PlayPancakes, skewer: PlaySkewer }
function Play(p: Playing<Cooking | Treat>) { const Dish = PLAY[p.round.dish] as ComponentType<Playing<Cooking | Treat>>; return <Dish {...p} /> }
/** What to do, in the order in which it goes. */
const tasks = ({ dish: d, cooking: c }: Words): Record<Dish, string[]> => ({ soup: [c.soup, c.stir], pizza: [c.pizza], icecream: [d.ice, d.strew], burger: [d.burger, d.lid], smoothie: [d.smoothie, d.mix, d.empty], cookies: [d.cookies, d.press, d.heat, d.coat], pancakes: [d.pancakes, d.tops], skewer: [d.skewer] })
export const cooking: Game<Cooking | Treat> = { id: 'cooking', make, task: (r, w, turn) => { const all = tasks(w)[r.dish]; return r.dish === 'pizza' && r.want[0]!.half !== undefined ? w.cooking.halves : all[Math.min(turn, all.length - 1)]! }, end: (w, r) => r.dish === 'soup' ? w.cooking.yum : r.dish === 'pizza' ? w.cooking.ready : w.dish.end[r.dish], back: ['#ffcc8c', '#ffbd73'], Play }
