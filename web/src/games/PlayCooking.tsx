import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { nth } from '../kids/looks'
import { Board, nextCut, pieceAt, useBoard, type Lying } from './Board'
import { afloat, sizeAfloat, kitchen, make, MOST, PAIR, spotOn, type Ask, type Cooking, type Food, type Kitchen } from './cooking'
import { BROTH, pieceOf, Slice, Tick, Whole } from './Food'
import type { Game, Playing } from './game'
import { inside, type Point } from './lay'
import { Meal } from './Meal'
import { at, Hand, useLater } from './parts'
import { useTake } from './take'
import type { Words } from './words'

const box = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
/** What somebody would like, with who asks for it. */
function Order({ k, no, glad, who, children }: { k: Kitchen; no: boolean; glad: boolean; who: number; children: ComponentChildren }) {
  return <>
    <div class={`g-order${no ? ' g-no' : ''}`} data-tail={k.guest ? k.guest.x > k.card.x + k.card.w ? 'right' : 'down' : undefined} style={{ ...box(k.card), '--cell': `${k.row.size}px` }}>{children}</div>
    {k.guest && <span class="g-guest" style={{ ...at(k.guest, k.guest.size), '--figure': `${k.guest.size * .9}px` }}><Figure look={nth(who)} glad={glad} /></span>}
  </>
}
const Counted = ({ a, w, children, tick }: { a: Ask; w: Words; children: ComponentChildren; tick?: boolean | undefined }) => <span class="g-counted" role="img" aria-label={`${w.food[a.food]}: ${a.n}`} style={{ width: `calc(var(--cell) * ${PAIR})` }}>{children}<b>{a.n}</b>{tick && <Tick />}</span>

const middleOf = (a: { x: number; y: number; w: number; h: number }): Point => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
/** Close enough to a place to count as on it. */
const over = ({ x, y }: Point, a: { x: number; y: number; w: number; h: number }, more = 24) => x > a.x - more && x < a.x + a.w + more && y > a.y - more && y < a.y + a.h + more
/** The shelf, from where things go to the board. */
function Shelf({ k, foods, off, w, from }: { k: Kitchen; foods: Food[]; off: boolean; w: Words; from: ReturnType<typeof useTake<Food>>['from'] }) {
  const size = Math.min(k.lies.size * .92, 128)
  return <>{foods.map((f, i) => <button type="button" key={f} class="g-take" aria-label={w.food[f]} disabled={off} style={at(k.lies.at(i), size)} {...from(f)}><Whole name={f} /></button>)}</>
}

// ── Soup ──
/** The pan in its own box: the middle of what is in it, and how wide and high that is. */
const PAN = { w: 520, h: 372, x: 260, y: 104, rx: 198, ry: 52 }
/** So far one stirs, in turns; a tap is a part of it. */
const ROUNDS = 3, TAP = 1 / 6, AGAIN = 3000
const FLAME = 'q-14-26 6-44 2 14 14 18 6 14-6 26z'
/** The edge of a pizza is never quite round. */
const CRUST = `M${Array.from({ length: 90 }, (_, i) => { const a = i / 45 * Math.PI, r = 226 + 5 * Math.sin(a * 9) + 3 * Math.sin(a * 4 + 1); return `${(236 + r * Math.cos(a)).toFixed(1)} ${(236 + r * Math.sin(a)).toFixed(1)}` }).join('L')}z`

