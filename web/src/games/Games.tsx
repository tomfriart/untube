/** The playground: all games there are for the child, and what it drew. */
import { useEffect, useState } from 'preact/hooks'
import { me } from '../data/me'
import { Pic } from '../kids/Pic'
import { Playground } from '../kids/Playground'
import { words } from '../kids/state'
import { LEVELS } from './chance'
import { counting } from './PlayCounting'
import { drawing, Sheet } from './PlayDrawing'
import type { Game } from './game'
import './games.css'
import { hiding } from './PlayHiding'
import { Level, wordsOf } from './Level'
import { Badge, GAMES, Grown, type GameId } from './list'
import { music, wake } from './PlayMusic'
import { next } from './PlayNext'
import { pairs } from './PlayPairs'
import { clock, left, openOf } from './play'
import { first } from './PlayFirst'
import { puzzle } from './PlayPuzzle'
import { Room } from './Room'
import { shapes } from './PlayShapes'
import { tracing } from './PlayTracing'
import { train } from './PlayTrain'
import { name, writing } from './PlayWriting'

const ALL = { puzzle, drawing, shapes, train, pairs, counting, tracing, writing, name, first, next, music, hiding } as unknown as Record<GameId, Game<unknown>>

export function Games({ onBack }: { onBack: () => void }) {
  const who = me.value!, [at, setAt] = useState<'' | 'room' | 'sheet' | GameId>(''), w = wordsOf(), there = GAMES.filter(openOf), far = (g: GameId) => Math.min(LEVELS, openOf(g)), seconds = left(), plays = at !== '' && at !== 'room', home = () => setAt('')
  useEffect(() => { for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, true); return () => { for (const e of ['pointerup', 'keydown']) removeEventListener(e, wake, true) } }, [])
  useEffect(() => plays ? clock() : undefined, [plays])
  // Nothing to play any more: a grown-up switched them off, or the time is up.
  useEffect(() => { if (!there.length || (!plays && seconds === 0)) onBack() }, [there.length, plays, seconds === 0])
  if (at === 'room') return <Room w={w} onBack={home} onSheet={() => setAt('sheet')} />
  if (at === 'sheet') return <Sheet who={who} w={w} over={seconds === 0} onHome={home} onRoom={() => setAt('room')} />
  if (at && there.includes(at)) return <Level key={at} game={ALL[at]} who={who} onHome={home} onSheet={at === 'drawing' ? () => setAt('sheet') : undefined} />
  return (
    <Playground who={who} page="games" kind="g-hub">
      <header class="g-bar">
        <button type="button" class="g-round" aria-label={w.home} onClick={onBack}><Pic name="home" size={36} /></button>
        <h1>{w.what}</h1>
        {there.includes('drawing') ? <button type="button" class="g-round" aria-label={w.room} onClick={() => setAt('room')}><svg viewBox="0 0 40 40" width="40" aria-hidden="true"><path d="M9 14 20 5l11 9" fill="none" stroke="#0e2350" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /><rect x="5" y="14" width="30" height="22" rx="3" fill="#ffcb2e" /><path d="M9 18h22v14H9z" fill="#fff" /><path d="M9 32l7-8 5 5 4-4 6 7z" fill="#33bd74" /></svg></button> : <span class="g-round none" />}
      </header>
      {seconds !== null && <p class="g-left" role="status"><i aria-hidden="true" />{words.value.left(Math.max(1, Math.ceil(seconds / 60)))}</p>}
      <div class="g-all">{there.map(g => <button type="button" key={g} onClick={() => setAt(g)} aria-label={`${w.names[g]}, ${w.level(far(g)).toLowerCase()}`}><span class="g-pic"><Badge of={g} /><span class="g-far"><Grown level={far(g)} /><b>{far(g)}</b></span></span><span>{w.names[g]}</span></button>)}</div>
    </Playground>
  )
}
