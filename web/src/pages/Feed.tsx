/** The newest videos, of all channels or of one. */
import { signal, useComputed, useSignalEffect } from '@preact/signals'
import { useRef, useState } from 'preact/hooks'
import { adding, AddButton } from '../add/AddButton'
import { cancelAll, checking, checkNow, markAllWatched, removeChannel, toSent } from '../data/actions'
import { channelById, channels, downloads, invites, loaded, newCounts, saveSettings, sentCount, settings, shelves, sortedChannels } from '../data/library'
import { feedAct, inFeed, turnInFeed } from '../data/channels'
import { useVideos, type Query, type VideoList } from '../data/list'
import { arrived } from '../data/motion'
import { mayCheck } from '../data/me'
import { refreshNow } from '../data/sync'
import type { Download, Filter, Settings, Sort } from '../data/types'
import { count } from '../lib/format'
import { useLast } from '../lib/last'
import { phone } from '../lib/screen'
import { read, write } from '../lib/storage'
import type { Page } from '../shell/pages'
import { Incognito } from '../shell/Incognito'
import { Later } from '../shell/Later'
import { Own } from '../shell/Own'
import { back } from '../shell/PageHead'
import { loadInSearch, loadInvites, loadSent } from '../shell/rest'
import { go, href, keep, recall } from '../shell/router'
import { Avatar } from '../ui/Avatar'
import { Button, IconButton } from '../ui/Button'
import { ButtonGroup } from '../ui/ButtonGroup'
import { Empty } from '../ui/Empty'
import { Icon } from '../ui/Icon'
import { Menu, type MenuItem } from '../ui/Menu'
import { Ring } from '../ui/Progress'
import { Search } from '../ui/Search'
import { Card, gone } from '../video/Card'
import { Continue } from '../video/Continue'
import { DownloadCard } from '../video/DownloadCard'
import { Grid, Waiting } from '../video/Grid'
import { End, NotLoaded } from '../video/ListPage'
import { Pull } from './Pull'
import './feed.css'
import { msg } from '../lib/words'

const FILTERS = [['All', msg`All`], ['New', msg`New`], ['Today', msg`Today`], ['This week', msg`This week`], ['Unwatched', msg`Unwatched`], ['In progress', msg`In progress`]] as const satisfies readonly (readonly [Filter, string])[]
const SORTS: [Sort, string][] = [['date', msg`Newest first`], ['views', msg`Most viewed`], ['channel', msg`By channel`]]
const VIEWS: [Settings['view_mode'], string][] = [['grid', msg`Grid`], ['list', msg`List`]]
const SIZES: [Settings['thumbnail_size'], string][] = [['small', msg`Small`], ['medium', msg`Medium`], ['large', msg`Large`]]
const SPACES: [Settings['card_density'], string][] = [['compact', msg`Compact`], ['comfortable', msg`Comfortable`], ['spacious', msg`Spacious`]]

/** Chosen in this visit; until then the saved choice counts. */
const chosen = signal<{ filter?: Filter; sort?: Sort }>({})
const ghosts = signal(read('feed_ghosts', true, (v): v is boolean => typeof v === 'boolean'))
const pick = (c: { filter?: Filter; sort?: Sort }) => {
  chosen.value = { ...chosen.value, ...c }
  void saveSettings({ ...(c.filter && { feed_filter: c.filter }), ...(c.sort && { feed_sort: c.sort }) }, true)
}
const choices = <T extends string>(heading: string, options: [T, string][], now: T | undefined, set: (v: T) => void): MenuItem[] =>
  options.map(([v, label], i) => ({ label, checked: v === now, onSelect: () => set(v), ...(i === 0 && { heading }) }))

/** Downloads of this page. A finished one stays until its video is listed. */
function useDownloads(list: VideoList, channel: string | undefined) {
  const last = useRef<Download[]>([])
  return useComputed(() => {
    const now = downloads.value.filter(d => channel ? d.channel_id === channel : inFeed(channelById.value.get(d.channel_id))), ids = new Set(now.map(d => d.id))
    const finished = last.current.filter(d => !ids.has(d.id))
    arrived(finished.map(d => d.id))
    const shown = list.behind.value ? [...now, ...finished] : now
    last.current = shown
    return shown
  })
}

