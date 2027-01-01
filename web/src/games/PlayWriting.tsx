/** Letters and numbers to write, with as much help as the level gives; what does not work out gets more of it. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Ducks, SignMaker } from './AfterWriting'
import type { Game, Playing } from './game'
import { KEEPS } from './hands'
import { has, joins, keep, long, rather, spent, written } from './ink'
import type { Point } from './lay'
import { glyph, isDigit, itemsOf, MIDDLE, type Item } from './letters'
import { Hand, useLater } from './parts'
import { areaOf, INK, lastPen, line, Lines, Pens, PENS, Rainbow, Written, type Pen } from './pens'
import type { Road } from './roads'
import { useKept, useNow } from './scene'
import { HELP, LESS, makeName, makeNumbers, makeWriting, sheetsOf, THICK, type Help, type Sheet, type Writing } from './writing'

/** So many points further a finger may be on the road; so long it waits before it helps, and before the next sheet. */
const AHEAD = 14, WAITS = 3200, PAUSE = 700, ALIVE = 2600, CALLS = 900
/** So far beside a letter it is still about that one. */
const NEAR = .12
/** A digit may not be another one: with a number that would be a mistake. */
const DIGITS = [...'0123456789'].map(d => glyph(d).strokes)
/** How a letter goes away when it comes to life: a round one rolls, one with bends goes like a snake, and the others hop. */
const wayOf = (signs: string) => /^[OQCGoce]/.test(signs) ? 'rolls' : signs.length > 1 || /^[SZJsz]/.test(signs) ? 'slides' : 'hops'
/** What comes after the last letter. */
type Then = 'alive' | 'ducks' | 'sign'
/** What was done for one letter: the ink, in the height of a capital; how far along the road; and how much more help it got. */
interface Own { ink: Road[]; far: { stroke: number; at: number }; more: number }
const NEW: Own = { ink: [], far: { stroke: 0, at: 0 }, more: 0 }, key = (i: Item) => `${i.from}-${i.to}`, beside = (i: Item, x: number) => Math.max(0, i.x - x, x - i.x - i.glyph.wide)
/** Finer than one can see, and it has to be written down. */
const fine = (n: number) => Math.round(n * 1e3) / 1e3
const less = (help: Help, n: number): Help => n ? less(LESS[help], n - 1) : help

