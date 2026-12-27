import { useEffect, useState } from 'preact/hooks'
import { createPlaylist, toldAsked } from '../data/actions'
import { refreshNow } from '../data/sync'
import type { Channel } from '../data/types'
import { rights } from '../data/me'
import { watchNow } from '../direct/open'
import { api, ApiError } from '../lib/api'
import { count } from '../lib/format'
import { go } from '../shell/router'
import { Amount } from '../ui/Amount'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { ButtonGroup } from '../ui/ButtonGroup'
import { Dialog } from '../ui/Dialog'
import { MORE } from '../ui/more'
import { Switch } from '../ui/Switch'
import { toast } from '../ui/Toast'
import { Told } from '../ui/Told'
import { adding } from './AddButton'
import { Choose } from './Choose'
import { readLink } from './link'
import { msg, NUMBERS } from '../lib/words'

const close = () => { adding.value = '' }
export const AddDialog = () => adding.value === 'choose' ? <Choose /> : adding.value === 'playlist' ? <NewPlaylist /> : <AddLink />

const NOT_YET = { channel: msg`An admin says whether it comes, and whether with all its videos or only new ones.`, video: msg`An admin looks at it first, unless it is on the server already.` }
const HINTS = {
  channel: { none: msg`Paste the link of a channel, or a name such as @slowrails.`, other: msg`This is not a YouTube link to a channel.`, playlist: msg`This is a link to a playlist, not to a channel.`, video: msg`This is a link to a single video.`, channel: msg`Its new videos are downloaded by themselves from now on.` },
  video: { none: msg`Paste the link of a video on YouTube.`, other: msg`This is not a YouTube link to a video.`, playlist: msg`This is a link to a playlist, not to a video.`, video: msg`Download it, or watch it directly from YouTube.`, channel: msg`This is a link to a channel.` },
}
/** A channel that is on this server: how many of its videos one can have at once, or that one follows it already. */
interface Here extends Pick<Channel, 'id' | 'name' | 'thumbnail'> { url: string; there: number; mine?: boolean }
type Take = 'there' | 'new' | 'older'

/** What this server knows of the channel behind a link. Only once people sign in: alone everything here is one's own. */
function useHere(url: string) {
  const [here, setHere] = useState<Here>(), known = here?.url === url ? here : undefined
  useEffect(() => {
    if (!url || known || !rights().several) return
    const stop = new AbortController(), wait = setTimeout(() => api<Omit<Here, 'url'>>(`/api/channels/look?url=${encodeURIComponent(url)}`, { signal: stop.signal }).then(c => { if (c.id) setHere({ ...c, url }) }, () => { /* the server says it again when the channel is added */ }), 250)
    return () => { clearTimeout(wait); stop.abort() }
  }, [url])
  return [known, setHere] as const
}

