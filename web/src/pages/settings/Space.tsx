/** What one's own videos take. */
import { useState } from 'preact/hooks'
import { thumbFor } from '../../data/dearrow'
import { useGet } from '../../data/get'
import { askForVideo } from '../../data/kept'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { bytes, ofSpace } from '../../lib/format'
import { LINE } from '../../lib/images'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import { Wave } from '../../ui/Progress'
import { toast } from '../../ui/Toast'
import { Section, Setting } from './Row'
import '../../video/picklist.css'
import { msg } from '../../lib/words'

interface Big { id: string; title: string; channel_name: string; part: number }
/** In bytes, and the most in GB; 0 is no limit. */
export interface Room { used: number; most: number; full: boolean }
interface Mine extends Room { videos: Big[] }

function Biggest({ videos, changed, onClose }: { videos: Big[]; changed: () => unknown; onClose: () => void }) {
  const { act, busy } = useAct(changed)
  const remove = async (v: Big) => {
    if (!await askForVideo(v).catch((e: Error) => { toast(msg`Could not remove the video: ${e.message}`, { kind: 'error' }) })) return
    void act(v.id, msg`Not removed`, async () => { await api(`/api/videos/${encodeURIComponent(v.id)}`, { method: 'DELETE' }); refreshNow() }, msg`Video removed`)
  }
  return (
    <Dialog open broad title={msg`What takes most`} onClose={onClose}>
      {videos.length ? <ul class="picklist biggest">{videos.map(v => (
        <li key={v.id}><div class="choice"><span class="pic"><img loading="lazy" src={thumbFor(v, LINE)} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /></span><span class="what"><span class="t2">{v.title}</span> <span class="mut">{[v.channel_name, bytes(v.part)].filter(Boolean).join(', ')}</span></span></div>
          <IconButton icon="delete" label={msg`Remove ${v.title}`} disabled={busy(v.id)} onClick={() => { void remove(v) }} /></li>
      ))}</ul> : <p class="mut">{msg`You have no videos left.`}</p>}
      <div class="dlg-acts"><Button kind="fill" onClick={onClose}>{msg`Done`}</Button></div>
    </Dialog>
  )
}

export function Space() {
  const got = useGet<Mine>('/api/me/space'), [open, setOpen] = useState(false)
  return (
    <Section name="your_space">
      <Loaded got={got} what={msg`Your space`}>{s => <>
        <div class="opt full"><div class="opt-text"><strong>{ofSpace(s.used, s.most)}</strong><p class="mut">{msg`A video that others have too counts only for your part.`}</p>{s.full && <p class="bad">{msg`Your space is full. New downloads wait until there is room.`}</p>}</div>{!!s.most && <Wave value={s.used / 1024 ** 3 / s.most * 100} label={msg`Your space in use`} />}</div>
        <Setting is="biggest"><Button disabled={!s.videos.length} onClick={() => setOpen(true)}>{msg`Show`}</Button></Setting>
        {open && <Biggest videos={s.videos} changed={got.reload} onClose={() => setOpen(false)} />}
      </>}</Loaded>
    </Section>
  )
}
