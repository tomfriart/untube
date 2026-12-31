/** The films and series that a child may see. Nothing shows by itself: who looks after it picks them, one by one. */
import { useMemo, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { bare, byName, inShort, small, sortName, type Title } from '../../films/list'
import { api } from '../../lib/api'
import { num } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { Search } from '../../ui/Search'
import { Switch } from '../../ui/Switch'
import { Row, Section } from '../settings/Row'
import type { Child } from './Child'
import { useKept } from './kept'
import { msg } from '../../lib/words'

export interface FilmsOf { /** How many it was given; null where there is no Cinema for who asks. */ films: { given: number } | null; /** What happens when the day ends in the middle of a film. */ films_over: 'tomorrow' | 'finish' | 'ask' }
type Item = Pick<Title, 'id' | 'kind' | 'title' | 'also' | 'year' | 'age' | 'minutes' | 'videos' | 'seasons' | 'poster'> & { on: boolean }

const OVER = [['tomorrow', msg`Tomorrow`], ['finish', msg`May finish`], ['ask', msg`Ask me`]] as const
const WHAT = [['', msg`All`], ['film', msg`Films`], ['series', msg`Series`], ['on', msg`Chosen`]] as const, AGES = [['6', msg`Up to ${6}`], ['9', msg`Up to ${9}`], ['', msg`Every age`]] as const
const PART = 60
const about = (t: Item) => [t.age === 0 ? msg`all ages` : t.age && msg`${t.age} and up`, inShort(t, true)].filter(Boolean).join(', ')

/** How many, for the row that leads here. */
export const howMany = (n: number) => n ? msg`${num(n)} chosen` : msg`Nothing chosen yet`

export function ChildFilms({ child: got, reload }: { child: Child; reload: () => Promise<unknown> }) {
  const { at, child, save } = useKept(got, reload), { name, films_over: over } = child, list = useGet<{ /** Whether who asks picks them; that is for an admin. */ may: boolean; titles: Item[] }>(`${at}/films`)
  return (
    <div class="about-child">
      <Section title={msg`When the time is over`}>
        <Row wide title={msg`In the middle of a film`} text={{
          tomorrow: <>{msg`Tomorrow it goes on where it stopped.`}{child.finish && ` ${msg`With less than half an hour to go it finishes.`}`}</>, finish: msg`${name} sees it to its end, however long that takes.`,
          ask: msg`You get the question, with how long it still takes. Until you answer, the film waits.`,
        }[over]}><ButtonGroup label={msg`In the middle of a film`} value={over} options={OVER} onChange={films_over => { void save({ films_over }) }} /></Row>
      </Section>
      <Loaded got={list} what={msg`The list`}>{({ may, titles }) => <Picks may={may} titles={titles} child={child} at={`${at}/films`} reload={reload} />}</Loaded>
    </div>
  )
}

function Picks({ may, titles, child: { name, look }, at, reload }: { may: boolean; titles: Item[]; child: Child; at: string; reload: () => Promise<unknown> }) {
  const { act, busy } = useAct(), [put, setPut] = useState<Record<number, boolean>>({}), [q, setQ] = useState(''), [what, setWhat] = useState<string>(''), [age, setAge] = useState<string>(look === 'older' ? '9' : '6'), [parts, setParts] = useState(1)
  const is = (t: Item) => put[t.id] ?? t.on, given = titles.filter(is).length, first = <T,>(set: (v: T) => void) => (v: T) => { set(v); setParts(1) }
  // What was on when the list was made stays in it, so nothing moves away under a finger.
  const [chosen, setChosen] = useState<Set<number>>(() => new Set()), words = bare(q.trim()), whole = !!words || what === 'on' || !age
  const all = useMemo(() => [...titles].sort((a, b) => byName.compare(sortName(a), sortName(b))), [titles])
  const some = all.filter(t => (!what || (what === 'on' ? chosen.has(t.id) : t.kind === what)) && (!words || [t.title, ...t.also].some(n => bare(n).includes(words))))
  const fit = whole ? some : some.filter(t => t.age !== null && t.age <= Number(age)), unknown = whole ? [] : some.filter(t => t.age === null), so = parts * PART
  const change = (t: Item, on: boolean) => {
    setPut(p => ({ ...p, [t.id]: on }))
    void act(`${t.id}`, msg`Not saved`, async () => {
      try { await api(`${at}/${t.id}`, { method: 'PUT', json: { on } }) } catch (e) { setPut(p => ({ ...p, [t.id]: !on })); throw e }
      void reload()
    })
  }
  const line = (t: Item) => <Row key={t.id} lead={<span class="of-film">{t.poster && <img loading="lazy" src={small(t.poster)} alt="" decoding="async" onError={e => { e.currentTarget.hidden = true }} />}</span>} title={t.title} text={about(t)}>{!may ? <span class={`has-it ${is(t) ? '' : 'mut'}`}>{is(t) && <Icon name="check" size={20} />}{is(t) ? msg`Chosen` : msg`Not chosen`}</span> : <Switch label={t.title} checked={is(t)} disabled={busy(`${t.id}`)} onChange={on => change(t, on)} />}</Row>
  return (
    <Section title={msg`What ${name} may see`} note={msg`${num(given)} of ${num(titles.length)}`} bare>
      <p class="mut">{may ? msg`Only what you switch on. New ones stay hidden until you switch them on.` : msg`An admin who looks after ${name} chooses these.`}</p>
      <div class="finder may-find">
        <Search label={msg`Find a film or series`} value={q} onChange={first(setQ)} wait={120} />
        <ButtonGroup label={msg`What`} value={what} options={WHAT} onChange={first((v: string) => { if (v === 'on') setChosen(new Set(titles.filter(is).map(t => t.id))); setWhat(v) })} />
        {!words && what !== 'on' && <ButtonGroup label={msg`Age`} value={age} options={AGES} onChange={first(setAge)} />}
      </div>
      <div class="may-see">
        {fit.length > 0 && <div class="opts">{fit.slice(0, so).map(line)}</div>}
        {fit.length <= so && unknown.length > 0 && <div role="group" aria-label={msg`Age not known`}><h3>{msg`Age not known`}</h3><div class="opts">{unknown.slice(0, so - fit.length || PART).map(line)}</div></div>}
        {!fit.length && !unknown.length && <p class="mut" role="status">{what === 'on' && !words ? msg`Nothing chosen yet` : titles.length ? msg`Nothing fits.` : msg`Nothing here yet.`}</p>}
        {fit.length + unknown.length > so && <Button onClick={() => setParts(n => n + 1)}>{msg`Show more`}</Button>}
      </div>
    </Section>
  )
}
