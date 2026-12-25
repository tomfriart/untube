import { useEffect, useState } from 'preact/hooks'
import { useBoard } from './board'
import type { Game, Playing } from './game'
import { grid, inside, sides } from './lay'
import { at, Hand } from './parts'
import { KNOB, make, outline, WIDE, type Puzzle } from './puzzle'
import { Sea } from './Sea'

function Play({ round, box, w, hint, onGood, onMiss, onDone }: Playing<Puzzle>) {
  const { cols, rows, order, faint } = round, n = cols * rows, [picture, setPicture] = useState(round.picture)
  // One that can not be had is not a riddle.
  useEffect(() => { if (!round.picture) return; const i = new Image(); i.onerror = () => setPicture(''); i.src = round.picture }, [])
  const [board, tray] = sides(box, box.w > box.h ? .6 : .48), pic = inside(board, WIDE), cw = pic.w / cols, ch = pic.h / rows, edge = Math.min(cw, ch) * KNOB, pw = cw + 2 * edge, ph = ch + 2 * edge
  const lies = grid(n, tray, pw / ph), scale = Math.min(1, lies.size * .98 / ph), there = (i: number) => ({ x: pic.x + (i % cols + .5) * cw, y: pic.y + (Math.floor(i / cols) + .5) * ch }), home = (i: number) => lies.at(order.indexOf(i)), all = Array.from({ length: n }, (_, i) => i)
  const { placed, picked, thing, goal } = useBoard({ goals: all.map(i => ({ id: `${i}`, at: there(i), reach: Math.max(cw, ch) * .75 })), fits: (a, b) => a === b, count: n, onGood, onMiss, onDone })
  const image = picture ? <image href={picture} width={pic.w} height={pic.h} preserveAspectRatio="xMidYMid slice" /> : <Sea w={pic.w} h={pic.h} />, first = order.find(i => !placed[i])
  return (
    <>
      <div class="g-frame" style={{ left: `${pic.x - 6}px`, top: `${pic.y - 6}px`, width: `${pic.w + 12}px`, height: `${pic.h + 12}px` }}><svg viewBox={`-6 -6 ${pic.w + 12} ${pic.h + 12}`} aria-hidden="true"><g opacity={faint}>{image}</g><path d={all.map(i => outline(i, round, cw, ch, i % cols * cw, Math.floor(i / cols) * ch)).join('')} fill="none" stroke="#6d4fc4" stroke-opacity=".55" stroke-width="2.500" stroke-dasharray="3 8" stroke-linecap="round" /></svg></div>
      {all.map(i => <button type="button" key={`g${i}`} class="g-goal" aria-label={w.place(i + 1)} style={at(there(i), cw, ch)} {...goal(`${i}`)} />)}
      {all.map(i => { const id = `${i}`, on = !!placed[id], x = i % cols * cw - edge, y = Math.floor(i / cols) * ch - edge; return (
        <button type="button" key={id} class="g-carry piece" aria-label={w.piece(order.indexOf(i) + 1)} {...thing(id, home(i))} style={{ ...at(on ? there(i) : home(i), pw, ph), '--scale': on || picked === id ? 1 : scale }}>
          <svg viewBox={`${x} ${y} ${pw} ${ph}`} aria-hidden="true"><clipPath id={`cut${id}`}><path d={outline(i, round, cw, ch, x + edge, y + edge)} /></clipPath><g clip-path={`url(#cut${id})`}><path d={`M${x} ${y}h${pw}v${ph}h-${pw}z`} fill="#fff" />{image}</g>{!on && <path d={outline(i, round, cw, ch, x + edge, y + edge)} fill="none" stroke="#fff" stroke-width="2" />}</svg>
        </button>
      ) })}
      {hint && first !== undefined && <Hand from={home(first)} to={there(first)} />}
    </>
  )
}
export const puzzle: Game<Puzzle> = { id: 'puzzle', make, task: (_, w) => w.puzzle, back: ['#cbb8ff', '#bca5ff'], Play }
