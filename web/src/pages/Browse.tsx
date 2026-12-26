/** Everything on a channel, to download older videos by hand. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { toldAsked } from '../data/actions'
import { channelById, downloads, loaded } from '../data/library'
import { rights } from '../data/me'
import { refreshNow } from '../data/sync'
import { api, type ApiError } from '../lib/api'
import { count, num } from '../lib/format'
import { plain } from '../lib/text'
import type { Page } from '../shell/pages'
import { PageHead } from '../shell/PageHead'
import { href } from '../shell/router'
import { Button } from '../ui/Button'
import { Empty, Failed } from '../ui/Empty'
import { Search } from '../ui/Search'
import { toast } from '../ui/Toast'
import { gone } from '../video/Card'
import { PickList, type Pickable } from '../video/PickList'
import './browse.css'
import { msg, NUMBERS } from '../lib/words'

type Status = 'available' | 'downloaded' | 'deleted' | 'downloading' | 'asked'
interface Found extends Pickable { status: Status }
const nameOf = (s: Status): string | undefined => ({ downloaded: msg`Downloaded`, downloading: msg`Downloading`, asked: rights().asks ? msg`Asked` : msg`Waiting` } as Partial<Record<Status, string>>)[s]
const FIRST = 100, MOST = 200
/** A search of the whole channel: so many answers, after so many ms without a key. */
const ANSWERS = 60, TYPED = 800
/** Questions at a time, as on the server. */
const AT_ONCE = 10
/** So long before the same is asked again, when no answer came. */
const AGAIN = 1000

interface Sent { queued: number; asked?: number }
/** All in one go: the server goes on with it, also when somebody leaves. An iPhone drops the answer for an app that is not on the screen; what was added already is not added twice. */
async function send(json: { video_ids: string[]; channel_id: string }) {
  const go = () => api<Sent>('/api/videos/download', { method: 'POST', json, keepalive: true })
  try { return await go() } catch (e) {
    if ((e as ApiError).status !== 0) throw e
    await new Promise<void>(back => { const look = () => { if (document.visibilityState === 'hidden') return; document.removeEventListener('visibilitychange', look); setTimeout(back, AGAIN) }; document.addEventListener('visibilitychange', look); look() })
    return go()
  }
}

export const Browse: Page = ({ route }) => {
  const id = route.page === 'browse' ? route.channel : '', channel = channelById.value.get(id)
  if (loaded.value && !channel) return <><PageHead title={msg`Channel`} /><Empty icon="subscriptions" title={msg`This channel is not here`} text={msg`It may have been removed.`}><Button kind="fill" href={href({ page: 'feed' })}>{msg`To the feed`}</Button></Empty></>
  return <>
    <PageHead title={channel?.name || id}><Button icon="video_library" href={href({ page: 'feed', channel: id })}>{msg`Downloaded videos`}</Button></PageHead>
    <List key={id} id={id} />
  </>
}

