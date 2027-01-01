/** Adding up: tap them to count, and then the card with the answer, or write it oneself. */
import { useEffect, useRef } from 'preact/hooks'
import { nth } from '../kids/looks'
import { FORMS, read } from './digits'
import type { Game, Playing } from './game'
import type { Area } from './lay'
import { at, Hand, useLater } from './parts'
import { INK, line, Written } from './pens'
import { itemsOf } from './letters'
import type { Road } from './roads'
import { Friend, Tap, useClicks, useKeep, useNow } from './scene'
import { laySums, make, total, type Sums } from './sums'
import './sums.css'
import { Thing } from './Thing'

/** So long after the last stroke a digit is read; so long one sees it before it goes; and what one looks at when it is right. */
const READS = 1300, GOES = 750, LOOKS = 1300, EACH = 130
/** So often wrong, and the digit stands there to go over. */
const GHOST = 3
/** Finer than one can see, and it has to be written down. */
const fine = (n: number) => Math.round(n * 1e3) / 1e3
const Digits = ({ n, colour }: { n: number | string; colour?: string }) => <Written items={itemsOf([...`${n}`].map(sign => ({ sign, mark: '' })), 'print')} colour={colour} thick={.17} />

function Play({ round: { sums, writes }, box, w, hint, idle, onGood, onMiss, onSign, onDone, onTurn, onSay, onEarn }: Playing<Sums>) {
  const t = w.sums, later = useLater(), first = writes ? t.write(`${total(sums[0]!)}`.length) : t.ask, keep = useKeep(), [turn, turnNow, setTurn] = useNow(0, 'turn'), [counted, countedNow, setCounted] = useNow<number[]>([], 'counted'), [out, outNow, setOut] = useNow(0, 'out'), [right, rightNow, setRight] = useNow(false), [no, , setNo] = useNow(-1), [misses, missesNow, setMisses] = useNow(0, 'misses'), [ready, readyNow, setReady] = useNow<number[]>([], 'ready')
  const sum = sums[turn]!, all = total(sum), lay = laySums(box, sum, writes), digits = [...`${all}`].map(Number)
  const good = () => {
    if (rightNow.current) return
    setRight(true); setOut(sum.box < 0 ? 0 : sum.parts[sum.box]!); onGood(); onSay(t.together(all))
    const last = turnNow.current === sums.length - 1
    if (last) onEarn()
    later.after(LOOKS + all * EACH, () => { if (last) { onDone(); return } digits.forEach((_, k) => keep?.set(inkOf(turnNow.current, k), undefined)); setTurn(turnNow.current + 1); setRight(false); setCounted([]); setOut(0); setMisses(0); setReady([]); setNo(-1); onSay(first); onTurn(turnNow.current) })
  }
  const bad = (which: number, says: string) => { setNo(-1); requestAnimationFrame(() => setNo(which)); later.after(500, () => setNo(-1), true); setMisses(missesNow.current + 1); onSay(says); onMiss() }
  const choose = (i: number) => { if (rightNow.current) return; if (sum.choices[i] === all) good(); else { setNo(i); later.after(500, () => setNo(-1), true); setMisses(missesNow.current + 1); onSay(t.count); onMiss() } }
  const written = (k: number) => { if (readyNow.current.includes(k)) return; setReady([...readyNow.current, k]); if (readyNow.current.length === digits.length) good(); else onGood() }
  /** Everybody, group by group; of those in the box only who came out. */
  const ones = sum.parts.flatMap((n, g) => Array.from({ length: g === sum.box ? out : n }, (_, i) => ({ g, i }))), place = (k: number) => right ? lay.together(k) : lay.plates[ones[k]!.g]!.at(ones[k]!.i), size = right ? lay.close : lay.size
  const count = (k: number) => { if (right || countedNow.current.includes(k)) return; setCounted([...countedNow.current, k]); onGood() }, next = ones.findIndex((_, k) => !counted.includes(k)), left = sum.box < 0 ? 0 : sum.parts[sum.box]! - out
  const answer = sum.choices.indexOf(all)
  return (
    <div class="act-all">
      {right ? <i class="sum-plate sum-together" style={place_(lay.whole)} /> : lay.plates.map((p, g) => <i key={g} class="sum-plate" data-g={g} data-part={g === sum.box ? undefined : sum.parts[g]} style={place_(p)} />)}
      {!right && lay.plates.slice(1).map((p, g) => <b key={g} class="sum-plus" aria-hidden="true" style={{ left: `${p.x - lay.plus}px`, top: `${p.y}px`, width: `${lay.plus}px`, height: `${p.h}px`, fontSize: `${lay.plus * 1.15}px` }}>+</b>)}
      {sum.box >= 0 && !right && <Tap at={lay.lid} size={lay.lid.size} label={t.box(sum.parts[sum.box]!)} kind="sum-box-tap" off={!left} onTap={() => { if (outNow.current < sum.parts[sum.box]!) { setOut(outNow.current + 1); onGood() } }}><span class="sum-box" data-part={sum.parts[sum.box]} data-open={out > 0 ? '' : undefined}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M10 38h80v50a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z" fill="#8a5cf6" /><path class="sum-lid" d="M4 24h92v18H4z" fill="#6d3df0" /><rect x="26" y="46" width="48" height="44" rx="10" fill="#fff" /></svg><Digits n={sum.parts[sum.box]!} /></span></Tap>}
      {ones.map((o, k) => { const n = right ? k + 1 : counted.indexOf(k) + 1, p = place(k); return (
        <One key={`${turn}.${o.g}.${o.i}`} label={sum.kind === 'friend' ? w.figure(k + 1) : w.thing[sum.kind]} style={{ ...at(p, size), '--late': `${k * EACH}ms`, '--s': `${size}px` }} n={n} hops={right} off={right} onTap={() => count(k)}>{sum.kind === 'friend' ? <Friend look={nth(k + turn * 3)} size={size * .86} glad={right || n > 0} /> : <Thing name={sum.kind} />}</One>
      ) })}
      <p class="sum-line" aria-live="polite" style={{ ...place_(lay.line), fontSize: `${lay.line.h * .66}px` }}>{sum.parts.map((n, g) => <span key={g}>{g > 0 && <i>+</i>}<b data-g={g}>{n}</b></span>)}<i>=</i><b class="sum-answer" data-right={right ? '' : undefined}>{right ? all : '?'}</b></p>
      {lay.cards.map((c, i) => <Tap key={`${turn}.${i}`} at={c} size={c.size} label={`${sum.choices[i]!}`} off={right} kind={`sum-card ${no === i ? 'g-no' : ''} ${right && i === answer ? 'right' : ''}`} onTap={() => choose(i)}><Digits n={sum.choices[i]!} /></Tap>)}
      {lay.slates.map((p, k) => <Slate key={`${turn}.${k}`} name={inkOf(turn, k)} at={p} want={digits[k]!} label={digits.length > 1 ? t.slates[k]! : t.slate} ready={ready.includes(k)} ghost={misses >= GHOST} shakes={no === k} onReady={() => written(k)} onSign={(d, good) => onSign(`${d}`, 'write', good)} onOther={d => bad(k, d === null ? t.unclear : t.reads(d))} />)}
      {hint && answer >= 0 && !right && <Hand from={lay.cards[answer]!} />}
      {idle && !hint && !right && (left > 0 && !out ? <Hand from={lay.lid} /> : next >= 0 && <Hand from={place(next)} />)}
    </div>
  )
}
/** What was written for this digit of this sum. */
const inkOf = (turn: number, k: number) => `ink.${turn}.${k}`
const place_ = ({ x, y, w, h }: Area) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })

