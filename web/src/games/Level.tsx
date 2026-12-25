/** What all games share: the way back, what to do, the level, and what is shown when it is done. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { Figure } from '../kids/Figure'
import { nth, ofChild } from '../kids/looks'
import { Pic } from '../kids/Pic'
import { hill } from '../kids/state'
import { chance, LEVELS } from './chance'
import type { About, Game } from './game'
import { Grown } from './list'
import { useBox, useLater } from './parts'
import { finished, left, openOf } from './play'
import { Steps } from './Steps'
import { WORDS, type Words } from './words'

/** So long without anything that went well, and so often wrong: then the hand comes. */
const SLOW = 25_000, WRONG = 3
/** So long a level may be finished once the time is up, and so long one looks at what was made before the end is said. */
const FINISH = 10 * 60_000, LOOK = 800
export const wordsOf = () => WORDS[hill.value?.language ?? 'en']

export const Bar = ({ w, onHome, children, end }: { w: Words; onHome: () => void; children?: preact.ComponentChildren; end?: preact.ComponentChildren }) => (
  <header class="g-bar"><button type="button" class="g-round" aria-label={w.games} onClick={onHome}><Pic name="home" size={36} /></button>{children}{end ?? <span class="g-round none" />}</header>
)

export function Level<R>({ game, who, onHome, onSheet }: { game: Game<R>; who: Me; onHome: () => void; /** An empty sheet, only of drawing. */ onSheet?: (() => void) | undefined }) {
  const games = hill.value?.games, far = openOf(game.id), open = Math.min(LEVELS, Math.max(1, far)), w = wordsOf(), later = useLater(), [ref, box] = useBox()
  const [level, setLevel] = useState(open), [turn, setTurn] = useState(() => Math.floor(Math.random() * 1e6)), [won, setWon] = useState(false), [but, setBut] = useState(''), [picking, setPicking] = useState(false), [good, setGood] = useState(0), [wrong, setWrong] = useState(0), [slow, setSlow] = useState(false), won_ = useRef(false)
  const about = useMemo<About>(() => ({ name: who.name, language: hill.peek()?.language ?? 'en', pictures: (hill.peek()?.videos ?? []).map(f => f.picture) }), [])
  const round = useMemo(() => game.make(level, chance(level * 7919 + turn), about), [level, turn]), out = left() === 0, over = out && !games?.finish
  useEffect(() => { setSlow(false); if (won) return undefined; const t = setTimeout(() => setSlow(true), SLOW); return () => clearTimeout(t) }, [good, level, turn, won])
  useEffect(() => { if (over) { onHome(); return undefined } if (!out || won) return undefined; const t = setTimeout(onHome, FINISH); return () => clearTimeout(t) }, [out, over, won])

  const go = (to: number) => { later.stop(); won_.current = false; setWon(false); setPicking(false); setGood(0); setWrong(0); setLevel(to); setTurn(turn + 1) }
  const done = (but = '') => { if (won_.current) return; won_.current = true; setBut(but); finished(game.id, level); later.after(LOOK, () => setWon(true)) }
  const next = level < LEVELS && level < far, task = game.task(round, w)
  if (picking) return <Steps id={game.id} open={Math.max(1, far)} who={who} w={w} at={level} onPick={go} onBack={() => setPicking(false)} onSheet={onSheet} />
  return (
    <section class="g-game" style={{ '--back': game.back[0], '--deco': game.back[1] }} aria-label={w.names[game.id]} data-game={game.id} data-level={level}>
      <Bar w={w} onHome={onHome} end={<button type="button" class="g-round g-step" aria-label={`${w.levels}. ${w.level(level)}`} onClick={() => setPicking(true)}><Grown level={level} /><b>{level}</b></button>}><h1 class="g-task">{task}</h1></Bar>
      <div class="g-field" ref={ref}>{box.w > 0 && <game.Play key={`${level}.${turn}`} round={round} box={box} look={ofChild(who)} w={w} hint={!won && (slow || wrong >= WRONG || (level === 1 && !good))} onGood={() => { setGood(good + 1); setWrong(0) }} onMiss={() => setWrong(n => n + 1)} onDone={done} />}</div>
      {won && <Done who={who} level={level} text={level === LEVELS ? w.all : but ? w.done : game.end?.(w) ?? w.done} but={but} w={w} over={out} onNext={next ? () => go(level + 1) : undefined} onAgain={() => go(level)} onHome={onHome} />}
    </section>
  )
}

const PAPER = [[12, 18, 34], [88, 20, 40], [9, 84, 30], [82, 70, 24], [28, 12, 24], [73, 11, 30], [7, 48, 26], [93, 48, 26], [24, 88, 28], [70, 90, 30]] as const
/** No points, and nothing to lose. */
export function Done({ who, level, text, but, w, over, onNext, onAgain, onHome }: { who: Me; level: number; text: string; /** What went wrong all the same. */ but?: string; w: Words; /** The time is up. */ over?: boolean; onNext?: (() => void) | undefined; onAgain: () => void; onHome: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  return (
    <div class="g-done" role="dialog" aria-label={text}>
      {PAPER.map(([x, y, r], i) => { const { shape, colour } = nth(i); return <i key={x} aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, '--r': r, background: colour, clipPath: `var(--x-${shape})`, animationDelay: `${i * 40}ms` }} /> })}
      <div class="g-won">
        <div class="g-glad"><Figure look={ofChild(who)} glad /><Grown level={Math.min(LEVELS, level + 1)} /></div>
        <strong role="status">{text}</strong>
        {but && <p>{but}</p>}
        {over ? <><p>{w.over}</p><button type="button" class="g-big" ref={first} onClick={onHome}>{w.home}</button></>
          : <div class="g-acts">{onNext && <button type="button" class="g-big" ref={first} onClick={onNext}><Pic name="play" size={26} />{w.on}</button>}<button type="button" class={onNext ? 'g-big light' : 'g-big'} ref={onNext ? undefined : first} onClick={onAgain}>{w.again}</button><button type="button" class="g-big sun-coloured" onClick={onHome}>{w.others}</button></div>}
      </div>
    </div>
  )
}
