/** A video that somebody sent and that is still being downloaded: a parcel that fills up. What is in it shows only when it is there. */
import { useState } from 'preact/hooks'
import { calls, hill, words } from './state'
import { say } from './voice'

const Box = ({ box, lid, band }: { box: string; lid: string; band: string }) => (
  <svg viewBox="0 0 120 132" aria-hidden="true">
    <path d="M60 36C44 8 20 14 27 27c4 8 20 10 33 9 13 1 29-1 33-9C100 14 76 8 60 36z" fill="none" stroke={band} stroke-width="9" stroke-linejoin="round" />
    <rect x="19" y="54" width="82" height="70" rx="13" fill={box} /><rect x="11" y="35" width="98" height="27" rx="11" fill={lid} /><path d="M52 35h16v89H52z" fill={band} />
  </svg>
)
/** `progress` of a hundred. */
export const Parcel = ({ progress }: { progress: number }) => (
  <span class="fig parcel" style={{ '--full': Math.min(100, Math.max(0, progress)) / 100 }}><Box box="#d9f3ff" lid="#fff" band="#a9d8f2" /><span class="full"><Box box="#ff8a6b" lid="#f0714f" band="#ffcb2e" /></span></span>
)
const text = () => { const c = hill.value!.coming!; return words.value.coming(c.videos, c.from.map(calls)) }

/** On the hill, in front of the channels. */
export function OnItsWay() {
  const [taps, setTaps] = useState(0), { coming } = hill.value!
  return coming ? <button type="button" aria-label={text()} onClick={() => { say(text()); setTaps(taps + 1) }}><span key={taps} class={taps ? 'shaken' : ''}><Parcel progress={coming.progress} />{coming.videos > 1 && <b class="so-many">{coming.videos}</b>}</span><span>{words.value.onItsWay}</span></button> : null
}
/** In the older look: a line. */
export function Line() {
  const { coming } = hill.value!
  return coming ? <div class="o-coming"><Parcel progress={coming.progress} /><div><p>{text()}</p><span class="o-bit" role="progressbar" aria-label={words.value.onItsWay} aria-valuemin={0} aria-valuemax={100} aria-valuenow={coming.progress}><i style={{ '--at': coming.progress / 100 }} /></span></div></div> : null
}
