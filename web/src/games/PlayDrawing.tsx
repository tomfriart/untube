import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { Roof } from '../shell/Roof'
import { FREE, make, PAINT, type Drawing, type Place } from './drawing'
import type { Game, Playing } from './game'
import { KEEPS } from './hands'
import { keeper, settled, useHad, useKeep, useKept, type Bits, type Keeper } from './keep'
import { grid, inside, type Area, type Box, type Point } from './lay'
import { Bar, Done } from './Level'
import { at, Hand, useBox, useLater } from './parts'
import { hang, look } from './paper'
import { LINE, SHEET, type Picture } from './pictures'
import { flush, forget, put, saved } from './saves'
import { draw, DRAWS, goes, known, nextStamp, short, type Draws, type Stroke } from './strokes'
import type { Words } from './words'

const WIDE = SHEET.w / SHEET.h, G = 10, WHITE = '#ffffff', DARK = '#1b2236', FRAMED = .68
/** So far beside a part a finger may be, on the screen. */
const NEAR = 26
/** How the empty sheet is written down. */
const FORM = 1
/** So long a sheet dances: when one asks, and when it is ready. */
const DANCES = 4200, GLAD = 1800
/** The sheet, what lies left of it or above, and what lies right of it or below. */
function places({ w, h }: Box, how: Drawing['how']): { sheet: Area; tools: Area; paints: Area } {
  const [of, least, part] = { free: [.13, 104, .4], dots: [.02, 0, .12], like: [.27, 150, .52] }[how] as [number, number, number]
  if (w > h) { const side = Math.max(w * of, least), right = Math.max(w * .14, 104); return { tools: { x: G, y: G, w: side, h: h - 2 * G }, sheet: inside({ x: side + 2 * G, y: G, w: w - side - right - 4 * G, h: h - 2 * G }, WIDE), paints: { x: w - right - G, y: G, w: right, h: h - 2 * G } } }
  const high = Math.min((w - 2 * G) / WIDE, h * .5), rest = h - high - 4 * G, above = rest * part
  return { tools: { x: G, y: G, w: w - 2 * G, h: above }, sheet: inside({ x: G, y: above + 2 * G, w: w - 2 * G, h: high }, WIDE), paints: { x: G, y: above + high + 3 * G, w: w - 2 * G, h: rest - above } }
}

/** The lines of a picture, and its parts in these colours. Smaller when it has a frame. */
function Lines({ areas, picture, framed, fill }: { areas: Place[]; picture: Picture; framed: boolean; fill: (a: Place) => string }) {
  const part = (a: Place) => <path key={a.id} d={a.path} fill={fill(a)} />, lines = { stroke: DARK, 'stroke-width': LINE, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const
  return <><g {...lines} stroke-width={LINE * .6}>{areas.filter(a => !a.of).map(part)}</g><g transform={framed ? into : undefined}><g {...lines}>{areas.filter(a => a.of).map(part)}{picture.lines && <path d={picture.lines} fill="none" />}</g>{picture.dots && <path d={picture.dots} fill={DARK} />}</g></>
}
const into = `translate(${SHEET.w * (1 - FRAMED) / 2} ${SHEET.h * (1 - FRAMED) / 2}) scale(${FRAMED})`
const Paper = ({ d, fill, inside: in_, label }: { d: Drawing; fill: (a: Place) => string; inside?: preact.Ref<SVGSVGElement>; label?: string }) => <svg ref={in_ ?? null} viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}><Lines areas={d.areas} picture={d.picture} framed={d.framed} fill={fill} /></svg>