function Write({ round, box, w, who, hint, idle, onGood, onMiss, onSign, onDone, onTurn, onSay, onPaint, onEarn, then }: Playing<Writing> & { then: Then }) {
  /** By oneself, one begins with whichever letter one likes; with the help that comes before that, from the first to the last. */
  const { signs, hand, shows, wide } = round, counts = signs.some(isDigit), free = HELP.indexOf(round.help) >= HELP.indexOf('over')
  /** What was done for each letter; which signs are ready; the letter that was touched last; and a sheet that is still looked at. */
  const [, owns, setOwns] = useNow<Readonly<Record<string, Own>>>({}, 'owns'), [, done, setDone] = useNow<number[]>([], 'done'), [, turn, setTurn] = useNow(-1, 'turn'), [stays, setStays] = useState(-1), [no, setNo] = useState(false), [calls, setCalls] = useState(false), [pen_, setPen] = useKept<Pen>(lastPen, 'pen'), [after, setAfter] = useState(false), kind = PENS[pen_]
  const field = useRef<HTMLDivElement>(null), pen = useRef<number | null>(null), /** So many strokes there were when it came down. */ had = useRef(0), later = useLater(), waits = useRef<ReturnType<typeof setTimeout>>(undefined), rests = useRef(false), lost = useRef(false), gap = useRef(false)
  const own = (i: Item) => owns.current[key(i)] ?? NEW, change = (i: Item, next: Partial<Own>) => setOwns({ ...owns.current, [key(i)]: { ...own(i), ...next } }), helpOf = (i: Item) => less(round.help, own(i).more), ended = (i: Item) => { for (let n = i.from; n < i.to; n++) if (!done.current.includes(n)) return false; return true }
  const area = areaOf(box), top = area.y, sheets = useMemo(() => sheetsOf(round, area), [round, box.w, box.h]), sheet: Sheet = sheets.find(s => s.items.some(i => i.from === stays || (stays < 0 && !ended(i)))) ?? sheets.at(-1)!
  const { unit, x: left, y: up } = sheet, current = () => { const open = sheet.items.filter(i => !ended(i)); return (free && open.find(i => i.from === turn.current)) || open[0] }
  const item = current(), help = item ? helpOf(item) : round.help, strokes = item?.glyph.strokes ?? [], { ink, far } = item ? own(item) : NEW, thick = THICK[hand] * unit * (.72 + .28 * wide), pens = Math.max(9, thick * .5), hue = (i: Item) => kind.hues[i.from % kind.hues.length]!
  const at = (i: Item, [x, y]: readonly [number, number]): Point => ({ x: left + (i.x + x) * unit, y: up + y * unit }), path = (i: Item, r: Road) => line(r.map(p => at(i, p)))
  useEffect(() => () => clearTimeout(waits.current), [])
  useEffect(() => onPaint(kind.back), [pen_])
  // Turned: what lies there is another sheet, so what is not ready begins again.
  const turned = useRef(false)
  useEffect(() => { if (!turned.current) { turned.current = true; return } if (rests.current) return; const all = sheets.flatMap(s => s.items).filter(ended); setOwns(Object.fromEntries(all.map(i => [key(i), own(i)]))) }, [box.w, box.h])

  /** Only what one writes without the letter leading the hand, and only the first time. */
  const tell = (i: Item, good: boolean) => { if (free && !own(i).more && i.to - i.from === 1) onSign(signs[i.from]!.sign.toLowerCase(), 'write', good) }
  const ready = (i: Item, ink: Road[]) => {
    tell(i, true)
    clearTimeout(waits.current); pen.current = null; change(i, { ink, far: NEW.far }); setDone([...done.current, ...Array.from({ length: i.to - i.from }, (_, n) => i.from + n)]); onGood()
    // A space is not written.
    if (signs.every((s, n) => s.sign === ' ' || done.current.includes(n))) { rests.current = true; setStays(i.from); onEarn(); if (then === 'alive') { setAfter(true); later.after(ALIVE, () => onDone()) } else later.after(PAUSE, () => { setAfter(true); onSay(then === 'ducks' ? w.ducks.count : w.plate.make) }); return }
    const next = current()
    if (next) { lookAgain(next); return }
    rests.current = true; setStays(i.from); later.after(PAUSE, () => { rests.current = false; setStays(-1); if (counts) onTurn(sheets.indexOf(sheet) + 1) })
  }
  const again = (i: Item) => { tell(i, false); clearTimeout(waits.current); pen.current = null; setNo(true); later.after(420, () => setNo(false), true); change(i, { ink: [], far: NEW.far, more: own(i).more + (helpOf(i) === 'road' ? 0 : 1) }); onMiss() }
  /** As many strokes as it has, and still not the letter: a little later it begins anew. */
  const lookAgain = (i: Item) => { clearTimeout(waits.current); if (helpOf(i) !== 'inside' && helpOf(i) !== 'road' && own(i).ink.length >= i.glyph.strokes.length) waits.current = setTimeout(() => again(i), WAITS) }
  /** A stroke is finished: is it the letter? */
  const look = (i: Item) => {
    const { ink } = own(i), strokes = i.glyph.strokes, help = helpOf(i)
    if (!ink.length || rests.current || ended(i)) return
    if (written(ink, strokes, help !== 'inside') && !(DIGITS.includes(strokes) && rather(ink, strokes, DIGITS))) { ready(i, ink); return }
    if (help !== 'inside' && spent(ink, strokes)) again(i); else lookAgain(i)
  }
  /** Along the road, as far as the finger is. */
  const follow = (i: Item, p: readonly [number, number], leap = 0) => {
    const strokes = i.glyph.strokes, { stroke, at: k } = own(i).far, way = strokes[stroke]!, reach = Math.max(thick / 2 + 26, unit * .15) / unit
    let to = leap ? Math.min(way.length - 1, k + leap) : k
    if (!leap) for (let n = k + 1; n <= Math.min(way.length - 1, k + AHEAD); n++) if (Math.hypot(way[n]![0] - p[0], way[n]![1] - p[1]) < reach) to = n
    if (to === k) { if (Math.hypot(way[k]![0] - p[0], way[k]![1] - p[1]) > reach * 2.2 && !lost.current) { lost.current = true; onMiss() } return }
    lost.current = false
    if (to < way.length - 1) { change(i, { far: { stroke, at: to } }); return }
    if (stroke < strokes.length - 1) { pen.current = null; change(i, { far: { stroke: stroke + 1, at: 0 } }); return }
    ready(i, strokes)
  }
  const mark = (i: Item, e: PointerEvent, begins: boolean) => {
    const b = field.current!.getBoundingClientRect(), p: [number, number] = [fine((e.clientX - b.left - left) / unit - i.x), fine((e.clientY - b.top - up) / unit)], strokes = i.glyph.strokes, help = helpOf(i)
    if (help === 'road') { follow(i, p); return }
    const on = help === 'inside' ? keep(p, strokes, thick * .3 / unit) : p, { ink } = own(i)
    if (begins) gap.current = true
    // The finger is away from the letter: where it comes back another line begins.
    if (!on) { gap.current = true; return }
    clearTimeout(waits.current)
    const last = ink.at(-1), was = last?.at(-1)
    if (!last || !was || gap.current || (help === 'inside' && !joins(was, on, strokes, thick * .5 / unit + .03))) { gap.current = false; change(i, { ink: [...ink, [on]] }) }
    else if (Math.hypot(on[0] - was[0], on[1] - was[1]) > .008) change(i, { ink: [...ink.slice(0, -1), [...last, on]] })
  }
  const down = (e: PointerEvent) => {
    let i = current()
    if (pen.current !== null || rests.current || !i || (e.target as Element).closest('button')) return
    // The letter that is touched; one that was begun already has a little more room around it.
    const x = (e.clientX - field.current!.getBoundingClientRect().left - left) / unit, off = (o: Item) => beside(o, x) - (o === i && own(o).ink.length ? NEAR : 0), there = sheet.items.filter(o => !free || !ended(o)).reduce((a, b) => off(b) < off(a) ? b : a)
    if (free) { setTurn(there.from); i = there }
    else if (there !== i && beside(i, x) > NEAR) { setCalls(true); later.after(CALLS, () => setCalls(false), true); if (helpOf(i) !== 'road') return }
    pen.current = e.pointerId; had.current = own(i).ink.length; lost.current = false; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); mark(i, e, true)
  }
  const lift = (e: PointerEvent) => {
    if (pen.current !== e.pointerId) return
    pen.current = null; const i = current(); if (!i) return
    // It was a hand that lay there: the dot goes that it left.
    const { ink } = own(i), dot = ink.slice(had.current); if (e.type === 'pointercancel' && dot.length && dot.every(r => long(r) * unit < KEEPS)) { change(i, { ink: ink.slice(0, had.current) }); return }
    look(i)
  }
  /** With the keys the pencil goes along the letter, whatever help there is. */
  const keys = (e: KeyboardEvent) => {
    if (!item || rests.current || !(e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter')) return
    e.preventDefault()
    if (help === 'road') { follow(item, [0, 0], 4); return }
    const { stroke, at: k } = own(item).far, way = strokes[Math.min(stroke, strokes.length - 1)]!, to = Math.min(way.length, k + 6), ends = to === way.length
    change(item, { ink: [...strokes.slice(0, stroke), way.slice(0, to)], far: ends ? { stroke: stroke + 1, at: 0 } : { stroke, at: to } }); if (ends) look(item)
  }

  const sees = (help: Help) => { const n = HELP.indexOf(help); return { road: n < 3, faint: help === 'faint', dashes: n < 3, dots: help === 'dots', starts: n < 3 || help === 'dots' || help === 'starts' } }
  const step = help === 'road' ? far.stroke : Math.min(ink.length, strokes.length - 1), way = strokes[step], from = help === 'road' ? far.at : 0, hasLines = hand !== 'capitals', end = way && item && at(item, way[Math.min(way.length - 1, from + 26)]!), start = way && item && at(item, way[from]!)
  // The word stands above it as soon as the letters themselves do not say it any more; by heart only until the first stroke, of each number again.
  const above = sheets.length > 1 && !(counts && help === 'memory') || HELP.indexOf(help) > 2 && (help !== 'memory' || sheet.items.every(i => !own(i).ink.length) || hint), size = Math.max(40, Math.min(112, unit * .34))
  const lines = sheet.items.reduce((n, i) => Math.max(n, i.x + i.glyph.wide), 0), x0 = Math.max(4, left - unit * .16), x1 = Math.min(box.w - 4, left + (lines + .16) * unit), dash = Math.max(3, thick * .11)
  if (after && then === 'ducks') return <Ducks n={Number(numbersOf(round).at(-1))} box={box} w={w} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} />
  if (after && then === 'sign') return <SignMaker signs={signs} hand={hand} who={who} box={box} w={w} idle={idle} onGood={onGood} onSay={onSay} onDone={() => onDone()} />
  return (
    <div class="g-write" ref={field} data-one="" data-help={help} data-pen={pen_} onPointerDown={down} onPointerMove={e => { const i = current(); if (pen.current === e.pointerId && i) mark(i, e, false) }} onPointerUp={lift} onPointerCancel={lift}>
      {above && <p class="g-sample" aria-label={signs.map(s => s.sign).join('')} style={{ height: `${top - 14}px`, left: `${Math.max(88, area.x)}px` }}><Written items={itemsOf(signs, hand)} on={i => sheets.length > 1 && !(i.from >= sheet.items[0]!.from && i.from <= sheet.items.at(-1)!.from) ? '#9db4d8' : undefined} /></p>}
      <svg aria-hidden="true">
        {pen_ === 'rainbow' && <defs><Rainbow over={unit * 1.1} /></defs>}
        {sheet.items.map(i => (free ? !ended(i) : i === item) && <rect key={i.from} class="g-turn" data-calls={calls && !free ? '' : undefined} data-free={free || undefined} x={left + (i.x - .1) * unit} y={up - unit * .08} width={(i.glyph.wide + .2) * unit} height={unit * 1.16} rx={unit * .12} fill={kind.low} fill-opacity={HELP.indexOf(helpOf(i)) > 4 ? .85 : .5} />)}
        <g stroke={kind.ink} stroke-linecap="round"><path d={`M${x0} ${up}H${x1}`} stroke-width="2" opacity=".35" />{hasLines && <path d={`M${x0} ${up + MIDDLE[hand] * unit}H${x1}`} stroke-width="2" stroke-dasharray="2 9" opacity=".45" />}<path d={`M${x0} ${up + unit}H${x1}`} stroke-width="4" opacity=".7" /></g>
        <g fill="none" stroke-linecap="round" stroke-linejoin="round" class={no ? 'g-no' : undefined}>
          {sheet.items.map(i => { const past = ended(i), here = !past && (free || i === item), s = sees(helpOf(i)), wrote = past ? owns.current[key(i)]?.ink ?? i.glyph.strokes : null, all = i.glyph.strokes; return (
            <g key={i.from} data-ready={past ? '' : undefined}>
              {(s.road || s.faint) && !after && <g opacity={s.faint ? .16 + .3 * shows : here || past ? 1 : .38}><g stroke={kind.edge} stroke-width={thick + Math.max(5, thick * .17)}>{all.map((r, k) => <path key={k} d={path(i, r)} />)}</g><g stroke={kind.road} stroke-width={thick}>{all.map((r, k) => <path key={k} d={path(i, r)} />)}</g></g>}
              {s.dots && !past && <g stroke={kind.ink} stroke-width={dash * 1.6} stroke-dasharray={`.1 ${dash * (3.4 + 3.4 * (1 - shows))}`} opacity=".7">{all.map((r, k) => <path key={k} d={path(i, r)} />)}</g>}
              {here && s.dashes && <g stroke="#8d9bb8" stroke-width={dash} stroke-dasharray={`${dash * 2.2} ${dash * 2.4}`}>{all.map((r, k) => <path key={k} d={path(i, r)} />)}</g>}
              {wrote && (after ? <Alive item={i} at={at} unit={unit}><Lines pen={pen_} paths={wrote.map(r => path(i, r))} colour={hue(i)} width={pens} /></Alive> : <Lines pen={pen_} paths={wrote.map(r => path(i, r))} colour={hue(i)} width={pens} />)}
            </g>
          ) })}
          {item && <g class="g-strokes" data-item={item.signs}>{strokes.map((r, k) => <path key={k} d={path(item, r)} />)}</g>}
          {sheet.items.map(i => { const { ink, far } = own(i), help = helpOf(i), all = i.glyph.strokes, lines = help === 'road' ? all.slice(0, far.stroke + 1).map((r, k) => k < far.stroke ? r : r.slice(0, far.at + 1)).filter(r => r.length > 1 || long(r) > 0) : ink; return !ended(i) && lines.length > 0 && <g key={i.from}>
            {help === 'inside' && <mask id={`g-in${i.from}`} maskUnits="userSpaceOnUse" x="0" y="0" width={box.w} height={box.h}><g stroke="#fff" stroke-width={thick}>{all.map((r, k) => <path key={k} d={path(i, r)} />)}</g></mask>}
            <Lines kind="g-ink" pen={pen_} colour={hue(i)} width={pens} mask={help === 'inside' ? `url(#g-in${i.from})` : undefined} paths={lines.map(r => r.length > 1 ? path(i, r) : `${path(i, r)}h.1`)} />
          </g> })}
        </g>
        {sheet.items.map(i => { const { ink, far } = own(i), s = sees(helpOf(i)); return !ended(i) && (free || i === item) && s.starts && <Signs key={i.from} item={i} at={at} thick={thick} joined={hand === 'joined' && i.signs.toLowerCase() === i.signs} arrows={s.dashes} done={i.glyph.strokes.map((r, k) => helpOf(i) === 'road' ? k < far.stroke : has(ink, r))} /> })}
      </svg>
      {item && start && <button type="button" class="g-pen" data-shows={help === 'road' || undefined} aria-label={help === 'road' ? w.pen : w.write(item.signs)} style={{ left: `${start.x}px`, top: `${start.y}px`, width: `${size}px`, height: `${size}px` }} onKeyDown={keys}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M4 96 14 64 36 86z" fill="#ffe0b8" /><path d="M4 96l4-13 9 9z" fill={INK} /><path d="M14 64 70 8a10 10 0 0 1 14 0l8 8a10 10 0 0 1 0 14L36 86z" fill={pen_ === 'pencil' ? hue(item) : '#ffcb2e'} /><path d="M62 16l22 22 8-8a10 10 0 0 0 0-14l-8-8a10 10 0 0 0-14 0z" fill="#ff8ccb" /></svg></button>}
      {!after && <Pens box={box} pen={pen_} w={w} onPick={setPen} />}
      {ink.length > 0 && !rests.current && <button type="button" class="g-round g-rub" aria-label={w.wipe} onClick={() => { clearTimeout(waits.current); if (item) change(item, { ink: [], far: NEW.far }) }}><svg viewBox="0 0 40 40" width="36" aria-hidden="true"><path d="M5 25 21 9a4 4 0 0 1 6 0l7 7a4 4 0 0 1 0 6L22 34H13z" fill="#ff8ccb" stroke={INK} stroke-width="3" stroke-linejoin="round" /><path d="M13 17l13 13M11 35h24" stroke={INK} stroke-width="3" stroke-linecap="round" /></svg></button>}
      {hint && start && end && !ink.length && <Hand from={start} to={end} />}
    </div>
  )
}

/** A letter that has eyes, and goes its own way. */
function Alive({ item, at, unit, children }: { item: Item; at: (i: Item, p: readonly [number, number]) => Point; unit: number; children: preact.ComponentChildren }) {
  const high = item.glyph.strokes.flat().reduce((a, b) => b[1] < a[1] ? b : a), p = at(item, high), r = unit * .07
  return <g class="act-letter" data-way={wayOf(item.signs)} style={{ '--k': item.x, '--u': `${unit}px` }}>{children}<g stroke="none">{[-1, 1].map(s => <g key={s}><circle cx={p.x + s * r * 1.05} cy={p.y + r * .3} r={r} fill="#fff" /><circle cx={p.x + s * r * 1.05 + r * .2} cy={p.y + r * .4} r={r * .55} fill={INK} /></g>)}</g></g>
}

/** Where each stroke begins, in their order, and which way it goes; a joined one has a green start and a red end. */
function Signs({ item, at, thick, joined, arrows, done }: { item: Item; at: (i: Item, p: readonly [number, number]) => Point; thick: number; joined: boolean; arrows: boolean; /** Which strokes are written. */ done: boolean[] }) {
  const r = Math.max(9, Math.min(17, thick * .36)), all = item.glyph.strokes, starts: Point[] = []
  // Two that begin in the same place: the second one is a little further on its way.
  for (const s of all) { let k = 0; const clear = (p: Point) => starts.every(q => Math.hypot(p.x - q.x, p.y - q.y) > r * 2.1); while (k < s.length - 1 && !clear(at(item, s[k]!))) k++; starts.push(at(item, clear(at(item, s[k]!)) ? s[k]! : s[0]!)) }
  const head = (s: Road, k: number, colour: string) => { const p = at(item, s[k]!), q = at(item, s[Math.max(0, k - 4)]!), a = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI; return <path key={`${k}${colour}`} d={`M${-r * .9} ${-r * .75}L${r * .55} 0L${-r * .9} ${r * .75}z`} transform={`translate(${p.x} ${p.y}) rotate(${a})`} fill={colour} /> }
  const first = done.indexOf(false)
  return (
    <g class="g-begins" data-of={item.from}>
      {arrows && all.map((s, i) => long(s) > .16 && !done[i] && (joined ? Array.from({ length: Math.floor(long(s) / .55) }, (_, k) => head(s, Math.round((k + .6) * .55 / long(s) * (s.length - 1)), '#8d9bb8')) : head(s, s.length - 1, INK)))}
      {all.map((s, i) => { const p = starts[i]!, end = at(item, s.at(-1)!); return !done[i] && <g key={i}>{i === first && <circle class="g-first" cx={p.x} cy={p.y} r={r} fill="none" stroke="#17874a" stroke-width="4" />}{joined && long(s) > .16 && <circle cx={end.x} cy={end.y} r={r * .8} fill="#f2543d" />}<circle cx={p.x} cy={p.y} r={joined ? r * .85 : r} fill="#17874a" />{!joined && (all.length > 1 || arrows) && <text x={p.x} y={p.y} dy=".36em" text-anchor="middle" fill="#fff" font-size={r * 1.45} font-weight="850">{i + 1}</text>}</g> })}
    </g>
  )
}

/** One or two letters; none when it is a word. */
const lettersOf = ({ signs }: Writing) => { const all = signs.map(s => s.sign).filter(s => s !== ' '); return all.length > 2 ? [] : all }
const task = (kind: 'name' | 'letters') => (r: Writing, w: Parameters<Game<Writing>['task']>[1]) => kind === 'name' ? r.help === 'memory' ? w.writing.heart : w.tracing.name : lettersOf(r).length ? w.writing.letters : w.writing.word
export const name: Game<Writing> = { id: 'name', make: makeName, task: task('name'), end: w => w.looks, back: ['#ffd0b0', '#ffc097'], Play: p => <Write {...p} then="sign" /> }
export const writing: Game<Writing> = { id: 'writing', make: makeWriting, task: task('letters'), says: (r, _, w) => lettersOf(r).map(l => w.letter(l.toUpperCase())), end: w => w.looks, back: ['#bfe0ff', '#a9d3ff'], Play: p => <Write {...p} then="alive" /> }
/** The one or two numbers of a level. */
const numbersOf = ({ signs }: Writing) => signs.map(s => s.sign).join('').split(' ')
export const numbers: Game<Writing> = { id: 'numbers', make: makeNumbers, task: (r, w) => { const [one, two] = numbersOf(r); return w.numbers[two ? 'two' : one!.length > 1 ? 'one' : 'digit'] }, says: (r, turn) => numbersOf(r).slice(turn, turn + 1), end: w => w.looks, back: ['#c4f1d6', '#aee8c5'], Play: p => <Write {...p} then="ducks" /> }
