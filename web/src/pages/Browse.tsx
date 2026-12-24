/** Everything on a channel, to download older videos by hand. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { toldAsked } from '../data/actions'
import { channelById, downloads, loaded } from '../data/library'
import { rights } from '../data/me'
import { refreshNow } from '../data/sync'
import { api } from '../lib/api'
import { count } from '../lib/format'
import type { Page } from '../shell/pages'
import { PageHead } from '../shell/PageHead'
import { href } from '../shell/router'
import { Button } from '../ui/Button'
import { Empty, Failed } from '../ui/Empty'
import { toast } from '../ui/Toast'
import { gone } from '../video/Card'
import { PickList, type Pickable } from '../video/PickList'
import './browse.css'

type Status = 'available' | 'downloaded' | 'deleted' | 'downloading' | 'asked'
interface Found extends Pickable { status: Status }
const nameOf = (s: Status): string | undefined => ({ downloaded: 'Downloaded', downloading: 'Downloading', asked: rights().asks ? 'Asked' : 'Waiting' } as Partial<Record<Status, string>>)[s]
/** The server looks each one up on YouTube, so many at once would take too long for one answer. */
const GROUP = 5, FIRST = 100, MOST = 200
/** Questions at a time, as on the server. */
const AT_ONCE = 10

export const Browse: Page = ({ route }) => {
  const id = route.page === 'browse' ? route.channel : '', channel = channelById.value.get(id)
  if (loaded.value && !channel) return <><PageHead title="Channel" /><Empty icon="subscriptions" title="This channel is not here" text="It may have been removed."><Button kind="fill" href={href({ page: 'feed' })}>To the feed</Button></Empty></>
  return <>
    <PageHead title={channel?.name || id}><Button icon="video_library" href={href({ page: 'feed', channel: id })}>Downloaded videos</Button></PageHead>
    <List key={id} id={id} />
  </>
}

function List({ id }: { id: string }) {
  const [max, setMax] = useState(FIRST), [videos, setVideos] = useState<Found[] | null>(null), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [asked, setAsked] = useState<ReadonlySet<string>>(new Set()), [sending, setSending] = useState<[done: number, all: number] | null>(null)
  const stop = useRef<AbortController>(undefined)
  // Asks YouTube, so only when wanted: never again by itself.
  const look = async (most: number) => {
    stop.current?.abort()
    const mine = stop.current = new AbortController()
    setState('loading'); setMax(most)
    try {
      const got = await api<Found[]>(`/api/channels/${encodeURIComponent(id)}/browse?max=${most}`, { signal: mine.signal })
      setVideos(got); setState('ready')
    } catch { if (!mine.signal.aborted) setState('failed') }
  }
  useEffect(() => { void look(FIRST); return () => stop.current?.abort() }, [])

  const going = new Set(downloads.value.map(d => d.id))
  const shown = videos?.map(v => ({ ...v, status: going.has(v.id) ? 'downloading' as const : asked.has(v.id) ? 'asked' as const : v.status })) ?? []
  const fixed = (v: Found) => v.status !== 'available' && v.status !== 'deleted', free = shown.filter(v => v.status === 'available'), chosen = shown.filter(v => picked.has(v.id) && !fixed(v)).map(v => v.id)
  const flip = (v: string) => setPicked(p => { const n = new Set(p); if (!n.delete(v)) n.add(v); return n })

  const { asks } = rights(), many = asks && chosen.length > AT_ONCE
  const download = async () => {
    let queued = 0, waits = 0, done = 0
    try {
      for (; done < chosen.length; done += GROUP) {
        setSending([done, chosen.length])
        const some = chosen.slice(done, done + GROUP)
        const got = await api<{ queued: number; asked?: number }>('/api/videos/download', { method: 'POST', json: { video_ids: some, channel_id: id } })
        queued += got.queued; waits += got.asked ?? 0
        setAsked(a => new Set([...a, ...some]))
        setPicked(p => new Set([...p].filter(x => !some.includes(x))))
      }
      const left = chosen.length - queued - waits
      if (waits) toldAsked(`Asked for ${count(waits, 'video', 'videos')}${queued ? `, ${queued.toLocaleString('en')} ${queued === 1 ? 'is' : 'are'} waiting to be downloaded` : ''}. You see the ${waits === 1 ? 'answer' : 'answers'} under Channels.`)
      else toast(`${count(queued, 'video is', 'videos are')} waiting to be downloaded${left ? `, ${left.toLocaleString('en')} ${left === 1 ? 'was' : 'were'} skipped before` : ''}`)
    } catch (e) { toast(`Not all were added: ${(e as Error).message}`, { kind: 'error' }) }
    setSending(null)
    refreshNow()
  }

  const again = <Button kind="fill" onClick={() => { void look(max) }}>Try again</Button>
  if (state === 'failed') return <Failed what="The videos of this channel" retry={again} />
  if (!videos) return <><p class="mut" role="status">Asking YouTube what is on this channel. This can take a while.</p><ul class="picklist after" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} class="wait"><div class="choice"><span class="nobox" /><span class="pic" /></div></li>)}</ul></>
  if (!videos.length) return state === 'loading' ? <p class="mut" role="status">Asking YouTube again</p> : <Empty icon="search" title="No videos found" text="YouTube showed none for this channel. It may have none, or not answer now.">{again}</Empty>
  return (
    <>
      <div class="browse-bar">
        <span class="mut">{[`${shown.filter(v => v.status === 'downloaded').length} downloaded`, `${free.length} available`].join(', ')}</span>
        {free.length > 0 && !asks && <Button onClick={() => setPicked(new Set(free.map(v => v.id)))}>Select all</Button>}{chosen.length > 0 && !sending && <Button onClick={() => setPicked(new Set())}>Select none</Button>}
      </div>
      <PickList label="Videos on YouTube" videos={shown} picked={picked} flip={flip} fixed={fixed} after={v => { const name = v.status === 'deleted' ? gone() : nameOf(v.status); return name && <span class={`browse-tag ${v.status}`}>{name}</span> }} />
      {videos.length >= max && max < MOST && <Button class="after" busy={state === 'loading'} onClick={() => { void look(MOST) }}>Look further back</Button>}
      {(chosen.length > 0 || sending) && <div class="browse-go"><Button kind="fill" icon="download" busy={!!sending} disabled={many} onClick={() => { void download() }}>{sending ? `Adding ${Math.min(sending[0] + GROUP, sending[1])} of ${sending[1]}` : many ? `${chosen.length} chosen, at most ${AT_ONCE} at a time` : `${asks ? 'Ask for' : 'Download'} ${count(chosen.length, 'video', 'videos')}`}</Button></div>}
    </>
  )
}