export const Feed: Page = ({ route }) => {
  const id = route.page === 'feed' ? route.channel : undefined, channel = useLast(id ? channelById.value.get(id) : undefined)
  const [q, setQ] = useState(recall<string>('q') ?? ''), [searching, setSearching] = useState(!!q)
  const s = settings.value, filter = chosen.value.filter ?? s.feed_filter ?? 'All', sort = chosen.value.sort ?? s.feed_sort ?? 'date'
  const query: Query = { filter, sort, q, ghosts: ghosts.value, ...(id && { channel: id }), ...(s.watched_style === 'hidden' && { watched: false }) }
  const list = useVideos(query), loading = useDownloads(list, id), small = phone.value
  const search = (text: string) => { keep('q', text); setQ(text) }
  const plain = filter === 'All' && !q.trim(), busy = new Set(loading.value.map(d => d.id))
  const videos = list.videos.value.filter(v => !(v.ghost && busy.has(v.id))), state = list.state.value
  const shown = list.total.value - (ghosts.value ? list.ghosts.value : 0)
  // A channel that was removed has no page any more.
  useSignalEffect(() => { if (loaded.value && id && !channelById.value.has(id) && channels.value.length) go({ page: 'feed' }, { replace: true }) })

  const root = useRef<HTMLDivElement>(null)
  // For now only: the filter somebody chose stays chosen.
  useSignalEffect(() => { if (toSent.value && !id) { toSent.value = false; search(''); setSearching(false); chosen.value = { ...chosen.peek(), filter: 'All' }; const page = root.current?.closest('.page'); if (page) page.scrollTop = 0 } })

  const more: MenuItem[] = [
    ...(small && channel ? [{ ...feedAct(channel), onSelect: () => { void turnInFeed(channel) } }] : []),
    ...(small ? [...choices(msg`Order`, SORTS, sort, v => pick({ sort: v })), ...choices(msg`Show as`, VIEWS, s.view_mode ?? 'grid', v => { void saveSettings({ view_mode: v }) })] : []),
    ...choices(msg`Thumbnails`, SIZES, s.thumbnail_size ?? 'medium', v => { void saveSettings({ thumbnail_size: v }) }),
    ...choices(msg`Spacing`, SPACES, s.card_density ?? 'comfortable', v => { void saveSettings({ card_density: v }) }),
    ...(list.ghosts.value ? [{ label: msg`${ghosts.value ? msg`Hide` : msg`Show`} ${gone().toLowerCase()} videos`, icon: ghosts.value ? 'visibility_off' as const : 'visibility' as const, onSelect: () => { ghosts.value = !ghosts.value; write('feed_ghosts', ghosts.value) } }] : []),
    ...(list.unwatched.value ? [{ label: msg`Mark all as watched`, icon: 'done_all' as const, onSelect: () => { void markAllWatched(query, list.unwatched.value) } }] : []),
  ]
  const menu = <Menu label={msg`View`} items={more} trigger={t => <IconButton {...t} kind={small ? 'plain' : 'soft'} icon="more_vert" label={msg`View`} />} />
  const all = (...now: Download['status'][]) => loading.value.every(d => now.includes(d.status))
  const progress = loading.value.length > 0 && <Menu label={msg`Downloads`} items={[{ label: loading.value.length > 1 ? msg`Stop all downloads` : msg`Stop the download`, icon: 'close', onSelect: () => { void cancelAll() } }]} trigger={t => (
    <button {...t} type="button" class="dl-chip"><Ring size={32} busy={all('starting', 'checking') ? 'asks' : all('processing') && 'ends'} value={loading.value.reduce((a, d) => a + (d.progress || 0), 0) / loading.value.length} /><span class={small ? 'sr' : ''}>{loading.value.length}{' '}{msg`downloading`}</span></button>)} />
  const check = mayCheck() && <IconButton kind={small ? 'plain' : 'soft'} class={checking.value ? 'turning' : ''} icon="refresh" label={channel ? msg`Check this channel for new videos` : msg`Check for new videos`} disabled={checking.value} onClick={() => { void checkNow(channel) }} />
  // Its place stays free until it is known whether it is wanted.
  const addHere = !loaded.value ? <span class="ib" /> : s.feed_add_button !== false && <AddButton />
  const field = <Search label={channel ? msg`Search this channel` : msg`Search your videos`} value={q} onChange={search} focus={small && !q} />
  const browse = channel && channel.id !== 'uncategorized' && <Button href={href({ page: 'browse', channel: channel.id })} icon="video_library">{msg`Browse`}</Button>
  const removeIt = channel && (
    <IconButton kind={small ? 'plain' : 'soft'} icon="delete" label={msg`Remove this channel`} onClick={() => { void removeChannel(channel).then(gone => { if (gone) go({ page: 'feed' }) }) }} />)

  return (
    <div class="feed" ref={root}>
      {small && <Pull load={() => { refreshNow(); return list.reload() }} />}
      <header class={`head ${id ? 'of-channel' : ''}`}>
        {id && back({ page: 'feed' })}
        {channel && <Avatar id={channel.id} name={channel.name || channel.id} src={channel.thumbnail} size={small ? 48 : 56} />}
        {small && !id && <a class="logo" href="#feed" aria-hidden="true" tabIndex={-1}><span class="mark"><Icon name="play_arrow" /></span>{msg`UnTube`}</a>}
        {small && !id && <Incognito />}
        <h1 tabIndex={-1} class={small && !id ? 'sr' : ''}>{id ? channel?.name || id : msg`Feed`}</h1>
        {state === 'ready' && (!small || id) && <span class="mut">{count(shown, msg`video`, msg`videos`)}{channel && !channel.enabled && msg`, paused`}{!inFeed(channel) && msg`, not in your feed`}</span>}
        <div class="head-acts">
          {small && browse}
          {small ? <IconButton icon="search" label={msg`Search`} aria-expanded={searching} onClick={() => { if (searching) search(''); setSearching(!searching) }} /> : field}
          {progress}{!small && browse}{!small && channel && <IconButton kind="soft" {...feedAct(channel)} onClick={() => { void turnInFeed(channel) }} />}{removeIt}{small && !id ? addHere : id !== 'uncategorized' && check}{small && menu}
        </div>
        {small && !id && <Own />}
      </header>
      {small && searching && <div class="under">{field}</div>}
      {!id && invites.value.length > 0 && <Later from={loadInvites} or={None} />}
      {plain && !id && !(small && searching) && sentCount.value > 0 && <Later from={loadSent} or={None} />}
      {small && !id && !searching && sortedChannels.value.length > 0 && <Strip />}
      <div class="picksbar">
        <div class="scroll"><ButtonGroup label={msg`Show`} value={filter} options={FILTERS} onChange={v => pick({ filter: v })} /></div>
        {!small && <div class="tools">
          <Menu label={msg`Order`} items={choices('', SORTS, sort, v => pick({ sort: v })).map(({ heading: _, ...i }) => i)} trigger={t => <button {...t} type="button" class="btn soft" aria-label={msg`Order: ${SORTS.find(o => o[0] === sort)?.[1]}`}><Icon name="sort" size={20} />{SORTS.find(o => o[0] === sort)?.[1]}</button>} />
          <div class="grp icons" role="group" aria-label={msg`Show as`}>{VIEWS.map(([v, label]) => <button key={v} type="button" aria-label={label} title={label} aria-pressed={(s.view_mode ?? 'grid') === v} onClick={() => { void saveSettings({ view_mode: v }) }}><Icon name={v === 'grid' ? 'grid_view' : 'view_list'} size={20} /></button>)}</div>
          {menu}
        </div>}
      </div>
      {plain && !id && <Continue />}
      {!id && filter === 'All' && q.trim() && shelves.value && <Later from={loadInSearch} or={None} q={q.trim()} />}
      {state === 'loading' ? <Waiting /> : state === 'failed' ? <NotLoaded list={list} what={msg`Your videos`} />
        : !videos.length && !loading.value.length ? <Nothing plain={plain} channel={!!id} all={() => { search(''); setSearching(false); pick({ filter: 'All' }) }} /> : <>
          <Grid label={msg`Videos`}>{loading.value.map(d => <DownloadCard key={`d${d.id}`} d={d} />)}{videos.map(v => <Card key={v.id} v={v} />)}</Grid>
          {list.hasMore && <End list={list} />}
        </>}
    </div>
  )
}