const TOOL = {
  fill: <><path d="M14 40h60l-7 46a8 8 0 0 1-8 7H29a8 8 0 0 1-8-7z" fill="#0e2350" /><path d="M12 36a8 8 0 0 1 8-8h48a8 8 0 0 1 0 16h-6c-3 0-3 4-3 9 0 13-13 13-13 0 0-6 0-9-5-9H20a8 8 0 0 1-8-8zM86 44c9 13 9 25 0 25s-9-12 0-25z" fill="var(--now)" stroke="#0e2350" stroke-width="4" /></>,
  crayon: <><path d="M12 80q18-24 34-6t38-10" fill="none" stroke="var(--now)" stroke-width="10" stroke-linecap="round" /><g transform="rotate(40 58 40)"><path d="M46 10h24v46L58 74 46 56z" fill="var(--now)" stroke="#0e2350" stroke-width="5" stroke-linejoin="round" /></g></>,
  wipe: <g fill="none" stroke="#0e2350" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M25 35a33 33 0 1 1-7 23" /><path d="M12 22l13 20 20-12" /></g>,
  sponge: <><path d="M14 40q0-14 14-14h44q14 0 14 14v26q0 14-14 14H28q-14 0-14-14z" fill="#ffcb2e" stroke="#0e2350" stroke-width="5" /><g fill="#d99a00"><circle cx="34" cy="44" r="6" /><circle cx="56" cy="40" r="4" /><circle cx="68" cy="56" r="6" /><circle cx="44" cy="62" r="5" /></g><path d="M22 90h8M46 92h10M70 89h8" stroke="var(--now)" stroke-width="10" stroke-linecap="round" /></>,
  roller: <><rect x="14" y="14" width="62" height="28" rx="8" fill="var(--now)" stroke="#0e2350" stroke-width="5" /><path d="M76 28h12v26H50v14" fill="none" stroke="#0e2350" stroke-width="6" stroke-linejoin="round" /><rect x="42" y="66" width="16" height="26" rx="6" fill="#f2543d" stroke="#0e2350" stroke-width="5" /></>,
  stamp: <><circle cx="50" cy="54" r="34" fill="var(--now)" stroke="#0e2350" stroke-width="5" /><circle cx="38" cy="48" r="8" fill="#fff" /><circle cx="62" cy="48" r="8" fill="#fff" /><circle cx="39" cy="49" r="4" fill="#0e2350" /><circle cx="63" cy="49" r="4" fill="#0e2350" /><path d="M36 66q14 12 28 0" fill="none" stroke="#0e2350" stroke-width="5" stroke-linecap="round" /></>,
  dance: <><path d="M40 74V22l36-9v50" fill="none" stroke="#0e2350" stroke-width="8" stroke-linejoin="round" /><ellipse cx="29" cy="76" rx="14" ry="11" fill="#ff8ccb" stroke="#0e2350" stroke-width="5" /><ellipse cx="65" cy="65" rx="14" ry="11" fill="#ffcb2e" stroke="#0e2350" stroke-width="5" /></>,
  hang: <><path d="M20 38 50 13l30 25" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" /><rect x="13" y="38" width="74" height="52" rx="7" fill="#ffcb2e" /><path d="M23 48h54v32H23z" fill="#fff" /><path d="M23 80l17-20 12 12 10-10 15 18z" fill="#33bd74" /></>,
}
function Tool({ name, label, on, busy, style, onClick }: { name: keyof typeof TOOL; label: string; on?: boolean | undefined; busy?: boolean; style: preact.CSSProperties; onClick: () => void }) { return <button type="button" class={`g-tool ${name}`} aria-label={label} aria-pressed={on} disabled={busy} style={style} onClick={onClick}><svg viewBox="0 0 100 100" aria-hidden="true">{TOOL[name]}</svg></button> }
function Paints({ colours, now, area, w, onPick, tight }: { colours: number[]; now: number; area: Area; w: Words; onPick: (c: number) => void; tight?: boolean }) {
  const lay = grid(colours.length, area), size = Math.min(lay.size * (tight ? .9 : .86), 92)
  return <div role="radiogroup" aria-label={w.paints}>{colours.map((c, i) => <button type="button" role="radio" key={c} class="g-paint" aria-label={w.paint[c]!} aria-checked={c === now} style={{ ...at(lay.at(i), size), '--c': PAINT[c]! }} onClick={() => onPick(c)} />)}</div>
}

