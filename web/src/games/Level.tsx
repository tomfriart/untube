/** What all games share: the way back, what to do, the level, and what is shown when it is done. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { Figure } from '../kids/Figure'
import { nth, ofChild } from '../kids/looks'
import { Pic } from '../kids/Pic'
import { hears, hush, loud, say, soundsOn, speak, voiceOn } from '../kids/sound'
import { hill } from '../kids/state'
import { Roof } from '../shell/Roof'
import { chance, LEVELS } from './chance'
import { useChatter } from './chatter'
import type { About, Game } from './game'
import { lately, saw } from './lately'
import { Grown } from './list'
import { useBox, useLater } from './parts'
import { finished, left, noted, openOf } from './play'
import { loadSounds, party, silence, sound } from './sounds'
import { Steps } from './Steps'
import { roundOf } from './turns'
import { WORDS, type Words } from './words'

/** So long without anything that went well, and so often wrong: then the hand comes. */
const SLOW = 25_000, WRONG = 3
/** So long nothing happened: then the hand shows what one can do. */
const IDLE = 6000
/** So long a level may be finished once the time is up, and so long one looks at what was made before the end is said. */
const FINISH = 10 * 60_000, LOOK = 800
export const wordsOf = () => WORDS[hill.value?.language ?? 'en']

export const Bar = ({ w, onHome, children, end }: { w: Words; onHome: () => void; children?: preact.ComponentChildren; end?: preact.ComponentChildren }) => (
  <header class="g-bar"><button type="button" class="g-round" aria-label={w.games} onClick={onHome}><Pic name="home" size={36} /></button>{children}{end ?? <span class="g-round none" />}</header>
)

/** What to do. Where the voice names a letter or number a tap says it again, and the loudspeaker turns everything there is to hear off and on. */
function Task({ text, lines, w, names, sounds }: { text: string; lines: string[]; w: Words; /** The voice says something later on. */ names: boolean; /** There is something to hear besides the voice. */ sounds: boolean }) {
  const named = lines.length > 0 && voiceOn.value; if (!named && !(names && voiceOn.value) && !(sounds && soundsOn.value)) return <h1 class="g-task">{text}</h1>
  const on = loud.value, again = () => say(...lines)
  return (
    <div class="g-task heard">
      <button type="button" class="g-loud" aria-label={w.voice} aria-pressed={on} onClick={() => { speak(!on); if (!on) { if (named) again(); else sound('plop') } }}><Pic name={on ? 'loud' : 'quiet'} size={26} /></button>
      <h1>{on && named ? <button type="button" aria-label={`${text}${/[.?!]$/.test(text) ? '' : '.'} ${w.repeat}`} onClick={again}>{text}</button> : text}</h1>
    </div>
  )
}

