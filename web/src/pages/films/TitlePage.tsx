/** One film, or a series with its episodes: where one goes on, and what one saw of it. */
import { useState } from 'preact/hooks'
import { addTo } from '../../data/actions'
import { useGet } from '../../data/get'
import { rights } from '../../data/me'
import { Credits } from '../../films/Credits'
import { fullName, groupsOf, inFull, keyOf, large, left, partName, small, stillOf, whichOne, within, type Opened, type Part, type Place } from '../../films/list'
import { back } from '../../films/back'
import { mixed, newMix } from '../../films/mix'
import { mark, useSeen } from '../../films/seen'
import { watchTime } from '../../lib/format'
import { PageHead } from '../../shell/PageHead'
import { go } from '../../shell/router'
import { titleOf } from '../../shell/titles'
import { Button, IconButton } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Pic, Reach } from './Cards'
import { Correct } from './Correct'
import { ForChildren } from './ForChildren'
import { msg } from '../../lib/words'

const FEW = 5 // that fit next to each other on a phone
const Back = ({ to }: { to: Place }) => <IconButton kind="soft" class="drop-back" icon="arrow_back" label={msg`Back`} onClick={() => back(to)} />

function Episode({ p, of, at, all }: { p: Part; /** Its series. */ of: string; at: Place; all: Part[] }) {
  const name = partName(p), i = all.indexOf(p), before = all.slice(0, i + 1).filter(x => !x.seen && (x.season !== 0 || p.season === 0))
  const items: MenuItem[] = [
    { label: p.seen ? msg`Mark as not seen` : msg`Mark as seen`, icon: p.seen ? 'undo' : 'check', onSelect: () => { void mark([p.id], !p.seen) } },
    ...(before.length > 1 ? [{ label: msg`Seen up to here`, icon: 'done_all' as const, onSelect: () => { void mark(before.map(x => x.id), true) } }] : []),
    ...(p.time ? [{ label: msg`From the beginning`, icon: MORE.restart_alt, onSelect: () => go({ ...at, id: p.id, start: true }) }] : []),
    { label: msg`Add to playlist`, icon: 'playlist_add', onSelect: () => addTo({ id: p.id, title: fullName({ ...p, kind: 'series', name: of }) }) },
  ]
  return (
    <li>
      <a href={within(at, p.id)}>
        <span class="th"><Pic of={[stillOf(p)]} name={String(p.episode || '')} />{p.seen && <span class="ci-seen"><Icon name="check" size={18} /><span class="sr">{msg`Seen`}</span></span>}<Reach {...p} /></span>
        <span class="ep"><strong class="ep-name">{name}</strong> <span class="mut">{left(p) || (p.minutes ? watchTime(p.minutes * 60) : '')}</span>{p.text && <span class="mut ep-text">{p.text}</span>}</span>
      </a>
      <Menu label={msg`More for ${name}`} items={items} trigger={t => <IconButton {...t} icon="more_vert" label={msg`More for ${name}`} />} />
    </li>
  )
}

function Episodes({ t, at: place }: { t: Opened; at: Place }) {
  // It opens with the season in which one is.
  const parts = t.videos, groups = groupsOf(parts), on = parts.find(p => p.id === t.go.id), [at, setAt] = useState(on ? keyOf(on) : ''), now = groups.find(g => g.key === at) ?? groups[0]
  if (!now) return null
  const unseen = now.parts.filter(p => !p.seen)
  return <>
    <div class="season">
      {groups.length > 1 && (groups.length <= FEW ? <ButtonGroup label={msg`Season`} value={now.key} options={groups.map(g => [g.key, g.short])} onChange={setAt} /> : <Select label={msg`Season`} value={now.key} options={groups.map(g => [g.key, g.name])} onChange={setAt} />)}
      <Button kind="text" icon={unseen.length ? 'done_all' : 'undo'} onClick={() => { void mark((unseen.length ? unseen : now.parts).map(p => p.id), !!unseen.length) }}>{unseen.length ? groups.length > 1 ? msg`All of these seen` : msg`All seen` : msg`Not seen`}</Button>
    </div>
    <ul class="episodes" aria-label={now.name}>{now.parts.map(p => <Episode key={p.id} p={p} of={t.title} at={place} all={parts} />)}</ul>
  </>
}

