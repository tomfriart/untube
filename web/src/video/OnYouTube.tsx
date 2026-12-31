/** Everything a channel has on YouTube, to choose from: for oneself, or for a child. */
import type { ComponentChildren, Ref } from 'preact'
import { useEffect, useId, useRef, useState } from 'preact/hooks'
import { refreshNow } from '../data/sync'
import { api } from '../lib/api'
import { count } from '../lib/format'
import { read, write } from '../lib/storage'
import { plain } from '../lib/text'
import { Button } from '../ui/Button'
import { Empty, Failed } from '../ui/Empty'
import { Search } from '../ui/Search'
import { Switch } from '../ui/Switch'
import { toast } from '../ui/Toast'
import { PickList, type Pickable } from './PickList'
import { Sideways } from './Sideways'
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
  /** It is no channel of YouTube, so it has no Shorts. */ plainOnly?: boolean
  /** Does it, and says so. */ send: (chosen: Found[]) => Promise<void>
  /** What stands on the button for that. */ sends: (n: number) => string
}
/** So many videos and so many Shorts at a time. */
const PAGE = 60, ROW = 24
/** A search of the whole channel: so many answers, after so many ms without a key. */
const ANSWERS = 60, TYPED = 800
/** Whether Shorts are shown, on this device. */
const SHORTS = 'browse_shorts'

/** One list of YouTube, a page at a time. That asks YouTube, so only when wanted: never again by itself. */
function usePages(at: string, size: number, learn: (got: Found[]) => void) {
  const [list, setList] = useState<Found[] | null>(null), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [why, setWhy] = useState('')
  const stop = useRef<AbortController>(undefined), next = useRef(0)
  const look = async () => {
    stop.current?.abort()
    const mine = stop.current = new AbortController(), from = next.current
    setBusy(true); setWhy('')
    try {
      const got = await api<Found[]>(`${at}max=${size}${from ? `&from=${from}` : ''}`, { signal: mine.signal })
      if (mine.signal.aborted) return
      next.current = from + got.length; learn(got); setMore(got.length === size)
      // Something new on the channel pushes the last one of a page on to the next.
      setList(was => { const has = new Set(was?.map(v => v.id)); return [...was ?? [], ...got.filter(v => !has.has(v.id))] })
    } catch (e) { if (mine.signal.aborted) return; setWhy((e as Error).message) }
    setBusy(false)
  }
  useEffect(() => () => stop.current?.abort(), [])
  return { list, more, busy, why, look }
}

