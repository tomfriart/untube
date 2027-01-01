/** The playground: all games there are for the child, and what it drew. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { me } from '../data/me'
import { Pic } from '../kids/Pic'
import { Playground } from '../kids/Playground'
import { wake } from '../kids/sound'
import { words } from '../kids/state'
import { building } from './PlayBuilding'
import { cooking } from './PlayCooking'
import { counting } from './PlayCounting'
import { differences } from './PlayDifferences'
import { dressing } from './PlayDressing'
import { drawing, Sheet } from './PlayDrawing'
import { Free } from './Free'
import type { Game } from './game'
import './games.css'
import './scenes.css'
import { hiding } from './PlayHiding'
import { Level, wordsOf } from './Level'
import { Badge, colourOf, GAMES, type GameId } from './list'
import { music } from './PlayMusic'
import { next } from './PlayNext'
import { pairs } from './PlayPairs'
import { clock, left, openOf } from './play'
import { flush, leftAt, load, ready } from './saves'
import { first } from './PlayFirst'
import { puzzle } from './PlayPuzzle'
import { racing } from './PlayRacing'
import { Room } from './Room'
import { shapes } from './PlayShapes'
import { sums } from './PlaySums'
import { tracing } from './PlayTracing'
import { train } from './PlayTrain'
import { trash } from './PlayTrash'
import { dinos } from './PlayDinos'
import { planets } from './PlayPlanets'
import { baby } from './PlayBaby'
import { caring } from './PlayCaring'
import { hairdresser } from './PlayHairdresser'
import { useHands } from './hands'
import { dentist } from './PlayDentist'
import { shop } from './PlayShop'
import { washing } from './PlayWashing'
import type { Words } from './words'
import { name, numbers, writing } from './PlayWriting'

export const ALL = { puzzle, differences, drawing, dressing, hairdresser, caring, baby, dentist, racing, building, cooking, shop, washing, trash, planets, dinos, shapes, train, pairs, counting, sums, tracing, writing, numbers, name, first, next, music, hiding } as unknown as Record<GameId, Game<unknown>>

/** The game of just now: there the row begins. */
let latest: GameId | undefined
/** Large cards that one slides through, as with the videos; the arrows are for who can not slide yet, and for a mouse. */
function Row({ there, w, onPick }: { there: GameId[]; w: Words; onPick: (g: GameId) => void }) {
  const row = useRef<HTMLDivElement>(null), [ends, setEnds] = useState([true, true]), look = () => { const r = row.current; if (r) setEnds([r.scrollLeft < 8, r.scrollLeft + r.clientWidth > r.scrollWidth - 8]) }
  useLayoutEffect(() => {
    const r = row.current!, card = r.children[there.indexOf(latest!)] as HTMLElement | undefined
    if (card) r.scrollTo?.({ left: card.offsetLeft + card.offsetWidth / 2 - r.clientWidth / 2, behavior: 'instant' })
    look(); addEventListener('resize', look); return () => removeEventListener('resize', look)
  }, [there.length])
  /** So many cards as one sees whole, but one. */
  const go = (way: number) => { const r = row.current!, [a, b] = r.children as unknown as HTMLElement[], wide = b ? b.offsetLeft - a!.offsetLeft : r.clientWidth; r.scrollBy({ left: way * wide * Math.max(1, Math.floor(r.clientWidth / wide) - 1) }) }
  const arrow = (way: number, name: string) => <button type="button" class="g-round g-arrow" data-way={way} aria-label={name} onClick={() => go(way)}><svg viewBox="0 0 40 40" aria-hidden="true"><path d={way < 0 ? 'M25 8 13 20l12 12' : 'M15 8l12 12-12 12'} fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
  return (
    <div class="g-row">
      <div class="g-all" ref={row} role="group" aria-label={w.what} onScroll={look}>{there.map(g => <button type="button" key={g} style={{ '--of': colourOf(g) }} aria-description={leftAt(g) ? w.goesOn : undefined} onClick={() => { latest = g; onPick(g) }}><Badge of={g} />{leftAt(g) && <i class="g-left-here" aria-hidden="true"><Pic name="play" size={20} /></i>}<span>{w.names[g]}</span></button>)}</div>
      {!ends[0] && arrow(-1, w.earlier)}{!ends[1] && arrow(1, w.later)}
    </div>
  )
}

export function Games({ onBack }: { onBack: () => void }) {
  const who = me.value!, [to, setAt] = useState<'' | 'room' | 'sheet' | 'free' | GameId>(''), at = to === 'room' || to === 'free' || ready.value ? to : '', w = wordsOf(), there = GAMES.filter(openOf), seconds = left(), plays = at === 'sheet' ? 'drawing' : at === 'free' ? 'building' : at === 'room' ? '' : at, home = () => setAt('')
  useEffect(() => { for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, true); return () => { for (const e of ['pointerup', 'keydown']) removeEventListener(e, wake, true) } }, [])
  useHands()
  // What was left on another device goes on here; a tap waits for it, but never long.
  useEffect(() => { void load(who.id) }, [who.id])
  useEffect(() => { const gone = () => { if (document.hidden) flush() }; document.addEventListener('visibilitychange', gone); addEventListener('pagehide', flush); return () => { document.removeEventListener('visibilitychange', gone); removeEventListener('pagehide', flush) } }, [])
  useEffect(() => plays ? clock(plays) : undefined, [plays])
  // Nothing to play any more: a grown-up switched them off, or the time is up.
  useEffect(() => { if (!there.length || (!plays && seconds === 0)) onBack() }, [there.length, plays, seconds === 0])
  if (at === 'room') return <Room who={who.id} w={w} onBack={home} onSheet={() => setAt('sheet')} />
  if (at === 'sheet') return <Sheet who={who} w={w} over={seconds === 0} onHome={home} onRoom={() => setAt('room')} />
  if (at === 'free') return <Free who={who} w={w} over={seconds === 0} onHome={home} />
  if (at && there.includes(at)) return <Level key={at} game={ALL[at]} who={who} onHome={home} onSheet={at === 'drawing' ? () => setAt('sheet') : at === 'building' ? () => setAt('free') : undefined} />
  return (
    <Playground who={who} page="games" kind="g-hub">
      <header class="g-bar">
        <button type="button" class="g-round" aria-label={w.home} onClick={onBack}><Pic name="home" size={36} /></button>
        <h1>{w.what}</h1>
        {there.includes('drawing') ? <button type="button" class="g-round" aria-label={w.room} onClick={() => setAt('room')}><svg viewBox="0 0 40 40" width="40" aria-hidden="true"><path d="M9 14 20 5l11 9" fill="none" stroke="#0e2350" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /><rect x="5" y="14" width="30" height="22" rx="3" fill="#ffcb2e" /><path d="M9 18h22v14H9z" fill="#fff" /><path d="M9 32l7-8 5 5 4-4 6 7z" fill="#33bd74" /></svg></button> : <span class="g-round none" />}
      </header>
      {seconds !== null && <p class="g-left" role="status"><i aria-hidden="true" />{words.value.left(Math.max(1, Math.ceil(seconds / 60)))}</p>}
      <Row there={there} w={w} onPick={setAt} />
    </Playground>
  )
}