/** What was drawn on the sheet, kept with the rest. */
function useStrokes(keep: Keeper | null, had: Stroke[] | undefined) {
  const canvas = useRef<HTMLCanvasElement>(null), all = useRef<Stroke[]>(had ?? []), n = useRef(0), pen = () => canvas.current?.getContext('2d') ?? null, tell = () => keep?.set('drawn', ++n.current)
  useEffect(() => { keep?.also('strokes', () => all.current) }, [])
  return {
    canvas, some: all.current.length > 0,
    /** All of it, on a canvas that is new. */
    show: () => { const p = all.current.length ? pen() : null; if (p) for (const s of all.current) draw(p, s) },
    begin: (t: Draws, c: number) => { all.current = short(all.current); all.current.push({ t, c, p: [], ...(t === 'stamp' && { n: nextStamp(all.current) }) }) },
    go: (x: number, y: number) => { const s = all.current.at(-1)!, at = s.p.length; if (!goes(s, x, y)) return; const p = pen(); if (p) draw(p, s, at); tell() },
    /** The last one was nothing: a hand that lay there. */
    undo: () => { all.current.pop(); const p = pen(); if (p) { p.clearRect(0, 0, SHEET.w * 2, SHEET.h * 2); for (const s of all.current) draw(p, s) } tell() },
    wipe: () => { all.current = []; pen()?.clearRect(0, 0, SHEET.w * 2, SHEET.h * 2); tell() },
  }
}
/** What lies over the sheet, and takes what a finger draws. `draws`: with what; nothing while one fills parts. */
function Crayon({ strokes: { canvas, begin, go, show, undo }, draws, colour, onDraw }: { strokes: ReturnType<typeof useStrokes>; draws: Draws | undefined; colour: number; onDraw: () => void }) {
  const finger = useRef<{ id: number; x: number; y: number; far: number } | null>(null), up = (e: PointerEvent) => { const f = finger.current; if (f?.id !== e.pointerId) return; finger.current = null; if (e.type === 'pointercancel' && f.far < KEEPS) undo() }
  useEffect(show, [])
  const move = (e: PointerEvent) => { const b = canvas.current!.getBoundingClientRect(), k = SHEET.w * 2 / b.width; go((e.clientX - b.left) * k, (e.clientY - b.top) * k) }
  return <canvas ref={canvas} data-one="" width={SHEET.w * 2} height={SHEET.h * 2} data-draws={draws ? '' : undefined} onPointerDown={e => { if (finger.current !== null || !draws) return; finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId); begin(draws, colour); move(e); onDraw() }} onPointerMove={e => { const f = finger.current; if (f?.id !== e.pointerId) return; f.far = Math.max(f.far, Math.hypot(e.clientX - f.x, e.clientY - f.y)); move(e) }} onPointerUp={up} onPointerCancel={up} />
}

