/** Puzzle: the child chooses a drawing or the picture of a video; when it is whole it fills the screen and comes to life. */
import { useEffect, useState } from 'preact/hooks'
import { CARD, LARGE, sized } from '../lib/images'
import { useBoard } from './board'
import type { Game, Playing } from './game'
import { grid, inside, sides } from './lay'
import { Living, LIVING } from './Living'
import { says } from './chatter'
import { at, Hand, useLater } from './parts'
import { KNOB, make, outline, shows, WIDE, type Choice, type Puzzle } from './puzzle'
import { useKept, useNow } from './scene'
import type { Words } from './words'

/** From the last piece until it is large; then everything in it comes to life by itself, one after another, within this time, and it goes on for a while. A child may tap along, and never has to. */
const GROWS = 650, WAVE = 2400, AT_MOST = 380, PLAYS = 2400
/** Four of them, as large as they can be: then a child sees what is on them. */
const EDGE = 20, GAP = .94
function Play(p: Playing<Puzzle>) {
  const { round, box, w, hint, idle, onSay } = p, { choices } = round, [mine, setMine] = useKept(choices.length > 1 ? -1 : 0, 'mine'), [none, setNone] = useState<readonly number[]>([]), of = choices.map((c, i): Choice => none.includes(i) ? { ...c, picture: '' } : c)
  useEffect(() => { if (choices.length > 1) onSay(mine < 0 ? w.whole.which : doing(round, w)) }, [mine])
  if (of[mine]) return <Pieces {...p} {...of[mine]} />
  const lies = grid(of.length, { x: EDGE, y: EDGE, w: box.w - 2 * EDGE, h: box.h - 2 * EDGE }, WIDE), high = lies.size * GAP
  return <>{of.map(({ picture, scene }, i) => <button type="button" key={i} class="act-pick" data-drawn={picture ? undefined : ''} aria-label={w.whole.choice(i + 1)} style={at(lies.at(i), high * WIDE, high)} onClick={() => setMine(i)}>{picture ? <img src={sized(picture, CARD)} alt="" draggable={false} onError={() => setNone([...none, i])} /> : <svg viewBox="0 0 400 300" aria-hidden="true"><Living name={scene} /></svg>}</button>)}{(hint || idle) && <Hand from={lies.at(0)} />}</>
}
function Pieces({ round, picture: of, scene, box, w, hint, onGood, onMiss, onDone, onSay, onEarn }: Playing<Puzzle> & Choice) {
  const { cols, rows, order, faint } = round, n = cols * rows, t = w.whole, later = useLater(), [picture, setPicture] = useState(of && sized(of, LARGE)), [whole, wholeNow, setWhole] = useNow(false), [turned, over, setTurned] = useNow(round.turned, 'turned'), [go, goes, setGo] = useNow<Readonly<Record<number, number>>>({})
  // One that can not be had is not a riddle.
  useEffect(() => { if (!of) return; const i = new Image(); i.onerror = () => setPicture(''); i.src = picture! }, [])
  const [half, tray] = sides(box, box.w > box.h ? .6 : .48), pic = inside(whole ? { x: 0, y: 0, ...box } : half, WIDE), cw = pic.w / cols, ch = pic.h / rows, edge = Math.min(cw, ch) * KNOB, pw = cw + 2 * edge, ph = ch + 2 * edge
  const lies = grid(n, tray, pw / ph), scale = Math.min(1, lies.size * .98 / ph), there = (i: number) => ({ x: pic.x + (i % cols + .5) * cw, y: pic.y + (Math.floor(i / cols) + .5) * ch }), home = (i: number) => lies.at(order.indexOf(i)), all = Array.from({ length: n }, (_, i) => i)
  const { placed, picked, thing, goal } = useBoard({
    goals: all.map(i => ({ id: `${i}`, at: there(i), reach: Math.max(cw, ch) * .75 })), fits: (a, b) => a === b && !over.current.includes(Number(a)), count: n, onGood, onMiss: a => { if (over.current.includes(Number(a))) onSay(t.turn); onMiss() },
    // The first tap on a piece that lies upside down turns it.
    tap: id => { const i = Number(id); if (!over.current.includes(i)) return false; setTurned(over.current.filter(x => x !== i)); return true },
    onDone: () => { onEarn(); later.after(GROWS, () => { setWhole(true); onSay(picture ? t.hop : t.alive); const many = picture ? n : LIVING[scene].parts.length, step = Math.min(AT_MOST, WAVE / many); for (let i = 0; i < many; i++) later.after(step * (i + 1), () => moves(i)); later.after(step * many + PLAYS, () => onDone()) }) },
  })
  const moves = (i: number) => { setGo({ ...goes.current, [i]: (goes.current[i] ?? 0) + 1 }); if (!picture) says(LIVING[scene].parts[i]!.thing) }, touch = (i: number) => { if (wholeNow.current) { moves(i); onGood() } }
  // Drawn once; every piece shows its own part of it.
  const image = picture ? <image href={picture} width={pic.w} height={pic.h} preserveAspectRatio="xMidYMid slice" /> : <use href="#whole" transform={`scale(${pic.w / 400})`} />, first = order.find(i => !placed[i]), k = pic.w / 400, { parts } = LIVING[scene], spots = picture ? all.map(i => ({ ...there(i), wide: cw, high: ch, name: w.piece(i + 1) })) : parts.map(p => ({ x: pic.x + p.x * k, y: pic.y + p.y * k, wide: Math.max(44, p.size * k * .9), high: Math.max(44, p.size * k * .9), name: w.thing[p.thing] }))
  const drawn = { left: `${pic.x - 6}px`, top: `${pic.y - 6}px`, width: `${pic.w + 12}px`, height: `${pic.h + 12}px` }
  return (
    <>
      {!picture && !whole && <svg class="act-source" aria-hidden="true"><defs><g id="whole"><Living name={scene} /></g></defs></svg>}
      {!whole && <div class="g-frame" style={drawn}><svg viewBox={`-6 -6 ${pic.w + 12} ${pic.h + 12}`} aria-hidden="true"><g opacity={faint}>{image}</g><path d={all.map(i => outline(i, round, cw, ch, i % cols * cw, Math.floor(i / cols) * ch)).join('')} fill="none" stroke="#6d4fc4" stroke-opacity=".55" stroke-width="2.500" stroke-dasharray="3 8" stroke-linecap="round" /></svg></div>}
      {whole && !picture && <div class="g-frame act-whole" style={drawn}><svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Living name={scene} go={go} /></svg></div>}
      {!whole && all.map(i => <button type="button" key={`g${i}`} class="g-goal" aria-label={w.place(i + 1)} style={at(there(i), cw, ch)} {...goal(`${i}`)} />)}
      {(!whole || picture) && all.map(i => { const id = `${i}`, on = !!placed[id], down = turned.includes(i), x = i % cols * cw - edge, y = Math.floor(i / cols) * ch - edge; return (
        <button type="button" key={id} class={`g-carry piece ${whole ? 'act-hop' : ''}`} aria-label={w.piece(order.indexOf(i) + 1)} aria-hidden={whole || undefined} {...thing(id, home(i))} data-turned={down ? '' : undefined} data-go={whole && go[i] ? '' : undefined} style={{ ...at(on ? there(i) : home(i), pw, ph), '--scale': on || picked === id ? 1 : scale }}>
          <svg key={whole ? go[i] ?? 0 : 0} viewBox={`${x} ${y} ${pw} ${ph}`} aria-hidden="true"><clipPath id={`cut${id}`}><path d={outline(i, round, cw, ch, x + edge, y + edge)} /></clipPath><g clip-path={`url(#cut${id})`}><path d={`M${x} ${y}h${pw}v${ph}h-${pw}z`} fill="#fff" />{image}</g>{(!on || whole) && <path d={outline(i, round, cw, ch, x + edge, y + edge)} fill="none" stroke="#fff" stroke-width="2.500" />}</svg>
        </button>
      ) })}
      {whole && spots.map((s, i) => <button type="button" key={s.name} class="act-touch" aria-label={s.name} style={at(s, s.wide, s.high)} onClick={() => touch(i)} />)}
      {!whole && hint && first !== undefined && <Hand from={home(first)} {...(!turned.includes(first) && { to: there(first) })} />}
    </>
  )
}
const doing = (r: Puzzle, w: Words) => r.turned.length ? w.whole.turn : w.puzzle
export const puzzle: Game<Puzzle> = { id: 'puzzle', make, shows, task: (r, w) => r.choices.length > 1 ? w.whole.which : doing(r, w), end: w => w.whole.done, back: ['#cbb8ff', '#cbb8ff'], Play }
