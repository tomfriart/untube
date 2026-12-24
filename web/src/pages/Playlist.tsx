import { useRef, useState } from 'preact/hooks'
import { deletePlaylist, editPlaylist, orderPlaylist, putInPlaylist, takeFromPlaylist } from '../data/actions'
import { loaded, playlists } from '../data/library'
import { useVideos } from '../data/list'
import { changeCard } from '../data/motion'
import type { Playlist as List, Video } from '../data/types'
import { count } from '../lib/format'
import { useLast } from '../lib/last'
import { phone } from '../lib/screen'
import type { Page } from '../shell/pages'
import { PageHead } from '../shell/PageHead'
import { go, href } from '../shell/router'
import { Button, IconButton } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Empty } from '../ui/Empty'
import { Icon } from '../ui/Icon'
import { MORE } from '../ui/more'
import { Menu, type MenuItem } from '../ui/Menu'
import { Search } from '../ui/Search'
import { toast } from '../ui/Toast'
import { Card } from '../video/Card'
import { Grid, Waiting } from '../video/Grid'
import { End, NotLoaded } from '../video/ListPage'
import { Row } from '../video/Row'
import { useDragOrder } from './useDragOrder'
import './playlist.css'

export const Playlist: Page = ({ route }) => {
  const id = route.page === 'playlist' ? route.id : '', found = playlists.value.find(x => x.id === id), p = useLast(found), left = useRef(false)
  const list = useVideos({ list: `playlist:${id}` }), videos = list.videos.value, state = list.state.value
  const [open, setOpen] = useState<'' | 'edit' | 'add' | 'order'>(''), first = videos.find(v => !v.ghost)
  if (loaded.value && !found && !left.current) return <><PageHead title="Playlist" /><Empty icon="queue_music" title="This playlist is gone" text="It was deleted, perhaps on another device."><Button kind="fill" href="#feed">Go to the feed</Button></Empty></>

  const order = async (next: Video[]) => {
    const before = videos
    list.order(next)
    if (!await orderPlaylist({ id }, next.map(v => v.id))) list.order(before)
  }
  const move = (from: number, to: number) => { const next = [...videos]; next.splice(to, 0, ...next.splice(from, 1)); void order(next) }
  const take = async (v: Video) => {
    const before = videos.map(x => x.id)
    if (!await takeFromPlaylist({ id }, v.id)) return
    await changeCard(v.id, 'leave', () => list.change(v.id, () => null))
    toast('Removed from the playlist', { action: ['Undo', () => { void putInPlaylist({ id }, v.id).then(ok => ok && !list.hasMore && orderPlaylist({ id }, before)) }] })
  }
  const tools: MenuItem[] = [
    ...(videos.length > 1 && !list.hasMore ? [{ label: open === 'order' ? 'Done with the order' : 'Change the order', icon: 'sort' as const, onSelect: () => setOpen(open === 'order' ? '' : 'order') }] : []),
    { label: 'Edit name and description', icon: 'edit', onSelect: () => setOpen('edit') },
    { label: 'Delete this playlist', icon: 'delete', danger: true, onSelect: () => { if (p) void deletePlaylist(p, () => { left.current = true; go({ page: 'feed' }) }) } },
  ]
  return (
    <>
      <PageHead class="of-playlist" title={p?.name || id} note={count(list.total.value || p?.video_count || 0, 'video', 'videos')}>
        {first && <Button kind="fill" icon="play_arrow" href={href({ page: 'watch', id: first.id, list: id })}>Play all</Button>}
        <Button icon="add" onClick={() => setOpen('add')}>Add videos</Button>
        {phone.value ? <Menu label="Playlist options" items={tools} trigger={t => <IconButton {...t} kind="soft" icon="more_vert" label="Playlist options" />} />
          : tools.map(t => <IconButton key={t.icon} kind={t.icon === 'sort' && open === 'order' ? 'fill' : 'soft'} icon={t.icon!} label={t.label} onClick={t.onSelect} />)}
      </PageHead>
      {p?.description && <p class="mut about">{p.description}</p>}
      {state === 'loading' ? <Waiting /> : state === 'failed' ? <NotLoaded list={list} what="This playlist" />
        : !videos.length ? <Empty icon="queue_music" title="No videos yet" text="Add videos here, or choose Add to playlist in the menu of a video."><Button kind="fill" icon="add" onClick={() => setOpen('add')}>Add videos</Button></Empty>
        : open === 'order' ? <Order videos={videos} move={move} set={order} /> : <>
          <Grid label={p?.name || 'Playlist'}>{videos.map(v => <Card key={v.id} v={v} place="playlist" playlist={id} extra={[{ label: 'Remove from this playlist', icon: 'close', onSelect: () => { void take(v) } }]} />)}</Grid>
          {list.hasMore && <End list={list} />}
        </>}
      {open === 'edit' && p && <Edit p={p} close={() => setOpen('')} />}
      {open === 'add' && <Add id={id} name={p?.name || id} within={new Set(videos.map(v => v.id))} close={() => setOpen('')} />}
    </>
  )
}