function Soup({ round, box: field, w, hint, idle, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Cooking>) {
  const [eats, setEats] = useState(false)
  const { want, shelf, shows, hides } = round, later = useLater(), k = kitchen(field, round), b = useBoard(round, later), { on } = b, [put, setPut] = useState<Food[]>([]), [no, setNo] = useState(false), [open, setOpen] = useState(true), [stirred, setStirred] = useState({ turn: 0, angle: 0 }), last = useRef<number | null>(null), ready = useRef(false)
  const pan = inside(k.work, PAN.w / PAN.h), scale = pan.w / PAN.w, mid = { x: pan.x + PAN.x * scale, y: pan.y + PAN.y * scale }, has = (f: Food) => put.filter(x => x === f).length, misses = want.find(a => has(a.food) < a.n), full = !misses, done = stirred.turn >= 1, shown = open || full
  useEffect(() => { if (hides) later.after(hides, () => setOpen(false)) }, [])
  const lay = (f: Food) => {
    if (full) return
    // What is cut goes into the pan first.
    if (on?.cuts.length) { b.wait(); return }
    if (has(f) >= (want.find(a => a.food === f)?.n ?? 0)) { setNo(true); later.after(450, () => setNo(false)); onMiss(); return }
    b.lay(f, 1)
  }
  const add = (f: Food) => { const all = [...put, f]; b.clear(); setPut(all); onGood(); if (want.every(a => all.filter(x => x === a.food).length === a.n)) onTurn(1) }
  const stir = (by: number, angle: number) => { if (ready.current) return; const turn = Math.min(1, stirred.turn + by); setStirred({ turn, angle }); if (turn >= 1) { ready.current = true; onGood(); onEarn(); later.after(1300, () => { setEats(true); onSay(w.cooking.eat) }) } }
  const round_ = (e: PointerEvent) => {
    const f = (e.currentTarget as HTMLElement).closest('.g-field')!.getBoundingClientRect(), a = Math.atan2((e.clientY - f.top - mid.y) * 3, e.clientX - f.left - mid.x), was = last.current; last.current = a
    if (was === null) return
    let d = a - was; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI
    stir(Math.min(.6, Math.abs(d)) / (2 * Math.PI * ROUNDS), a)
  }
  const near = ({ x, y }: Point) => Math.abs(x - mid.x) < 250 * scale && y > pan.y - 80 && y < pan.y + pan.h
  const whole = useTake<Food>({ onTap: lay, onDrop: (f, p) => { if (over(p, k.board) || near(p)) lay(f) } }), pieces = useTake<Lying>({ onTap: o => add(o.food), onDrop: (o, p) => { if (near(p)) add(o.food) } })
  const main = [...want].sort((a, b) => b.n - a.n)[0]!.food, broth = `color-mix(in srgb, #ffd678, ${BROTH[main] ?? '#f0a045'} ${Math.round(stirred.turn * 100)}%)`, a = stirred.turn * 2 * Math.PI * ROUNDS
  const inPan = put.flatMap(f => Array.from({ length: round.parts }, () => f)).map((f, i) => { const [x, y] = afloat(i); return { f, i, x: PAN.x + (x * Math.cos(a) - y * Math.sin(a)) * PAN.rx, y: PAN.y - 8 + (y * Math.cos(a) + x * Math.sin(a)) * PAN.ry, turn: (i * 47) % 80 - 40 + stirred.turn * 200 } }).sort((p, q) => p.y - q.y), next = misses && shelf.indexOf(misses.food)
  if (eats) return <Meal box={field} w={w} who={3} dish="soup" broth={broth} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} whole={left => put.slice(0, left).map((f, i) => { const a = i * 2.4, r = i ? 40 : 0; return <g key={i} transform={`translate(${100 + r * Math.cos(a)} ${100 + r * Math.sin(a)}) rotate(${i * 50}) scale(.34) translate(-50 -50)`}>{pieceOf(f)}</g> })} />
  return (
    <>
      <i class="g-counter" aria-hidden="true" style={{ top: `${pan.y + pan.h * .93}px` }} />{k.table && <i class="g-counter g-table" aria-hidden="true" style={{ left: `${k.table.x}px` }} />}
      <Order k={k} no={no} glad={full} who={3}>
        {shown ? <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }} role="group" aria-label={w.cooking.recipe}>{want.map(q => shows === 'pictures'
          ? <span key={q.food} class="g-heap" role="img" aria-label={`${w.food[q.food]}: ${q.n}`}>{Array.from({ length: q.n }, (_, i) => <span key={i} data-on={i < has(q.food) || undefined}><Whole name={q.food} />{i < has(q.food) && <Tick />}</span>)}</span>
          : <Counted key={q.food} a={q} w={w} tick={has(q.food) === q.n}><Whole name={q.food} /></Counted>)}</div>
          : <button type="button" class="g-peek" aria-label={w.cooking.look} onClick={() => { setOpen(true); later.after(AGAIN, () => setOpen(false)) }}><svg viewBox="0 0 110 80" aria-hidden="true"><path d="M5 40Q55-14 105 40 55 94 5 40z" fill="#fff" stroke="#0e2350" stroke-width="7" stroke-linejoin="round" /><circle cx="55" cy="40" r="17" fill="#0e2350" /></svg></button>}
      </Order>
      <svg class="g-pan" viewBox={`0 0 ${PAN.w} ${PAN.h}`} aria-hidden="true" style={box(pan)}>
        <rect x="70" y="346" width="380" height="26" rx="13" fill="#0e2350" />
        <path d="M52 126H30a30 30 0 0 0 0 60h30zM468 126h22a30 30 0 0 1 0 60h-30z" fill="#c23a26" /><path d="M46 104h428l-26 184a30 30 0 0 1-30 26H102a30 30 0 0 1-30-26z" fill="#f2543d" /><path d="M86 158l16 106" stroke="#ff9a86" stroke-width="16" stroke-linecap="round" /><g fill={full ? '#ff8a2b' : '#ffcb2e'} class="g-fire">{[134, 197, 260, 323, 386].map(x => <path key={x} d={`M${x} 350${FLAME}`} />)}</g><ellipse cx="260" cy="104" rx="222" ry="66" fill="#c23a26" /><ellipse cx="260" cy="104" rx="198" ry="52" style={{ fill: broth }} />
        {inPan.map(({ f, i, x, y, turn }) => <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${sizeAfloat(round)}) translate(-50 -50)`}><g class="g-falls">{pieceOf(f)}</g></g>)}
        <path d="M62 104a198 52 0 0 0 396 0q0 26-6 40a222 66 0 0 1-384 0q-6-14-6-40z" style={{ fill: broth }} opacity=".78" /><path d="M38 104a222 66 0 0 0 444 0 222 66 0 0 1-24 26 198 52 0 0 1-396 0 222 66 0 0 1-24-26z" fill="#c23a26" />
        {full && !done && <g transform={`translate(${PAN.x + Math.cos(stirred.angle) * 130} ${PAN.y + Math.sin(stirred.angle) * 30}) scale(.8)`}><path d="M-6-250a6 6 0 0 1 12 0l4 214h-20z" fill="#a8702f" /><ellipse cy="-14" rx="30" ry="40" fill="#8a5a24" /></g>}
        {done && <g class="g-steam" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"><path d="M190 40c-12-16 12-22 0-42M260 30c-12-16 12-22 0-42M330 40c-12-16 12-22 0-42" /></g>}
      </svg>
      {full && !done && <button type="button" class="g-stir" aria-label={w.cooking.stir} style={box({ ...pan, y: pan.y - 20, h: pan.h * .8 })} onPointerMove={round_} onPointerDown={() => { last.current = null }} onPointerLeave={() => { last.current = null }} onClick={() => stir(TAP, stirred.angle + 1.6)}><i style={{ '--part': stirred.turn }} /></button>}
      <Board k={k} b={b} w={w}>{on?.pieces && <button type="button" class="g-slices" aria-label={`${w.food[on.food]}, ${w.cooking.pieces}`} style={box(k.board)} data-out={!!pieces.held || undefined} {...pieces.from(on)}>{on.pieces.map(i => { const { mid, size } = pieceAt(k, on, i); return <span key={i} style={at({ x: mid.x - k.board.x, y: mid.y - k.board.y }, size)}><Slice name={on.food} /></span> })}</button>}</Board>
      <Shelf k={k} foods={shelf} off={full} w={w} from={whole.from} />
      {whole.held && <span ref={whole.copy} class="g-copy" aria-hidden="true" style={at(whole.held.at, k.whole)}><Whole name={whole.held.what} /></span>}
      {pieces.held && <span ref={pieces.copy} class="g-copy g-heaped" aria-hidden="true" style={at(pieces.held.at, k.whole)}>{pieces.held.what.pieces!.map(i => <Slice key={i} name={pieces.held!.what.food} />)}</span>}
      {hint && !whole.held && !pieces.held && (full ? !done && <Hand from={{ x: mid.x - 130 * scale, y: mid.y }} to={{ x: mid.x + 130 * scale, y: mid.y }} /> : !on ? <Hand from={k.lies.at(next!)} to={middleOf(k.board)} /> : on.pieces ? <Hand from={middleOf(k.board)} to={mid} /> : <Hand from={nextCut(k, on)[0]} to={nextCut(k, on)[1]} />)}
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
  const { want, shelf, alone } = round, later = useLater(), k = kitchen(field, round), b = useBoard(round, later), cut = b.on, halves = want[0]!.half !== undefined, [on, setOn] = useState<Piece[]>([]), [no, setNo] = useState(false), /** Which piece on the board. */ [picked, setPicked] = useState<number | null>(null), [baked, setBaked] = useState<'' | 'in' | 'out'>(''), n = useRef(0)
  const plate = inside(k.work, 1), r = plate.w / 2 * .94, mid = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const has = (f: Food, half: number | undefined) => on.filter(p => p.food === f && (!halves || halfOf(p.x) === half)).length, asked = (f: Food, half: number | undefined) => want.find(a => a.food === f && (!halves || a.half === half))?.n ?? 0
  const tooMuch = on.find(p => { const h = halves ? halfOf(p.x) : undefined; return has(p.food, h) > asked(p.food, h) }), short = want.filter(a => has(a.food, a.half) < a.n), /** What lies cut on the board goes first. */ misses = short.find(a => cut?.pieces && a.food === cut.food) ?? short[0], right = !tooMuch && !misses
  const wrong = () => { setNo(true); later.after(450, () => setNo(false)); onMiss() }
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
  const whole = useTake<Food>({ onTap: lay, onDrop: (f, p) => { if (over(p, k.board) || Math.hypot(p.x - mid.x, p.y - mid.y) < r * 1.1) lay(f) } })
  const { held, from, copy } = useTake<number>({ onTap: i => { if (baked) return; if (halves) setPicked(picked === i ? null : i); else place(i, undefined) }, onDrop: (i, p) => { const x = (p.x - mid.x) / r, y = (p.y - mid.y) / r, d = Math.hypot(x, y); if (d < 1.1) { const s = Math.min(1, .74 / d); add(i, x * s, y * s) } }, onTake: () => setPicked(null) })
  const bake = () => { if (baked) return; if (!right) { wrong(); return } onGood(); setBaked('in'); later.after(BAKES, () => setBaked('out')); onEarn(); later.after(BAKES + SERVED, () => { setEats(true); onSay(w.cooking.eat) }) }
  const oven = { x: Math.min(k.work.x + k.work.w - 40, mid.x + r * .94), y: Math.min(plate.y + plate.h - 40, mid.y + r * .8) }, heat = Math.max(64, Math.min(104, r * .42)), piece = Math.max(k.topping, 40)
  const dough = <svg viewBox="0 0 472 472" aria-hidden="true"><path d={CRUST} fill={baked === 'out' ? '#c9813a' : '#eab163'} /><circle cx="236" cy="236" r="204" fill="#e2492f" /><circle cx="236" cy="236" r="192" fill={baked === 'out' ? '#ffc94f' : '#ffd76a'} /><g fill={baked === 'out' ? '#e9a13a' : '#ffe7a3'}><circle cx="150" cy="160" r="30" /><circle cx="350" cy="130" r="24" /><circle cx="386" cy="300" r="28" /><circle cx="180" cy="376" r="28" /><circle cx="270" cy="258" r="22" /></g>{halves && !eats && <path d="M236 40v392" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 20" />}</svg>
  if (eats) return <Meal box={field} w={w} who={1} dish="pizza" idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} whole={size => <span class="act-pizza">{dough}{on.map(p => <span key={p.id} class="g-topping" style={{ ...at({ x: size / 2 * (1 + p.x * .88), y: size / 2 * (1 + p.y * .88) }, piece * size * .44 / r), rotate: `${p.id * 53 % 360}deg` }}><Slice name={p.food} /></span>)}</span>} />
  const list = (half?: 0 | 1) => <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }}>{want.filter(a => a.half === half).map(a => <Counted key={a.food} a={a} w={w} tick={!alone && has(a.food, a.half) === a.n}><Slice name={a.food} /></Counted>)}</div>
  const lies = misses ? k.lies.at(shelf.indexOf(misses.food)) : null, there = misses?.half === undefined ? mid : { x: mid.x + (misses.half ? .4 : -.4) * r, y: mid.y }
  return (
    <>
      <Order k={k} no={no} glad={right} who={1}>{halves ? <div class="g-halves" data-below={k.below || undefined}>{([0, 1] as const).map(h => <section key={h} aria-label={w.cooking.half[h]!}><Half half={h} />{list(h)}</section>)}</div> : list()}</Order>
      <span class="g-plate" aria-hidden="true" style={at(mid, plate.w * 1.03)} />
      <div class="g-pizza" data-bakes={baked || undefined} style={at(mid, r * 2)}>
        {dough}
        {on.map(p => { const style = { ...at({ x: r + p.x * r, y: r + p.y * r }, piece), rotate: `${p.id * 53 % 360}deg` }; return alone && !baked ? <button type="button" key={p.id} class="g-topping" aria-label={`${w.food[p.food]}. ${w.cooking.off}`} style={style} onClick={() => setOn(on.filter(o => o !== p))}><Slice name={p.food} /></button> : <span key={p.id} class="g-topping" aria-hidden="true" style={style}><Slice name={p.food} /></span> })}
        {baked === 'out' && <svg class="g-steam" viewBox="0 0 100 40" aria-hidden="true"><path d="M34 36c-5-8 5-12 0-22M50 34c-5-8 5-12 0-22M66 36c-5-8 5-12 0-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" /></svg>}
      </div>
      {halves && ([0, 1] as const).map(h => <button type="button" key={h} class="g-goal g-side" aria-label={w.cooking.half[h]!} disabled={picked === null} onClick={() => { if (picked !== null) place(picked, h) }} style={{ ...box({ x: mid.x - (h ? 0 : r), y: mid.y - r, w: r, h: 2 * r }), borderRadius: h ? '0 999px 999px 0' : '999px 0 0 999px' }} />)}
      <Board k={k} b={b} w={w}>{cut?.pieces?.map(i => { const { mid, size, ...style } = pieceAt(k, cut, i); return <button type="button" key={i} class="g-slice" aria-label={`${w.food[cut.food]}, ${w.cooking.piece}`} aria-pressed={halves ? picked === i : undefined} data-out={held?.what === i || undefined} style={style} {...from(i)}><Slice name={cut.food} /></button> })}</Board>
      <Shelf k={k} foods={shelf} off={!!baked || (right && !alone)} w={w} from={whole.from} />
      {whole.held && <span ref={whole.copy} class="g-copy" aria-hidden="true" style={at(whole.held.at, k.whole)}><Whole name={whole.held.what} /></span>}
      {(alone ? on.length > 0 : right) && !baked && <button type="button" class="g-oven" data-calls={right && !alone || undefined} aria-label={w.cooking.bake} style={at(oven, heat)} onClick={bake}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6c6 22 32 28 32 56a32 32 0 0 1-64 0c0-14 8-20 12-30 6 4 8 8 10 14 8-10 12-24 10-40z" fill="#ff8a2b" /><path d="M50 50c4 12 16 14 16 26a16 16 0 0 1-32 0c0-12 12-14 16-26z" fill="#ffcb2e" /></svg></button>}
      {held && cut && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, piece * 1.25)}><Slice name={cut.food} /></span>}
      {hint && !held && !whole.held && !baked && (right ? <Hand from={oven} /> : tooMuch ? <Hand from={{ x: mid.x + tooMuch.x * r, y: mid.y + tooMuch.y * r }} /> : picked !== null ? <Hand from={there} /> : cut && !cut.pieces ? <Hand from={nextCut(k, cut)[0]} to={nextCut(k, cut)[1]} /> : cut?.pieces && cut.food === misses!.food ? <Hand from={pieceAt(k, cut, cut.pieces[0]!).mid} to={there} /> : <Hand from={lies!} to={middleOf(k.board)} />)}
    </>
  )
}
const Play = (p: Playing<Cooking>) => p.round.dish === 'soup' ? <Soup {...p} /> : <Pizza {...p} />
export const cooking: Game<Cooking> = { id: 'cooking', make, task: (r, w, turn) => r.dish === 'pizza' ? r.want[0]!.half === undefined ? w.cooking.pizza : w.cooking.halves : turn ? w.cooking.stir : w.cooking.soup, end: (w, r) => r.dish === 'soup' ? w.cooking.yum : w.cooking.ready, back: ['#ffcc8c', '#ffbd73'], Play }