const None = () => null
function Nothing({ plain, channel, all }: { plain: boolean; channel: boolean; all: () => void }) {
  if (!plain) return <Empty icon="search" title={msg`No videos match`} text={msg`Try another filter or search.`}><Button kind="fill" onClick={all}>{msg`Show all videos`}</Button></Empty>
  if (loaded.value && !channels.value.length) return <Empty icon="add" title={msg`No channels yet`} text={msg`Add a YouTube channel and its new videos appear here by themselves.`}><Button kind="fill" icon="add" onClick={() => { adding.value = 'channel' }}>{msg`Add a channel`}</Button></Empty>
  return <Empty icon="video_library" title={msg`No videos yet`} text={channel ? msg`Videos appear here once they are downloaded. Browse shows everything on this channel.` : msg`Videos appear here once they are downloaded.`} />
}

/** The channels as a row of pictures, for phones. */
const Strip = () => (
  <nav class="strip scroll" aria-label={msg`Channels`}><ul>{sortedChannels.value.filter(c => c.id !== 'uncategorized').map(c => {
    const name = c.name || c.id, n = newCounts.value[c.id] ?? 0
    return <li key={c.id}><a href={href({ page: 'feed', channel: c.id })} class={c.enabled ? '' : 'off'}><Avatar id={c.id} name={name} src={c.thumbnail} size={60} /><span class="t1">{name}</span>{n > 0 && <span class="ct">{n}<span class="sr">{' '}{msg`new`}</span></span>}</a></li>
  })}</ul></nav>
)
