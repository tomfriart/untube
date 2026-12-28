/** How the games go: how long each one was played, and which letters and numbers go well or are hard. */
import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { Badge, GAMES, type GameId } from '../../games/list'
import { WORDS } from '../../games/words'
import { count, onDay, watchTime } from '../../lib/format'
import { language, msg } from '../../lib/words'
import { Icon } from '../../ui/Icon'
import { Loaded, Some } from '../../ui/Loaded'
import { Row, Section } from '../settings/Row'
import { stateOf, type State } from './how'

interface Sign { sign: string; skill: 'know' | 'write'; recent: string; times: number; at: string }
export interface How { days: number; games: Partial<Record<GameId, { seconds: number; levels: number; last: string }>>; signs: Sign[] }
const STATES: [State, string][] = [['well', msg`Goes well`], ['some', msg`Practising`], ['hard', msg`Still hard`]]
const called = (s: Sign) => s.skill === 'write' ? msg`Writing ${s.sign}` : s.sign
/** Letters first, and numbers in their order. */
const inOrder = (a: Sign, b: Sign) => +/\d/.test(a.sign) - +/\d/.test(b.sign) || a.sign.localeCompare(b.sign, 'en', { numeric: true }) || a.skill.localeCompare(b.skill)

export function HowItGoes({ name, at }: { name: string; at: string }) {
  const got = useGet<How>(`${at}/games/how`), [open, setOpen] = useState('')
  return (
    <Section title={msg`How it goes`}><Loaded got={got} what={msg`How it goes`}>{({ games, signs }) => {
      const played = GAMES.filter(g => games[g]?.seconds).map(g => ({ id: g, ...games[g]! })).sort((a, b) => b.seconds - a.seconds), most = played[0]?.seconds ?? 1, all = [...signs].sort(inOrder), one = all.find(s => called(s) === open)
      if (!played.length && !signs.length) return <Row title={msg`Nothing yet`} text={msg`Here you see which games ${name} plays, and which letters and numbers go well.`} />
      return <>
        {played.length > 0 && <div class="opt full"><div class="opt-text"><strong>{msg`Most played`}</strong><p class="mut">{msg`In the last four weeks.`}</p></div><ul class="how-long"><Some all={played} first={5}>{g => (
          <li key={g.id}><span class="one-game"><Badge of={g.id} /></span><strong>{WORDS[language].names[g.id]}</strong><i class="so-long" aria-hidden="true"><b style={{ width: `${Math.max(1.5, g.seconds / most * 100)}%` }} /></i><span>{g.seconds < 60 ? msg`less than a minute` : watchTime(g.seconds)}</span>{g.levels > 0 && <span class="mut">{count(g.levels, msg`level`, msg`levels`)}</span>}</li>
        )}</Some></ul></div>}
        {all.length > 0 && <div class="opt full"><div class="opt-text"><strong>{msg`Letters and numbers`}</strong><p class="mut">{msg`What was right at once, from the games with letters and numbers. A pencil is for writing them without help. Tap one for more.`}</p></div>
          {STATES.map(([state, title]) => { const some = all.filter(s => stateOf(s.recent) === state); return some.length > 0 && <div key={state} class="how-signs" role="group" aria-label={title} data-state={state}><span class="how-signs-name">{title}</span><div class="chips">{some.map(s => { const is = called(s); return <button type="button" key={is} class="chip" aria-label={is} aria-pressed={open === is} onClick={() => setOpen(open === is ? '' : is)}>{s.sign}{s.skill === 'write' && <Icon name="edit" size={16} />}</button> })}</div></div> })}
          <p class="mut how-signs-more" role="status">{one && more(one)}</p>
        </div>}
      </>
    }}</Loaded></Section>
  )
}
/** "Writing b: 2 of the last 4 times right at once, 9 times in all. Last yesterday." */
function more(s: Sign) {
  const good = [...s.recent].filter(c => c === '1').length, n = s.recent.length, what = s.skill === 'write' ? msg`Writing ${s.sign}` : msg`Recognising ${s.sign}`, when = onDay(`${s.at}T12:00:00`)
  const times = n === 1 ? (good ? msg`right at once the only time` : msg`not right at once the only time`) : msg`${good} of the last ${n} times right at once`
  return s.times > n ? msg`${what}: ${times}, ${s.times} times in all. Last ${when}.` : msg`${what}: ${times}. Last ${when}.`
}