function One({ label, style, n, hops, off, onTap, children }: { label: string; style: Record<string, string>; n: number; hops: boolean; off: boolean; onTap: () => void; children: preact.ComponentChildren }) {
  const clicks = useClicks()
  return <button type="button" class="sum-one" data-hops={hops ? '' : undefined} disabled={off} aria-label={label} style={style} onPointerUp={e => { clicks.mark(e.currentTarget); onTap() }} onClick={e => { if (clicks.free(e.currentTarget)) onTap() }}><span>{children}</span>{n > 0 && <b>{n}</b>}</button>
}

/** A place for one digit. What is written there is read a moment after the last stroke; the right one at once. */
function Slate({ name, at: p, want, label, ready, ghost, shakes, onReady, onOther, onSign }: { name: string; at: Area; want: number; label: string; ready: boolean; /** The digit stands there faintly. */ ghost: boolean; shakes: boolean; onReady: () => void; onOther: (read: number | null) => void; onSign: (digit: number, good: boolean) => void }) {
  const [ink, inkNow, setInk] = useNow<Road[]>([], name), pen = useRef<number | null>(null), later = useLater(), tried = useRef(false), unit = Math.min(p.w, p.h) * .6, own = FORMS[want]![0]!, wide = Math.max(...own.flat().map(q => q[0]))
  const point = (e: PointerEvent): [number, number] => { const r = (e.currentTarget as Element).closest('.g-field')?.getBoundingClientRect(); return [fine((e.clientX - (r?.left ?? 0) - p.x) / unit), fine((e.clientY - (r?.top ?? 0) - p.y) / unit)] }
  /** Once for each: written by oneself, and not over the one that stands there. */
  const tell = (d: number, good: boolean) => { if (!tried.current && !ghost) onSign(d, good) }
  const look = () => {
    if (read(inkNow.current, want) === want) { later.stop(); tell(want, true); onReady(); return }
    later.after(READS, () => { const d = read(inkNow.current, want); if (d === null) { tell(want, false); tried.current = true } else tell(d, true); onOther(d); later.after(GOES, () => setInk([])) })
  }
  // Left in the middle of a stroke: then it is read now.
  useEffect(() => { if (inkNow.current.length && !ready) look() }, [])
  return (
    <button type="button" data-one="" class={`sum-slate ${shakes ? 'g-no' : ''}`} data-ready={ready ? '' : undefined} aria-label={label} disabled={ready} style={place_(p)}
      onPointerDown={e => { if (e.button || pen.current !== null || ready) return; pen.current = e.pointerId; later.stop(); e.currentTarget.setPointerCapture?.(e.pointerId); setInk([...inkNow.current, [point(e)]]) }}
      onPointerMove={e => { if (pen.current !== e.pointerId) return; const q = point(e), all = inkNow.current, last = all.at(-1); if (!last) return; const was = last.at(-1)!; if (Math.hypot(q[0] - was[0], q[1] - was[1]) > .01) setInk([...all.slice(0, -1), [...last, q]]) }}
      onPointerUp={e => { if (pen.current !== e.pointerId) return; pen.current = null; look() }} onPointerCancel={e => { if (pen.current === e.pointerId) { pen.current = null; look() } }}
      onKeyDown={e => { if (!/^\d$/.test(e.key) || ready) return; e.preventDefault(); later.stop(); if (Number(e.key) === want) { setInk(own.map(r => r.map(([x, y]): [number, number] => [x + (p.w / unit - wide) / 2, y + (p.h / unit - 1) / 2]))); onReady() } else onOther(Number(e.key)) }}>
      <svg viewBox={`0 0 ${p.w} ${p.h}`} aria-hidden="true">
        <path d={`M${p.w * .08} ${p.h * .84}H${p.w * .92}`} stroke="#c3cfe6" stroke-width="4" stroke-linecap="round" />
        {ghost && !ready && <g class="sum-ghost" fill="none" stroke="#c3cfe6" stroke-width={unit * .13} stroke-linecap="round" stroke-linejoin="round">{own.map((r, k) => <path key={k} d={line(r.map(([x, y]) => ({ x: x * unit + (p.w - wide * unit) / 2, y: y * unit + p.h * .84 - unit })))} />)}</g>}
        <g class="sum-ink" fill="none" stroke={ready ? '#17874a' : INK} stroke-width={Math.max(9, unit * .1)} stroke-linecap="round" stroke-linejoin="round">{ink.map((r, k) => <path key={k} d={r.length > 1 ? line(r.map(([x, y]) => ({ x: x * unit, y: y * unit }))) : `${line(r.map(([x, y]) => ({ x: x * unit, y: y * unit })))}h.1`} />)}</g>
      </svg>
      {!ink.length && !ghost && <span class="sum-ask" aria-hidden="true">?</span>}
    </button>
  )
}
export const sums: Game<Sums> = { id: 'sums', make, task: (r, w) => r.writes ? w.sums.write(`${total(r.sums[0]!)}`.length) : w.sums.ask, end: w => w.sums.done, back: ['#ffd9e8', '#ffc4db'], Play }
