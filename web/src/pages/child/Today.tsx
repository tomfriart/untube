import { Figure } from '../../kids/Figure'
import { ofChild } from '../../kids/looks'
import { count } from '../../lib/format'
import { Button } from '../../ui/Button'
import { ICONS } from '../../ui/icons'
import { MORE } from '../../ui/more'
import type { Child } from './Child'
import { msg } from '../../lib/words'

const MOON = 'M484-120q-150 0-255-105T124-480q0-128 79-226t203-126q20-4 30 13t-1 34q-20 31-30.500 66T394-647q0 105 73.500 178.500T646-395q37 0 72-10.500t66-30.500q17-11 34-1t13 30q-28 124-126 203T484-120Z'
const OVER = { '': '', minutes: msg`No time left today`, hours: msg`The day is over`, early: msg`The day has not begun`, stopped: msg`Stopped for today` }
const MINUTES = [msg`minute`, msg`minutes`] as const, MORE_TIME = 15

/** How much time is left, and what one can do about it now. */
export function Today({ child, more, forGames, noGames, reset, stop }: { child: Child; more: (minutes: number) => void; /** Minutes that the videos do not get. */ forGames: (minutes: number) => void; /** Takes those back. */ noGames: () => void; reset: () => void; stop: () => void }) {
  const { left, most, watched, why } = child.time, played = child.games ? Math.floor(child.play.played / 60) : 0, together = child.games_time === 'together', [now, seen, all] = [Math.ceil(left / 60), Math.floor(watched / 60), Math.round(Math.max(most, watched) / 60)]
  const given = child.games ? Math.ceil((child.play.more ?? 0) / 60) : 0, plays = child.games && child.play.left !== null && Object.values(child.play.games).some(g => g.on)
  // More minutes than there are today, once somebody gave them.
  const all_ = msg`${seen} of ${Math.max(all, left > most - watched ? seen + now : 0)}`, games = played > 0 && together ? msg`, ${played} of them for games` : ''
  return (
    <section class={`today ${left ? '' : 'spent'}`} aria-label={msg`Today`}>
      <svg class="today-hill" viewBox="0 0 358 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22Q90-14 200 14T358 6V60H0Z" /></svg>
      <div class="today-text" role="status">{left ? <><strong>{count(now, ...MINUTES)}</strong><span>{games ? msg`left today, ${all_} used` : msg`left today, ${all_} watched`}{games}</span></> : <><strong>{OVER[why]}</strong><span>{games ? msg`${all_} minutes used` : msg`${all_} minutes watched`}{games}</span></>}{played > 0 && !together && <span>{msg`Games:`}{' '}{child.games_time === 'own' ? msg`${played} of ${child.games_minutes} minutes` : count(played, ...MINUTES)}</span>}{given > 0 && <span>{msg`Only for games: ${count(given, ...MINUTES)}`}</span>}</div>
      <Figure look={ofChild(child)} glad={!!left} mood={left ? 'awake' : 'asleep'} />
      <div class="today-acts">
        <Button class="on-hill" icon="add" aria-label={msg`${MORE_TIME} minutes more`} onClick={() => more(MORE_TIME)}>{msg`${MORE_TIME} minutes`}</Button>
        {plays && <Button class="on-hill light" icon={MORE.extension} aria-label={msg`${MORE_TIME} minutes more for games`} onClick={() => forGames(MORE_TIME)}>{msg`${MORE_TIME} min of games`}</Button>}
        {given > 0 && <Button class="on-hill light" icon={ICONS.undo} aria-label={msg`Take back ${count(given, ...MINUTES)} for games`} onClick={noGames}>{msg`Take back ${given} min of games`}</Button>}
        {(!!watched || !!played || why === 'stopped' || left > most) && <Button class="on-hill light" icon={MORE.restart_alt} aria-label={msg`Reset today’s time`} onClick={reset}>{msg`Reset`}</Button>}
        {!!left && <Button class="on-hill light" icon={MOON} onClick={stop}>{msg`Stop for today`}</Button>}
      </div>
    </section>
  )
}
