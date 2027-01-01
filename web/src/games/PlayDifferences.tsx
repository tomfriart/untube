/** Find the differences: a tap in either picture, and what was different becomes the same again. */
import type { ComponentChildren } from 'preact'
import { COLOURS, SHAPES } from '../kids/looks'
import { layPictures, make, type Differences, type Place, type Put, type Spot } from './differences'
import './differences.css'
import type { Game, Playing } from './game'
import type { Area } from './lay'
import { Hand, useLater } from './parts'
import { Friend, useClicks, useNow } from './scene'
import { Thing } from './Thing'
import type { Words } from './words'

/** Until what was found is the same again; how long one looks at the end; and how long the curtain takes. */
const MENDS = 750, LOOKS = 1500, CLOSES = 620, STAYS = 260
const NO = 500

const BACK: Record<Place, ComponentChildren> = {
  meadow: <><path d="M0 0h120v60H0z" fill="#cdeffd" /><path d="M0 48q30-12 62-3t58-3v48H0z" fill="#8fe0a4" /><path d="M0 64q40-9 74-3t46-2v31H0z" fill="#b4ecbd" /></>,
  beach: <><path d="M0 0h120v40H0z" fill="#cdeffd" /><path d="M0 34h120v24H0z" fill="#5bb8f0" /><path d="M0 41q5-3 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0" fill="none" stroke="#a9defa" stroke-width="1.500" /><path d="M0 54q30-4 60 0t60-1v37H0z" fill="#ffe7ae" /></>,
  deep: <><path d="M0 0h120v90H0z" fill="#7fd0f5" /><path d="M20 0 6 90H0V0zM52 0l-6 90H28L40 0zM92 0l10 90H82L78 0z" fill="#a6e0fa" opacity=".6" /><path d="M0 74q30-8 60-2t60-3v21H0z" fill="#ffe0a0" /><path d="M4 76q-4-10 1-18t0-14M116 74q4-9-1-17t1-13" fill="none" stroke="#33bd74" stroke-width="3" stroke-linecap="round" /></>,
  street: <><path d="M0 0h120v56H0z" fill="#d6ecff" /><path d="M0 48h120v14H0z" fill="#b4ecbd" /><path d="M0 56h120v8H0z" fill="#e6e2da" /><path d="M0 64h120v26H0z" fill="#8d97ad" /><path d="M6 77h14M34 77h14M62 77h14M90 77h14" stroke="#fff" stroke-width="1.800" stroke-linecap="round" /></>,
  shelf: <><path d="M0 0h120v90H0z" fill="#ffe3ef" />{[29, 58, 87].map(y => <g key={y}><path d={`M3 ${y}h114v3.500H3z`} fill="#c98f55" /><path d={`M3 ${y + 3.5}h114v1.500H3z`} fill="#9b6a38" /></g>)}</>,
  snow: <><path d="M0 0h120v60H0z" fill="#bfd9f7" /><path d="M0 46q30-12 62-3t58-3v50H0z" fill="#e6f1ff" /><path d="M0 64q40-9 74-3t46-2v31H0z" fill="#fff" /><g fill="#fff">{[[30, 8], [60, 6], [92, 10], [6, 34], [32, 32], [88, 34], [116, 32]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.300" />)}</g></>,
  stage: <><path d="M0 0h120v90H0z" fill="#fff1c9" />{[29, 58, 87].map(y => <path key={y} d={`M2 ${y - 1}h116v3.500H2z`} fill="#f2c56b" />)}</>,
}
/** What stands there, on its foot. */
const What = ({ put, glad, size }: { put: Put | null; glad: boolean; size: number }) => put && <i style={{ scale: `${put.k}`, rotate: `${put.turn}deg`, transformOrigin: put.turn ? '50% 50%' : '50% 100%' }}>{'friend' in put.item ? <Friend look={{ shape: SHAPES[put.item.shape]!, colour: COLOURS[put.item.friend]![0], ink: COLOURS[put.item.friend]![1] }} size={size} glad={glad && !put.item.asleep} mood={put.item.asleep ? 'asleep' : 'awake'}>{put.item.belly && <Thing name={put.item.belly} />}</Friend> : <Thing name={put.item.what} {...(put.item.colour === undefined ? {} : { colour: put.item.colour })} />}</i>
const nameOf = (put: Put | null, i: number, w: Words) => !put ? w.differences.empty : 'friend' in put.item ? w.figure(i + 1) : w.thing[put.item.what]

function One({ spot: { x, y, s }, put, unit, high, label, found, no, off, glad, onTap }: { spot: Spot; put: Put | null; unit: number; /** The same upwards, which may be more. */ high: number; label: string; found: boolean; no: boolean; off: boolean; glad: boolean; onTap: () => void }) {
  const clicks = useClicks()
  return <button type="button" class={`diff-spot ${no ? 'g-no' : ''}`} data-found={found ? '' : undefined} aria-label={label} disabled={off} style={{ left: `${(x - s / 2) * unit}px`, top: `${y * high - s * unit}px`, width: `${s * unit}px`, height: `${s * unit}px` }} onPointerUp={e => { clicks.mark(e.currentTarget); onTap() }} onClick={e => { if (clicks.free(e.currentTarget)) onTap() }}><span class="diff-what" data-glad={glad ? '' : undefined}><What key={JSON.stringify(put)} put={put} glad={glad} size={s * unit * .84} /></span>{found && <svg class="diff-ring" viewBox="0 0 100 100" aria-hidden="true"><path d="M58 5C28 2 4 22 5 51s24 45 47 44 44-20 43-46S76 8 46 8" pathLength="1" /></svg>}</button>
}

function Play({ round: { pictures, curtain }, box, w, hint, onGood, onMiss, onDone, onTurn, onSay, onEarn }: Playing<Differences>) {
  const t = w.differences, later = useLater(), [turn, turnNow, setTurn] = useNow(0, 'turn'), [found, foundNow, setFound] = useNow<number[]>([], 'found'), [mended, mendedNow, setMended] = useNow<number[]>([], 'mended'), [no, , setNo] = useNow(''), [side, sideNow, setSide] = useNow<'was' | 'is'>('was', 'side'), [closed, closedNow, setClosed] = useNow(false), [all, allNow, setAll] = useNow(false)
  const { place, spots, different } = pictures[turn]!, lay = layPictures(box, curtain), looks = curtain && side === 'was'
  const begin = () => { setTurn(turnNow.current + 1); setFound([]); setMended([]); setAll(false); setSide('was'); setNo(''); onSay(''); onTurn(turnNow.current) }
  const tap = (picture: number, i: number) => {
    if (looks || closedNow.current || allNow.current || foundNow.current.includes(i)) return
    if (!different.includes(i)) { const id = `${picture}.${i}`; setNo(''); requestAnimationFrame(() => setNo(id)); setNo(id); later.after(NO, () => setNo(''), true); onSay(curtain ? t.stayed : t.same); onMiss(); return }
    setFound([...foundNow.current, i]); onGood(); onSay(curtain ? t.changed : ''); later.after(MENDS, () => setMended([...mendedNow.current, i]))
    if (foundNow.current.length < different.length) return
    const last = turnNow.current === pictures.length - 1; if (last) onEarn()
    later.after(MENDS, () => { setAll(true); onSay(curtain ? t.asWas : t.all) }); later.after(MENDS + LOOKS, () => { if (last) onDone(); else begin() })
  }
  /** Closes, and opens again with the other one behind it. */
  const swap = () => { if (closedNow.current || allNow.current) return; setClosed(true); later.after(CLOSES, () => { setSide(sideNow.current === 'was' ? 'is' : 'was'); onSay(sideNow.current === 'was' ? '' : t.changed) }); later.after(CLOSES + STAYS, () => setClosed(false)) }
  const next = different.find(i => !found.includes(i)), at = (p: Area, i: number) => { const s = spots[i]!, unit = p.w / 120; return { x: p.x + s.x * unit, y: p.y + s.y * p.h / 90 - s.s * unit / 2 } }, button = { x: lay.pips.x + lay.pips.w / 2, y: lay.pips.y + 30 }
  return (
    <div class="act-all">
      {lay.pictures.map((p, k) => (
        <div key={`${turn}.${k}`} class="diff-picture" role="group" aria-label={curtain ? undefined : t.pictures[k]} style={{ left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` }}>
          <svg class="diff-back" viewBox="0 0 120 90" preserveAspectRatio="none" aria-hidden="true">{BACK[place]}</svg>
          {spots.map((s, i) => { const put = mended.includes(i) ? s.was ?? s.is : (curtain ? side === 'was' : k === 0) ? s.was : s.is; return <One key={i} spot={s} put={put} unit={p.w / 120} high={p.h / 90} label={nameOf(put, i, w)} found={found.includes(i)} no={no === `${k}.${i}`} off={looks || closed || all} glad={all} onTap={() => tap(k, i)} /> })}
          {curtain && <span class="diff-cloth" data-closed={closed ? '' : undefined} aria-hidden="true"><i /><i /></span>}
        </div>
      ))}
      <div class="diff-pips" style={{ left: `${lay.pips.x}px`, top: `${lay.pips.y}px`, width: `${lay.pips.w}px`, height: `${lay.pips.h}px` }}>
        {different.map((d, k) => <i key={d} data-on={k < found.length ? '' : undefined}><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="17" cy="17" r="12" /><path d="m26 26 10 10" /></svg></i>)}
        {curtain && <button type="button" class="diff-curtain" data-calls={looks ? '' : undefined} aria-label={looks ? t.close : t.again} disabled={closed || all} onClick={swap}><svg viewBox="0 0 60 44" aria-hidden="true">{looks ? <><path d="M4 6h52" stroke="#ffcb2e" stroke-width="5" stroke-linecap="round" /><path d="M7 9h21q-2 18-10 31H7zM53 9H32q2 18 10 31h11z" fill="#fff" /></> : <><path d="M4 22q26-32 52 0-26 32-52 0z" fill="#fff" /><circle cx="30" cy="22" r="9" fill="#0e2350" /></>}</svg></button>}
      </div>
      {hint && !closed && !all && (looks ? <Hand from={button} /> : next !== undefined && <Hand from={at(lay.pictures.at(-1)!, next)} />)}
    </div>
  )
}
export const differences: Game<Differences> = { id: 'differences', make, task: (r, w, turn) => r.curtain ? w.differences.look : w.differences.find(r.pictures[Math.min(turn, r.pictures.length - 1)]!.different.length), end: w => w.differences.done, back: ['#ffe9c7', '#ffdca6'], Play }
