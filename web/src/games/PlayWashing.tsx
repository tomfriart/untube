import { useEffect, useRef, useState } from 'preact/hooks'
import { bubble, clip, DRAW, drop, EDGE, empty, LAYERS, penOf, shapeOf, thin, wipe } from './dirt'
import type { Game, Playing } from './game'
import { grid, type Area, type Box, type Point } from './lay'
import { says } from './chatter'
import { at, Hand, useLater } from './parts'
import { useHad, useKeep, useNow } from './scene'
import { runs, works, type Sound } from './sounds'
import { Thing } from './Thing'
import type { ThingName } from './things'
import { Bit, Chest, Star, Washer } from './Tools'
import { DIRTS, ENDS, enough, make, pack, points, scrub, seen, TAKES, timesOf, unpack, WATER, WIDE, WITH, type Dirt, type Layer, type Left, type Tool, type Washing } from './washing'

const G = 10, SHINE = 1100, PLAYS = 2400, FADE = 260, HOP = 650
/** So far a finger goes without anything coming off before the right thing calls. */
const IN_VAIN = 160
const SOAP: readonly Tool[] = ['brush', 'sponge', 'cloth']
/** Each such part that is clean counts as something that went well. */
const PARTS = 4
/** What one washes with, the toy, and the shelf for what is clean. */
function places({ w, h }: Box): { tools: Area; toy: Area; shelf: Area; high: boolean } {
  if (w > h) { const side = Math.max(w * .2, 128); return { tools: { x: G, y: G, w: side, h: h - 2 * G }, toy: { x: side + 2 * G, y: G, w: w - 2 * side - 4 * G, h: h - 2 * G }, shelf: { x: w - side - G, y: G, w: side, h: h - 2 * G }, high: false } }
  const low = Math.max(h * .2, 104), top = h * .15; return { tools: { x: G, y: h - low - G, w: w - 2 * G, h: low }, toy: { x: G, y: top + 2 * G, w: w - 2 * G, h: h - low - top - 4 * G }, shelf: { x: G, y: G, w: w - 2 * G, h: top }, high: true }
}
/** What a clean toy can do. */
const DOES: Partial<Record<ThingName, string>> = { car: 'drives', bus: 'drives', duck: 'swims', fish: 'swims', boat: 'swims', whale: 'swims', octopus: 'swims', ball: 'rolls', yoyo: 'rolls', rocket: 'flies' }
const KEY = 7
const HEARD = { brush: 'comb', sponge: 'foam', cloth: 'towel', towel: 'towel', shower: 'shower' } as const satisfies Record<Tool, Sound>