function Play({ round: d, box, w, hint, onGood, onMiss, onDone, onEarn }: Playing<Drawing>) {
  const free = d.how === 'free', [now, setNow] = useKept<number>(d.colours[0]!, 'now'), [filled, setFilled] = useKept<Record<string, number>>({}, 'filled'), [tool, setTool] = useKept<'fill' | Draws>('fill', 'tool'), strokes = useStrokes(useKeep(), useHad<Stroke[]>('strokes', known)), { dances, dance } = useDance(), [no, setNo] = useState(''), [how, setHow] = useState<'' | 'busy' | 'failed'>(''), [drawn, setDrawn] = useState(strokes.some), svg = useRef<SVGSVGElement>(null), tried = useRef(false)
  const { sheet, tools, paints } = places(box, d.how), fill = (a: Place) => filled[a.id] === undefined ? WHITE : PAINT[filled[a.id]!]!
  const seen = useMemo(() => look(d.areas.map(a => a.path)), [d]), shown = useMemo(() => d.framed ? look(d.areas.filter(a => a.of).map(a => a.path)) : null, [d]), behind = d.areas.filter(a => !a.of).length
  // With a frame the picture is smaller, so it has its own measure.
  const scaled = (p: Point): Point => ({ x: (p.x - SHEET.w * (1 - FRAMED) / 2) / FRAMED, y: (p.y - SHEET.h * (1 - FRAMED) / 2) / FRAMED })
  const back = useMemo(() => d.framed ? look(d.areas.filter(a => !a.of).map(a => a.path), p => shown!.at(scaled(p)) >= 0) : null, [d])
  const hit = (p: Point, reach: number, wants?: (a: Place) => boolean): Place | undefined => {
    if (!seen) return undefined
    if (!d.framed) { const i = seen.at(p), on = d.areas[i]; if (!wants || (on && wants(on))) return on; return d.areas[seen.near(p, reach, i => wants(d.areas[i]!))] ?? on }
    const q = scaled(p), i = shown!.at(q), on = i < 0 ? d.areas[back!.at(p)] : d.areas[behind + i]
    if (!wants || (on && wants(on))) return on
    const j = shown!.near(q, reach / FRAMED, i => wants(d.areas[behind + i]!)), b = j < 0 ? back!.near(p, reach, i => wants(d.areas[i]!)) : -1
    return j >= 0 ? d.areas[behind + j] : b >= 0 && i < 0 ? d.areas[b] : on
  }
  const middle = (a: Place) => { const i = d.areas.indexOf(a); if (!d.framed) return seen?.middle[i] ?? null; if (!a.of) return hiddenBy(a); const m = shown?.middle[i - behind]; return m ? { x: m.x * FRAMED + SHEET.w * (1 - FRAMED) / 2, y: m.y * FRAMED + SHEET.h * (1 - FRAMED) / 2, room: m.room * FRAMED } : null }
  const hiddenBy = (a: Place) => back?.middle[d.areas.indexOf(a)] ?? null
  const all = free ? 0 : d.areas.length, keep = () => { setHow('busy'); hang(svg.current!, free ? strokes.canvas.current : null).then(() => { setHow(''); onDone() }, () => { if (free && !tried.current) { tried.current = true; setHow('failed') } else { setHow(''); onDone(w.notKept) } }) } // one's own can be tried once more; the level counts all the same
  const paint = (a: Place) => {
    if (how === 'busy') return
    if (free) { setFilled({ ...filled, [a.id]: now }); onGood(); return }
    if (filled[a.id] !== undefined) return
    if (a.colour !== now) { setNo(a.id); setTimeout(() => setNo(''), 500); onMiss(); return }
    setFilled({ ...filled, [a.id]: now }); onGood()
  }
  // A finished one hangs up by itself; only a drawing of one's own is ready when the child says so.
  const count = Object.keys(filled).length
  useEffect(() => { if (all && count === all) { onEarn(); dance(GLAD, keep) } }, [count === all])
  const tap = (e: MouseEvent) => { const b = svg.current!.getBoundingClientRect(), k = SHEET.w / b.width, a = hit({ x: (e.clientX - b.left) * k, y: (e.clientY - b.top) * k }, NEAR * k, free ? undefined : a => filled[a.id] === undefined && a.colour === now); if (a) paint(a) }
  const first = d.areas.find(a => filled[a.id] === undefined && (free || a.colour === now)) ?? d.areas.find(a => filled[a.id] === undefined), spot = first && middle(first), k = sheet.w / SHEET.w, need = !free && first && first.colour !== now
  const kinds = grid(8, tools), size = Math.min(kinds.size * .9, 96), example = inside(tools, WIDE), pots = grid(d.colours.length, paints)
  return (
    <div class="g-draw" style={{ '--now': PAINT[now]! }}>
      <div class="g-sheet act-paper" data-how={d.how} data-dances={dances ? '' : undefined} style={{ left: `${sheet.x}px`, top: `${sheet.y}px`, width: `${sheet.w}px`, height: `${sheet.h}px` }}>
        <svg ref={svg} viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} role="group" aria-label={w.picture[d.picture.name]} onClick={tap}>
          <Lines areas={d.areas} picture={d.picture} framed={d.framed} fill={fill} />
          <g data-help="">{d.areas.map((a, i) => { const m = middle(a), here = m ?? { x: 0, y: 0, room: 0 }, r = Math.max(9 / k, Math.min(17, here.room * .42)); return (
            <g key={a.id} class={`g-part ${no === a.id ? 'g-no' : ''}`} role="button" tabindex={0} aria-label={`${w.part(i + 1)}${filled[a.id] === undefined ? free || d.how === 'like' ? '' : `, ${w.paint[a.colour!]!.toLowerCase()}` : `, ${w.paint[filled[a.id]!]!.toLowerCase()}`}`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); paint(a) } }} {...(m ? {} : { onClick: (e: Event) => { e.stopPropagation(); paint(a) } })}>
              <circle class="g-focus" cx={here.x} cy={here.y} r={r + 8} fill="transparent" />
              {d.how === 'dots' && filled[a.id] === undefined && <circle cx={here.x} cy={here.y} r={r} fill={PAINT[a.colour!]} stroke="#fff" stroke-width="3" />}
              {no === a.id && <path d={`M${here.x - 12} ${here.y - 12}l24 24m0-24l-24 24`} stroke="#0e2350" stroke-width="9" stroke-linecap="round" />}
            </g>
          ) })}</g>
        </svg>
        {free && <Crayon strokes={strokes} draws={tool === 'fill' ? undefined : tool} colour={now} onDraw={() => { if (!drawn) { setDrawn(true); onGood() } }} />}
      </div>
      {d.how === 'like' && <div class="g-example" style={{ left: `${example.x}px`, top: `${example.y}px`, width: `${example.w}px`, height: `${example.h}px` }}><Paper d={d} fill={a => PAINT[a.colour!]!} label={w.example} /></div>}
      {free && <>
        <Tool name="fill" label={w.fill} on={tool === 'fill'} style={at(kinds.at(0), size)} onClick={() => setTool('fill')} />
        {DRAWS.map((k, i) => <Tool key={k} name={k} label={w.draws[k]} on={tool === k} style={at(kinds.at(i + 1), size)} onClick={() => setTool(k)} />)}
        <Tool name="dance" label={w.draws.dance} busy={dances} style={at(kinds.at(5), size)} onClick={() => dance(DANCES)} />
        <Tool name="wipe" label={w.wipe} style={at(kinds.at(6), size)} onClick={() => { setFilled({}); strokes.wipe(); setDrawn(false) }} />
        <Tool name="hang" label={w.hang} busy={how === 'busy' || (!count && !drawn)} style={at(kinds.at(7), size)} onClick={keep} />
      </>}
      <Paints colours={d.colours} now={now} area={paints} w={w} onPick={setNow} />
      {how === 'failed' && <p class="g-failed" role="alert">{w.notKept}</p>}
      {hint && !dances && first && (need ? <Hand from={pots.at(d.colours.indexOf(first.colour!))} /> : <Hand from={spot ? { x: sheet.x + spot.x * k, y: sheet.y + spot.y * k } : { x: sheet.x + sheet.w / 2, y: sheet.y + sheet.h / 2 }} />)}
    </div>
  )
}
/** For so long, and then something else. */
function useDance() { const [dances, set] = useState(false), later = useLater(); return { dances, dance: (ms: number, then?: () => void) => { set(true); later.after(ms, () => { set(false); then?.() }, !then) } } }
export const drawing: Game<Drawing> = { id: 'drawing', make, task: (r, w) => w.draw[r.how], end: w => w.hangs, back: ['#ffdf86', '#ffd166'], Play }

