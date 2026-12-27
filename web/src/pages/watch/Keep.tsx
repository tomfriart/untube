import { useEffect, useState } from 'preact/hooks'
import { channelById, downloads, topics } from '../../data/library'
import { refreshNow } from '../../data/sync'
import type { VideoDetails } from '../../data/types'
import type { Direct } from '../../direct/source'
import { api } from '../../lib/api'
import { go, href } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Wave } from '../../ui/Progress'
import { toast } from '../../ui/Toast'
import { msg } from '../../lib/words'

/** To have a video of YouTube among one's own: it is downloaded, also while it plays. Then it says where it is. */
export function Keep({ d }: { d: Direct }) {
  const [wanted, setWanted] = useState(false), [there, setThere] = useState(false), [busy, setBusy] = useState(false)
  const going = downloads.value.find(x => x.id === d.id), changed = topics.value.videos, mine = () => api<VideoDetails>(`/api/watch/${encodeURIComponent(d.id)}`).then(v => !v.ghost, () => false)
  useEffect(() => { if (going) setWanted(true) }, [!going])
  useEffect(() => {
    if (!wanted || there) return undefined
    let asked = true
    void mine().then(yes => { if (asked && yes) setThere(true) })
    return () => { asked = false }
  }, [wanted, there, changed, !going])
  const keep = async () => {
    const channel_id = channelById.peek().get(d.channel_id)?.id
    setBusy(true)
    try {
      const { queued } = channel_id ? await api<{ queued: number }>('/api/videos/download', { method: 'POST', json: { video_ids: [d.id], channel_id } })
        : { ...await api<object>('/api/downloads/oneoff', { method: 'POST', json: { url: `https://www.youtube.com/watch?v=${d.id}` } }), queued: 1 }
      if (queued || await mine()) { setWanted(true); refreshNow() }
      else toast(msg`Not kept: UnTube left this video out before. The list of skipped videos says why.`, { kind: 'error', action: [msg`Look`, () => go({ page: 'settings', tab: 'channels', at: 'skipped' })] })
    } catch (e) { toast(msg`Not kept: ${(e as Error).message}`, { kind: 'error' }) }
    setBusy(false)
  }
  if (there) return <Button kind="tonal" icon="check" href={href({ page: 'watch', id: d.id })}>{msg`In your videos`}</Button>
  if (wanted || going) return (
    <div class="w-keeps"><span class="mut" role="status">{going?.status === 'downloading' ? msg`Downloading, ${going.progress}%` : msg`On its way to your videos`}</span>
      {going?.status === 'downloading' && <Wave value={going.progress} running label={msg`Download of ${d.title}`} />}</div>
  )
  return <Button kind="fill" icon="download" busy={busy} onClick={() => { void keep() }}>{msg`Keep it`}</Button>
}
