/** Soup and smoothie: what is asked is taken from the shelf, cut on the board, and its pieces go into something. */
import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { Board, nextCut, pieceAt, useBoard, type Lying } from './Board'
import { kitchen, type Cooking, type Food, type Kitchen } from './cooking'
import { boxed, Counted, middleOf, Order, over, Peek, useAsk, useHides, useNo } from './dish'
import { Slice, Tick, Whole } from './Food'
import type { Box, Point } from './lay'
import { at, Hand, useLater } from './parts'
import { useTake } from './take'
import type { Words } from './words'

/** The shelf, from where things go to the board. */
export function Shelf({ k, foods, off, w, from }: { k: Kitchen; foods: Food[]; off: boolean; w: Words; from: ReturnType<typeof useTake<Food>>['from'] }) {
  const size = Math.min(k.lies.size * .92, 128)
  return <>{foods.map((f, i) => <button type="button" key={f} class="g-take" aria-label={w.food[f]} disabled={off} style={at(k.lies.at(i), size)} {...from(f)}><Whole name={f} /></button>)}</>
}

interface Setup { round: Cooking; field: Box; w: Words; /** Where the pieces go. */ to: (k: Kitchen) => Point; /** Whether this is close enough to it. */ near: (k: Kitchen, p: Point) => boolean; onGood: () => void; onMiss: () => void; onFull: () => void }
export function useCut({ round, field, w, to, near, onGood, onMiss, onFull }: Setup) {
  const { want, shelf, shows, hides, hands } = round, later = useLater(), k = kitchen(field, round), b = useBoard(round, later), { on } = b, [put, setPut] = useState<Food[]>([]), [no, shake] = useNo(later), [open, look] = useHides(hides, later), [asks, ask] = useAsk(later)
  const has = (f: Food) => put.filter(x => x === f).length, misses = want.find(a => has(a.food) < a.n), full = !misses, board = middleOf(k.board)
  const lay = (f: Food) => {
    if (full) return
    // What is cut goes in first.
    if (on?.cuts.length) { b.wait(); return }
    if (has(f) >= (want.find(a => a.food === f)?.n ?? 0)) { if (shake()) onMiss(); return }
    b.lay(f, 1)
  }
  const add = (f: Food) => { const all = [...put, f]; b.clear(); setPut(all); onGood(); if (want.every(a => all.filter(x => x === a.food).length === a.n)) onFull() }
  const whole = useTake<Food>({ onTap: lay, onDrop: (f, p) => { if (over(p, k.board) || near(k, p)) lay(f) }, ...(hands && { onStill: (f: Food) => ask(k.lies.at(shelf.indexOf(f)), board) }) })
  const pieces = useTake<Lying>({ onTap: o => add(o.food), onDrop: (o, p) => { if (near(k, p)) add(o.food) }, ...(hands && { onStill: () => ask(board, to(k)) }) })
  return {
    k, later, put, full, asks, ask, held: !!whole.held || !!pieces.held,
    order: (who: number): ComponentChildren => <Order k={k} cell={k.row.size} no={no} glad={full} who={who}>
      {open || full ? <div class="g-heaps" style={{ gridTemplateColumns: `repeat(${k.row.cols}, auto)` }} role="group" aria-label={w.cooking.recipe}>{want.map(q => shows === 'pictures'
        ? <span key={q.food} class="g-heap" role="img" aria-label={`${w.food[q.food]}: ${q.n}`}>{Array.from({ length: q.n }, (_, i) => <span key={i} data-on={i < has(q.food) || undefined}><Whole name={q.food} />{i < has(q.food) && <Tick />}</span>)}</span>
        : <Counted key={q.food} a={q} w={w} tick={has(q.food) === q.n}><Whole name={q.food} /></Counted>)}</div> : <Peek w={w} onLook={look} />}
    </Order>,
    things: <>
      <Board k={k} b={b} w={w} {...(hands && on && { onStill: () => ask(...nextCut(k, on)) })}>{on?.pieces && <button type="button" class="g-slices" aria-label={`${w.food[on.food]}, ${w.cooking.pieces}`} style={boxed(k.board)} data-out={!!pieces.held || undefined} {...pieces.from(on)}>{on.pieces.map(i => { const { mid, size } = pieceAt(k, on, i); return <span key={i} style={at({ x: mid.x - k.board.x, y: mid.y - k.board.y }, size)}><Slice name={on.food} /></span> })}</button>}</Board>
      <Shelf k={k} foods={shelf} off={full} w={w} from={whole.from} />
      {whole.held && <span ref={whole.copy} class="g-copy" aria-hidden="true" style={at(whole.held.at, k.whole)}><Whole name={whole.held.what} /></span>}
      {pieces.held && <span ref={pieces.copy} class="g-copy g-heaped" aria-hidden="true" style={at(pieces.held.at, k.whole)}>{pieces.held.what.pieces!.map(i => <Slice key={i} name={pieces.held!.what.food} />)}</span>}
    </>,
    /** What to do next, until all of it is in. */
    hand: (): ComponentChildren => !on ? misses && <Hand from={k.lies.at(shelf.indexOf(misses.food))} to={board} /> : on.pieces ? <Hand from={board} to={to(k)} /> : <Hand from={nextCut(k, on)[0]} to={nextCut(k, on)[1]} />,
  }
}
