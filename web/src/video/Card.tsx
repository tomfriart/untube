/** A video in a list: one link, with a menu for everything else. */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { addTo, forget, redownload, reject, remove, restore, sending, setLater, setWatched } from '../data/actions'
import { thumbFor, titleFor } from '../data/dearrow'
import { channelById } from '../data/library'
import { others, rights } from '../data/me'
import { launch, playArrival } from '../data/motion'
import type { Video } from '../data/types'
import { memo } from '../lib/memo'
import { ago, duration } from '../lib/format'
import { CARD, LINE } from '../lib/images'
import { shapeFor, tintFor } from '../lib/shapes'
import { linesOf, placeFor } from '../films/list'
import { go, href } from '../shell/router'
import { Avatar, Cut } from '../ui/Avatar'
import { Button, IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Menu, type MenuItem } from '../ui/Menu'
import { MORE } from '../ui/more'
import { Wave } from '../ui/Progress'
import { loadAhead } from './ahead'
import './video.css'
import { msg } from '../lib/words'

export type Place = 'feed' | 'later' | 'rejected' | 'playlist'
export const share = (v: Video) => v.watched || !v.duration ? 0 : Math.min(100, v.time / v.duration * 100)

/** What one can do with a film or episode in a playlist: it belongs to nobody, so it is never removed from here. */
function actionsForFilm(v: Video, film: NonNullable<Video['film']>, extra: MenuItem[]): MenuItem[] {
  const one = film.kind === 'film'
  return [
    { label: msg`Add to playlist`, icon: 'playlist_add', onSelect: () => addTo(v) },
    { label: v.watched ? msg`Mark as not seen` : msg`Mark as seen`, icon: v.watched ? 'undo' : 'check', onSelect: () => { void setWatched(v, !v.watched) } },
    { label: one ? msg`About this film` : msg`All episodes`, icon: one ? MORE.info : 'view_list', onSelect: () => go({ ...placeFor(film), id: String(film.of) }) },
    ...extra,
  ]
}
export function actionsFor(v: Video, place: Place, extra: MenuItem[] = []): MenuItem[] {
  if (v.film) return actionsForFilm(v, v.film, extra)
  return [
    { label: msg`Add to playlist`, icon: 'playlist_add', onSelect: () => addTo(v) },
    ...(others().length ? [{ label: msg`Send`, icon: 'send' as const, onSelect: () => { sending.value = v } }] : []),
    ...(place === 'rejected' ? [] : [{ label: v.later ? msg`Remove from Watch Later` : msg`Watch later`, icon: 'schedule' as const, onSelect: () => { void setLater(v, !v.later) } }]),
    ...(v.duration ? [{ label: v.watched ? msg`Mark as unwatched` : msg`Mark as watched`, icon: v.watched ? 'undo' as const : 'check' as const, onSelect: () => { void setWatched(v, !v.watched) } }] : []),
    ...extra,
    ...(place === 'feed' ? [{ label: msg`Reject`, icon: 'archive' as const, onSelect: () => { void reject(v) } }] : []),
    ...(place === 'rejected' ? [{ label: msg`Restore to feed`, icon: 'undo' as const, onSelect: () => { void restore(v) } }] : []),
    { label: rights().several ? msg`Remove` : msg`Delete`, icon: 'delete', danger: true, onSelect: () => { void remove(v) } },
  ]
}

/** Gets a grey card back. */
export const Again = ({ v }: { v: Video }) => <Button kind="fill" icon={v.there ? 'undo' : 'download'} onClick={() => { void redownload(v) }}>{v.there ? msg`Take back` : rights().asks ? msg`Ask for it` : msg`Download again`}</Button>
export const gone = () => rights().several ? msg`Removed` : msg`Deleted`

/** Under the title: the channel, or which film or episode it is. */
export const byFor = (v: Video) => v.film ? linesOf(v.film)[1] : v.channel_name

/** The picture of a video; one that is missing leaves its frame empty. */
export function Thumb({ v, w = CARD }: { v: Pick<Video, 'id' | 'film'>; w?: typeof CARD | typeof LINE }) {
  const picture = useRef<HTMLImageElement>(null)
  useEffect(() => loadAhead(picture.current!), [v.id])
  return <img loading="lazy" ref={picture} key={v.id} src={thumbFor(v, w)} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
}
export const Length = ({ s }: { s: number }) => s > 0 ? <span class="len"><span class="sr">{msg`Length`}{' '}</span>{duration(s)}</span> : null

/** How far one was, on the picture beside its length. The same line as in Continue watching. */
export const Reached = ({ p, s }: { p: number; s: number }) => p > 0 ? <div class="at"><Wave value={p} label={msg`Watched`} /><Length s={s} /></div> : <Length s={s} />

export const Card = memo(function Card({ v, place = 'feed', playlist, extra }: { v: Video; place?: Place; playlist?: string; extra?: MenuItem[] }) {
  const card = useRef<HTMLLIElement>(null), p = share(v), channel = channelById.value.get(v.channel_id)
  const look = v.ghost ? 'ghost' : v.watched ? 'seen' : ''
  const when = v.ghost ? gone() : ago(v.upload_date || v.downloaded_at), of = String(v.film?.of)
  useLayoutEffect(() => { if (!v.ghost) playArrival(v.id, card.current) }, [v.ghost])
  return (
    <li ref={card} class={`card ${look}`} data-video-id={v.id}>
      <div class="th">
        <Thumb v={v} />
        {v.ghost ? (
          <div class="again"><Again v={v} /><IconButton kind="fill" icon="delete" label={msg`Remove for good: ${v.title}`} onClick={() => { void forget(v) }} /></div>
        ) : <>
          {v.fresh && <span class="new">{msg`New`}</span>}
          {v.watched && <span class="done"><Icon name="check" size={18} /><span class="sr">{msg`Watched`}</span></span>}
          <Reached p={p} s={v.duration} />
        </>}
      </div>
      {v.film ? <Cut shape={shapeFor(of)} tint={tintFor(of)} name="" size={36}><Icon name="movie" size={20} /></Cut> : <Avatar id={v.channel_id} name={v.channel_name} size={36} {...(channel && { src: channel.thumbnail })} />}
      <div class="info">
        {v.ghost ? <span class="ti">{titleFor(v)}</span>
          : <a class="ti go" href={href({ page: 'watch', id: v.id, ...(playlist && { list: playlist }) })} onClick={() => launch(v.id, card.current?.querySelector('.th'))}>{titleFor(v)}</a>}
        <span class="by"><span class="t1">{byFor(v)}</span>{when && <span>, {when}</span>}</span>
      </div>
      {!(v.ghost && !extra) && <Menu label={msg`Options for ${v.title}`} items={v.ghost ? extra! : actionsFor(v, place, extra)} trigger={t => <IconButton {...t} icon="more_vert" label={msg`Options for ${v.title}`} />} />}
    </li>
  )
})
