/** Cinema: what one was watching, what is new, and the way to everything. One tab for all, one for films, one for series, and one for each folder with a place of its own. */
import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { shelves } from '../../data/library'
import { mayCheck, rights } from '../../data/me'
import { asks, films, series, small, type Found, type Many, type Row, type Shelf as Got, type Title } from '../../films/list'
import { writeFilter, type Filter } from '../../films/filter'
import { useSeen } from '../../films/seen'
import { api } from '../../lib/api'
import { phone } from '../../lib/screen'
import { PageHead } from '../../shell/PageHead'
import { go, href, keep, recall, type Place } from '../../shell/router'
import { titleOf } from '../../shell/titles'
import { placeFor } from '../../films/list'
import { Button, IconButton } from '../../ui/Button'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Search } from '../../ui/Search'
import { Tabs } from '../../ui/Tabs'
import { toast } from '../../ui/Toast'
import { Arranged, New, Pic, Plays, Poster, Shelf } from './Cards'
import { Check } from './Check'
import { genre } from '../../films/genres'
import { msg } from '../../lib/words'

type Tab = { page: 'cinema' } | Place
const same = (a: Tab, b: Tab) => href(a) === href(b)
const everything = (at: Place, f: Partial<Filter> = {}) => ({ ...at, all: writeFilter(f) })
/** How much there is on a tab; nothing on that of all of it. */
function manyOf(at: Tab, many: Got['many'] | undefined, all: boolean): string {
  if (!many || at.page === 'cinema') return ''
  if ('titles' in many) return all ? series(many.titles) : films(many.titles)
  return at.page === 'series' ? series(many.series) : films(many.films)
}

const FIND = msg`Find a film or series`
export function Shelves({ at }: { at: Tab }) {
  const got = useGet<Got>(`/api/films/home?${at.page === 'cinema' ? 'tab=home' : at.page === 'folder' ? asks(at) : `tab=${at.page}`}`), [q, setQ] = useState(recall<string>('q') ?? ''), [looking, setLooking] = useState(!!q)
  useSeen(got)
  const find = (text: string) => { keep('q', text); setQ(text) }, s = got.data.value
  const tabs = [[{ page: 'cinema' }, msg`Home`], [{ page: 'films' }, msg`Films`], [{ page: 'series' }, msg`Series`], ...shelves.value?.map(f => [{ page: 'folder', folder: f.folder }, f.name]) ?? []] as [Tab, string][]
  const bar = <Tabs label={msg`Cinema`} tabs={tabs.map(([to, name]) => ({ to: href(to), name, on: same(to, at) }))} />
  const search = <Search label={FIND} value={q} onChange={find} focus={phone.value && !q} />
  // A folder of films has titles, one of series or songs has series.
  const many = manyOf(at, s?.many, !s?.rows.some(r => r.is === 'folder' && r.shows === 'titles'))
  const acts = at.page !== 'cinema' && !!many && <div class="ci-acts"><Button kind="fill" icon="grid_view" href={href(everything(at))}>{msg`All ${many}`}</Button><Surprise at={at} />{mayCheck() && <Check at={at} />}</div>
  return (
    <div class="ci">
      {phone.value ? <>
        <PageHead title={msg`Cinema`}>{looking ? search : <IconButton icon="search" kind="soft" label={FIND} onClick={() => setLooking(true)} />}{looking && <IconButton icon="close" label={msg`Close the search`} onClick={() => { find(''); setLooking(false) }} />}</PageHead>
        {!q && bar}{!q && acts}
      </> : <header class="ci-top"><h1 class="sr" tabIndex={-1}>{titleOf(at)}</h1>{bar}{search}{acts}</header>}
      {q ? <Hits q={q} /> : <Loaded got={got} what={msg`Cinema`}>{s => <All s={s} at={at} />}</Loaded>}
    </div>
  )
}

/** Something that one did not see yet, for who can not choose. */
function Surprise({ at }: { at: Place }) {
  const some = async () => { try { const t = await api<Title>(`/api/films/any?${asks(at)}`); go({ ...placeFor(t), id: String(t.id) }) } catch (e) { toast((e as Error).message, { kind: 'error' }) } }
  return <IconButton kind="soft" icon={MORE.shuffle} label={msg`Surprise me`} onClick={() => { void some() }} />
}

