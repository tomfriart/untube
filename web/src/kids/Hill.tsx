import type { Me } from '../data/me'
import { Cards } from './Cards'
import { Figure } from './Figure'
import { ofChild } from './looks'
import { Maker } from './Maker'
import { OnItsWay } from './Parcel'
import { Pic } from './Pic'
import { Land, Sun } from './Sky'
import { choose, hill, only, STARS, words } from './state'
import { hush } from './voice'

/** Choosing: the cards in the air, and on the hill who made them. */
export function Hill({ who, onMe, onAsk }: { who: Me; onMe: () => void; onAsk: () => void }) {
  const { channels, time } = hill.value!, tired = time.part === 'evening', w = words.value, pick = (what: string) => { hush(); void choose(what) }
  return (
    <>
      <Land />
      <h1 class="sr">{w.home}</h1>
      <Sun />
      <button type="button" class="myself" aria-label={who.name} onClick={onMe}><Figure look={ofChild(who)} glad={!tired} /></button>
      <div class="signs">
        <button type="button" class="round fond" aria-label={w.stars} aria-pressed={only.value === STARS} onClick={() => pick(STARS)}><Pic name="star" size={48} /></button>
        <button type="button" class="round hand" aria-label={w.askFor} onClick={onAsk}><Pic name="hand" size={48} /></button>
      </div>
      <Cards />
      <div class="makers">
        <OnItsWay />
        {channels.map(c => { const on = only.value === c.id; return (
          <button type="button" key={c.id} aria-pressed={on} onClick={() => pick(c.id)}><Maker of={c} mood={tired && !on ? 'sleepy' : 'awake'} /><span>{c.name}</span></button>
        ) })}
      </div>
    </>
  )
}