function List({ id }: { id: string }) {
  const [max, setMax] = useState(FIRST), [videos, setVideos] = useState<Found[] | null>(null), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [asked, setAsked] = useState<ReadonlySet<string>>(new Set()), [sending, setSending] = useState(0)
  const [text, setText] = useState(''), [words, setWords] = useState(''), [found, setFound] = useState<Found[] | string | null>(null)
  /** Every video seen here, so that what was ticked stays when something else is searched. */
  const [pool, setPool] = useState<ReadonlyMap<string, Found>>(new Map()), learn = (got: Found[]) => setPool(was => new Map([...was, ...got.map((v): [string, Found] => [v.id, v])]))
  const stop = useRef<AbortController>(undefined), at = `/api/channels/${encodeURIComponent(id)}/browse`
  // Asks YouTube, so only when wanted: never again by itself.
  const look = async (most: number) => {
    stop.current?.abort()
    const mine = stop.current = new AbortController()
    setState('loading'); setMax(most)
    try {
      const got = await api<Found[]>(`${at}?max=${most}`, { signal: mine.signal })
      setVideos(got); learn(got); setState('ready')
    } catch { if (!mine.signal.aborted) setState('failed') }
  }
  useEffect(() => { void look(FIRST); return () => stop.current?.abort() }, [])

  // The titles that are here fit at once. All of the channel is asked for after a pause; `found` is the answer, or why there is none.
  const [turn, setTurn] = useState(0), asking = text.trim().length > 1 ? text.trim() : ''
  useEffect(() => { if (asking === words) return undefined; const t = setTimeout(() => setWords(asking), asking ? TYPED : 0); return () => clearTimeout(t) }, [asking, words])
  useEffect(() => {
    setFound(null); if (!words) return undefined
    const mine = new AbortController()
    api<Found[]>(`${at}?q=${encodeURIComponent(words)}&max=${ANSWERS}`, { signal: mine.signal }).then(got => { if (!mine.signal.aborted) { learn(got); setFound(got) } }, (e: Error) => { if (!mine.signal.aborted) setFound(e.message) })
    return () => mine.abort()
  }, [words, turn])

  const going = new Set(downloads.value.map(d => d.id))
  const now = (v: Found): Found => ({ ...v, status: going.has(v.id) ? 'downloading' : asked.has(v.id) ? 'asked' : v.status })
  const wanted = plain(text).split(/\s+/).filter(Boolean), fits = (v: Found) => { const title = plain(v.title); return wanted.every(w => title.includes(w)) }
  const online = Array.isArray(found) && words === asking ? found : [], here = new Set(videos?.map(v => v.id))
  const shown = (wanted.length ? [...(videos ?? []), ...online.filter(v => !here.has(v.id))].filter(fits) : videos ?? []).map(now), others = online.filter(v => !fits(v)).map(now)
  const fixed = (v: Found) => v.status !== 'available' && v.status !== 'deleted', free = shown.filter(v => v.status === 'available'), chosen = [...pool.values()].map(now).filter(v => picked.has(v.id) && !fixed(v)).map(v => v.id)
  const flip = (v: string) => setPicked(p => { const n = new Set(p); if (!n.delete(v)) n.add(v); return n })

  const { asks } = rights(), many = asks && chosen.length > AT_ONCE
  const download = async () => {
    setSending(chosen.length)
    try {
      const { queued, asked: waits = 0 } = await send({ video_ids: chosen, channel_id: id }), left = chosen.length - queued - waits
      setAsked(a => new Set([...a, ...chosen])); setPicked(p => new Set([...p].filter(x => !chosen.includes(x))))
      const coming = !queued ? '' : queued === 1 ? msg`, ${num(queued)} is waiting to be downloaded` : msg`, ${num(queued)} are waiting to be downloaded`, skipped = !left ? '' : left === 1 ? msg`, ${num(left)} was skipped before` : msg`, ${num(left)} were skipped before`
      if (waits) toldAsked(`${msg`Asked for ${count(waits, msg`video`, msg`videos`)}`}${coming}. ${waits === 1 ? msg`You see the answer under Channels.` : msg`You see the answers under Channels.`}`)
      else toast((queued === 1 ? msg`${num(queued)} video is waiting to be downloaded` : msg`${num(queued)} videos are waiting to be downloaded`) + skipped)
    } catch (e) { toast(msg`Not added: ${(e as Error).message}`, { kind: 'error' }) }
    setSending(0)
    refreshNow()
  }

  const again = <Button kind="fill" onClick={() => { void look(max) }}>{msg`Try again`}</Button>
  if (state === 'failed') return <Failed what={msg`The videos of this channel`} retry={again} />
  if (!videos) return <><p class="mut" role="status">{msg`Asking YouTube what is on this channel. This can take a while.`}</p><ul class="picklist after" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} class="wait"><div class="choice"><span class="nobox" /><span class="pic" /></div></li>)}</ul></>
  if (!videos.length) return state === 'loading' ? <p class="mut" role="status">{msg`Asking YouTube again`}</p> : <Empty icon="search" title={msg`No videos found`} text={msg`YouTube showed none for this channel. It may have none, or not answer now.`}>{again}</Empty>
  const list = (label: string, some: Found[]) => <PickList label={label} videos={some} picked={picked} flip={flip} fixed={fixed} after={v => { const name = v.status === 'deleted' ? gone() : nameOf(v.status); return name && <span class={`browse-tag ${v.status}`}>{name}</span> }} />
  return (
    <>
      <div class="browse-find"><Search label={msg`Search the titles of this channel`} value={text} onChange={setText} onEnter={q => { if (q.trim().length > 1) setWords(q.trim()) }} /></div>
      <div class="browse-bar">
        <span class="mut">{wanted.length ? msg`${shown.length.toLocaleString(NUMBERS)} found` : [msg`${shown.filter(v => v.status === 'downloaded').length} downloaded`, msg`${free.length} available`].join(', ')}</span>
        {free.length > 0 && !asks && <Button onClick={() => setPicked(new Set(free.map(v => v.id)))}>{msg`Select all`}</Button>}{chosen.length > 0 && !sending && <Button onClick={() => setPicked(new Set())}>{msg`Select none`}</Button>}
      </div>
      {shown.length > 0 && list(msg`Videos on YouTube`, shown)}
      {asking && (typeof found === 'string' ? <div class="opts after"><div class="opt"><p class="opt-text mut" role="alert">{found}</p><Button onClick={() => setTurn(t => t + 1)}>{msg`Try again`}</Button></div></div>
        : words !== asking || !found ? <p class="mut after wait" role="status">{msg`Looking through the whole channel`}</p> : !shown.length && <p class="mut after" role="status">{msg`Nothing on this channel has “${asking}” in its title.`}</p>)}
      {others.length > 0 && <><h2 class="browse-more">{msg`Also found by YouTube`}</h2>{list(msg`Also found by YouTube`, others)}</>}
      {!wanted.length && videos.length >= max && max < MOST && <Button class="after" busy={state === 'loading'} onClick={() => { void look(MOST) }}>{msg`Look further back`}</Button>}
      {(chosen.length > 0 || sending > 0) && <div class="browse-go"><Button kind="fill" icon="download" busy={sending > 0} disabled={many} onClick={() => { void download() }}>{sending ? msg`Adding ${count(sending, msg`video`, msg`videos`)}` : many ? msg`${chosen.length} chosen, at most ${AT_ONCE} at a time` : `${asks ? msg`Ask for` : msg`Download`} ${count(chosen.length, msg`video`, msg`videos`)}`}</Button></div>}
    </>
  )
}
