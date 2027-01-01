/** What comes next: feed the caterpillar, and it becomes a butterfly with that same pattern. */
import { useEffect, useRef } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS } from '../kids/looks'
import { FORM } from './forms'
import type { Game, Playing } from './game'
import { crawl, grid, near, stacked } from './lay'
import { make, same, type Next, type Tile } from './next'
import { at, Hand, useLater } from './parts'
import { Carry, Meadow, Sun, useClicks, useNow } from './scene'
import type { Words } from './words'

/** Smaller than this, and it needs another row; a short one stays in one row as long as it can. */
const LEAST = 54, LARGE = 88
const nameOf = (t: Tile, w: Words) => 'n' in t ? `${t.n}` : `${w.form[t.form]}, ${w.colours[t.colour]!.toLowerCase()}`
const Ball = ({ t, i = 0 }: { t: Tile; i?: number }) => { const colour = 'n' in t ? COLOURS[i % 2 ? 7 : 1]![0] : COLOURS[t.colour]![0]; return <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill={colour} />{'n' in t ? <text x="50" y="50" dy=".36em" text-anchor="middle" font-size={t.n > 9 ? 46 : 58} font-weight="900" fill="#3f1f07">{t.n}</text> : <path d={FORM[t.form]} transform="translate(22 22) scale(.56)" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round" />}</svg> }

/** From one piece to the next when it shows its pattern; how many taps the cocoon takes. */
const WAVE = 2400, KNOCKS = 4
/** Two wings, with the first pieces of the pattern on them. */
const Butterfly = ({ row }: { row: Tile[] }) => { const wing = [0, 1, 2, 3].map(i => row[i]!), hue = (t: Tile, i: number) => 'n' in t ? COLOURS[i % 2 ? 7 : 1]![0] : COLOURS[t.colour]![0]; return (
  <svg viewBox="0 0 200 180" aria-hidden="true">
    {[1, -1].map(s => <g key={s} transform={s < 0 ? 'translate(200) scale(-1 1)' : undefined}><g class="act-wing">
      <path d="M98 88C70 6 6-4 8 46c2 40 60 48 90 42z" fill={hue(wing[0]!, 0)} /><path d="M98 92c-50-4-84 22-70 54 14 28 60 14 70-54z" fill={hue(wing[1]!, 1)} />
      {([[40, 42, 18], [72, 64, 12], [48, 126, 16], [76, 108, 10]] as const).map(([x, y, r], k) => { const t = wing[k]!; return <g key={k}><circle cx={x} cy={y} r={r} fill="#fff" />{'n' in t ? <text x={x} y={y} dy=".36em" text-anchor="middle" font-size={r * (t.n > 9 ? 1.05 : 1.4)} font-weight="900" fill="#3f1f07" transform={s < 0 ? `translate(${2 * x}) scale(-1 1)` : undefined}>{t.n}</text> : <path d={FORM[t.form]} transform={`translate(${x - r * .7} ${y - r * .7}) scale(${r * .014})`} fill={hue(t, k)} />}</g> })}
    </g></g>)}
    <rect x="92" y="50" width="16" height="92" rx="8" fill="#263500" /><path d="M96 52Q86 30 76 28M104 52q10-22 20-24" fill="none" stroke="#263500" stroke-width="4" stroke-linecap="round" />
  </svg>) }

function Play({ round: { row, gaps, choices }, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Next>) {
  const t = w.worm, later = useLater(), clicks = useClicks(), [filled, now, setFilled] = useNow<number[]>([], 'filled'), [on, onNow, setOn] = useNow(gaps[0]!, 'on'), [no, , setNo] = useNow(-1), [shows, , setShows] = useNow(-1), [phase, phaseNow, setPhase] = useNow<'feed' | 'goes' | 'cocoon' | 'flies'>('feed'), [knocks, knocksNow, setKnocks] = useNow(0), waves = useRef(0)
  const [body, low] = stacked(box, .6), lay = crawl(row.length + 1, { ...body, y: body.y + body.h * .08, h: body.h * .86 }, row.length > 6 ? LARGE : LEAST), size = Math.min(lay.size, 150), picks = grid(choices.length, low), pick = Math.min(picks.size * .92, 150), wide = size * .98, pace = Math.min(260, WAVE / row.length), whole = pace * row.length
  const place = (i: number) => { const p = lay.at(i + 1); return { x: p.x, y: p.y + (lay.rows > 1 ? 0 : Math.sin(i * .9) * Math.min(size * .24, body.h * .12)) } }, open = gaps.filter(g => !filled.includes(g)), head = lay.at(0), need = row[on]!, sun = Math.min(box.w, box.h) * .13, clear = [head, ...row.map((_, i) => place(i))].every(p => p.y - size * .56 > box.h * .05 + sun || p.x + size * .56 < box.w * .88 - sun)
  // Piece by piece it shows its pattern; a new time takes the place of the one before.
  const wave = (from: number) => { const mine = ++waves.current; for (let i = 0; i <= row.length; i++) later.after(from + i * pace, () => { if (waves.current === mine) setShows(i < row.length ? i : -1) }, true) }
  useEffect(() => { onSay(t.hungry); wave(700) }, [])
  const feed = (b: Tile, g: number) => {
    if (phaseNow.current !== 'feed' || now.current.includes(g)) return
    if (!same(b, row[g]!)) { setNo(g); later.after(500, () => setNo(-1), true); onMiss(); onSay(t.look); wave(650); return }
    const left = gaps.filter(x => x !== g && !now.current.includes(x))
    setFilled([...now.current, g]); onGood(); onSay(t.yummy)
    if (left.length) { setOn(left.find(x => x > g) ?? left[0]!); return }
    onEarn(); wave(350); later.after(350 + whole, () => { setPhase('goes'); onSay(t.goes) }); later.after(3000 + whole, () => { setPhase('cocoon'); onSay(t.tap) })
  }
  const knock = () => { if (phaseNow.current !== 'cocoon') return; onGood(); setKnocks(knocksNow.current + 1); if (knocksNow.current < KNOCKS) return; setPhase('flies'); onSay(t.flies); later.after(3400, () => onDone()) }
  const hung = { x: box.w / 2, y: box.h * .05 + Math.min(box.w * .6, box.h * .72) * .42 }, big = Math.min(box.w * .6, box.h * .72)
  return (
    <>
      {clear && <Sun size={sun} />}<Meadow from={.3} />
      {(phase === 'feed' || phase === 'goes') && <div class="act-worm" data-goes={phase === 'goes' ? '' : undefined}>
        <svg class="g-spine" aria-hidden="true"><path d={`M${[head, ...row.map((_, i) => place(i))].map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`} fill="none" stroke="#8fb52e" stroke-width={size * .5} stroke-linejoin="round" /></svg>
        {row.map((b, i) => [b, i] as const).reverse().map(([b, i]) => { const gap = open.includes(i), style = at(place(i), wide), shown = shows === i ? '' : undefined; return gap
          ? <button type="button" key={i} class={`g-tile g-gap act-part-of ${no === i ? 'g-no' : ''}`} data-shows={shown} aria-pressed={i === on} aria-label={`${i + 1}: ?`} style={style} onClick={() => setOn(i)}><svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="#fff" stroke="#263500" stroke-width="5" stroke-dasharray="1 11" stroke-linecap="round" /><path d="M38 40c1-17 26-14 24 3-2 9-12 9-12 20M50 77v.1" fill="none" stroke="#263500" stroke-width="8" stroke-linecap="round" /></svg></button>
          : <span key={i} class="g-tile act-part-of" role="img" aria-label={nameOf(b, w)} style={{ ...style, '--late': `${i * 70}ms` }} data-shows={shown} data-new={filled.includes(i) || undefined}><i /><Ball t={b} i={i} /></span> })}
        <span class="g-head act-part-of" aria-hidden="true" style={{ ...at(head, wide * 1.15), '--figure': `${wide * 1.15}px` }}><svg viewBox="0 0 100 40"><path d="M34 40Q26 14 10 12M66 40Q74 14 90 12" fill="none" stroke="#263500" stroke-width="6" stroke-linecap="round" /><circle cx="10" cy="11" r="8" fill="#ff8ccb" /><circle cx="90" cy="11" r="8" fill="#ff8ccb" /></svg><Figure look={{ shape: 'circle', colour: COLOURS[3][0], ink: COLOURS[3][1] }} glad={!open.length} /></span>
      </div>}
      {phase === 'feed' && choices.map((b, i) => <Carry key={i} at={picks.at(i)} size={pick} label={nameOf(b, w)} kind="ball" off={!open.length} onTap={() => feed(b, onNow.current)} onDrop={p => { const g = open.map(g => [near(place(g), p), g] as const).sort((x, y) => x[0] - y[0])[0]; if (g && g[0] < size * 1.1) feed(b, g[1]) }}><Ball t={b} i={'n' in b ? on : 0} /></Carry>)}
      {(phase === 'cocoon' || phase === 'flies') && <svg class="act-branch" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 40Q300 60 520 34T1010 62" fill="none" stroke="#7a4a20" stroke-width="26" stroke-linecap="round" /><g fill="#1f9a59"><ellipse cx="140" cy="76" rx="52" ry="24" /><ellipse cx="250" cy="26" rx="46" ry="22" /><ellipse cx="760" cy="78" rx="52" ry="24" /><ellipse cx="880" cy="32" rx="46" ry="22" /></g></svg>}
      {phase === 'cocoon' && <button type="button" class="act-cocoon" aria-label={t.cocoon} style={at(hung, big * .5, big * .8)} onPointerDown={e => { if (e.button) return; clicks.mark(e.currentTarget); knock() }} onClick={e => { if (clicks.free(e.currentTarget)) knock() }}><svg key={knocks} viewBox="0 0 100 160" aria-hidden="true"><path d="M50 0v18" stroke="#7a4a20" stroke-width="5" /><path d="M50 14c34 0 42 40 42 70s-18 72-42 72S8 114 8 84s8-70 42-70z" fill="#e7f5a6" /><path d="M14 58q36 22 72 0M9 86q41 24 82 0M16 116q34 20 68 0" fill="none" stroke="#b9d14c" stroke-width="6" /><g fill="none" stroke="#263500" stroke-width="4">{knocks > 0 && <path d="M50 30l-9 16 14 10-10 16" />}{knocks > 1 && <path d="M66 74l10 14-14 9 9 15" />}{knocks > 2 && <path d="M30 88l12 12-12 14" />}</g></svg></button>}
      {phase === 'flies' && <span class="act-butterfly" style={at({ x: box.w / 2, y: box.h * .46 }, big)}><Butterfly row={row} /></span>}
      {hint && phase === 'feed' && open.length > 0 && <Hand from={picks.at(choices.findIndex(b => same(b, need)))} to={place(on)} />}
      {idle && phase === 'cocoon' && <Hand from={hung} />}
    </>
  )
}
export const next: Game<Next> = { id: 'next', make, task: (_, w) => w.next, end: w => w.worm.done, back: ['#c4ebff', '#aee1fb'], Play }