function AddLink() {
  const what = adding.value === 'video' ? 'video' : 'channel', other = what === 'video' ? 'channel' : 'video'
  const [text, setText] = useState(''), [mode, setMode] = useState<'all' | 'latest'>('latest'), [days, setDays] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [take, setTake] = useState<Take>('there')
  const link = readLink(text), right = link.kind === what, [here, setHere] = useHere(what === 'channel' && right && 'url' in link ? link.url : ''), choice = !!here && !here.mine
  const { asks, all, kids } = rights(), [inFeed, setInFeed] = useState(true), old = choice ? take === 'older' : mode === 'all'
  const add = async (e: Event) => {
    e.preventDefault()
    if (busy || !right || !('url' in link) || here?.mine) return
    setBusy(true); setError('')
    try {
      if (what === 'video') {
        const d = await api<{ title?: string; video_id: string; there?: boolean; asked?: boolean }>('/api/downloads/oneoff', { method: 'POST', json: { url: link.url } }), title = d.title ? `: ${d.title}` : ''
        if (d.asked) toldAsked()
        else if (d.there) toast(msg`In your feed now${title}`, { action: [msg`Watch`, () => go({ page: 'watch', id: d.video_id })] })
        else toast(msg`Download started${title}`)
      } else {
        const max_days_old = old ? days : 0
        const c = await api<Channel & { taken?: number; asked?: boolean }>('/api/channels', { method: 'POST', json: { ...(here ? { url: `https://www.youtube.com/channel/${here.id}`, take } : { url: link.url, download_mode: mode }), max_days_old, ...(!inFeed && { in_feed: false }) } })
        if (c.asked && !c.id) toldAsked()
        else toast(msg`${c.name || msg`Channel`} added${c.taken ? msg`, with ${count(c.taken, msg`video`, msg`videos`)}` : ''}${c.asked ? msg`. Asked for the older ones.` : ''}`, { action: [msg`Open`, () => go({ page: 'feed', channel: c.id })] })
      }
      refreshNow()
      close()
    } catch (e) {
      const { there, channel } = e instanceof ApiError ? e.more : {}
      if (there && channel) setHere({ ...channel, there, url: link.url }) // only YouTube knew which channel this link stands for
      else setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Dialog open title={what === 'video' ? msg`Download a video` : msg`Add a channel`} onClose={close}>
      <form class="stack" onSubmit={add} style={{ gap: '16px' }}>
        <label class="stack"><span class="lbl">{what === 'video' ? msg`Link to the video` : msg`Link to the channel`}</span><input class="field" data-first inputMode="url" autocomplete="off" spellcheck={false} value={text} placeholder={what === 'video' ? 'https://www.youtube.com/watch?v=' : 'https://www.youtube.com/@slowrails'} aria-describedby="add-hint" onInput={e => { setText(e.currentTarget.value); setError('') }} /></label>
        {choice && !error ? <div class="with" id="add-hint"><Avatar id={here.id} name={here.name} {...(here.thumbnail && { src: here.thumbnail })} size={56} /><strong>{here.name}</strong></div>
          : <p id="add-hint" class={error ? 'bad' : 'mut'} role={error ? 'alert' : undefined}>{error || (here ? msg`${here.name} is one of your channels already.` : asks && right ? NOT_YET[what] : HINTS[what][link.kind])}</p>}
        {here?.mine && <Button kind="tonal" class="start" onClick={() => { close(); go({ page: 'feed', channel: here.id }) }}>{msg`Open it`}</Button>}
        {choice && <Told icon={MORE.check_circle} title={msg`Already on this server`}>{count(here.there, msg`video is`, msg`videos are`)}{' '}{msg`ready for you now, without a download.`}</Told>}
        {link.kind === other && <Button kind="tonal" class="start" onClick={() => { adding.value = other }}>{other === 'video' ? msg`Download this video instead` : msg`Add this channel instead`}</Button>}
        {what === 'channel' && <>
          {choice ? <div class="stack fits"><span class="lbl">{msg`Which videos`}</span><ButtonGroup label={msg`Which videos`} value={take} options={[['there', here.there === 1 ? msg`This one` : msg`All ${here.there.toLocaleString(NUMBERS)}`], ['new', msg`Only new ones`], ...(all || asks ? [['older', msg`Older too`]] as const : [])]} onChange={setTake} /></div>
            : all && <div class="stack"><span class="lbl">{msg`Download`}</span><ButtonGroup label={msg`Download`} value={mode} options={[['latest', msg`Only the latest`], ['all', msg`All videos`]]} onChange={setMode} /></div>}
          {asks ? choice && old && <p class="mut">{msg`An admin looks at the older ones first.`}</p> : old && <div class="stack"><span class="lbl">{msg`Not older than`}</span><Amount label={msg`Not older than`} value={days} max={9999} step={10} unit={[msg`day`, msg`days`]} none={msg`No limit`} onChange={setDays} /></div>}
          {kids && <div class="with"><div class="opt-text"><strong>{msg`In my feed`}</strong><p class="mut">{msg`Turn it off when it is only for a child.`}</p></div><Switch label={msg`In my feed`} checked={inFeed} onChange={setInFeed} /></div>}
        </>}
        <div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Cancel`}</Button>
          {what === 'video' && !asks && <Button kind="tonal" disabled={link.kind !== 'video' || busy} onClick={() => { if (link.kind === 'video') { close(); watchNow({ id: link.id, title: '' }) } }}>{msg`Watch now`}</Button>}
          <Button kind="fill" type="submit" busy={busy} disabled={!right || !!here?.mine}>{busy ? msg`One moment` : asks && !here ? msg`Ask` : what === 'video' ? msg`Download` : msg`Add`}</Button></div>
      </form>
    </Dialog>
  )
}

function NewPlaylist() {
  const [name, setName] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const create = async (e: Event) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const p = await createPlaylist(name.trim(), text.trim())
    setBusy(false)
    if (p) { close(); go({ page: 'playlist', id: p.id }) }
  }
  return (
    <Dialog open title={msg`New playlist`} onClose={close}>
      <form class="stack" onSubmit={create}>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" data-first value={name} maxLength={200} onInput={e => setName(e.currentTarget.value)} /></label>
        <label class="stack"><span class="lbl">{msg`Description (optional)`}</span><input class="field" value={text} onInput={e => setText(e.currentTarget.value)} /></label>
        <div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>{msg`Create`}</Button></div>
      </form>
    </Dialog>
  )
}
