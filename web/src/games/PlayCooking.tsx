import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { nth } from '../kids/looks'
import { kitchen, make, MOST, PAIR, spotOn, type Ask, type Cooking, type Food, type Kitchen } from './cooking'
import { Bowl, BROTH, drawn, Slice, Tick, Whole } from './Food'
import type { Game, Playing } from './game'
import { inside, type Point } from './lay'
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

// ── Soup ──
/** The pan in its own box: the middle of what is in it, and how wide and high that is. */
const PAN = { w: 520, h: 372, x: 260, y: 104, rx: 198, ry: 52 }
/** So far one stirs, in turns; a tap is a part of it. */
const ROUNDS = 3, TAP = 1 / 6, AGAIN = 3000
const FLAME = 'q-14-26 6-44 2 14 14 18 6 14-6 26z'
/** The edge of a pizza is never quite round. */
const CRUST = `M${Array.from({ length: 90 }, (_, i) => { const a = i / 45 * Math.PI, r = 226 + 5 * Math.sin(a * 9) + 3 * Math.sin(a * 4 + 1); return `${(236 + r * Math.cos(a)).toFixed(1)} ${(236 + r * Math.sin(a)).toFixed(1)}` }).join('L')}z`

function Soup({ round, box: field, w, hint, onGood, onMiss, onDone, onTurn }: Playing<Cooking>) {
  const { want, shelf, shows, hides } = round, later = useLater(), k = kitchen(field, round), [put, setPut] = useState<Food[]>([]), [no, setNo] = useState(false), [open, setOpen] = useState(true), [stirred, setStirred] = useState({ turn: 0, angle: 0 }), last = useRef<number | null>(null), over = useRef(false)
  const pan = inside(k.work, PAN.w / PAN.h), scale = pan.w / PAN.w, mid = { x: pan.x + PAN.x * scale, y: pan.y + PAN.y * scale }, has = (f: Food) => put.filter(x => x === f).length, misses = want.find(a => has(a.food) < a.n), full = !misses, done = stirred.turn >= 1, shown = open || full
  useEffect(() => { if (hides) later.after(hides, () => setOpen(false)) }, [])
  const add = (f: Food) => {
    if (full) return
    if (has(f) >= (want.find(a => a.food === f)?.n ?? 0)) { setNo(true); later.after(450, () => setNo(false)); onMiss(); return }
    const all = [...put, f]; setPut(all); onGood(); if (want.every(a => all.filter(x => x === a.food).length === a.n)) onTurn(1)
  }
  const stir = (by: number, angle: number) => { if (over.current) return; const turn = Math.min(1, stirred.turn + by); setStirred({ turn, angle }); if (turn >= 1) { over.current = true; onGood(); later.after(1000, () => onDone()) } }
  const round_ = (e: PointerEvent) => {
    const f = (e.currentTarget as HTMLElement).closest('.g-field')!.getBoundingClientRect(), a = Math.atan2((e.clientY - f.top - mid.y) * 3, e.clientX - f.left - mid.x), was = last.current; last.current = a
    if (was === null) return
    let d = a - was; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI
    stir(Math.min(.6, Math.abs(d)) / (2 * Math.PI * ROUNDS), a)
  }
  const near = ({ x, y }: Point) => Math.abs(x - mid.x) < 250 * scale && y > pan.y - 80 && y < pan.y + pan.h
  const { held, from, copy } = useTake<Food>({ onTap: add, onDrop: (f, p) => { if (near(p)) add(f) } }), size = Math.min(k.lies.size * .94, 128)
  const main = [...want].sort((a, b) => b.n - a.n)[0]!.food, broth = `color-mix(in srgb, #ffd678, ${BROTH[main] ?? '#f0a045'} ${Math.round(stirred.turn * 100)}%)`, a = stirred.turn * 2 * Math.PI * ROUNDS
  const inPan = put.map((f, i) => { const [x, y] = spotOn(i, undefined); return { f, i, x: PAN.x + (x * Math.cos(a) - y * Math.sin(a)) * PAN.rx, y: PAN.y - 8 + (y * Math.cos(a) + x * Math.sin(a)) * PAN.ry, turn: (i * 47) % 80 - 40 + stirred.turn * 200 } }).sort((p, q) => p.y - q.y), next = misses && shelf.indexOf(misses.food)
  return (
    <>
      <i class="g-counter" aria-hidden="true" style={{ top: `${pan.y + pan.h * .93}px` }} />
      <Order k={k} no={no} glad={full} who={3}>
        {shown ? <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }} role="group" aria-label={w.cooking.recipe}>{want.map(q => shows === 'pictures'
          ? <span key={q.food} class="g-heap" role="img" aria-label={`${w.food[q.food]}: ${q.n}`}>{Array.from({ length: q.n }, (_, i) => <span key={i} data-on={i < has(q.food) || undefined}><Whole name={q.food} />{i < has(q.food) && <Tick />}</span>)}</span>
          : <Counted key={q.food} a={q} w={w} tick={has(q.food) === q.n}><Whole name={q.food} /></Counted>)}</div>
          : <button type="button" class="g-peek" aria-label={w.cooking.look} onClick={() => { setOpen(true); later.after(AGAIN, () => setOpen(false)) }}><svg viewBox="0 0 110 80" aria-hidden="true"><path d="M5 40Q55-14 105 40 55 94 5 40z" fill="#fff" stroke="#0e2350" stroke-width="7" stroke-linejoin="round" /><circle cx="55" cy="40" r="17" fill="#0e2350" /></svg></button>}
      </Order>
      <svg class="g-pan" viewBox={`0 0 ${PAN.w} ${PAN.h}`} aria-hidden="true" style={box(pan)}>
        <rect x="70" y="346" width="380" height="26" rx="13" fill="#0e2350" />
        <path d="M52 126H30a30 30 0 0 0 0 60h30zM468 126h22a30 30 0 0 1 0 60h-30z" fill="#c23a26" /><path d="M46 104h428l-26 184a30 30 0 0 1-30 26H102a30 30 0 0 1-30-26z" fill="#f2543d" /><path d="M86 158l16 106" stroke="#ff9a86" stroke-width="16" stroke-linecap="round" /><g fill={full ? '#ff8a2b' : '#ffcb2e'} class="g-fire">{[134, 197, 260, 323, 386].map(x => <path key={x} d={`M${x} 350${FLAME}`} />)}</g><ellipse cx="260" cy="104" rx="222" ry="66" fill="#c23a26" /><ellipse cx="260" cy="104" rx="198" ry="52" style={{ fill: broth }} />
        {inPan.map(({ f, i, x, y, turn }) => <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(.72) translate(-50 -50)`}><g class="g-falls">{drawn(f)}</g></g>)}
        <path d="M62 104a198 52 0 0 0 396 0q0 26-6 40a222 66 0 0 1-384 0q-6-14-6-40z" style={{ fill: broth }} opacity=".78" /><path d="M38 104a222 66 0 0 0 444 0 222 66 0 0 1-24 26 198 52 0 0 1-396 0 222 66 0 0 1-24-26z" fill="#c23a26" />
        {full && !done && <g transform={`translate(${PAN.x + Math.cos(stirred.angle) * 130} ${PAN.y + Math.sin(stirred.angle) * 30}) scale(.8)`}><path d="M-6-250a6 6 0 0 1 12 0l4 214h-20z" fill="#a8702f" /><ellipse cy="-14" rx="30" ry="40" fill="#8a5a24" /></g>}
        {done && <g class="g-steam" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"><path d="M190 40c-12-16 12-22 0-42M260 30c-12-16 12-22 0-42M330 40c-12-16 12-22 0-42" /></g>}
      </svg>
      {full && !done && <button type="button" class="g-stir" aria-label={w.cooking.stir} style={box({ ...pan, y: pan.y - 20, h: pan.h * .8 })} onPointerMove={round_} onPointerDown={() => { last.current = null }} onPointerLeave={() => { last.current = null }} onClick={() => stir(TAP, stirred.angle + 1.6)}><i style={{ '--part': stirred.turn }} /></button>}
      {shelf.map((f, i) => <button type="button" key={f} class="g-take" aria-label={w.food[f]} disabled={full} style={at(k.lies.at(i), size)} {...from(f)}><Whole name={f} /></button>)}
      {held && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, size * 1.1)}><Whole name={held.what} /></span>}
      {hint && !held && (full ? !done && <Hand from={{ x: mid.x - 130 * scale, y: mid.y }} to={{ x: mid.x + 130 * scale, y: mid.y }} /> : <Hand from={k.lies.at(next!)} to={mid} />)}
    </>
  )
}

// ── Pizza ──
interface Piece { id: number; food: Food; x: number; y: number }
const BAKES = 675, SERVED = 1300
const halfOf = (x: number): 0 | 1 => x < 0 ? 0 : 1
/** Which half is meant. */
const Half = ({ half }: { half: 0 | 1 }) => <svg class="g-half" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="#ffe9b0" stroke="#eab163" stroke-width="9" /><path d={half ? 'M50 10a40 40 0 0 1 0 80z' : 'M50 10a40 40 0 0 0 0 80z'} fill="#f2543d" /></svg>

function Pizza({ round, box: field, w, hint, onGood, onMiss, onDone }: Playing<Cooking>) {
  const { want, shelf, alone } = round, later = useLater(), k = kitchen(field, round), halves = want[0]!.half !== undefined, [on, setOn] = useState<Piece[]>([]), [no, setNo] = useState(false), [picked, setPicked] = useState<Food | ''>(''), [baked, setBaked] = useState<'' | 'in' | 'out'>(''), n = useRef(0)
  const plate = inside(k.work, 1), r = plate.w / 2 * .94, mid = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }, size = Math.min(k.lies.size * 1.12, 176)
  const has = (f: Food, half: number | undefined) => on.filter(p => p.food === f && (!halves || halfOf(p.x) === half)).length, asked = (f: Food, half: number | undefined) => want.find(a => a.food === f && (!halves || a.half === half))?.n ?? 0
  const tooMuch = on.find(p => { const h = halves ? halfOf(p.x) : undefined; return has(p.food, h) > asked(p.food, h) }), misses = want.find(a => has(a.food, a.half) < a.n), right = !tooMuch && !misses
  const wrong = () => { setNo(true); later.after(450, () => setNo(false)); onMiss() }
  const add = (food: Food, x: number, y: number) => { setPicked(''); if (baked) return; const h = halves ? halfOf(x) : undefined; if (alone ? on.length >= MOST : has(food, h) >= asked(food, h)) { wrong(); return } setOn([...on, { id: n.current++, food, x, y }]); if (has(food, h) < asked(food, h)) onGood() }
  /** The first place where nothing lies yet. */
  const place = (food: Food, half: 0 | 1 | undefined) => { for (let i = 0; ; i++) { const [x, y] = spotOn(i, half); if (i >= MOST || !on.some(p => Math.hypot(p.x - x, p.y - y) < .17)) { add(food, x, y); return } } }
  const { held, from, copy } = useTake<Food>({ onTap: f => { if (baked) return; if (halves) setPicked(picked === f ? '' : f); else place(f, undefined) }, onDrop: (f, p) => { const x = (p.x - mid.x) / r, y = (p.y - mid.y) / r, d = Math.hypot(x, y); if (d < 1.1) { const s = Math.min(1, .74 / d); add(f, x * s, y * s) } }, onTake: () => setPicked('') })
  const bake = () => { if (baked) return; if (!right) { wrong(); return } onGood(); setBaked('in'); later.after(BAKES, () => setBaked('out')); later.after(BAKES + SERVED, () => onDone()) }
  const oven = { x: Math.min(k.work.x + k.work.w - 40, mid.x + r * .94), y: Math.min(plate.y + plate.h - 40, mid.y + r * .8) }, heat = Math.max(64, Math.min(104, r * .42)), piece = Math.max(k.topping, 40)
  const list = (half?: 0 | 1) => <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }}>{want.filter(a => a.half === half).map(a => <Counted key={a.food} a={a} w={w} tick={!alone && has(a.food, a.half) === a.n}><Slice name={a.food} /></Counted>)}</div>
  const bowl = misses ? k.lies.at(shelf.indexOf(misses.food)) : null, there = misses?.half === undefined ? mid : { x: mid.x + (misses.half ? .4 : -.4) * r, y: mid.y }
  return (
    <>
      <Order k={k} no={no} glad={right} who={1}>{halves ? <div class="g-halves" data-below={k.below || undefined}>{([0, 1] as const).map(h => <section key={h} aria-label={w.cooking.half[h]!}><Half half={h} />{list(h)}</section>)}</div> : list()}</Order>
      <span class="g-plate" aria-hidden="true" style={at(mid, plate.w * 1.03)} />
      <div class="g-pizza" data-bakes={baked || undefined} style={at(mid, r * 2)}>
        <svg viewBox="0 0 472 472" aria-hidden="true"><path d={CRUST} fill={baked === 'out' ? '#c9813a' : '#eab163'} /><circle cx="236" cy="236" r="204" fill="#e2492f" /><circle cx="236" cy="236" r="192" fill={baked === 'out' ? '#ffc94f' : '#ffd76a'} /><g fill={baked === 'out' ? '#e9a13a' : '#ffe7a3'}><circle cx="150" cy="160" r="30" /><circle cx="350" cy="130" r="24" /><circle cx="386" cy="300" r="28" /><circle cx="180" cy="376" r="28" /><circle cx="270" cy="258" r="22" /></g>{halves && <path d="M236 40v392" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 20" />}</svg>
        {on.map(p => { const style = { ...at({ x: r + p.x * r, y: r + p.y * r }, piece), rotate: `${p.id * 53 % 360}deg` }; return alone && !baked ? <button type="button" key={p.id} class="g-topping" aria-label={`${w.food[p.food]}. ${w.cooking.off}`} style={style} onClick={() => setOn(on.filter(o => o !== p))}><Slice name={p.food} /></button> : <span key={p.id} class="g-topping" aria-hidden="true" style={style}><Slice name={p.food} /></span> })}
        {baked === 'out' && <svg class="g-steam" viewBox="0 0 100 40" aria-hidden="true"><path d="M34 36c-5-8 5-12 0-22M50 34c-5-8 5-12 0-22M66 36c-5-8 5-12 0-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" /></svg>}
      </div>
      {halves && ([0, 1] as const).map(h => <button type="button" key={h} class="g-goal g-side" aria-label={w.cooking.half[h]!} disabled={!picked} onClick={() => { if (picked) place(picked, h) }} style={{ ...box({ x: mid.x - (h ? 0 : r), y: mid.y - r, w: r, h: 2 * r }), borderRadius: h ? '0 999px 999px 0' : '999px 0 0 999px' }} />)}
      {shelf.map((f, i) => <button type="button" key={f} class="g-take" aria-label={w.food[f]} aria-pressed={halves ? picked === f : undefined} disabled={!!baked} style={at(k.lies.at(i), size, size * 136 / 184)} {...from(f)}><Bowl name={f} /></button>)}
      {(alone ? on.length > 0 : right) && !baked && <button type="button" class="g-oven" data-calls={right && !alone || undefined} aria-label={w.cooking.bake} style={at(oven, heat)} onClick={bake}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6c6 22 32 28 32 56a32 32 0 0 1-64 0c0-14 8-20 12-30 6 4 8 8 10 14 8-10 12-24 10-40z" fill="#ff8a2b" /><path d="M50 50c4 12 16 14 16 26a16 16 0 0 1-32 0c0-12 12-14 16-26z" fill="#ffcb2e" /></svg></button>}
      {held && <span ref={copy} class="g-copy" aria-hidden="true" style={at(held.at, piece * 1.25)}><Slice name={held.what} /></span>}
      {hint && !held && !baked && (right ? <Hand from={oven} /> : tooMuch ? <Hand from={{ x: mid.x + tooMuch.x * r, y: mid.y + tooMuch.y * r }} /> : picked ? <Hand from={there} /> : <Hand from={bowl!} to={there} />)}
    </>
  )
}
const Play = (p: Playing<Cooking>) => p.round.dish === 'soup' ? <Soup {...p} /> : <Pizza {...p} />
export const cooking: Game<Cooking> = { id: 'cooking', make, task: (r, w, turn) => r.dish === 'pizza' ? r.want[0]!.half === undefined ? w.cooking.pizza : w.cooking.halves : turn ? w.cooking.stir : w.cooking.soup, end: (w, r) => r.dish === 'soup' ? w.cooking.yum : w.cooking.ready, back: ['#ffcc8c', '#ffbd73'], Play }
