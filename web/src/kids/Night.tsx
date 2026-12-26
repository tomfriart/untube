import { useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { Figure } from './Figure'
import { ofChild } from './looks'
import { Maker } from './Maker'
import { Gift } from './Parcel'
import { Pic } from './Pic'
import { Land } from './Sky'
import { family, hill, mayPlay, wish, words } from './state'

const STARS = [[12, 14, 20], [85, 11, 24], [21, 28, 15], [77, 27, 13], [4, 33, 11], [96, 36, 13], [60, 7, 11], [36, 5, 13]] as const

/** No more videos for now: everybody sleeps, and it says when the sun is back. */
export function Night({ who, onLeave, onGames }: { who: Me; onLeave: () => void; onGames: () => void }) {
  const { time, channels, asks, stays, present } = hill.value!, guardians = family.value, w = words.value, early = time.why === 'early' && time.back, [how, setHow] = useState<'' | 'busy' | 'failed'>('')
  const plays = mayPlay(hill.value!.games), ask = () => { setHow('busy'); wish({ time: true }).then(() => setHow(''), () => setHow('failed')) }
  return (
    <>
      <Land>{STARS.map(([x, y, s]) => <i key={x} class="star" style={{ left: `${x}%`, top: `${y}%`, width: `${s}px` }} />)}</Land>
      <div class={`night ${asks.time && 'may'}`}>
        <svg class="moon" viewBox="0 0 164 164" aria-hidden="true"><circle cx="82" cy="82" r="82" fill="#ffe9a8" /><g fill="#f3d488"><circle cx="37" cy="40" r="11" /><circle cx="113" cy="26" r="7" /><circle cx="130" cy="118" r="14" /></g><path d="M38 80q15 11 30 0M96 80q15 11 30 0M67 108q15 12 30 0" fill="none" stroke="#6a4b00" stroke-width="6.5" stroke-linecap="round" /></svg>
        <h1>{early ? w.soon(early.at) : w.done}</h1>
        <p>{early ? w.early(early.at) : w.back(time.back)}</p>
        {stays && <p class="stays">{w.stays(stays.title)}</p>}
        {present && <p class="stays">{w.presentWaits}</p>}
        {(asks.time === 'may' || plays) && <div class="wakes">
          {asks.time === 'may' && <button type="button" class="big more" disabled={how === 'busy'} onClick={ask}><Pic name="hand" size={30} />{w.more}</button>}
          {plays && <button type="button" class="big more plays" aria-label={w.still} onClick={onGames}><Pic name="puzzle" size={30} />{w.games}</button>}
        </div>}
        {how === 'failed' ? <p class="so" role="alert">{w.wrong('')}</p> : (asks.time === 'asked' || asks.time === 'no') && <p class="so" role="status">{asks.time === 'no' ? w.notMore : stays ? w.askedEnd(guardians) : w.asked(guardians)}</p>}
        <div class="sleepers">
          {channels[0] && <Maker of={channels[0]} mood="asleep" />}
          <span class="zz"><Figure look={ofChild(who)} mood="asleep" /></span>
          {present ? <span class="fig zz"><Gift asleep /></span> : channels[1] && <Maker of={channels[1]} mood="asleep" />}
        </div>
        <button type="button" class="quietly" onClick={onLeave}><Pic name="lock" size={20} />{w.grownUps}</button>
      </div>
    </>
  )
}
