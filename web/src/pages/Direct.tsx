/** A video that is watched directly from YouTube, without downloading it first. */
import { useEffect, useMemo } from 'preact/hooks'
import { lookUp, titleFor } from '../data/dearrow'
import { channelById, settings } from '../data/library'
import { useOnce } from '../data/once'
import { direct } from '../direct/open'
import { asDirect, directAt, isHere, type Direct as Said, type Here } from '../direct/source'
import { pictureUrl } from '../lib/images'
import { Playback } from '../player/playback'
import { Player } from '../player/Player'
import type { Page } from '../shell/pages'
import { go, href } from '../shell/router'
import { Button } from '../ui/Button'
import { Empty } from '../ui/Empty'
import { About, Chapters, SponsorBox } from './watch/About'
import { By } from './watch/By'
import { Keep } from './watch/Keep'
import { More } from './watch/Side'
import { useTabs } from './watch/useTabs'
import './watch/watch.css'
import { msg } from '../lib/words'

export const Direct: Page = ({ route }) => { const id = route.page === 'youtube' ? route.id : ''; return <One key={id} id={id} /> }

function One({ id }: { id: string }) {
  const { got, error, again } = useOnce<Said | Here>(directAt(id)), d = got && !isHere(got) ? got : undefined, told = direct.value?.id === id ? direct.value : undefined
  const p = useMemo(() => new Playback(true), []), video = useMemo(() => d && asDirect(d), [d]), plays = !!d?.sizes.length, chapters = plays && p.chapters.value.length > 0, { shown, tabs } = useTabs(chapters)
  useEffect(() => { if (!got) return; if (isHere(got)) go({ page: 'watch', id }, { replace: true }); else { direct.value = got; lookUp(id) } }, [got])
  const name = video ? titleFor(video) : told?.title || msg`Video`, picture = pictureUrl(d?.thumbnail || told?.thumbnail)
  if (error !== undefined) return <>
    <header class="head"><h1 tabIndex={-1}>{name}</h1></header>
    <Empty icon="cloud_off" title={msg`This video can not be watched here`} text={error}>
      <Button kind="fill" onClick={again}>{msg`Try again`}</Button><a class="btn text" href={`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`} target="_blank" rel="noreferrer noopener">{msg`Open on YouTube`}</a>
    </Empty>
  </>
  return (
    <div class="watch">
      <div class="stage" style={{ ...(picture && { backgroundImage: `url("${picture}")` }), ...(settings.value.player_rounded === false && { borderRadius: 0 }) }}>
        {video && plays ? <Player p={p} video={video} /> : !d && <div class="busy-at"><i /></div>}
      </div>
      <div class="w-main">
        <h1 tabIndex={-1}>{name}</h1>
        {d ? <By v={d} to={channelById.value.has(d.channel_id) ? href({ page: 'feed', channel: d.channel_id }) : undefined}><div class="w-keep"><Keep d={d} /></div></By>
          : <p class="mut" role="status">{msg`Asking YouTube for this video. This can take a few seconds.`}</p>}
        {d && !plays && <p>{msg`YouTube has no picture of this video that every browser can play. Keep it, and UnTube downloads it.`}</p>}
        {d && tabs}
        {video && shown('about') && <div class="boxes"><About v={video} p={p} /><SponsorBox p={p} /></div>}
      </div>
      <aside class="w-side" aria-label={msg`Up next`}>
        {chapters && shown('chapters') && <Chapters p={p} />}
        {d && shown('next') && <More v={d} />}
      </aside>
    </div>
  )
}