function Hits({ q }: { q: string }) {
  const got = useGet<Found>(`/api/films/find?q=${encodeURIComponent(q)}`)
  return (
    <Loaded got={got} what={msg`What you look for`}>{f => f.titles.length || f.videos.length ? <>
      {f.titles.length > 0 && <ul class="ci-grid" aria-label={msg`Films and series`}>{f.titles.map(t => <li key={t.id}><Poster t={t} /></li>)}</ul>}
      {f.videos.length > 0 && <section class="ci-shelf" aria-label={msg`Videos`}><div class="ci-head"><h2>{msg`Videos`}</h2></div><ul class="ci-grid ci-flat">{f.videos.map(v => <li key={v.id}><Plays v={v} /></li>)}</ul></section>}
    </> : <p class="mut" role="status">{msg`Nothing with this name.`}</p>}</Loaded>
  )
}

const inFolder = (many: Many | undefined, r: Row) => many ? r.shows === 'titles' ? films(many.titles) : series(many.titles) : ''
/** What a row is called on this tab, and where the rest of it is. */
function headOf(r: Row, at: Tab): { title: string; all?: { to: ReturnType<typeof everything>; text: string } } {
  const home = at.page === 'cinema'
  switch (r.is) {
    case 'episodes': return { title: msg`New episodes`, ...(home && { all: { to: everything({ page: 'series' }), text: msg`All series` } }) }
    case 'films': return home ? { title: msg`New films`, all: { to: everything({ page: 'films' }), text: msg`All films` } } : { title: msg`Recently added`, all: { to: everything({ page: 'films' }, { order: 'new' }), text: msg`Show all` } }
    case 'series': return { title: msg`New series`, all: { to: everything({ page: 'series' }, { order: 'new' }), text: msg`Show all` } }
    case 'short': return { title: msg`Not seen yet, under 90 minutes`, all: { to: everything({ page: 'films' }, { seen: 'no', length: '90' }), text: msg`Show all` } }
    case 'folder': return home ? { title: msg`New in ${r.name}`, all: { to: everything({ page: 'folder', folder: r.folder! }), text: msg`All ${inFolder(r.many, r)}` } } : { title: msg`Recently added` }
    case 'all': return { title: msg`Everything`, all: { to: everything(at as Place), text: msg`Show all` } }
  }
}

function All({ s, at }: { s: Got; at: Tab }) {
  if (!s.going.length && !s.rows.length) return <p class="mut">{rights().all ? <>{msg`Nothing here yet. The folders with films and series stand under`}{' '}<Arranged />.</> : msg`Nothing here yet.`}</p>
  return <>
    {s.going.length > 0 && <Shelf title={msg`Continue watching`} wide items={s.going} id={v => v.id}>{v => <Plays v={v} going />}</Shelf>}
    {s.rows.map(r => { const { title, all } = headOf(r, at), key = r.is + (r.folder ?? '')
      return r.shows === 'titles' ? <Shelf key={key} title={title} all={all} items={r.items} id={t => t.id}>{t => <Poster t={t} length={r.is === 'short'} />}</Shelf>
        : r.shows === 'episodes' ? <Shelf key={key} title={title} all={all} wide items={r.items} id={f => f.id}>{f => <New f={f} />}</Shelf>
        : <Shelf key={key} title={title} all={all} wide items={r.items} id={v => v.id}>{v => <Plays v={v} />}</Shelf> })}
    {s.genres.length > 1 && <section class="ci-shelf" aria-label={msg`By genre`}><div class="ci-head"><h2>{msg`By genre`}</h2></div>
      <ul class="ci-kinds">{s.genres.map(g => <li key={g.name}><a href={href(everything({ page: 'films' }, { genre: g.name }))}><span class="th"><Pic of={[small(g.picture)]} name="" /></span><strong>{genre(g.name)}</strong> <span>{films(g.many)}</span></a></li>)}</ul></section>}
  </>
}
