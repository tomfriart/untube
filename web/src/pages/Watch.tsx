import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import { addTo, markSeen, opened, reject, remove, restore, sending, setLater, setWatched } from '../data/actions'
import { lookUp, thumbFor, titleFor } from '../data/dearrow'
import { loaded, playlists, settings } from '../data/library'
import { known, useVideos } from '../data/list'
import { land } from '../data/motion'
import { others, rights } from '../data/me'
import type { Video, VideoDetails } from '../data/types'
import { isOfYouTube, watchNow } from '../direct/open'
import { placeFor } from '../films/list'
import { phone } from '../lib/screen'
import { qualities, qualityLabel } from '../player/choices'
import { Playback } from '../player/playback'
import { Player } from '../player/Player'
import type { Page } from '../shell/pages'
import { go, href } from '../shell/router'
import { Button, IconButton } from '../ui/Button'
import { Empty, Failed } from '../ui/Empty'
import { Icon, type IconSource } from '../ui/Icon'
import { Menu } from '../ui/Menu'
import { About, Chapters, SponsorBox } from './watch/About'
import { By } from './watch/By'
import { mayShare } from '../together/may'
import { party, planning } from '../together/now'
import { Later } from '../shell/Later'
import { loadNotice, loadStrip } from '../shell/rest'
import { MORE } from '../ui/more'
import { Again, gone } from '../video/Card'
import { More, Queue } from './watch/Side'
import { OfFilm } from './films/OfFilm'
import { usePlayed } from './watch/usePlayed'
import { useTabs } from './watch/useTabs'
import './watch/watch.css'
import { current } from '../player/fullscreen'
import { msg } from '../lib/words'

export const Watch: Page = ({ route }) => {
  const { id, list: inList } = route.page === 'watch' ? route : { id: '', list: undefined }
  const { video, film, trouble, again } = usePlayed(id), p = useMemo(() => new Playback(true), []), stage = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null)
  // The player keeps the last video until the next one is known: it stays in place, also in fullscreen.
  const last = useRef<VideoDetails | null>(null)
  if (video && !video.ghost) last.current = video
  const left = useRef(''), gone = left.current !== id && (!!trouble || !!video?.ghost), listed = known(id), now = film ? listed : video ?? listed, playable = !gone && (loaded.value || settings.value.autoplay !== undefined) ? last.current : null
  const chapters = p.chapters.value.length > 0 && p.id.value === id, { shown, tabs } = useTabs(chapters)

  const queue = useVideos(inList ? { list: `playlist:${inList}` } : null), rows = queue.videos.value, at = rows.findIndex(v => v.id === id)
  const next = at < 0 ? undefined : rows.slice(at + 1).find(v => !v.ghost), prev = at < 0 ? undefined : rows.slice(0, at).findLast(v => !v.ghost)
  // The place in a long playlist is only known once its part is loaded.
  useEffect(() => { if (inList && queue.hasMore && (at < 0 || at === rows.length - 1)) void queue.more() }, [inList, at, rows.length])
  const open = (v: Video) => go({ page: 'watch', id: v.id, ...(inList && { list: inList }) }, { replace: true })
  const onNext = useMemo(() => next && (() => open(next)), [next?.id, inList]), onPrev = useMemo(() => prev && (() => open(prev)), [prev?.id, inList])

  const first = useRef(true)
  useLayoutEffect(() => {
    const box = stage.current
    if (box) { box.closest('.page')!.scrollTop = 0; land(id, box) }
    if (first.current) first.current = false; else if (!current()) title.current?.focus({ preventScroll: true })
  }, [id])
  useEffect(() => { if (video && !film && !video.ghost) { markSeen(video); if (video.sent) opened(video); lookUp(video.id) } }, [video?.id, video?.ghost])

  const shared = party.value
  if (gone) return <Gone id={id} video={video} failed={trouble === 'failed'} again={again} title={title} />
  /** After rejecting or deleting: on with the playlist, or back to the feed. */
  const leave = () => { left.current = id; if (next) open(next); else go({ page: 'feed' }, { replace: true }) }
  const picture = thumbFor(film ? { id, film: { ...film, kind: film.series ? 'series' : 'film' } } : now ?? { id }), name = film?.title ?? (now?.film ? now.film.title || now.film.name : now ? titleFor(now) : msg`Video`)
  return (
    <div class="watch">
      <div class="stage" ref={stage} style={{ backgroundImage: `url("${picture}")`, ...(settings.value.player_rounded === false && { borderRadius: 0 }) }}>
        {playable && <Player p={p} video={playable} leaving={playable.id !== id} next={next} onNext={onNext} onPrev={onPrev} over={shared && <Later key={shared.at.code} from={loadNotice} or={None} s={shared} p={p} />} />}
      </div>
      <div class="w-main">
        <h1 tabIndex={-1} ref={title}>{name}</h1>
        {now && !now.film && <By v={{ ...now, like_count: video?.like_count }} to={href({ page: 'feed', channel: now.channel_id })}>{video && !film && <Actions v={video} p={p} leave={leave} />}</By>}
        {shared && <Later key={shared.at.code} from={loadStrip} or={None} s={shared} p={p} at={href(route)} />}
        {tabs}
        {film && shown('about') && <OfFilm f={film} p={p} source={film.source} at={now?.film ? placeFor(now.film) : { page: film.series ? 'series' : 'films' }} />}
        {video && !film && shown('about') && <div class="boxes"><About key={id} v={video} p={p} /><SponsorBox p={p} /></div>}
      </div>
      <aside class="w-side" aria-label={msg`Up next`}>
        {inList && shown('next') && <Queue name={playlists.value.find(x => x.id === inList)?.name ?? 'Playlist'} list={queue} id={id} playlist={inList} />}
        {chapters && shown('chapters') && <Chapters p={p} />}
        {now && !now.film && shown('next') && <More v={now} />}
      </aside>
    </div>
  )
}

