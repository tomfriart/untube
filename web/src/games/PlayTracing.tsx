/** Tracing: where the bee has been the flowers open, and its honey pot fills. */
import { useMemo, useRef, useState } from 'preact/hooks'
import type { Game, Playing } from './game'
import { inside, near, type Box, type Point } from './lay'
import { Hand, useLater } from './parts'
import { make, type Sheet, type Tracing } from './tracing'

/** So many points further a finger may be; more would jump over a bend. */
const AHEAD = 12, PAUSE = 750, FULL = 1500
const HUES = ['#ff9d42', '#b394ff', '#ff8a6b', '#5b9dff'], PETALS = ['#ff8ccb', '#ffcb2e', '#b394ff', '#ff8a6b', '#5b9dff']
/** So large is a flower, so far from the middle of the road it stands, and one comes after so much road: in parts of the width of the road. */
const BLOOM = .72, BESIDE = .98, EVERY = 1.6, MOST = 9
interface Flower extends Point { road: number; /** It opens when the bee is here. */ k: number }

/** The roads of a sheet on the screen, the flowers where there is room beside them, and the pot in its corner. */
export function layRoads(sheet: Sheet, box: Box, words: boolean, wide: number) {
  const pot = Math.min(96, box.h * .17, box.w * .2), top = words ? Math.min(84, box.h * .16) : pot * .7, least = Math.min(box.w, box.h - top), thick = Math.max(26, least * (sheet.sign ? .17 : .2) * wide), edge = thick * (sheet.sign ? .6 : .95) + 8
  const room = { x: edge, y: top + edge, w: box.w - 2 * edge, h: box.h - top - 2 * edge }, area = sheet.sign ? inside(room, .8) : room
  const roads = sheet.roads.map(r => r.map(([x, y]): Point => ({ x: area.x + x * area.w, y: area.y + y * area.h }))), all = roads.flat(), flowers: Flower[] = [], half = thick * BLOOM / 2
  const free = (p: Point) => p.x < half || p.y < half || p.x > box.w - half || p.y > box.h - half || (p.x > box.w - pot - 16 - half && p.y < pot + half) ? 0 : Math.min(...all.map(q => near(q, p)), ...flowers.map(f => near(f, p) * 1.2))
  roads.forEach((r, road) => {
    let far = thick * EVERY * .6, side = 1
    for (let k = 1; k < r.length - 1 && flowers.length < MOST; k++) {
      far += near(r[k]!, r[k - 1]!)
      if (far < thick * EVERY) continue
      const p = r[k]!, q = r[k + 1]!, l = near(p, q) || 1, at = (s: number) => ({ x: p.x - (q.y - p.y) / l * thick * BESIDE * s, y: p.y + (q.x - p.x) / l * thick * BESIDE * s }), one = [at(side), at(-side)].find(a => free(a) > thick * .8)
      if (one) { flowers.push({ ...one, road, k }); far = 0; side = -side }
    }
  })
  return { roads, thick, top, pot, flowers }
}
const Bloom = ({ hue }: { hue: string }) => <svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0 50V6" stroke="#1d7a46" stroke-width="7" /><path class="act-bud" d="M-11 6C-14-14-4-22 0-26c4 4 14 12 11 32z" fill="#1d7a46" /><g class="act-petals">{[0, 1, 2, 3, 4, 5].map(k => <ellipse key={k} cy="-20" rx="12" ry="18" fill={hue} transform={`rotate(${k * 60})`} />)}<circle r="12" fill="#fff3b0" /></g></svg>
const Pot = ({ full }: { full: number }) => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M16 26h68q12 34 0 70H16q-12-36 0-70z" fill="#fff" /><clipPath id="pot"><path d="M20 30h60q10 32 0 62H20q-10-30 0-62z" /></clipPath><g clip-path="url(#pot)"><path class="act-honey" d="M0 30h100v70H0z" fill="#ffb31a" style={{ transform: `translateY(${62 * (1 - full)}px)` }} /></g><path d="M10 18h80" stroke="#c97a35" stroke-width="14" stroke-linecap="round" /></svg>

