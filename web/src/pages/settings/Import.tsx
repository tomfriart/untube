/** Shows what is in a playlist or on a channel, and downloads what is chosen. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { count, num } from '../../lib/format'
import { Amount } from '../../ui/Amount'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { toast } from '../../ui/Toast'
import { PickList, type Pickable } from '../../video/PickList'
import { msg } from '../../lib/words'

interface Found { title: string; videos: Pickable[] }

export function Import({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState(''), [limit, setLimit] = useState(50), [list, setList] = useState<Found | null>(null), [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<'' | 'look' | 'take'>(''), [error, setError] = useState(''), stop = useRef(new AbortController())
  useEffect(() => () => stop.current.abort(), [])
  const all = () => new Set(list?.videos.map(v => v.id)), flip = (id: string) => setPicked(p => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n })

  const ask = async (what: 'look' | 'take', job: () => Promise<void>) => {
    setBusy(what); setError('')
    try { await job() } catch (e) { if (stop.current.signal.aborted) return; setError((e as Error).message) }
    setBusy('')
  }
  const look = (e: Event) => {
    e.preventDefault()
    if (!busy && url.trim()) void ask('look', async () => {
      setList(null)
      const got = await api<Found>('/api/playlists/import/preview', { method: 'POST', json: { url: url.trim(), limit }, signal: stop.current.signal })
      setList(got); setPicked(new Set(got.videos.map(v => v.id)))
    })
  }
  const take = () => ask('take', async () => {
    const got = await api<{ queued: number; skipped: number }>('/api/playlists/import', { method: 'POST', json: { videos: list!.videos.filter(v => picked.has(v.id)) } })
    toast((got.queued === 1 ? msg`${num(got.queued)} video is waiting to be downloaded` : msg`${num(got.queued)} videos are waiting to be downloaded`) + (!got.skipped ? '' : got.skipped === 1 ? msg`, ${num(got.skipped)} was already known or too long` : msg`, ${num(got.skipped)} were already known or too long`))
    refreshNow()
    onClose()
  })
  return (
    <Dialog open broad title={msg`Import a playlist or channel`} onClose={onClose}>
      <form class="stack" onSubmit={look}>
        <label class="stack"><span class="lbl">{msg`Link`}</span><input class="field" data-first inputMode="url" autocomplete="off" spellcheck={false} value={url} placeholder="https://www.youtube.com/playlist?list=" onInput={e => setUrl(e.currentTarget.value)} /></label>
        <div class="pair"><span class="lbl">{msg`At most`}</span><Amount label={msg`At most`} value={limit} min={1} max={100} step={10} unit={[msg`video`, msg`videos`]} onChange={setLimit} /><Button kind={list ? 'soft' : 'fill'} type="submit" busy={busy === 'look'} disabled={!url.trim()}>{busy === 'look' ? msg`Looking` : msg`Look`}</Button></div>
        {error && <p class="bad" role="alert">{error}</p>}
      </form>
      {list && <>
        <div class="pair"><strong class="grow">{list.title}</strong><Button kind="text" onClick={() => setPicked(all())}>{msg`All`}</Button><Button kind="text" onClick={() => setPicked(new Set())}>{msg`None`}</Button></div>
        {list.videos.length ? <PickList label={list.title} videos={list.videos} picked={picked} flip={flip} /> : <p class="mut">{msg`There are no videos in it.`}</p>}
      </>}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" icon="download" busy={busy === 'take'} disabled={!list || !picked.size || !!busy} onClick={() => { void take() }}>{picked.size && list ? msg`Download ${count(picked.size, msg`video`, msg`videos`)}` : msg`Download`}</Button></div>
    </Dialog>
  )
}
