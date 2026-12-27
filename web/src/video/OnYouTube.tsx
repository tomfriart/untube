/** Everything a channel has on YouTube, to choose from: for oneself, or for a child. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { refreshNow } from '../data/sync'
import { api } from '../lib/api'
import { count } from '../lib/format'
import { plain } from '../lib/text'
import { Button } from '../ui/Button'
import { Empty, Failed } from '../ui/Empty'
import { Search } from '../ui/Search'
import { toast } from '../ui/Toast'
import { PickList, type Pickable } from './PickList'
import './onyoutube.css'
import { msg, NUMBERS } from '../lib/words'

/** `single` and `waiting` are of a child: it has it as a single video, or somebody still has to look at it. */
export type Status = 'available' | 'downloaded' | 'deleted' | 'downloading' | 'asked' | 'single' | 'waiting'
export interface Found extends Pickable { status: Status; /** '' while it is not here. */ file?: string }
interface Props {
  /** Where the list comes from. */ at: string
  /** How it is by now. */ now: (v: Found) => Found
  /** Whether it can not be chosen (any more). */ fixed: (v: Found) => boolean
  /** What stands beside it. */ tag: (v: Found) => ComponentChildren
  /** What there is, in a few words. */ some: (shown: Found[], free: Found[]) => string
  /** Whether all can be chosen with one tap. */ all?: boolean
  /** So many at a time. */ most?: number | undefined
  /** Does it, and says so. */ send: (chosen: Found[]) => Promise<void>
  /** What stands on the button for that. */ sends: (n: number) => string
}
const FIRST = 100, MOST = 200
/** A search of the whole channel: so many answers, after so many ms without a key. */
const ANSWERS = 60, TYPED = 800

export function OnYouTube({ at, now, fixed, tag, some, all, most, send, sends }: Props) {
  const [max, setMax] = useState(FIRST), [videos, setVideos] = useState<Found[] | null>(null), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [sending, setSending] = useState(0)
  const [text, setText] = useState(''), [words, setWords] = useState(''), [found, setFound] = useState<Found[] | string | null>(null)
  /** Every video seen here, so that what was ticked stays when something else is searched. */
  const [pool, setPool] = useState<ReadonlyMap<string, Found>>(new Map()), learn = (got: Found[]) => setPool(was => new Map([...was, ...got.map((v): [string, Found] => [v.id, v])]))
  const stop = useRef<AbortController>(undefined)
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

  const wanted = plain(text).split(/\s+/).filter(Boolean), fits = (v: Found) => { const title = plain(v.title); return wanted.every(w => title.includes(w)) }
  const online = Array.isArray(found) && words === asking ? found : [], here = new Set(videos?.map(v => v.id))
  const shown = (wanted.length ? [...(videos ?? []), ...online.filter(v => !here.has(v.id))].filter(fits) : videos ?? []).map(now), others = online.filter(v => !fits(v)).map(now)
  const free = shown.filter(v => v.status === 'available'), chosen = [...pool.values()].map(now).filter(v => picked.has(v.id) && !fixed(v))
  const flip = (v: string) => setPicked(p => { const n = new Set(p); if (!n.delete(v)) n.add(v); return n })

  const many = !!most && chosen.length > most
  const go = async () => {
    setSending(chosen.length)
    try { await send(chosen); setPicked(p => new Set([...p].filter(x => !chosen.some(v => v.id === x)))) } catch (e) { toast(msg`Not added: ${(e as Error).message}`, { kind: 'error' }) }
    setSending(0)
    refreshNow()
  }

  const again = <Button kind="fill" onClick={() => { void look(max) }}>{msg`Try again`}</Button>
  if (state === 'failed') return <Failed what={msg`The videos of this channel`} retry={again} />
  if (!videos) return <><p class="mut" role="status">{msg`Asking YouTube what is on this channel. This can take a while.`}</p><ul class="picklist after" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} class="wait"><div class="choice"><span class="nobox" /><span class="pic" /></div></li>)}</ul></>
  if (!videos.length) return state === 'loading' ? <p class="mut" role="status">{msg`Asking YouTube again`}</p> : <Empty icon="search" title={msg`No videos found`} text={msg`YouTube showed none for this channel. It may have none, or not answer now.`}>{again}</Empty>
  const list = (label: string, some: Found[]) => <PickList label={label} videos={some} picked={picked} flip={flip} fixed={fixed} after={tag} />
  return (
    <>
      <div class="browse-find"><Search label={msg`Search the titles of this channel`} value={text} onChange={setText} onEnter={q => { if (q.trim().length > 1) setWords(q.trim()) }} /></div>
      <div class="browse-bar">
        <span class="mut">{wanted.length ? msg`${shown.length.toLocaleString(NUMBERS)} found` : some(shown, free)}</span>
        {free.length > 0 && all && <Button onClick={() => setPicked(new Set(free.map(v => v.id)))}>{msg`Select all`}</Button>}{chosen.length > 0 && !sending && <Button onClick={() => setPicked(new Set())}>{msg`Select none`}</Button>}
      </div>
      {shown.length > 0 && list(msg`Videos on YouTube`, shown)}
      {asking && (typeof found === 'string' ? <div class="opts after"><div class="opt"><p class="opt-text mut" role="alert">{found}</p><Button onClick={() => setTurn(t => t + 1)}>{msg`Try again`}</Button></div></div>
        : words !== asking || !found ? <p class="mut after wait" role="status">{msg`Looking through the whole channel`}</p> : !shown.length && <p class="mut after" role="status">{msg`Nothing on this channel has “${asking}” in its title.`}</p>)}
      {others.length > 0 && <><h2 class="browse-more">{msg`Also found by YouTube`}</h2>{list(msg`Also found by YouTube`, others)}</>}
      {!wanted.length && videos.length >= max && max < MOST && <Button class="after" busy={state === 'loading'} onClick={() => { void look(MOST) }}>{msg`Look further back`}</Button>}
      {(chosen.length > 0 || sending > 0) && <div class="browse-go"><Button kind="fill" icon="download" busy={sending > 0} disabled={many} onClick={() => { void go() }}>{sending ? msg`Adding ${count(sending, msg`video`, msg`videos`)}` : many ? msg`${chosen.length} chosen, at most ${most} at a time` : sends(chosen.length)}</Button></div>}
    </>
  )
}