/** What the large button says. Of a series only that it plays: an episode can have a very long name, which stands under it. `full`: for who does not see that. */
function plays(t: Opened, p: Part): { says: string; full?: string; which?: string } {
  const goes = t.go.time > 0, more = left({ ...p, time: t.go.time })
  if (t.kind === 'film') return { says: [goes ? msg`Continue` : msg`Play`, t.videos.length > 1 && msg`part ${p.episode}`].filter(Boolean).join(' ') + (more && `, ${more}`) }
  const which = p.season === null ? p.title || msg`the first` : whichOne(p).replace(/^S/, 's'), on = goes || t.videos.some(v => v.seen) && !p.seen, name = [whichOne(p), p.title].filter(Boolean).join(': ')
  return { says: on ? msg`Continue` : msg`Play`, full: on ? msg`Continue with ${which}` : msg`Play ${which}`, which: [name, more].filter(Boolean).join(', ') }
}

function Whole({ t, at }: { t: Opened; at: Place }) {
  const film = t.kind === 'film', on = t.videos.find(v => v.id === t.go.id) ?? t.videos[0], others = film ? t.videos.filter(v => v !== on) : [], button = on && plays(t, on), [correcting, setCorrecting] = useState(false)
  const shuffle = () => { const mix = newMix(); go({ ...at, id: mixed(t.videos, mix)[0]!.id, mix }) }
  return (
    <div class={`films title ${t.backdrop ? 'has-drop' : ''}`}>
      {t.backdrop && <div class="drop th"><img src={large(t.backdrop)} alt="" /></div>}
      <Back to={at} />
      <div class="title-head">{t.poster && <span class="th ci-up"><img src={small(t.poster)} alt="" /></span>}<div><PageHead title={t.title} /><p class="mut">{inFull(t)}</p></div></div>
      <div class="title-acts">
        {on && <a class="btn fill" href={within(at, on.id)} aria-label={button!.full}><Icon name="play_arrow" /><span>{button!.says}</span></a>}
        {!film && t.videos.length > 1 && <Button icon={MORE.shuffle} onClick={shuffle}>{msg`Shuffle`}</Button>}
        {on && film && t.go.time > 0 && <a class="btn soft" href={within(at, on.id, true)}><Icon name={MORE.restart_alt} size={20} /><span>{msg`From the beginning`}</span></a>}
        {others.map(v => <a key={v.id} class="btn soft" href={within(at, v.id)}><span>{msg`Part ${v.episode}`}</span></a>)}
        {film && <Button icon={t.seen ? 'undo' : 'check'} onClick={() => { void mark(t.videos.map(v => v.id), !t.seen) }}>{t.seen ? msg`Not seen` : msg`Seen`}</Button>}
        {film && on && <Button icon="playlist_add" onClick={() => addTo({ id: t.videos[0]!.id, title: t.title, parts: t.videos.map(v => v.id) })}>{msg`Add to playlist`}</Button>}
        {rights().all && <Button icon="edit" onClick={() => setCorrecting(true)}>{msg`Correct`}</Button>}
      </div>
      {button?.which && <p class="title-on">{button.which}</p>}
      {t.text && <p class="title-text">{t.text}</p>}
      {film && <ForChildren of={t.id} kind={t.kind} children={t.children ?? []} />}
      {!film && <Episodes t={t} at={at} />}
      {!film && <ForChildren of={t.id} kind={t.kind} children={t.children ?? []} />}
      {t.known && <Credits />}
      {correcting && <Correct t={t} onClose={() => setCorrecting(false)} />}
    </div>
  )
}

export function TitlePage({ id, at }: { id: string; at: Place }) {
  const got = useGet<Opened>(`/api/films/title/${id}`)
  useSeen(got)
  return got.state.value === 'failed' && !got.data.value ? <div class="films"><PageHead title={titleOf(at)} lead={<Back to={at} />} /><p>{at.page === 'films' ? msg`This film is not there.` : msg`This series is not there.`}</p></div> : <Loaded got={got} what={at.page === 'films' ? msg`The film` : msg`The series`}>{t => <Whole t={t} at={at} />}</Loaded>
}