function Play({ round, box, w, hint, onGood, onMiss, onDone, onTurn, onEarn }: Playing<Washing>) {
  const { toys, tools, helps } = round, [n, , setN] = useNow(0, 'n'), toy = toys[n]!, later = useLater()
  const room = places(box), size = Math.min(room.toy.w * .82, room.toy.h * .84), x0 = room.toy.x + (room.toy.w - size) / 2, top = room.toy.y + (room.toy.h - size) * .4, y0 = top + size * (.94 - (ENDS[toy.name] ?? 92) / 100)
  const lay = grid(tools.length, room.tools, 1), big = Math.min(lay.size * .88, 132)
  // The box stands on the floor, or on a plank on a high screen.
  const wide = room.high ? Math.min(room.shelf.w * .42, room.shelf.h * 1.5) : Math.min(room.shelf.w * .96, 260), chest = { x: room.high ? room.shelf.x + room.shelf.w - wide / 2 - G : room.shelf.x + room.shelf.w / 2, y: room.high ? room.shelf.y + room.shelf.h - 12 - wide * .275 : Math.min(room.shelf.y + room.shelf.h - wide * .275, top + size * .98 - wide * .275) }, small = wide * (toys.length === 1 ? .56 : .46)
  const kinds = DIRTS.filter(d => toy.dirt[d]), wants = (gone: readonly Layer[]): Layer[] => { const dirt = kinds.filter(d => !gone.includes(d)); return dirt.length ? dirt : !gone.includes('foam') ? ['foam'] : tools.includes('towel') && !gone.includes('drops') ? ['drops'] : [] }
  const keep = useKeep(), had = useHad<Record<Layer, number[]>>('left'), [gone, , setGone] = useNow<Layer[]>([], 'gone'), [tool, , setTool] = useNow<Tool | undefined>(undefined, 'tool'), [calls, setCalls] = useState(false), [shines, setShines] = useState<'' | 'here' | 'there'>(''), [held, setHeld] = useState(false), [plays, setPlays] = useState('')
  const canvas = useRef<Partial<Record<Layer, HTMLCanvasElement | null>>>({}), left = useRef<Partial<Record<Layer, Left>>>(Object.fromEntries(Object.entries(had ?? {}).map(([l, was]) => [l, unpack(was)]))), mask = useRef<Awaited<ReturnType<typeof shapeOf>>>({ on: () => true, mask: null }), thing = useRef<HTMLSpanElement>(null), sprite = useRef<HTMLSpanElement>(null), field = useRef<HTMLDivElement>(null)
  const hold = useRef<{ id: number; last: Point | null; vain: number; /** Something came off since it was taken. */ did: boolean } | null>(null), now = useRef({ gone, tool }); now.current = { gone, tool }
  const write = () => { const all = { ...left.current }; keep?.set('left', () => Object.fromEntries(Object.entries(all).map(([l, x]) => [l, pack(x)]))) }
  const wanted = wants(gone), px = Math.round((100 + 2 * EDGE) / 100 * size * Math.min(2, globalThis.devicePixelRatio || 1))

  // The dirt on it, once the toy is there; and again as it was when the screen turns.
  useEffect(() => {
    let stop = false
    const begin = !left.current[kinds[0]!]
    void shapeOf(thing.current?.querySelector('svg')).then(shape => {
      if (stop) return
      mask.current = shape
      for (const d of kinds) {
        const pen = penOf(canvas.current[d]), spots = toy.dirt[d]!; if (begin) { const all = points(spots, toy.hidden && d === 'mud' ? () => true : shape.on); left.current[d] = { left: all, of: all.length } }
        empty(canvas.current[d]); if (pen && !now.current.gone.includes(d)) { spots.forEach((s, i) => { penOf(canvas.current[d]); DRAW[d](pen, s, i) }); if (!(toy.hidden && d === 'mud')) clip(canvas.current[d], shape.mask) }
        // What was washed off already stays off.
        const was = left.current[d]!; if (!begin && pen && was.left.length < was.of) { const off = points(spots, shape.on).filter(p => !was.left.some(q => q.x === p.x && q.y === p.y)); off.forEach(p => wipe(canvas.current[d], p, p, 4)); if (SOAP.includes(WITH[d]) && !now.current.gone.includes('foam')) { const pen = penOf(canvas.current.foam); if (pen) off.forEach((p, i) => { if (i % 2) bubble(pen, p.x + (i * 7 % 5) - 2, p.y + (i * 11 % 5) - 2, 2.4 + i * 13 % 3) }) } }
        if (!begin && pen) was.left.forEach(p => { if (p.worn) thin(canvas.current[d], p, seen(p.worn, round.reach * (WIDE[WITH[d]] ?? 1), timesOf(round, WITH[d]))) })
      }
      if (now.current.gone.length >= kinds.length) wet(now.current.gone)
    })
    return () => { stop = true }
  }, [n, px])

  /** After the dirt it is full of foam, and after the water there are drops on it. */
  const wet = (off: readonly Layer[]) => {
    const [next] = wants(off), all = points('all', mask.current.on)
    if (next === 'foam') { left.current.foam ??= { left: all, of: all.length }; const pen = penOf(canvas.current.foam); if (pen) left.current.foam.left.forEach((p, i) => bubble(pen, p.x + (i * 7 % 5) - 2, p.y + (i * 11 % 5) - 2, 3.4 + i * 13 % 4)) }
    if (next === 'drops') { const those = all.filter((_, i) => i * 29 % 9 === 0); left.current.drops ??= { left: those, of: those.length }; const pen = penOf(canvas.current.drops); if (pen) left.current.drops.left.forEach((p, i) => drop(pen, p.x, p.y, 2.2 + i * 7 % 3 * .5)) }
  }
  const off = (l: Layer) => {
    const all = [...now.current.gone, l], next = wants(all); now.current.gone = all; setGone(all); setCalls(helps && next.length > 0); onGood(); later.after(FADE, () => empty(canvas.current[l]), true)
    // What one holds stays in the hand: the next thing is taken by oneself.
    if (next.length) { if (next[0] === 'foam' || next[0] === 'drops') { wet(all); onTurn(n * 3 + (next[0] === 'foam' ? 1 : 2)) } return }
    hold.current = null; setHeld(false); setShines('here')
    if (n === toys.length - 1) onEarn()
    later.after(SHINE, () => { setPlays(DOES[toy.name] ?? 'hops'); says(toy.name) })
    later.after(SHINE + PLAYS, () => { setPlays(''); if (n === toys.length - 1) { setShines('there'); later.after(HOP, () => onDone()); return } setShines('there'); later.after(HOP, () => { left.current = {}; write(); now.current.gone = []; LAYERS.forEach(k => empty(canvas.current[k])); setGone([]); setCalls(helps); setShines(''); setN(n + 1); onTurn((n + 1) * 3) }) })
  }
  const rub = (from: Point, to: Point, whole = false) => {
    const { tool: t, gone: g } = now.current; if (!t) return false
    const l = TAKES[t], there = wants(g).includes(l) ? left.current[l] : undefined, reach = round.reach * (WIDE[t] ?? 1), times = whole ? 1 : timesOf(round, t), was = there ? Math.ceil(there.left.length / there.of * PARTS) : 0, did = there && scrub(there.left, from, to, reach, times)
    if (there && did) { there.left = did.left; if (did.busy) write(); if (times === 1) wipe(canvas.current[l], from, to, reach); else { did.thinner.forEach(p => thin(canvas.current[l], p, p.to / p.from)); did.gone.forEach(p => wipe(canvas.current[l], p, p, 4.6)) } }
    const some = did ? did.gone.length : 0
    if (some && SOAP.includes(t)) { const pen = penOf(canvas.current.foam); if (pen) for (let i = 0; i < Math.min(2, some); i++) { const p = did!.gone[Math.floor(Math.random() * some)]!, x = p.x + (Math.random() - .5) * 8, y = p.y + (Math.random() - .5) * 8; if (mask.current.on(x, y)) bubble(pen, x, y, 2.4 + Math.random() * 3.2) } }
    if (did && did.busy) works(HEARD[t])
    if (there && some && enough(there.left, there.of)) { off(l); return true }
    if (there && some && Math.ceil(there.left.length / there.of * PARTS) < was) onGood()
    return !!did && did.busy
  }
  const inToy = (p: Point): Point => ({ x: (p.x - x0) / size * 100, y: (p.y - y0) / size * 100 })
  const move = (e: PointerEvent) => {
    const h = hold.current, f = field.current; if (h?.id !== e.pointerId || !f) return // one can be home by the next picture
    const b = f.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }, q = inToy(p)
    if (sprite.current) sprite.current.style.translate = `${p.x}px ${p.y}px`
    const from = h.last ?? q; h.last = q
    if (q.x < -EDGE || q.y < -EDGE || q.x > 100 + EDGE || q.y > 100 + EDGE) return
    if (rub(from, q)) { h.vain = 0; h.did = true; return }
    h.vain += Math.hypot(q.x - from.x, q.y - from.y); const t = now.current.tool
    // To go on for a moment with what was right is no mistake.
    if (h.vain > IN_VAIN * (h.did ? 3 : 1) && !(t && wants(now.current.gone).includes(TAKES[t]))) { h.vain = 0; setCalls(true); if (!h.did) onMiss() }
  }
  const down = (e: PointerEvent, t?: Tool) => {
    if (e.button || hold.current || shines) return
    if (t) { now.current.tool = t; setTool(t); setCalls(false) }
    hold.current = { id: e.pointerId, last: null, vain: 0, did: false }; field.current!.setPointerCapture?.(e.pointerId); setHeld(true); requestAnimationFrame(() => move(e)); move(e)
  }
  const up = (e: PointerEvent) => { if (hold.current?.id === e.pointerId) { hold.current = null; setHeld(false) } }
  const rains = held && tool === 'shower'
  useEffect(() => rains ? runs('shower') : undefined, [rains])
  /** Without a finger: every press takes away a part. */
  const press = () => { const l = tool && TAKES[tool], there = l && wanted.includes(l) && left.current[l]; if (!there) { setCalls(true); onMiss(); return } there.left.filter((_, i) => i % 3 === 0).slice(0, KEY).forEach(p => { if (!now.current.gone.includes(l)) rub(p, p, true) }) }

  const middle = { x: x0 + size / 2, y: y0 + size / 2 }, spot = (i: number) => ({ x: chest.x + (i - (toys.length - 1) / 2) * wide * .29, y: chest.y - wide * (i % 2 ? .3 : .24) }), needs = wanted.map(l => WITH[l]), home = (t: Tool) => lay.at(tools.indexOf(t)), to = spot(n), goes = shines === 'there' ? { translate: `${to.x - middle.x}px ${to.y - middle.y}px`, scale: String(small / size) } : {}
  const tile = Math.max(46, Math.min(box.w, box.h) / 9), floor = top + size * .78, tub = Math.min(room.toy.w, size * 1.36), water = top + size * .87, deep = size * .115
  return (
    <div ref={field} class="g-wash" data-one="" onPointerDown={e => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg class="g-tiles" aria-hidden="true"><defs><pattern id="g-tile" width={tile} height={tile} patternUnits="userSpaceOnUse"><rect x="1.500" y="1.500" width={tile - 3} height={tile - 3} rx={tile * .14} fill="#fff" opacity=".28" /></pattern></defs><rect width="100%" height="100%" fill="url(#g-tile)" />
        <rect y={floor} width="100%" height="100%" fill="#ffd9a8" /><rect y={floor} width="100%" height="7" fill="#e8b777" />
        <ellipse cx={middle.x} cy={water} rx={tub / 2} ry={deep} fill="#fff" /><ellipse cx={middle.x} cy={water} rx={tub / 2 - 9} ry={deep - size * .02} fill="#7cc8f5" />{room.high && <rect x={chest.x - wide * .66} y={room.shelf.y + room.shelf.h - 13} width={wide * 1.32} height="13" rx="6" fill="#d98f4e" />}</svg>
      <span class="g-chest" style={at(chest, wide, wide * .55)} aria-hidden="true"><Chest part="back" /></span>
      {toys.slice(0, n).map((t, i) => <span key={i} class="g-in" style={at(spot(i), small)} aria-hidden="true"><Thing name={t.name} {...(t.colour !== undefined && { colour: t.colour })} /></span>)}
      <span class="g-chest front" style={at(chest, wide, wide * .55)} aria-hidden="true"><Chest part="front" /></span>
      <button type="button" class="g-dirty act-toy" data-shines={shines || undefined} data-plays={plays || undefined} aria-label={[toy.hidden && !gone.includes('mud') ? w.washing.hidden : w.thing[toy.name], tool && w.washing.tool[tool]].filter(Boolean).join(': ')} style={{ ...at(middle, size), ...goes }} onClick={e => { if (!e.detail && !shines) press() }}>
        <span key={n} ref={thing}><Thing name={toy.name} {...(toy.colour !== undefined && { colour: toy.colour })} /></span>
        {LAYERS.map(l => <canvas key={l} ref={el => { canvas.current[l] = el }} width={px} height={px} data-off={gone.includes(l) || undefined} style={{ inset: `${-EDGE}%` }} />)}
        {shines === 'here' && !plays && [[8, 12, 24], [84, 6, 30], [92, 62, 22], [2, 66, 28], [52, -8, 20]].map(([x, y, s], i) => <i key={i} class="g-star" style={{ left: `${x}%`, top: `${y}%`, width: `${s}%`, animationDelay: `${i * 90}ms` }}><Star /></i>)}
      </button>
      <svg class="g-tub" aria-hidden="true"><path d={`M${middle.x - tub / 2 + 9} ${water}q${tub / 8} ${-size * .022} ${tub / 4 - 4.5} 0t${tub / 4 - 4.5} 0 ${tub / 4 - 4.5} 0 ${tub / 4 - 4.5} 0a${tub / 2 - 9} ${deep - size * .02} 0 0 1 ${18 - tub} 0z`} fill="#7cc8f5" opacity=".62" /><path d={`M${middle.x - tub / 2} ${water}a${tub / 2} ${deep} 0 0 0 ${tub} 0l${-tub * .07} ${size * .17}q${-tub * .43} ${size * .11} ${-tub * .86} 0z`} fill="#ff8a6b" /><path d={`M${middle.x - tub / 2} ${water}a${tub / 2} ${deep} 0 0 0 ${tub} 0`} fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" /></svg>
      <div role="radiogroup" aria-label={w.washing.tools}>{tools.map(t => <button type="button" role="radio" key={t} class="g-washer" data-with={t} aria-label={w.washing.tool[t]} aria-checked={t === tool} data-calls={needs.includes(t) && calls && !shines && !(t === tool && held) || undefined} data-out={held && t === tool || undefined} disabled={!!shines || WATER.includes(t) && !needs.includes(t)} style={at(home(t), big)} onPointerDown={e => { e.stopPropagation(); down(e, t) }} onClick={e => { if (!e.detail) { setTool(t); setCalls(false) } }}><Washer tool={t} />{round.shows && SOAP.includes(t) && tools.length > 2 && <Bit of={TAKES[t] as Dirt} />}</button>)}</div>
      {held && tool && <span ref={sprite} class="g-using" data-with={tool} style={{ width: `${Math.max(big, size * round.reach / 100 * 2.1)}px` }} aria-hidden="true"><Washer tool={tool} />{tool === 'shower' && <span class="g-rain">{[0, 1, 2, 3, 4].map(i => <i key={i} />)}</span>}</span>}
      {!held && !shines && needs.length > 0 && (hint || helps && calls) && <Hand from={home(needs[0]!)} to={middle} />}
    </div>
  )
}
export const washing: Game<Washing> = {
  id: 'washing', make, back: ['#a9e2ff', '#94d6fb'], Play,
  task: (r, w, turn) => { const i = Math.floor(turn / 3), phase = turn % 3; return phase === 1 ? w.washing.rinse : phase === 2 ? w.washing.dry : r.toys[i]?.hidden ? w.washing.what : w.washing.wash },
  end: (w, r) => r.toys.length === 1 && r.toys[0]!.hidden ? `${w.thing[r.toys[0]!.name]}! ${w.washing.clean}` : w.washing.clean,
}
