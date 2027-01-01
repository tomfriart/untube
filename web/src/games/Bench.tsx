/** The workbench of the dentist, the hairdresser and the animals. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { away, layBench, toolFor, type Job, type Rub } from './bench'
import './bench.css'
import { bubble, EDGE, empty, penOf, thin, wipe } from './dirt'
import type { Playing } from './game'
import type { Area, Point } from './lay'
import { at, Hand, useLater } from './parts'
import { useHad, useKeep, useNow } from './scene'
import { runs, sound, works, type Sound } from './sounds'
import { Star } from './Tools'
import { enough, pack, points, scrub, seen, unpack, type Left, type Points } from './washing'

export interface Tool { id: string; label: string; art: ComponentChildren; /** It is put down, not worked with. */ put?: boolean; /** The part of it that does the work, in a box of 100. */ tip?: [number, number]; /** How large it is in the hand, for one of 100 to work on. */ size?: number; rains?: boolean; /** What one hears: while it works, or … */ sound?: Sound; /** … `held`: as long as it is in the hand; `each`: every time it did something; `done`: when a place is ready. */ heard?: 'held' | 'each' | 'done' }
/** How it stands, for who draws it: `at`: how far this place of a job is, from 0 to 1. */
export interface Stand { stage: number; gone: readonly string[]; at: (id: string, i: number) => number; /** What works now. */ busy: string; all: boolean }
interface Props {
  play: Pick<Playing<unknown>, 'box' | 'hint' | 'idle' | 'onGood' | 'onMiss'>; /** All jobs of a stage can be done in any order; then comes the next. */ stages: readonly (readonly Job[])[]; tools: (stand: Stand) => Tool[]; label: string; table: string; /** The right tool says that it wants to be taken. */ helps: boolean; /** Already in the hand at the beginning. */ first?: string | undefined
  aside?: (area: Area, stand: Stand) => ComponentChildren; /** What lies below the layers that are rubbed off, and above them, in a box of 100. */ under: (stand: Stand) => ComponentChildren; over?: (stand: Stand) => ComponentChildren; back?: (lay: ReturnType<typeof layBench>) => ComponentChildren
  onStage: (stage: number) => void; /** This does not work here. */ onWrong: (tool: string, job?: string) => void; /** Something is being done. */ onBegin?: () => void; onAll: () => void
}
const FADE = 260, IN_VAIN = 190, TICK = 90, PARTS = 4, KEY = 7