const None = () => null

function Actions({ v, p, leave }: { v: VideoDetails; p: Playback; leave: () => void }) {
  const rejected = v.status === 'rejected', own = settings.value.player_mode !== 'default', out = rights().several ? msg`Remove` : msg`Delete`
  const later = () => { void setLater(v, !v.later) }, watched = () => { p.hold(!v.watched); void setWatched(v, !v.watched) }
  const away = () => { void reject(v, leave) }, back = () => { void restore(v) }, del = () => { p.hold(true); void remove(v, leave).then(done => { if (!done) p.hold(v.watched) }) }
  const together = () => { planning.value = { id: v.id, title: titleFor(v), picture: thumbFor(v), duration: v.duration, rest: p.pause } }
  const native = !own && <Menu label={msg`Quality`} items={qualities(p)} trigger={t => <Button {...t}>{msg`Quality: ${qualityLabel(p)}`}</Button>} />
  // On a phone these are rarely needed while watching: one button holds them all.
  if (phone.value) return (
    <div class="w-acts">
      {native}
      <Menu label={msg`More for this video`} trigger={t => <IconButton {...t} icon="more_vert" label={msg`More for this video`} />} items={[
        { label: v.later ? msg`Remove from Watch Later` : msg`Watch later`, icon: 'schedule', onSelect: later },
        { label: msg`Add to playlist`, icon: 'playlist_add', onSelect: () => addTo(v) },
        ...(others().length ? [{ label: msg`Send`, icon: 'send' as const, onSelect: () => { sending.value = v } }] : []),
        ...(mayShare() ? [{ label: msg`Watch together`, icon: MORE.group, onSelect: together }] : []),
        { label: v.watched ? msg`Mark as unwatched` : msg`Mark as watched`, icon: v.watched ? 'undo' : 'check', onSelect: watched },
        rejected ? { label: msg`Restore to feed`, icon: 'undo', onSelect: back } : { label: msg`Reject`, icon: 'archive', onSelect: away },
        { label: out, icon: 'delete', danger: true, onSelect: del },
      ]} />
    </div>
  )
  const act = (icon: IconSource, label: string, onClick: () => void, pressed?: boolean) => <button type="button" title={label} aria-pressed={pressed} onClick={onClick}><Icon name={icon} size={20} /><span>{label}</span></button>
  return (
    <div class="w-acts">
      {native}
      {!own && p.canPip.value && <Button onClick={p.pictureInPicture}>{msg`Picture in picture`}</Button>}
      <div class="grp acts" role="group" aria-label={msg`This video`}>
        {act(v.later ? 'schedule_fill' : 'schedule', msg`Later`, later, v.later)}
        {act('playlist_add', msg`Playlist`, () => addTo(v))}
        {others().length > 0 && act('send', msg`Send`, () => { sending.value = v })}
        {mayShare() && act(MORE.group, msg`Together`, together)}
        {act('check', msg`Watched`, watched, v.watched)}
        {rejected ? act('undo', msg`Restore`, back) : act('archive', msg`Reject`, away)}
        {act('delete', out, del)}
      </div>
    </div>
  )
}

function Gone({ id, video, failed, again, title }: { id: string; video: VideoDetails | null; failed: boolean; again: () => void; title: { current: HTMLHeadingElement | null } }) {
  const name = video ? titleFor(video) : failed ? msg`Video` : msg`Video not found`, now = isOfYouTube(id) && !video?.there && !rights().asks && <Button icon="play_arrow" onClick={() => watchNow({ id, title: video?.title ?? '' })}>{msg`Watch now`}</Button>
  return <>
    <header class="head"><h1 tabIndex={-1} ref={title}>{name}</h1></header>
    {failed ? <Failed what={msg`This video`} retry={<Button kind="fill" onClick={again}>{msg`Try again`}</Button>} />
      : video ? <Empty icon="delete" title={video.there ? msg`You removed this video` : msg`This video was ${gone().toLowerCase()}`} text={video.there ? msg`Its file is still there, so you can have it back at once.` : msg`Its file is no longer on disk. UnTube can download it again.`}><Again v={video} />{now}</Empty>
      : <Empty icon="error" title={msg`This video is not in your library`} text={msg`It may have been removed, or the link is wrong.`}><Button kind="fill" href="#feed">{msg`Go to the feed`}</Button>{now}</Empty>}
  </>
}