export function OnYouTube({ at, now, fixed, tag, some, all, most, plainOnly, send, sends }: Props) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [sending, setSending] = useState(0)
  const [text, setText] = useState(''), [words, setWords] = useState(''), [found, setFound] = useState<Found[] | string | null>(null)
  /** Every video seen here, so that what was ticked stays when something else is searched. */
  const [pool, setPool] = useState<ReadonlyMap<string, Found>>(new Map()), learn = (got: Found[]) => setPool(was => new Map([...was, ...got.map((v): [string, Found] => [v.id, v])]))
  const { list: videos, ...rest } = usePages(`${at}?`, PAGE, learn), shorts = usePages(`${at}?shorts=1&`, ROW, learn), [wants, setWants] = useState(() => read(SHORTS, true, (v): v is boolean => typeof v === 'boolean')), show = wants && !plainOnly
  useEffect(() => { void rest.look() }, [])
  // The videos first: YouTube is asked one thing at a time.
  const answered = !!videos || !!rest.why
  useEffect(() => { if (show && answered && !shorts.list && !shorts.busy) void shorts.look() }, [show, answered])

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
  const online = Array.isArray(found) && words === asking ? found.filter(v => show || !v.short) : [], loaded = [...videos ?? [], ...show && shorts.list || []], here = new Set(loaded.map(v => v.id))
  const shown = (wanted.length ? [...loaded, ...online.filter(v => !here.has(v.id))].filter(fits) : videos ?? []).map(now), others = online.filter(v => !fits(v)).map(now)
  const free = shown.filter(v => v.status === 'available'), chosen = [...pool.values()].map(now).filter(v => picked.has(v.id) && !fixed(v) && (show || !v.short))
  const flip = (v: string) => setPicked(p => { const n = new Set(p); if (!n.delete(v)) n.add(v); return n })

  const many = !!most && chosen.length > most
  const go = async () => {
    setSending(chosen.length)
    try { await send(chosen); setPicked(p => new Set([...p].filter(x => !chosen.some(v => v.id === x)))) } catch (e) { toast(msg`Not added: ${(e as Error).message}`, { kind: 'error' }) }
    setSending(0)
    refreshNow()
  }

  const again = <Button kind="fill" onClick={() => { void rest.look() }}>{msg`Try again`}</Button>
  if (rest.why && !videos) return <Failed what={msg`The videos of this channel`} retry={again} />
  if (!videos) return <><p class="mut" role="status">{msg`Asking YouTube what is on this channel. This can take a while.`}</p><ul class="picklist after" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} class="wait"><div class="choice"><span class="nobox" /><span class="pic" /></div></li>)}</ul></>
  const list = (label: string, some: Found[]) => <PickList label={label} videos={some} picked={picked} flip={flip} fixed={fixed} after={tag} />
  const above = !plainOnly && <Shorts got={shorts} show={wants} flip={on => { setWants(on); write(SHORTS, on) }}>{(row, end) => <PickList upright row={row} end={end} label={msg`Shorts on YouTube`} videos={shorts.list!.map(now)} picked={picked} flip={flip} fixed={fixed} after={tag} />}</Shorts>
  const give = (chosen.length > 0 || sending > 0) && <div class="browse-go"><Button kind="fill" icon="download" busy={sending > 0} disabled={many} onClick={() => { void go() }}>{sending ? msg`Adding ${count(sending, msg`video`, msg`videos`)}` : many ? msg`${chosen.length} chosen, at most ${most} at a time` : sends(chosen.length)}</Button></div>
  if (!videos.length) return <>{above}{rest.busy ? <p class="mut" role="status">{msg`Asking YouTube again`}</p> : <Empty icon="search" title={msg`No videos found`} text={msg`YouTube showed none for this channel. It may have none, or not answer now.`}>{again}</Empty>}{give}</>
  return (
    <>
      <div class="browse-find"><Search label={msg`Search the titles of this channel`} value={text} onChange={setText} onEnter={q => { if (q.trim().length > 1) setWords(q.trim()) }} /></div>
      {!wanted.length && above}{!wanted.length && above && <h2 class="browse-more">{msg`Videos`}</h2>}
      <div class="browse-bar">
        <span class="mut">{wanted.length ? msg`${shown.length.toLocaleString(NUMBERS)} found` : some(shown, free)}</span>
        {free.length > 0 && all && <Button onClick={() => setPicked(new Set(free.map(v => v.id)))}>{msg`Select all`}</Button>}{chosen.length > 0 && !sending && <Button onClick={() => setPicked(new Set())}>{msg`Select none`}</Button>}
      </div>
      {shown.length > 0 && list(msg`Videos on YouTube`, shown)}
      {asking && (typeof found === 'string' ? <div class="opts after"><div class="opt"><p class="opt-text mut" role="alert">{found}</p><Button onClick={() => setTurn(t => t + 1)}>{msg`Try again`}</Button></div></div>
        : words !== asking || !found ? <p class="mut after wait" role="status">{msg`Looking through the whole channel`}</p> : !shown.length && <p class="mut after" role="status">{msg`Nothing on this channel has “${asking}” in its title.`}</p>)}
      {others.length > 0 && <><h2 class="browse-more">{msg`Also found by YouTube`}</h2>{list(msg`Also found by YouTube`, others)}</>}
      {!wanted.length && rest.more && <div class="browse-next">{rest.why && <p class="bad" role="alert">{rest.why}</p>}<Button busy={rest.busy} onClick={() => { void rest.look() }}>{msg`Load more videos`}</Button></div>}
      {give}
    </>
  )
}

/** The Shorts of a channel, in a row that moves sideways, or only the switch that shows them. */
function Shorts({ got, show, flip, children }: { got: ReturnType<typeof usePages>; show: boolean; flip: (on: boolean) => void; children: (row: Ref<HTMLUListElement>, end: ComponentChildren) => ComponentChildren }) {
  const row = useRef<HTMLUListElement>(null), id = useId(), { list, more, busy, why, look } = got
  return (
    <section class="browse-shorts" aria-labelledby={id}>
      <div class="browse-head"><h2 id={id}>{msg`Shorts`}</h2><Switch label={msg`Show Shorts`} checked={show} onChange={flip} />{show && !!list?.length && <Sideways row={row} n={list.length} />}</div>
      {show && (list?.length ? children(row, more && <Button busy={busy} onClick={() => { void look() }}>{msg`Load more Shorts`}</Button>)
        : list ? <p class="mut">{msg`This channel has no Shorts.`}</p>
          : !why && <ul class="picklist upright scroll" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} class="wait"><div class="choice"><span class="pic" /></div></li>)}</ul>)}
      {show && why && <div class="opts"><div class="opt"><p class="opt-text mut" role="alert">{why}</p>{!list && <Button onClick={() => { void look() }}>{msg`Try again`}</Button>}</div></div>}
    </section>
  )
}
