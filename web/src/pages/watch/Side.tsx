import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { listFor, type Query, type VideoList } from '../../data/list'
import type { Video } from '../../data/types'
import { some } from '../../lib/chance'
import { ago, views } from '../../lib/format'
import { Row } from '../../video/Row'
import { msg } from '../../lib/words'

/** The playlist being played, with the current video in view. */
export function Queue({ name, list, id, playlist }: { name: string; list: VideoList; id: string; playlist: string }) {
  const box = useRef<HTMLUListElement>(null), videos = list.videos.value, at = videos.findIndex(v => v.id === id)
  useLayoutEffect(() => { const b = box.current, row = b?.querySelector<HTMLElement>('[data-now]'); if (b && row) b.scrollTop = row.offsetTop - b.offsetTop - row.offsetHeight }, [id, at < 0])
  return (
    <section aria-label={name}><h2>{name}{at >= 0 && <span>{msg`, ${at + 1} of ${list.total.value}`}</span>}</h2>
      <ul class="list queue" ref={box}>{videos.map(v => <Row key={v.id} v={v} playlist={playlist} current={v.id === id} />)}</ul>
    </section>
  )
}

/** A few videos by chance, the same ones for as long as this video is open. */
function useSome(query: Query | null, n: number, id: string, not: (v: Video) => boolean): Video[] {
  const list = useMemo(() => query && listFor(query), [JSON.stringify(query)]), [chosen, setChosen] = useState<{ id: string; ids: string[] }>(), ready = list?.state.value === 'ready'
  useEffect(() => { if (list && list.state.peek() !== 'ready') void list.reload() }, [list])
  useEffect(() => { if (ready) setChosen({ id, ids: some(list!.videos.peek().filter(v => !v.ghost && v.id !== id && !not(v)), n).map(v => v.id) }) }, [id, ready, list])
  return list && chosen?.id === id ? chosen.ids.flatMap(x => list.videos.value.find(v => v.id === x && !v.ghost) ?? []) : []
}
export function More({ v }: { v: Pick<Video, 'id' | 'channel_id' | 'channel_name'> }) {
  const single = v.channel_id === 'uncategorized'
  const same = useSome(single ? null : { channel: v.channel_id }, 6, v.id, () => false), other = useSome({}, 8, v.id, x => !single && x.channel_id === v.channel_id)
  return <>
    {same.length > 0 && <section aria-label={msg`More from ${v.channel_name}`}><h2>{msg`More from ${v.channel_name}`}</h2><ul class="list">{same.map(x => <Row key={x.id} v={x} note={[views(x.view_count), ago(x.upload_date || x.downloaded_at)].filter(Boolean).join(', ')} />)}</ul></section>}
    {other.length > 0 && <section aria-label={msg`You may like`}><h2>{msg`You may like`}</h2><ul class="list">{other.map(x => <Row key={x.id} v={x} />)}</ul></section>}
  </>
}
