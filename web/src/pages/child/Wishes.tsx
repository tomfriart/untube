/** A question of a child, or a new video of it, with its answers. The first answer counts. */
import { useState } from 'preact/hooks'
import { refreshNow } from '../../data/sync'
import { thing, type New, type Thing, type Time, type Wish } from '../../data/wishes'
import { Portrait } from '../../kids/Portrait'
import { Drawing, lookOf } from '../../kids/subjects'
import { api } from '../../lib/api'
import { duration, since } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { LookFirst } from './LookFirst'
import { Still } from './Still'
import '../questions.css'

const LATE = 'Not needed any more: it was answered already, or the day is over', FIRST = 'Somebody answered this already'

interface Props<T> { w: T; after: () => unknown; /** Says for whom it is: where those of all children stand. */ named?: boolean }
export const OneWish = ({ w, ...rest }: Props<Wish>) => w.kind === 'new' ? <NewVideo w={w} {...rest} /> : <Asked w={w} {...rest} />

function Asked({ w, after }: Props<Thing | Time>) {
  const { act, busy } = useAct(after), { name, id } = w.who, title = w.kind === 'time' ? `${name} asks for more time` : `${name} would like: ${thing(w)}`
  const say = (answer: 'more' | 'no', done: string) => { void act(answer, 'Not answered', async () => { const got = await api<{ done: boolean }>(`/api/children/wishes/${w.id}`, { method: 'POST', json: { answer } }); refreshNow(); return got }, got => got.done ? done : LATE) }
  return (
    <section class="ask" aria-label={title}>
      <div class="with">
        {w.kind === 'subject' ? <span class="wished" style={{ '--c': lookOf(w.subject).colour, '--ink': lookOf(w.subject).ink }}><Drawing of={w.subject} /></span> : <Portrait who={w.who} size={56} />}
        <div><strong>{title}</strong><span class="mut">{since(w.made)}</span>{w.kind === 'time' && <span class="mut">{Math.floor(w.watched / 60)} of {Math.round(w.most / 60)} minutes watched.{w.closes && ` Bedtime is at ${w.closes}.`}</span>}</div>
      </div>
      <div class="acts-row">
        {w.kind === 'time' ? <><Button busy={busy('no')} disabled={busy('more')} onClick={() => say('no', 'You said no')}>No</Button><Button kind="fill" icon="add" busy={busy('more')} disabled={busy('no')} onClick={() => say('more', `${name} has 15 minutes more`)}>15 minutes</Button></>
          : <><Button busy={busy('no')} onClick={() => say('no', 'You said not now')}>Not now</Button><Button kind="fill" href={href({ page: 'child', id: String(id), videos: true, wish: w.id })}>Find something</Button></>}
      </div>
    </section>
  )
}

/** Nobody but who looks after the child sees it until then. */
function NewVideo({ w, after, named }: Props<New>) {
  const { act, busy } = useAct(after), { name, id } = w.who, [looking, setLooking] = useState(false), at = `/api/children/${id}/videos/${encodeURIComponent(w.id)}`
  const say = (answer: 'show' | 'skip') => act(answer, 'Not answered', async () => { const got = await api<{ done: boolean }>(at, { method: 'POST', json: { answer } }); setLooking(false); refreshNow(); return got }, got => !got.done ? FIRST : answer === 'show' ? `${name} has it now` : `${name} does not get it`)
  const skip = <Button busy={busy('skip')} disabled={busy('show')} onClick={() => { void say('skip') }}>Skip</Button>, show = <Button kind="fill" busy={busy('show')} disabled={busy('skip')} onClick={() => { void say('show') }}>Show it</Button>
  return (
    <section class="ask" aria-label={`New for ${name}: ${w.title}`}>
      <div class="with"><Still src={`${at}/thumb`} /><div><strong class="t2">{w.title}</strong>{named && <span class="mut">For {name}</span>}<span class="mut">{[`New in ${w.channel || 'its videos'}`, w.duration > 0 && duration(w.duration)].filter(Boolean).join(', ')}</span>{w.adult && <span class="bad">18 and over</span>}</div></div>
      <div class="acts-row">{skip}<Button onClick={() => setLooking(true)}>Look first</Button>{show}</div>
      {looking && <LookFirst w={w} picture={`${at}/thumb`} onClose={() => setLooking(false)}>{skip}{show}</LookFirst>}
    </section>
  )
}
