import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import type { VideoList } from '../data/list'
import { count } from '../lib/format'
import { PageHead } from '../shell/PageHead'
import { Button } from '../ui/Button'
import { Failed } from '../ui/Empty'
import { Card, type Place } from './Card'
import { Grid, Waiting } from './Grid'
import { msg, NUMBERS } from '../lib/words'

/** Loads the next page before the end is reached. */
export function End({ list }: { list: VideoList }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const see = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) void list.more() }, { root: end.current!.closest('.page'), rootMargin: '0px 0px 1400px 0px' })
    see.observe(end.current!)
    return () => see.disconnect()
  }, [list, list.videos.value.length])
  return <div class="end" ref={end}><Button busy={list.adding.value} onClick={() => { void list.more() }}>{msg`Load more`}</Button><span class="mut">{msg`${list.videos.value.length.toLocaleString(NUMBERS)} of ${count(list.total.value, msg`video`, msg`videos`)}`}</span></div>
}
export const NotLoaded = ({ list, what }: { list: VideoList; what: string }) => <Failed what={what} retry={<Button kind="fill" onClick={() => { void list.reload() }}>{msg`Try again`}</Button>} />

/** A page that is only a list of cards. */
export function ListPage({ title, lead, list, place, empty }: { title: string; /** An arrow back. */ lead?: ComponentChildren; list: VideoList; place: Place; empty: ComponentChildren }) {
  const state = list.state.value, videos = list.videos.value
  return (
    <>
      <PageHead title={title} lead={lead} {...(state === 'ready' && videos.length > 0 && { note: count(list.total.value, msg`video`, msg`videos`) })} />
      {state === 'loading' ? <Waiting /> : state === 'failed' ? <NotLoaded list={list} what={title} /> : !videos.length ? empty : <>
        <Grid label={title}>{videos.map(v => <Card key={v.id} v={v} place={place} />)}</Grid>
        {list.hasMore && <End list={list} />}
      </>}
    </>
  )
}
