/** What stands in the rows and lists of Cinema. */
import type { ComponentChildren } from 'preact'
import { useId, useRef, useState } from 'preact/hooks'
import { addTo } from '../../data/actions'
import { href } from '../../shell/router'
import { fullName, inShort, linesOf, placeFor, small, stillOf, whichNew, within, type Card, type Fresh, type Title } from '../../films/list'
import { leaveOut, mark } from '../../films/seen'
import { go, type Route } from '../../shell/router'
import { IconButton } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { Menu, type MenuItem } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { Wave } from '../../ui/Progress'
import { Sideways } from '../../video/Sideways'
import { me } from '../../data/me'
import { msg } from '../../lib/words'

/** Where the folders and the key stand: under Settings while nobody signs in. */
export const Arranged = () => me.value ? <a href="#admin/films">{msg`Admin, Cinema`}</a> : <a href="#settings/downloads?at=film_folders">{msg`Settings, Downloads`}</a>
import '../../video/video.css'

/** The first picture that is there; without any, the name. */
export function Pic({ of, name }: { of: string[]; name: string }) {
  const all = of.filter(Boolean), [bad, setBad] = useState<string[]>([]), src = all.find(s => !bad.includes(s))
  return src ? <img loading="lazy" key={src} src={src} alt="" decoding="async" onError={() => setBad([...bad, src])} /> : <b class="ci-name" aria-hidden="true">{name}</b>
}
const Check = () => <span class="ci-seen"><Icon name="check" size={18} /><span class="sr">{msg`Seen`}</span></span>
export const Reach = ({ time, duration }: { time: number; duration: number }) => time > 0 && duration > 0 ? <span class="at"><Wave value={time / duration * 100} /></span> : null

/** A poster. `length`: how long it lasts stands under it. */
export function Poster({ t, length }: { t: Title; length?: boolean }) {
  return (
    <a class="ci-go" href={within(placeFor(t), t.id)}>
      <span class="th ci-up"><Pic of={[small(t.poster), small(t.backdrop)]} name={t.title} />{t.seen && <Check />}</span>
      <strong class="t1">{t.title}</strong> <span class="mut t1">{inShort(t, length)}</span>
    </a>
  )
}

/** Of a series that has new episodes: opens the page on which they stand. */
export const New = ({ f }: { f: Fresh }) => (
  <a class="ci-go" href={within(placeFor({ kind: 'series', folder: f.folder }), f.id)}>
    <span class="th"><Pic of={[small(f.backdrop), small(f.poster)]} name={f.title} /><span class="new ci-new">{f.new}{' '}{msg`new`}</span></span>
    <strong class="t1">{f.title}</strong> <span class="mut t1">{whichNew(f)}</span>
  </a>
)

/** The picture plays it, from where one was; the name under it opens the page of the series or the film. `going`: it stands among what one is watching. */
export function Plays({ v, going }: { v: Card; going?: boolean }) {
  const [name, about] = linesOf(v, going), at = placeFor(v), film = v.kind === 'film'
  const items: MenuItem[] = [
    ...(v.time ? [{ label: msg`From the beginning`, icon: MORE.restart_alt, onSelect: () => go({ ...at, id: v.id, start: true }) }] : []),
    { label: msg`Mark as seen`, icon: 'check', onSelect: () => { void mark([v.id], true) } },
    { label: film ? msg`About this film` : msg`All episodes`, icon: film ? MORE.info : 'view_list', onSelect: () => go({ ...at, id: String(v.of) }) },
    { label: msg`Add to playlist`, icon: 'playlist_add', onSelect: () => addTo({ id: v.id, title: fullName(v) }) },
    ...(going ? [{ label: msg`Remove from this row`, icon: 'close' as const, onSelect: () => { void leaveOut(v.of) } }] : []),
  ]
  return <>
    <a class="ci-go" href={within(at, v.id)} aria-label={[msg`Play ${name}`, about].filter(Boolean).join(', ')}>
      <span class="th"><Pic of={film ? [small(v.backdrop), stillOf(v), small(v.poster)] : [stillOf(v), small(v.backdrop), small(v.poster)]} name={name} /><span class="ci-play"><Icon name="play_arrow" size={28} /></span><Reach {...v} /></span>
    </a>
    <a class="ci-what" href={within(at, v.of)}><strong class="t1">{name}</strong> <span class="mut t1">{about}</span></a>
    <Menu label={msg`More for ${name}`} items={items} trigger={p => <IconButton {...p} class="ci-more" icon="more_vert" label={msg`More for ${name}`} />} />
  </>
}

/** A row that one moves sideways. `all`: where the rest of it is. */
export function Shelf<T>({ title, all, items, wide, id: of, children }: { title: string; all?: { to: Route; text: string } | undefined; items: readonly T[]; /** Pictures lying down. */ wide?: boolean; id: (item: T) => string | number; children: (item: T) => ComponentChildren }) {
  const row = useRef<HTMLUListElement>(null), id = useId()
  return (
    <section class="ci-shelf" aria-labelledby={id}>
      <div class="ci-head"><h2 id={id}>{title}</h2>{all && <a class="ci-all" href={href(all.to)} aria-label={`${title}: ${all.text}`}>{all.text}<Icon name={MORE.chevron_right} size={18} /></a>}<Sideways row={row} n={items.length} /></div>
      <ul class={`scroll ci-row ${wide ? 'ci-flat' : ''}`} ref={row}>{items.map(i => <li key={of(i)}>{children(i)}</li>)}</ul>
    </section>
  )
}
