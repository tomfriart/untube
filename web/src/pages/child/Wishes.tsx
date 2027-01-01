/** A question of a child, or a new video of it, with its answers. The first answer counts. */
import { useState } from 'preact/hooks'
import { refreshNow } from '../../data/sync'
import { thing, type New, type Thing, type Time, type Wish } from '../../data/wishes'
import { Portrait } from '../../kids/Portrait'
import { Drawing, lookOf } from '../../kids/subjects'
import { api } from '../../lib/api'
import { count, duration, since } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { LookFirst } from './LookFirst'
import { Still } from './Still'
import '../questions.css'
import { msg } from '../../lib/words'

const LATE = msg`Not needed any more: it was answered already, or the day is over`, FIRST = msg`Somebody answered this already`

const CHOICES = [15, 30, 60], FOR_GAMES = 15

interface Props<T> { w: T; after: () => unknown; /** Puts it off, where it lies over another page. */ later?: () => void; /** Says for whom it is: where those of all children stand. */ named?: boolean }
export const OneWish = ({ w, ...rest }: Props<Wish>) => w.kind === 'new' ? <NewVideo w={w} {...rest} /> : <Asked w={w} {...rest} />

function Asked({ w, after, later }: Props<Thing | Time>) {
  const { act, busy } = useAct(after), { name, id } = w.who, title = w.kind === 'time' ? w.film ? msg`${name} is in the middle of a film` : msg`${name} asks for more time` : msg`${name} would like: ${thing(w)}`
  const waits = ['no', 'end', 'games', ...CHOICES.map(String)].some(busy)
  const say = (answer: 'more' | 'games' | 'end' | 'no', done: string, minutes?: number) => { void act(answer === 'more' ? String(minutes) : answer, msg`Not answered`, async () => { const got = await api<{ done: boolean }>(`/api/children/wishes/${w.id}`, { method: 'POST', json: { answer, ...(minutes && { minutes }) } }); refreshNow(); return got }, got => got.done ? done : LATE) }
  return (
    <section class="ask" aria-label={title}>
      <div class="with">
        {w.kind === 'subject' ? <span class="wished" style={{ '--c': lookOf(w.subject).colour, '--ink': lookOf(w.subject).ink }}><Drawing of={w.subject} /></span> : <Portrait who={w.who} size={56} />}
        <div><strong>{title}</strong>{w.kind === 'time' && w.film && <span>{msg`${w.film}, ${count(w.left ?? 1, msg`minute`, msg`minutes`)} to go`}</span>}<span class="mut">{since(w.made)}</span>{w.kind === 'time' && <span class="mut">{Math.floor(w.watched / 60)}{' '}{msg`of ${Math.round(w.most / 60)} minutes watched.`}{w.closes && msg` Bedtime is at ${w.closes}.`}</span>}</div>
        {later && <IconButton icon="close" label={msg`Later`} onClick={later} />}
      </div>
      <div class="acts-row">
        {w.kind === 'time' ? <><Button busy={busy('no')} disabled={waits} onClick={() => say('no', msg`You said no`)}>{msg`No`}</Button>{(w.film ? [15] : CHOICES).map(n => <Button key={n} {...(!w.film && n === 15 && { kind: 'fill' })} aria-label={msg`${n} minutes`} busy={busy(String(n))} disabled={waits} onClick={() => say('more', msg`${name} has ${n} minutes more`, n)}>{msg`${n} min`}</Button>)}
            {w.film && <Button kind="fill" busy={busy('end')} disabled={waits} onClick={() => say('end', msg`${name} may see the end`)}>{msg`To the end`}</Button>}
            {w.games && <Button aria-label={msg`${FOR_GAMES} minutes, only for games`} busy={busy('games')} disabled={waits} onClick={() => say('games', msg`${name} may play games for ${FOR_GAMES} minutes more`, FOR_GAMES)}>{msg`${FOR_GAMES} min of games`}</Button>}</>
          : <><Button busy={busy('no')} onClick={() => say('no', msg`You said not now`)}>{msg`Not now`}</Button><Button kind="fill" href={href({ page: 'child', id: String(id), videos: true, wish: w.id })}>{msg`Find something`}</Button></>}
      </div>
    </section>
  )
}

/** Nobody but who looks after the child sees it until then. */
function NewVideo({ w, after, named }: Props<New>) {
  const { act, busy } = useAct(after), { name, id } = w.who, [looking, setLooking] = useState(false), at = `/api/children/${id}/videos/${encodeURIComponent(w.id)}`
  const say = (answer: 'show' | 'skip') => act(answer, msg`Not answered`, async () => { const got = await api<{ done: boolean }>(at, { method: 'POST', json: { answer } }); setLooking(false); refreshNow(); return got }, got => !got.done ? FIRST : answer === 'show' ? msg`${name} has it now` : msg`${name} does not get it`)
  const skip = <Button busy={busy('skip')} disabled={busy('show')} onClick={() => { void say('skip') }}>{msg`Skip`}</Button>, show = <Button kind="fill" busy={busy('show')} disabled={busy('skip')} onClick={() => { void say('show') }}>{msg`Show it`}</Button>
  return (
    <section class="ask" aria-label={msg`New for ${name}: ${w.title}`}>
      <div class="with"><Still src={`${at}/thumb`} /><div><strong class="t2">{w.title}</strong>{named && <span class="mut">{msg`For ${name}`}</span>}<span class="mut">{[w.channel ? msg`New in ${w.channel}` : msg`New in its videos`, w.duration > 0 && duration(w.duration)].filter(Boolean).join(', ')}</span>{w.adult && <span class="bad">{msg`18 and over`}</span>}</div></div>
      <div class="acts-row">{skip}<Button onClick={() => setLooking(true)}>{msg`Look first`}</Button>{show}</div>
      {looking && <LookFirst v={{ title: w.title, file: w.file, picture: `${at}/thumb` }} close={msg`Not yet`} onClose={() => setLooking(false)}>{skip}{show}</LookFirst>}
    </section>
  )
}
