/** Sorting waste: into the bin that eats it, some of it from a belt that goes round. */
import type { Game, Playing } from './game'
import type { Point } from './lay'
import { Hand, useLater } from './parts'
import { Carry, useFrames, useHad, useKeep, useNow } from './scene'
import { sound } from './sounds'
import { Thing } from './Thing'
import { BEGINS, BIN_OF, hurry, layTrash, make, type Bin, type Trash } from './trash'
import './trash.css'
import { BinPicture, Scrap, type BinMood } from './Waste'

/** So long a bin says what it thinks of it; and so long all are happy at the end. */
const SAYS = 900, HAPPY = 1900

function Play({ round, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Trash>) {
  const t = w.trash, later = useLater(), keep = useKeep(), went = useHad<number>('run') ?? BEGINS, lay = layTrash(box, round), [gone, goneNow, setGone] = useNow<Record<number, Bin>>({}, 'gone'), [apart, apartNow, setApart] = useNow<number[]>([], 'apart'), [picked, pickedNow, setPicked] = useNow(-1), [held, , setHeld] = useNow(false), [mood, moodNow, setMood] = useNow<Partial<Record<Bin, BinMood>>>({}), [nudge, , setNudge] = useNow(-1), [run, runNow, setRun] = useNow(lay.size * went), [full, , setFull] = useNow(false)
  // Of a belt, how far it is, in things.
  if (round.belt) keep?.also('run', () => runNow.current / lay.size)
  /** Whatever is held or picked keeps still, and so does the belt. */
  const moves = round.belt && !held && picked < 0 && !full
  const inSight = round.pieces.filter((_, i) => { const x = lay.at(i, run).x; return !gone[i] && x > lay.size * .5 && x < box.w - lay.size * .5 }).length
  useFrames(dt => setRun(runNow.current + dt * lay.size * round.speed * hurry(inSight)), moves)
  const at = (i: number) => lay.at(i, run), seen = (p: Point) => p.x > -lay.size * .55 && p.x < box.w + lay.size * .55, wholeOf = (i: number) => round.wholes.findIndex((h, k) => h.pieces.includes(i) && !apartNow.current.includes(k))
  const feels = (b: Bin, m: BinMood) => { setMood({ ...moodNow.current, [b]: m }); later.after(SAYS, () => { if (moodNow.current[b] === m) setMood({ ...moodNow.current, [b]: 'calm' }) }, true) }
  const put = (i: number, b: Bin) => {
    setPicked(-1); if (goneNow.current[i]) return
    if (BIN_OF[round.pieces[i]!.what] !== b) { feels(b, 'no'); onSay(t.only[b]); onMiss(); return }
    setGone({ ...goneNow.current, [i]: b }); sound('plop'); feels(b, 'yum'); onSay(''); onGood()
    if (Object.keys(goneNow.current).length === round.pieces.length) { onEarn(); later.after(SAYS / 2, () => setFull(true)); later.after(SAYS / 2 + HAPPY, () => onDone()) }
  }
  const binAt = (p: Point, right?: Bin) => { const near = round.bins.filter((_, i) => { const a = lay.bins[i]!; return Math.abs(p.x - a.x - a.w / 2) < a.w * .68 && p.y > a.y - a.h * .3 }); return near.find(b => b === right) ?? near.sort((a, b) => Math.abs(p.x - mid(a).x) - Math.abs(p.x - mid(b).x))[0] }
  const mid = (b: Bin) => { const a = lay.bins[round.bins.indexOf(b)]!; return { x: a.x + a.w / 2, y: a.y + a.h * .3 } }
  const split = (k: number) => { if (apartNow.current.includes(k)) return; setApart([...apartNow.current, k]); onSay(''); onGood() }, waits = (k: number) => { setNudge(-1); requestAnimationFrame(() => setNudge(k)); onSay(t.apart) }
  const tapBin = (b: Bin) => { if (pickedNow.current >= 0) put(pickedNow.current, b) }
  const together = round.wholes.findIndex((_, k) => !apart.includes(k)), next = round.pieces.findIndex((_, i) => !gone[i] && wholeOf(i) < 0 && seen(at(i)))
  return (
    <div class="act-all">
      <svg class="trash-park" viewBox="0 0 1180 700" preserveAspectRatio="none" aria-hidden="true"><path d="M0 26Q300-8 600 20T1180 12V700H0z" fill="#8fe0a4" /><path d="M0 64Q380 28 740 58T1180 50V700H0z" fill="#b4ecbd" /></svg>
      <span class="trash-street" aria-hidden="true" style={{ top: `${lay.bins[0]!.y + lay.bins[0]!.h * .52}px` }} />
      {round.belt && lay.belt.y > 250 && [.12, .3, .82].map((x, i) => { const s = lay.belt.y * [.34, .24, .3][i]!; return <span key={x} class="trash-tree" aria-hidden="true" style={{ left: `${box.w * x - s / 2}px`, top: `${lay.belt.y * .1}px`, width: `${s}px` }}><Thing name="tree" /></span> })}
      {round.belt && <i class="trash-legs" aria-hidden="true" style={{ top: `${lay.belt.y + lay.belt.h * .6}px`, height: `${lay.belt.h * 1.1}px` }} />}
      {round.belt && <span class="trash-belt" aria-hidden="true" style={{ top: `${lay.belt.y}px`, height: `${lay.belt.h}px`, backgroundPositionX: `${run}px` }} />}
      {lay.bins.map((a, i) => { const b = round.bins[i]!, open = held || picked >= 0, m = full ? 'glad' : mood[b] && mood[b] !== 'calm' ? mood[b] : open ? 'wants' : 'calm'; return (
        <button type="button" key={b} class="trash-bin" data-voice="bin" data-bin={b} data-open={!full && (open || mood[b] === 'yum') ? '' : undefined} disabled={full} aria-label={t.bin[b]} style={{ left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` }} onClick={() => tapBin(b)}><BinPicture of={b} mood={m} look={round.look} /></button>
      ) })}
      {round.pieces.map(({ what }, i) => {
        const p = at(i), b = gone[i]; if (wholeOf(i) >= 0 || !b && round.belt && !seen(p)) return null
        return <Carry key={i} at={b ? mid(b) : p} size={lay.size} scale={b ? .1 : picked === i ? 1.14 : 1} kind={`trash-piece ${what} ${b ? 'in' : round.belt ? 'ride' : ''}`} label={t.waste[what]} pressed={picked === i} off={!!b} onMove={q => setHeld(!!q)} onDrop={q => { const to = binAt(q, BIN_OF[what]); if (to) put(i, to) }} onTap={() => setPicked(picked === i ? -1 : i)}><Scrap name={what} /></Carry>
      })}
      {round.wholes.map(({ what, pieces }, k) => { const p = at(pieces[0]); return !apart.includes(k) && (!round.belt || seen(p)) && <Carry key={`w${k}`} at={p} size={lay.size * 1.08} kind={`trash-whole ${round.belt ? 'ride' : ''} ${nudge === k ? 'trash-nudged' : ''}`} label={t.whole[what]} onMove={q => setHeld(!!q)} onDrop={q => { if (binAt(q)) waits(k) }} onTap={() => split(k)}><Scrap name={what} /></Carry> })}
      {!full && (together >= 0 && (hint || idle) && seen(at(round.wholes[together]!.pieces[0])) ? <Hand from={at(round.wholes[together]!.pieces[0])} /> : next >= 0 && (hint ? <Hand from={at(next)} to={mid(BIN_OF[round.pieces[next]!.what])} /> : idle && <Hand from={at(next)} />))}
    </div>
  )
}
export const trash: Game<Trash> = { id: 'trash', make, task: (r, w) => r.wholes.length ? w.trash.take : w.trash.ask, end: w => w.trash.done, back: ['#cdeffd', '#b5e4fa'], Play }