export function Bench({ play: { box, hint, idle, onGood, onMiss }, stages, tools, label, table, helps, first = '', aside, under, over, back, onStage, onWrong, onBegin, onAll }: Props) {
  const later = useLater(), keep = useKeep(), had = useHad<Record<string, number[]>>('left'), [stage, stageNow, setStage] = useNow(0, 'stage'), [gone, goneNow, setGone] = useNow<string[]>([], 'gone'), [worn, wornNow, setWorn] = useNow<Record<string, number[]>>({}, 'worn'), [tool, toolNow, setTool] = useNow(first, 'tool'), [held, heldNow, setHeld] = useNow(false), [calls, , setCalls] = useNow(false), [all, allNow, setAll] = useNow(false), [busy, busyNow, setBusy] = useNow('')
  const stand: Stand = { stage, gone, at: (id, i) => gone.includes(id) ? 1 : worn[id]?.[i] ?? 0, busy, all }, kit = tools(stand), lay = layBench(box, kit.length, !!aside), { size, big } = lay, px = Math.round((100 + 2 * EDGE) / 100 * size * Math.min(2, globalThis.devicePixelRatio || 1))
  const rubs = stages.flat().filter((j): j is Rub => j.how === 'rub'), canvas = useRef<Record<string, HTMLCanvasElement | null>>({}), left = useRef<Record<string, Left>>(Object.fromEntries(Object.entries(had ?? {}).map(([id, l]) => [id, unpack(l)]))), field = useRef<HTMLDivElement>(null), sprite = useRef<HTMLSpanElement>(null)
  const hold = useRef<{ id: number; last: Point | null; vain: number; did: boolean; /** Where it is in now. */ inside: Set<string>; /** Where the finger is on the screen. */ now: Point; began?: boolean } | null>(null), kits = useRef(kit); kits.current = kit
  const opened = () => allNow.current ? [] : stages[stageNow.current]!.filter(j => !goneNow.current.includes(j.id)), done = (j: Job, i: number) => (wornNow.current[j.id]?.[i] ?? 0) >= 1
  /** What this one could do now. */
  const wants = (j: Job, t: string) => j.how === 'rub' ? j.tool === t : j.spots.some((_, i) => !done(j, i) && toolFor(j, i) === t)

  const lies = (j: Rub) => left.current[j.id] ??= (all => ({ left: all, of: all.length }))(points('all', j.on))
  /** So much is left of it now; what was not touched yet needs no writing down. */
  const wear = (j: Rub, now: Points) => { left.current = { ...left.current, [j.id]: { left: now, of: lies(j).of } }; const all = left.current, off = goneNow.current; keep?.set('left', () => Object.fromEntries(Object.entries(all).filter(([id, l]) => !off.includes(id) && (l.left.length < l.of || l.left.some(p => p.worn))).map(([id, l]) => [id, pack(l)]))) }
  /** What comes of it where it was rubbed. */
  const foam = (j: Rub, at: Points) => { const pen = j.makes && penOf(canvas.current[j.makes]); if (pen) at.forEach(p => { const x = p.x + (Math.random() - .5) * 7, y = p.y + (Math.random() - .5) * 7; if (j.on(x, y)) bubble(pen, x, y, 2 + Math.random() * 2.6, j.tint) }) }
  const paint = (j: Rub) => {
    const was = lies(j), el = canvas.current[j.id]; empty(el); const pen = penOf(el); if (!pen) return
    const every = points('all', j.on); j.draw(pen, every)
    if (was.left.length < was.of) { const still = new Set(was.left.map(p => `${p.x} ${p.y}`)); const off = every.filter(p => !still.has(`${p.x} ${p.y}`)); off.forEach(p => wipe(el, p, p, 4)); foam(j, off.filter((_, i) => i % 2)) }
    was.left.forEach(p => { if (p.worn) thin(el, p, seen(p.worn, j.reach, j.times)) })
  }
  // As it was, also when the screen turns.
  useEffect(() => { rubs.forEach(j => { if (!goneNow.current.includes(j.id) && (j.shows || stages.findIndex(s => s.includes(j)) <= stageNow.current)) paint(j) }) }, [px])

  const finish = (j: Job) => {
    setGone([...goneNow.current, j.id]); onGood(); if (j.how === 'rub') later.after(FADE, () => empty(canvas.current[j.id]), true)
    if (opened().length) return
    // What one holds stays in the hand: the next thing is taken by oneself.
    if (stageNow.current === stages.length - 1) { setAll(true); hold.current = null; setHeld(false); setBusy(''); onAll(); return }
    setStage(stageNow.current + 1); opened().forEach(k => { if (k.how === 'rub' && !k.shows) paint(k) }); setCalls(helps); onStage(stageNow.current)
  }
  /** The tool in the hand is heard, if this is a moment for it. */
  const hear = (when: 'works' | 'each' | 'done') => { const k = kits.current.find(x => x.id === toolNow.current); if (k?.sound && (k.put ? 'done' : k.heard === 'held' ? 'works' : k.heard ?? 'works') === when) (when === 'works' ? works : sound)(k.sound) }
  const add = (j: Job & { spots: unknown[] }, i: number, much: number) => {
    const was = wornNow.current[j.id] ?? [], now = Array.from(j.spots, (_, k) => k === i ? Math.min(1, (was[k] ?? 0) + much) : was[k] ?? 0); if (now[i]! > .999) now[i] = 1
    setWorn({ ...wornNow.current, [j.id]: now }); if (now[i] !== 1) return
    hear('done')
    if (now.every(x => x >= 1)) finish(j); else onGood()
  }
  /** Once for every time that something is taken in the hand. */
  const start = () => { if (allNow.current) return; if (hold.current) { if (hold.current.began) return; hold.current.began = true } onBegin?.() }
  const wrong = (job?: string) => { setCalls(true); onWrong(toolNow.current, job); onMiss() }
  /** The tool goes from here to there. `down`: it was set down here just now; `key`: without a finger. */
  const work = (from: Point, to: Point, down = false, key = false): boolean => {
    const t = toolNow.current; let did = false
    for (const j of opened()) {
      if (j.how === 'rub') {
        if (j.tool !== t) continue
        const { left: there, of } = lies(j), el = canvas.current[j.id], was = Math.ceil(there.length / of * PARTS), times = key ? 1 : j.times, r = scrub(there, from, to, j.reach, times); if (r.busy) wear(j, r.left); did ||= r.busy; if (key) start()
        if (times === 1) wipe(el, from, to, key ? 4 : j.reach); else { r.thinner.forEach(p => thin(el, p, p.to / p.from)); r.gone.forEach(p => wipe(el, p, p, 4.6)) }
        if (!r.gone.length) continue
        foam(j, r.gone.slice(0, 2))
        if (enough(r.left, of)) finish(j); else if (Math.ceil(r.left.length / of * PARTS) < was) onGood()
      } else if (j.how === 'touch') for (const [i, s] of j.spots.entries()) {
        if (done(j, i) || toolFor(j, i) !== t || goneNow.current.includes(j.id)) continue
        const id = `${j.id} ${i}`, near = away(s, from, to) <= s.r + j.reach, in_ = hold.current?.inside, needs = s.needs ?? j.needs
        if (!near) { in_?.delete(id); continue }
        // Pulling down is only that: to the side or up nothing happens.
        if (j.by === 'down' && to.y <= from.y) continue
        did = true; const fresh = !in_?.has(id); in_?.add(id)
        if (j.by === 'rub') add(j, i, Math.hypot(to.x - from.x, to.y - from.y) / needs + (down ? .3 : 0)); else if (j.by === 'down') add(j, i, (to.y - from.y) / needs); else if (j.by === 'enter') { if (fresh) { hear('each'); add(j, i, 1 / needs) } } else if (down) add(j, i, .1)
      }
    }
    if (did) { start(); hear('works') }
    return did
  }
  const lay_ = (p: Point) => {
    const t = toolNow.current, open = opened().flatMap(j => j.how === 'put' ? j.spots.map((s, i) => ({ j, i, s, far: Math.hypot(s.x - p.x, s.y - p.y) })).filter(x => !done(x.j, x.i)) : []), here = open.filter(x => x.far <= x.s.r * 1.6 + 5).sort((a, b) => a.far - b.far), right = here.find(x => toolFor(x.j, x.i) === t)
    if (right) { start(); add(right.j, right.i, 1) } else if (here[0]) wrong(here[0].j.id); else if (p.x > 0 && p.y > 0 && p.x < 100 && p.y < 100) wrong()
  }
  const inBox = (p: Point): Point => ({ x: (p.x - lay.x) / size * 100, y: (p.y - lay.y) / size * 100 }), putting = () => !!kits.current.find(k => k.id === toolNow.current)?.put
  const move = (e: PointerEvent, down = false) => {
    const h = hold.current; if (h?.id !== e.pointerId) return
    const b = field.current!.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }, q = inBox(p), from = h.last ?? q; h.last = q; h.now = p
    if (sprite.current) sprite.current.style.translate = `${p.x}px ${p.y}px`
    if (putting()) return
    const on = q.x > -EDGE && q.y > -EDGE && q.x < 100 + EDGE && q.y < 100 + EDGE, did = on && work(from, q, down); if (busyNow.current !== (did ? toolNow.current : '')) setBusy(did ? toolNow.current : '')
    if (did) { h.vain = 0; h.did = true; return }
    if (!on || allNow.current) return
    h.vain += Math.hypot(q.x - from.x, q.y - from.y)
    // To go on for a moment with what was right is no mistake.
    if (h.vain > IN_VAIN * (h.did ? 3 : 1) && !opened().some(j => wants(j, toolNow.current))) { h.vain = 0; if (h.did) setCalls(true); else wrong() }
  }
  const down = (e: PointerEvent, t?: string) => {
    if (e.button || hold.current || allNow.current) return
    if (t) { setTool(t); setCalls(false) } else if (!toolNow.current) { setCalls(true); return }
    const b = field.current!.getBoundingClientRect(); hold.current = { id: e.pointerId, last: null, vain: 0, did: false, inside: new Set(), now: { x: e.clientX - b.left, y: e.clientY - b.top } }; field.current!.setPointerCapture?.(e.pointerId); setHeld(true); move(e, !t)
    // What one holds is only there from the next picture on.
    requestAnimationFrame(() => { const h = hold.current; if (h && sprite.current) sprite.current.style.translate = `${h.now.x}px ${h.now.y}px` })
  }
  const up = (e: PointerEvent) => {
    const h = hold.current; if (h?.id !== e.pointerId) return
    hold.current = null; setHeld(false); setBusy('')
    if (e.type === 'pointerup' && putting() && h.last) lay_(h.last)
    if (!kits.current.some(k => k.id === toolNow.current)) setTool('')
  }
  // Something that has to be held on a place goes on also when the finger is still.
  useEffect(() => {
    if (!held) return undefined
    const i = setInterval(() => { const h = hold.current; if (!h?.last || !heldNow.current) return; for (const j of opened()) if (j.how === 'touch' && j.by === 'hold') { const k = j.spots.findIndex((s, i) => !done(j, i) && toolFor(j, i) === toolNow.current && Math.hypot(s.x - h.last!.x, s.y - h.last!.y) <= s.r + j.reach); if (k >= 0) { h.did = true; start(); if (busyNow.current !== toolNow.current) setBusy(toolNow.current); hear('works'); add(j, k, TICK / (j.spots[k]!.needs ?? j.needs)) } } }, TICK)
    return () => clearInterval(i)
  }, [held])
  const humming = held ? kit.find(k => k.id === tool && k.heard === 'held')?.sound : undefined
  useEffect(() => humming && runs(humming), [humming])
  /** Without a finger: every press does a part of it. */
  const press = () => {
    const t = toolNow.current, j = opened().find(j => wants(j, t)); if (!j) { wrong(opened().find(j => j.how === 'put')?.id); return }
    if (j.how === 'rub') { lies(j).left.filter((_, i) => i % 3 === 0).slice(0, KEY).forEach(p => { if (!goneNow.current.includes(j.id)) work(p, p, false, true) }); return }
    const i = j.spots.findIndex((_, i) => !done(j, i) && toolFor(j, i) === t); start(); hear(j.how === 'touch' && j.by === 'enter' ? 'each' : 'works'); add(j, i, j.how === 'put' ? 1 : j.by === 'enter' ? 1 / (j.spots[i]!.needs ?? j.needs) : .5)
  }

  const open = opened(), needs = kit.filter(k => open.some(j => wants(j, k.id))), inHand = kit.find(k => k.id === tool), next = open.find(j => needs[0] && wants(j, needs[0].id)), aim = !next ? { x: 50, y: 50 } : next.how === 'rub' ? (l => l[Math.floor(l.length / 2)] ?? { x: 50, y: 50 })(left.current[next.id]?.left ?? points('all', next.on)) : next.spots.find((_, i) => !done(next, i) && toolFor(next, i) === needs[0]!.id)!, target = { x: lay.x + aim.x / 100 * size, y: lay.y + aim.y / 100 * size }, pulls = next?.how === 'touch' && next.by === 'down' && tool === needs[0]?.id
  return (
    <div ref={field} class="bench" data-one={busy ? undefined : ''} onPointerDown={e => down(e)} onPointerMove={e => move(e)} onPointerUp={up} onPointerCancel={up}>
      {back?.(lay)}{aside?.(lay.aside, stand)}
      <button type="button" class="bench-thing" data-all={all ? '' : undefined} aria-label={[label, inHand?.label].filter(Boolean).join(': ')} style={{ left: `${lay.x}px`, top: `${lay.y}px`, width: `${size}px`, height: `${size}px` }} onClick={e => { if (!e.detail && !allNow.current) press() }}>
        <svg class="bench-art" viewBox={`${-EDGE} ${-EDGE} ${100 + 2 * EDGE} ${100 + 2 * EDGE}`} aria-hidden="true">{under(stand)}</svg>
        {rubs.map(j => <canvas key={j.id} ref={el => { canvas.current[j.id] = el }} width={px} height={px} data-off={gone.includes(j.id) ? '' : undefined} />)}
        {over && <svg class="bench-art" viewBox={`${-EDGE} ${-EDGE} ${100 + 2 * EDGE} ${100 + 2 * EDGE}`} aria-hidden="true">{over(stand)}</svg>}
        {all && [[0, 12, 20], [84, 0, 24], [90, 60, 18], [-6, 62, 22], [44, -8, 16]].map(([x, y, s], i) => <i key={i} class="g-star" style={{ left: `${x}%`, top: `${y}%`, width: `${s}%`, animationDelay: `${i * 90}ms` }}><Star /></i>)}
      </button>
      <div role="radiogroup" aria-label={table}>{kit.map((k, i) => <button type="button" role="radio" key={k.id} class="g-washer bench-tool" data-with={k.id} aria-label={k.label} aria-checked={k.id === tool} data-calls={calls && !all && needs.includes(k) && !(k.id === tool && held) && (helps || !k.put) ? '' : undefined} data-out={held && k.id === tool ? '' : undefined} disabled={all} style={at(lay.at(i), big)} onPointerDown={e => { e.stopPropagation(); down(e, k.id) }} onClick={e => { if (!e.detail) { setTool(k.id); setCalls(false) } }}>{k.art}</button>)}</div>
      {held && inHand && <span ref={sprite} class="bench-using" data-works={busy === tool ? '' : undefined} style={{ width: `${Math.max(big * .9, size * (inHand.size ?? 26) / 100)}px`, '--tx': `${-(inHand.tip?.[0] ?? 50)}%`, '--ty': `${-(inHand.tip?.[1] ?? 50)}%` }} aria-hidden="true"><span>{inHand.art}</span>{inHand.rains && <span class="g-rain">{[0, 1, 2, 3, 4].map(i => <i key={i} />)}</span>}</span>}
      {!held && !all && needs.length > 0 && (hint || idle && helps) && <Hand from={pulls ? target : lay.at(kit.indexOf(needs[0]!))} to={pulls ? { x: target.x, y: target.y + size * .16 } : target} />}
    </div>
  )
}