/** Rows to drag, each also with buttons. */
function Order({ videos, move, set }: { videos: Video[]; move: (from: number, to: number) => void; set: (v: Video[]) => Promise<void> }) {
  const { host, grip } = useDragOrder(videos.length, move)
  return (
    <>
      <p class="mut about">Drag the videos, or use the arrows. <Button kind="text" onClick={() => { void set([...videos].reverse()) }}>Turn the order around</Button></p>
      <ol class="list order" ref={host}>{videos.map((v, i) => (
        <Row key={v.id} v={v}>
          <IconButton icon="arrow_upward" label={`Move up: ${v.title}`} disabled={i === 0} onClick={() => move(i, i - 1)} />
          <IconButton icon="arrow_downward" label={`Move down: ${v.title}`} disabled={i === videos.length - 1} onClick={() => move(i, i + 1)} />
          <span class="grip" aria-hidden="true" onPointerDown={e => grip(e, i)}><Icon name={MORE.drag_indicator} /></span>
        </Row>
      ))}</ol>
    </>
  )
}
function Edit({ p, close }: { p: List; close: () => void }) {
  const [name, setName] = useState(p.name), [text, setText] = useState(p.description ?? ''), [busy, setBusy] = useState(false)
  const save = async (e: Event) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    if (await editPlaylist(p, name.trim(), text.trim())) close(); else setBusy(false)
  }
  return (
    <Dialog open title="Edit playlist" onClose={close}>
      <form class="stack" onSubmit={save}>
        <label class="stack"><span class="lbl">Name</span><input class="field" data-first value={name} maxLength={200} onInput={e => setName(e.currentTarget.value)} /></label>
        <label class="stack"><span class="lbl">Description (optional)</span><input class="field" value={text} onInput={e => setText(e.currentTarget.value)} /></label>
        <div class="dlg-acts"><Button kind="text" onClick={close}>Cancel</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>Save</Button></div>
      </form>
    </Dialog>
  )
}

function Add({ id, name, within, close }: { id: string; name: string; within: Set<string>; close: () => void }) {
  const [q, setQ] = useState(''), list = useVideos({ q, ghosts: false }), [added, setAdded] = useState(new Set<string>())
  const add = async (v: Video) => { if (await putInPlaylist({ id }, v.id)) setAdded(a => new Set(a).add(v.id)) }
  return (
    <Dialog open title={`Add to ${name}`} onClose={close}>
      <Search label="Search your videos" value={q} onChange={setQ} focus />
      <ul class="list found" aria-label="Videos">{list.videos.value.slice(0, 50).map(v => {
        const done = within.has(v.id) || added.has(v.id)
        return <li key={v.id} class="found-row"><img src={`/api/videos/${encodeURIComponent(v.id)}/thumb`} alt="" loading="lazy" /><span><b>{v.title}</b><span class="by">{v.channel_name}</span></span><IconButton kind={done ? 'plain' : 'soft'} icon={done ? 'check' : 'add'} label={done ? `Already in the playlist: ${v.title}` : `Add ${v.title}`} disabled={done} onClick={() => { void add(v) }} /></li>
      })}</ul>
      {list.state.value === 'ready' && !list.videos.value.length && <p class="mut">No videos match.</p>}
      {list.state.value === 'failed' && <p class="bad">The search did not work. Check the connection to UnTube.</p>}
      <div class="dlg-acts"><Button kind="fill" onClick={close}>Done</Button></div>
    </Dialog>
  )
}