/** An empty sheet, whenever the child likes: it is not one of the levels. */
export function Sheet({ who, w, over, onHome, onRoom }: { who: Me; w: Words; over: boolean; onHome: () => void; onRoom: () => void }) {
  // It waits for the child as a game does, until it is wiped or hangs.
  const [keep] = useState(() => { const was = saved('sheet')?.state as { v?: number; bits?: Bits } | undefined; return keeper(was?.v === FORM && known(was.bits?.strokes) ? was.bits! : {}, bits => { if ((bits.strokes as () => Stroke[])().length) put('sheet', 1, () => ({ v: FORM, bits: settled(bits) })); else forget('sheet') }) }), had = keep.had as { now?: number; tool?: Draws; strokes?: Stroke[] }, strokes = useStrokes(keep, had.strokes)
  const [ref, box] = useBox(), [now, setNow_] = useState(FREE.includes(had.now!) ? had.now! : FREE[0]!), [drawn, setDrawn] = useState(strokes.some), [how, setHow] = useState<'' | 'busy' | 'failed' | 'hangs'>(''), svg = useRef<SVGSVGElement>(null), { sheet, tools, paints } = places(box, 'free'), kinds = grid(7, tools), [tool, setTool_] = useState<Draws>(DRAWS.includes(had.tool!) ? had.tool! : 'crayon'), setNow = (c: number) => { setNow_(c); keep.set('now', c) }, setTool = (t: Draws) => { setTool_(t); keep.set('tool', t) }, { dances, dance } = useDance(), size = Math.min(kinds.size * .9, 96)
  const wipe = () => { strokes.wipe(); setDrawn(false); setHow('') }
  useLayoutEffect(() => () => { keep.close(); flush() }, [])
  useEffect(() => { if (over && !drawn) onHome() }, [over, drawn])
  return (
    <section class="g-game" style={{ '--back': drawing.back[0], '--deco': drawing.back[1] }} aria-label={w.blank} data-game="sheet">
      <Roof sheet of={drawing.back[0]} />
      <Bar w={w} onHome={onHome}><h1 class="g-task">{w.draw.blank}</h1></Bar>
      <div class="g-field" ref={ref}>{box.w > 0 && <div class="g-draw" style={{ '--now': PAINT[now]! }}>
        <div class="g-sheet act-paper" data-dances={dances ? '' : undefined} style={{ left: `${sheet.x}px`, top: `${sheet.y}px`, width: `${sheet.w}px`, height: `${sheet.h}px` }}><svg ref={svg} viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} aria-hidden="true"><path d={`M0 0h${SHEET.w}v${SHEET.h}H0z`} fill="#fff" /></svg><Crayon strokes={strokes} draws={tool} colour={now} onDraw={() => setDrawn(true)} /></div>
        {DRAWS.map((k, i) => <Tool key={k} name={k} label={w.draws[k]} on={tool === k} style={at(kinds.at(i), size)} onClick={() => setTool(k)} />)}
        <Tool name="dance" label={w.draws.dance} busy={dances} style={at(kinds.at(4), size)} onClick={() => dance(DANCES)} />
        <Tool name="wipe" label={w.wipe} style={at(kinds.at(5), size)} onClick={wipe} />
        <Tool name="hang" label={w.hang} busy={how === 'busy' || !drawn} style={at(kinds.at(6), size)} onClick={() => { setHow('busy'); hang(svg.current!, strokes.canvas.current).then(() => { forget('sheet'); setHow('hangs') }, () => setHow('failed')) }} />
        <Paints colours={FREE} now={now} area={paints} w={w} onPick={setNow} />
        {how === 'failed' && <p class="g-failed" role="alert">{w.notKept}</p>}
      </div>}</div>
      {how === 'hangs' && <Done back={drawing.back[0]} who={who} level={1} text={w.hangs} w={w} over={over} onAgain={wipe} onHome={over ? onHome : onRoom} />}
    </section>
  )
}
