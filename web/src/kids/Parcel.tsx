/** What somebody sent, or what the child asked for: a parcel that fills up while it is downloaded, and then a present that waits until the child opens it. What is in it shows only then. */
import { useState } from 'preact/hooks'
import './present.css'
import { calls, hill, opening, openPresent, words } from './state'
import { say } from './voice'

/** How far it is open: closed, without its bow, the lid up, the lid off. */
export type Step = 0 | 1 | 2 | 3
const BOW = 'M60 36C44 8 20 14 27 27c4 8 20 10 33 9 13 1 29-1 33-9C100 14 76 8 60 36z'
/** The present in its parts, so that the bow, the lid and the box can each go their way. */
export const Gift = ({ step = 0, asleep = false }: { step?: Step; asleep?: boolean }) => (
  <svg class="present" data-step={step} viewBox="0 0 120 132" aria-hidden="true">
    {step > 1 && <defs><linearGradient id="p-glow" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6c2" /><stop offset=".35" stop-color="#ffe98a" stop-opacity=".7" /><stop offset="1" stop-color="#ffe98a" stop-opacity="0" /></linearGradient></defs>}
    <g class="p-light"><path d="M24 60-22-70H142L96 60z" fill="url(#p-glow)" /><ellipse cx="60" cy="57" rx="40" ry="7" fill="#fffbe0" /></g>
    <g class="p-box"><rect x="19" y="54" width="82" height="70" rx="13" fill="#ff8a6b" /><path class="p-band" d="M52 54h16v70H52z" fill="#ffcb2e" />
      {asleep && <path d="M31 84q6 5 12 0M77 84q6 5 12 0" fill="none" stroke="#5a1f0c" stroke-width="4" stroke-linecap="round" />}</g>
    <g class="p-lid"><rect x="11" y="35" width="98" height="27" rx="11" fill="#f0714f" /><path class="p-band" d="M52 35h16v27H52z" fill="#ffcb2e" /></g>
    <path class="p-bow" d={BOW} fill="none" stroke="#ffcb2e" stroke-width="9" stroke-linejoin="round" />
  </svg>
)
const Empty = () => (
  <svg viewBox="0 0 120 132" aria-hidden="true">
    <path d={BOW} fill="none" stroke="#a9d8f2" stroke-width="9" stroke-linejoin="round" />
    <rect x="19" y="54" width="82" height="70" rx="13" fill="#d9f3ff" /><rect x="11" y="35" width="98" height="27" rx="11" fill="#fff" /><path d="M52 35h16v89H52z" fill="#a9d8f2" />
  </svg>
)
/** `progress` of a hundred. */
export const Parcel = ({ progress }: { progress: number }) => (
  <span class="fig parcel" style={{ '--full': Math.min(100, Math.max(0, progress)) / 100 }}><Empty /><span class="full"><Gift /></span></span>
)
const STARS = [[-14, 4, 30, 0], [96, -8, 38, .5], [104, 62, 24, 1.1], [-18, 66, 22, 1.6], [42, -26, 24, .9]] as const
/** Each star comes and goes in its own time. */
export const Sparkles = () => <>{STARS.map(([x, y, s, t]) => <svg key={x} class="spark" viewBox="0 0 40 40" style={{ left: `${x}%`, top: `${y}%`, width: `${s}%`, animationDelay: `${t}s` }} aria-hidden="true"><path d="M20 0q3 17 20 20-17 3-20 20-3-17-20-20Q17 17 20 0z" fill="#fff" /></svg>)}</>
const Ready = () => <span class="fig hops"><Gift /><Sparkles /></span>

const text = () => { const c = hill.value!.coming!; return words.value.coming(c.videos, c.from.map(calls)) }
const open = (e: { currentTarget: Element }) => { void openPresent((e.currentTarget.closest('.for-you, .o-open') ?? e.currentTarget).querySelector('.present')!.getBoundingClientRect()) }

/** On the hill, in front of the channels. */
export function OnItsWay() {
  const [taps, setTaps] = useState(0), { coming, present } = hill.value!, w = words.value, shake = () => setTaps(taps + 1), shaken = taps ? 'shaken' : ''
  // It is in the middle of the screen now. Its place on the hill stays, so that nothing moves.
  if (opening.value) return <button type="button" class="gone" tabIndex={-1} aria-hidden="true"><span><span class="fig" /></span><span>{w.forYou}</span></button>
  if (present?.videos) return <button type="button" class="for-you" aria-label={w.present(present.videos)} onClick={open}><span><Ready />{present.videos > 1 && <b class="so-many">{present.videos}</b>}</span><span>{w.forYou}</span></button>
  if (coming) return <button type="button" aria-label={text()} onClick={() => { say(text()); shake() }}><span key={taps} class={shaken}><Parcel progress={coming.progress} />{coming.videos > 1 && <b class="so-many">{coming.videos}</b>}</span><span>{w.onItsWay}</span></button>
  return present ? <button type="button" aria-label={w.presentWaits} onClick={shake}><span key={taps} class={shaken}><span class="fig"><Gift asleep /></span></span><span>{w.tomorrow}</span></button> : null
}
/** In the older look: a line. */
export function Line() {
  const { coming, present } = hill.value!, w = words.value
  if (opening.value) return null
  if (present?.videos) return <div class="o-coming o-open"><Ready /><div><p>{w.ready(present.videos, present.from.map(calls))}</p></div><button type="button" class="big" onClick={open}>{w.open}</button></div>
  if (coming) return <div class="o-coming"><Parcel progress={coming.progress} /><div><p>{text()}</p><span class="o-bit" role="progressbar" aria-label={w.onItsWay} aria-valuemin={0} aria-valuemax={100} aria-valuenow={coming.progress}><i style={{ '--at': coming.progress / 100 }} /></span></div></div>
  return present ? <div class="o-coming"><span class="fig"><Gift asleep /></span><div><p>{w.presentWaits}</p></div></div> : null
}
