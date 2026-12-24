/** A video in a list: one link, with a menu for everything else. */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { addTo, forget, redownload, reject, remove, restore, sending, setLater, setWatched } from '../data/actions'
import { thumbFor, titleFor } from '../data/dearrow'
import { channelById } from '../data/library'
import { others, rights } from '../data/me'
import { launch, playArrival } from '../data/motion'
import type { Video } from '../data/types'
import { memo } from '../lib/memo'
import { ago, duration, views } from '../lib/format'
import { href } from '../shell/router'
import { Avatar } from '../ui/Avatar'
import { Button, IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Menu, type MenuItem } from '../ui/Menu'
import { Wave } from '../ui/Progress'
import { loadAhead } from './ahead'
import './video.css'

export type Place = 'feed' | 'later' | 'rejected' | 'playlist'
export const share = (v: Video) => v.watched || !v.duration ? 0 : Math.min(100, v.time / v.duration * 100)

export function actionsFor(v: Video, place: Place, extra: MenuItem[] = []): MenuItem[] {
  return [
    { label: 'Add to playlist', icon: 'playlist_add', onSelect: () => addTo(v) },
    ...(others().length ? [{ label: 'Send', icon: 'send' as const, onSelect: () => { sending.value = v } }] : []),
    ...(place === 'rejected' ? [] : [{ label: v.later ? 'Remove from Watch Later' : 'Watch later', icon: 'schedule' as const, onSelect: () => { void setLater(v, !v.later) } }]),
    ...(v.duration ? [{ label: v.watched ? 'Mark as unwatched' : 'Mark as watched', icon: v.watched ? 'undo' as const : 'check' as const, onSelect: () => { void setWatched(v, !v.watched) } }] : []),
    ...extra,
    ...(place === 'feed' ? [{ label: 'Reject', icon: 'archive' as const, onSelect: () => { void reject(v) } }] : []),
    ...(place === 'rejected' ? [{ label: 'Restore to feed', icon: 'undo' as const, onSelect: () => { void restore(v) } }] : []),
    { label: rights().several ? 'Remove' : 'Delete', icon: 'delete', danger: true, onSelect: () => { void remove(v) } },
  ]
}

/** Gets a grey card back. */
export const Again = ({ v }: { v: Video }) => <Button kind="fill" icon={v.there ? 'undo' : 'download'} onClick={() => { void redownload(v) }}>{v.there ? 'Take back' : rights().asks ? 'Ask for it' : 'Download again'}</Button>
export const gone = () => rights().several ? 'Removed' : 'Deleted'

/** The picture of a video; one that is missing leaves its frame empty. */
export function Thumb({ v }: { v: Pick<Video, 'id'> }) {
  const picture = useRef<HTMLImageElement>(null)
  useEffect(() => loadAhead(picture.current!), [v.id])
  return <img ref={picture} key={v.id} src={thumbFor(v)} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
}
export const Length = ({ s }: { s: number }) => s > 0 ? <span class="len"><span class="sr">Length </span>{duration(s)}</span> : null

/** How far one was, on the picture beside its length. The same line as in Continue watching. */
export const Reached = ({ p, s }: { p: number; s: number }) => p > 0 ? <div class="at"><Wave value={p} label="Watched" /><Length s={s} /></div> : <Length s={s} />

export const Card = memo(function Card({ v, place = 'feed', playlist, extra }: { v: Video; place?: Place; playlist?: string; extra?: MenuItem[] }) {
  const card = useRef<HTMLLIElement>(null), p = share(v), channel = channelById.value.get(v.channel_id)
  const look = v.ghost ? 'ghost' : v.watched ? 'seen' : ''
  const facts = v.ghost ? [gone()] : [views(v.view_count), ago(v.upload_date || v.downloaded_at)].filter(Boolean)
  useLayoutEffect(() => { if (!v.ghost) playArrival(v.id, card.current) }, [v.ghost])
  return (
    <li ref={card} class={`card ${look}`} data-video-id={v.id}>
      <div class="th">
        <Thumb v={v} />
        {v.ghost ? (
          <div class="again"><Again v={v} /><IconButton kind="fill" icon="delete" label={`Remove for good: ${v.title}`} onClick={() => { void forget(v) }} /></div>
        ) : <>
          {v.fresh && <span class="new">New</span>}
          {v.watched && <span class="done"><Icon name="check" size={18} /><span class="sr">Watched</span></span>}
          <Reached p={p} s={v.duration} />
        </>}
      </div>
      <Avatar id={v.channel_id} name={v.channel_name} size={36} {...(channel && { src: channel.thumbnail })} />
      <div class="info">
        {v.ghost ? <span class="ti">{titleFor(v)}</span>
          : <a class="ti go" href={href({ page: 'watch', id: v.id, ...(playlist && { list: playlist }) })} onClick={() => launch(v.id, card.current?.querySelector('.th'))}>{titleFor(v)}</a>}
        <span class="by t1">{v.channel_name}</span>
        <span class="facts t1">{facts.join(', ')}</span>
      </div>
      {!(v.ghost && !extra) && <Menu label={`Options for ${v.title}`} items={v.ghost ? extra! : actionsFor(v, place, extra)} trigger={t => <IconButton {...t} icon="more_vert" label={`Options for ${v.title}`} />} />}
    </li>
  )
})
