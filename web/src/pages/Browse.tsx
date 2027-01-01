/** Everything on a channel, to download older videos by hand. */
import { useState } from 'preact/hooks'
import { toldAsked } from '../data/actions'
import { channelById, downloads, loaded } from '../data/library'
import { rights } from '../data/me'
import { watchNow } from '../direct/open'
import { api, type ApiError } from '../lib/api'
import { count, num } from '../lib/format'
import type { Page } from '../shell/pages'
import { back, PageHead } from '../shell/PageHead'
import { go, href } from '../shell/router'
import { Button, IconButton } from '../ui/Button'
import { Empty } from '../ui/Empty'
import { toast } from '../ui/Toast'
import { gone } from '../video/Card'
import { OnYouTube, type Found, type Status } from '../video/OnYouTube'
import { msg } from '../lib/words'

const nameOf = (s: Status): string | undefined => ({ downloaded: msg`Downloaded`, downloading: msg`Downloading`, asked: rights().asks ? msg`Asked` : msg`Waiting` } as Partial<Record<Status, string>>)[s]
/** Questions at a time, as on the server. */
const AT_ONCE = 10
/** So long before the same is asked again, when no answer came. */
const AGAIN = 1000

interface Sent { queued: number; asked?: number }
/** All in one go: the server goes on with it, also when somebody leaves. An iPhone drops the answer for an app that is not on the screen; what was added already is not added twice. */
async function send(json: { video_ids: string[]; channel_id: string }) {
  const post = () => api<Sent>('/api/videos/download', { method: 'POST', json, keepalive: true })
  try { return await post() } catch (e) {
    if ((e as ApiError).status !== 0) throw e
    await new Promise<void>(back => { const look = () => { if (document.visibilityState === 'hidden') return; document.removeEventListener('visibilitychange', look); setTimeout(back, AGAIN) }; document.addEventListener('visibilitychange', look); look() })
    return post()
  }
}

export const Browse: Page = ({ route }) => {
  const id = route.page === 'browse' ? route.channel : '', channel = channelById.value.get(id)
  if (loaded.value && !channel) return <><PageHead title={msg`Channel`} /><Empty icon="subscriptions" title={msg`This channel is not here`} text={msg`It may have been removed.`}><Button kind="fill" href={href({ page: 'feed' })}>{msg`To the feed`}</Button></Empty></>
  return <>
    <PageHead title={channel?.name || id} lead={back({ page: 'library' })}><Button icon="video_library" href={href({ page: 'feed', channel: id })}>{msg`Downloaded videos`}</Button></PageHead>
    <Mine key={id} id={id} />
  </>
}

function Mine({ id }: { id: string }) {
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set()), { asks } = rights(), going = new Set(downloads.value.map(d => d.id))
  const download = async (videos: Found[]) => {
    const chosen = videos.map(v => v.id), { queued, asked: waits = 0 } = await send({ video_ids: chosen, channel_id: id }), left = chosen.length - queued - waits
    setAsked(a => new Set([...a, ...chosen]))
    const coming = !queued ? '' : queued === 1 ? msg`, ${num(queued)} is waiting to be downloaded` : msg`, ${num(queued)} are waiting to be downloaded`, skipped = !left ? '' : left === 1 ? msg`, ${num(left)} was skipped before` : msg`, ${num(left)} were skipped before`
    if (waits) toldAsked(`${msg`Asked for ${count(waits, msg`video`, msg`videos`)}`}${coming}. ${waits === 1 ? msg`You see the answer under Channels.` : msg`You see the answers under Channels.`}`)
    else toast((queued === 1 ? msg`${num(queued)} video is waiting to be downloaded` : msg`${num(queued)} videos are waiting to be downloaded`) + skipped)
  }
  return <OnYouTube at={`/api/channels/${encodeURIComponent(id)}/browse`} all={!asks} most={asks ? AT_ONCE : undefined} plainOnly={id === 'uncategorized'} send={download}
    now={v => ({ ...v, status: going.has(v.id) ? 'downloading' : asked.has(v.id) ? 'asked' : v.status })} fixed={v => v.status !== 'available' && v.status !== 'deleted'}
    tag={v => { const name = v.status === 'deleted' ? gone() : nameOf(v.status), here = v.status === 'downloaded'; return <>{name && <span class={`browse-tag ${v.status}`}>{name}</span>}
      {(here || !asks) && <IconButton icon="play_arrow" label={msg`Watch ${v.title}`} onClick={() => { if (here) go({ page: 'watch', id: v.id }); else watchNow(v) }} />}</> }}
    some={(shown, free) => [msg`${shown.filter(v => v.status === 'downloaded').length} downloaded`, msg`${free.length} available`].join(', ')}
    sends={n => `${asks ? msg`Ask for` : msg`Download`} ${count(n, msg`video`, msg`videos`)}`} />
}