export function Level<R>({ game, who, onHome, onSheet }: { game: Game<R>; who: Me; onHome: () => void; /** The same without a task: an empty sheet, or building whatever one likes. */ onSheet?: (() => void) | undefined }) {
  const games = hill.value?.games, far = openOf(game.id), open = Math.min(LEVELS, Math.max(1, far)), w = wordsOf(), later = useLater(), [ref, box] = useBox()
  const [level, setLevel] = useState(open), [turn, setTurn] = useState(() => Math.floor(Math.random() * 1e6)), [won, setWon] = useState(false), [but, setBut] = useState(''), [picking, setPicking] = useState(false), [good, setGood] = useState(0), [wrong, setWrong] = useState(0), [slow, setSlow] = useState(false), [asked, setAsked] = useState(0), [text, setText] = useState(''), [paint, setPaint] = useState(''), [idle, setIdle] = useState(false), won_ = useRef(false), earned = useRef(false), field = useRef<HTMLElement>(null)
  const about = useMemo<About>(() => ({ name: who.name, language: hill.peek()?.language ?? 'en', pictures: (hill.peek()?.videos ?? []).map(f => f.picture), chosen: hill.peek()?.games?.puzzle ?? [] }), [])
  const round = useMemo(() => game.make(roundOf(game.id, level), chance(level * 7919 + turn), { ...about, at: level, lately: lately(who.id, game.id) }), [level, turn]), out = left() === 0, over = out && !games?.finish
  useEffect(() => { setSlow(false); if (won) return undefined; const t = setTimeout(() => setSlow(true), SLOW); return () => clearTimeout(t) }, [good, level, turn, won])
  useEffect(() => { setIdle(false); if (won) return undefined; const t = setTimeout(() => setIdle(true), IDLE); return () => clearTimeout(t) }, [good, level, turn, won, text])
  useEffect(() => { if (over) { onHome(); return undefined } if (!out || won) return undefined; const t = setTimeout(onHome, FINISH); return () => clearTimeout(t) }, [out, over, won])

  const go = (to: number) => { later.stop(); won_.current = earned.current = false; setText(''); setPaint(''); setWon(false); setPicking(false); setGood(0); setWrong(0); setAsked(0); setLevel(to); setTurn(turn + 1) }
  const earn = () => { if (earned.current) return; earned.current = true; finished(game.id, level) }
  const done = (but = '') => { if (won_.current) return; won_.current = true; setBut(but); earn(); later.after(LOOK, () => { setWon(true); party() }) }
  const next = level < LEVELS && level < far, lines = [...new Set(game.says?.(round, asked, w) ?? [])], back = paint || game.back[0]
  useEffect(() => { if (lines.length) say(...lines); return hush }, [level, turn, asked])
  useEffect(() => { if (picking) { hush(); silence() } }, [picking])
  useEffect(() => { saw(who.id, game.id, game.shows?.(round) ?? []) }, [round])
  // There before it is needed, and gone with the game.
  useEffect(() => { if (hears.peek()) loadSounds().catch(() => { /* asked for again */ }); return silence }, [])
  useChatter(field, !won && !picking)
  if (picking) return <Steps id={game.id} open={Math.max(1, far)} who={who} w={w} at={level} onPick={go} onBack={() => setPicking(false)} onSheet={onSheet} />
  return (
    <section ref={field} class="g-game" style={{ '--back': back, '--deco': paint || game.back[1] }} aria-label={w.names[game.id]} data-game={game.id} data-level={level}>
      <Roof sheet of={back} />
      <Bar w={w} onHome={onHome} end={<button type="button" class="g-round g-step" aria-label={`${w.levels}. ${w.level(level)}`} onClick={() => setPicking(true)}><Grown level={level} /><b>{level}</b></button>}><Task text={text || game.task(round, w, asked)} lines={lines} w={w} names={!!game.names} sounds={game.id !== 'music'} /></Bar>
      <div class="g-field" ref={ref}>{box.w > 0 && <game.Play key={`${level}.${turn}`} round={round} box={box} look={ofChild(who)} who={who.id} w={w} hint={!won && (slow || wrong >= WRONG || (level === 1 && !good))} idle={!won && idle} onGood={() => { setGood(good + 1); setWrong(0) }} onMiss={() => setWrong(n => n + 1)} onSign={noted} onDone={done} onTurn={setAsked} onSay={setText} onPaint={setPaint} onEarn={earn} onFree={onSheet} />}</div>
      {won && <Done back={game.id === 'building' ? undefined : back} who={who} level={level} text={level === LEVELS ? w.all : but ? w.done : game.end?.(w, round) ?? w.done} but={but} w={w} over={out} onNext={next ? () => go(level + 1) : undefined} onAgain={() => go(level)} onHome={onHome} />}
    </section>
  )
}

const PAPER = [[12, 18, 34], [88, 20, 40], [9, 84, 30], [82, 70, 24], [28, 12, 24], [73, 11, 30], [7, 48, 26], [93, 48, 26], [24, 88, 28], [70, 90, 30]] as const
/** No points, and nothing to lose. */
export function Done({ back, who, level, text, but, w, over, onNext, onAgain, onHome }: { /** The colour along the top of the page that it lies over, where it darkens that. */ back?: string | undefined; who: Me; level: number; text: string; /** What went wrong all the same. */ but?: string; w: Words; /** The time is up. */ over?: boolean; onNext?: (() => void) | undefined; onAgain: () => void; onHome: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  return (
    <div class="g-done" role="dialog" aria-label={text}>
      {back && <Roof sheet of={`color-mix(in srgb, #0e2350 50%, ${back})`} />}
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