function Play({ round: { sheets, wide }, box, w, hint, onGood, onMiss, onDone, onSay, onEarn }: Playing<Tracing>) {
  const [on, setOn] = useState({ sheet: 0, road: 0, far: 0 }), now = useRef(on), held = useRef<number | null>(null), svg = useRef<SVGSVGElement>(null), later = useLater(), rests = useRef(false), lost = useRef(false)
  const sheet = sheets[on.sheet]!, words = sheets.length > 1 && !!sheet.sign
  const { roads, thick, top, pot, flowers } = useMemo(() => layRoads(sheet, box, words, wide), [sheet, box.w, box.h]), reach = thick / 2 + 24, road = roads[on.road]!, at = road[on.far]!, end = roads.at(-1)!.at(-1)!, bee = Math.max(56, Math.min(112, thick * 1.3))
  const set = (next: typeof on) => { now.current = next; setOn(next) }
  const reached = (far: number) => {
    const { sheet: s, road: r } = now.current
    if (rests.current || far <= now.current.far) return
    if (far < sheets[s]!.roads[r]!.length - 1) { set({ sheet: s, road: r, far }); return }
    held.current = null; onGood()
    if (r < sheets[s]!.roads.length - 1) { set({ sheet: s, road: r + 1, far: 0 }); return }
    set({ sheet: s, road: r, far }); rests.current = true
    if (s === sheets.length - 1) { onEarn(); onSay(w.honey); later.after(FULL, () => onDone()) }
    else later.after(PAUSE, () => { rests.current = false; set({ sheet: s + 1, road: 0, far: 0 }) })
  }
  const follow = (e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }, { far } = now.current, line = roads[now.current.road]!
    let to = far
    for (let k = far + 1; k <= Math.min(line.length - 1, far + AHEAD); k++) if (near(line[k]!, p) < reach) to = k
    if (to > far) { lost.current = false; reached(to) }
    else if (near(line[far]!, p) > reach * 2.4 && !lost.current) { lost.current = true; onMiss() }
  }
  // Of all sheets together, so that the pot is full at the last flower.
  const whole = (roads.length === on.road + 1 && on.far === road.length - 1 ? 1 : (on.road + on.far / (road.length - 1)) / roads.length), full = (on.sheet + whole) / sheets.length
  const d = (points: Point[]) => `M${points.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`, next = road[Math.min(road.length - 1, on.far + 3)]!, ahead = road[Math.min(road.length - 1, on.far + 28)]!
  return (
    <div class="g-trace" onPointerDown={e => { if (held.current !== null) return; held.current = e.pointerId; lost.current = false; e.currentTarget.setPointerCapture?.(e.pointerId); follow(e) }} onPointerMove={e => { if (held.current === e.pointerId) follow(e) }} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
      {words && <p class="g-word" style={{ height: `${top}px` }} aria-label={sheets.map(s => s.sign).join('')}>{sheets.map((s, i) => <span key={i} data-on={i < on.sheet ? 'past' : i === on.sheet ? 'now' : undefined}>{s.sign}</span>)}</p>}
      <svg ref={svg} aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
        {roads.map((r, i) => <path key={i} d={d(r)} stroke="#fff" stroke-width={thick} opacity={i === on.road ? 1 : .8} />)}
        {roads.map((r, i) => { const far = i < on.road ? r.length - 1 : i === on.road ? on.far : 0; return far > 0 && <path key={i} d={d(r.slice(0, far + 1))} stroke={HUES[i % 4]} stroke-width={thick * .72} /> })}
        {on.far < road.length - 1 && <path d={d(road.slice(on.far))} stroke="#00302c" stroke-width={Math.max(4, thick * .08)} stroke-dasharray={`1 ${Math.max(14, thick * .26)}`} opacity=".75" />}
      </g><g transform={`translate(${end.x} ${end.y}) scale(${Math.max(.5, thick / 92)})`} opacity={on.road === roads.length - 1 ? 1 : .45}>{[0, 1, 2, 3, 4].map(i => <circle key={i} cx={24 * Math.sin(i * 1.2566)} cy={-24 * Math.cos(i * 1.2566)} r="18" fill="#ff8ccb" />)}<circle r="15" fill="#ffcb2e" /></g></svg>
      {flowers.map((f, i) => <span key={`${on.sheet} ${i}`} class="act-flower" data-open={f.road < on.road || (f.road === on.road && on.far >= f.k) ? '' : undefined} style={{ left: `${f.x}px`, top: `${f.y}px`, width: `${thick * BLOOM}px` }}><Bloom hue={PETALS[i % 5]!} /></span>)}
      <span class="act-pot" data-full={full === 1 ? '' : undefined} style={{ width: `${pot}px`, height: `${pot}px` }}><Pot full={full} /></span>
      <button type="button" class="g-bee" aria-label={w.bee} style={{ left: `${at.x}px`, top: `${at.y}px`, width: `${bee}px`, height: `${bee}px` }} onKeyDown={e => { if (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reached(Math.min(road.length - 1, now.current.far + 3)) } }}>
        <svg viewBox="0 0 100 100" aria-hidden="true" style={{ transform: next.x > at.x + 1 ? 'scaleX(-1)' : undefined }}><g fill="#fff" stroke="#00302c" stroke-width="3"><ellipse cx="40" cy="26" rx="14" ry="20" transform="rotate(-18 40 26)" /><ellipse cx="62" cy="26" rx="14" ry="20" transform="rotate(18 62 26)" /></g><ellipse cx="50" cy="58" rx="36" ry="27" fill="#ffcb2e" /><path d="M40 33q-8 25 0 50h12q-8-25 0-50zM64 36q-6 22 0 44l10-6q-4-16 0-32z" fill="#453200" /><circle cx="26" cy="52" r="8" fill="#fff" /><circle cx="24" cy="53" r="4" fill="#141a33" /><path d="M20 66q6 6 13 3" fill="none" stroke="#453200" stroke-width="3.500" stroke-linecap="round" /></svg>
      </button>
      {hint && on.far < road.length - 1 && <Hand from={at} to={ahead} />}
    </div>
  )
}
export const tracing: Game<Tracing> = { id: 'tracing', make, task: (r, w) => w.tracing[r.what], says: (r, _, w) => r.what === 'letters' ? r.sheets.map(s => w.letter(s.sign)) : [], end: w => w.pot, back: ['#9be8e0', '#85ddd4'], Play }
