/** Choosing which videos of a channel a child has. */
import { useState } from 'preact/hooks'
import { count } from '../../lib/format'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { PickList } from '../../video/PickList'
import type { Child } from './Child'

export interface ToPick { id: string; title: string; duration: number; /** For 18 and over. */ adult: boolean; /** Whether the child has it, or it waits for an answer. */ there: boolean; waits: boolean }

export function Pick({ child, channel, videos, onDone, onClose }: { child: Child; channel: string; videos: ToPick[]; onDone: (picked: string[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(videos.filter(v => v.there).map(v => v.id)))
  const flip = (id: string) => setPicked(was => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now })
  // A picture of one's own, or of what only the child has.
  const shown = videos.map(v => ({ ...v, thumbnail: v.there || v.waits ? `/api/children/${child.id}/videos/${encodeURIComponent(v.id)}/thumb` : `/api/videos/${encodeURIComponent(v.id)}/thumb` }))
  return (
    <Dialog open broad title={`Choose from ${channel}`} onClose={onClose}>
      <p class="mut">What comes from now on waits until you looked at it.</p>
      <div class="pair"><strong class="grow">{videos.length ? count(videos.length, 'video', 'videos') : 'No videos yet'}</strong>{videos.length > 0 && <><Button kind="text" onClick={() => setPicked(new Set(videos.map(v => v.id)))}>All</Button><Button kind="text" onClick={() => setPicked(new Set())}>None</Button></>}</div>
      <PickList label={channel} videos={shown} picked={picked} flip={flip} after={v => (v.adult || v.waits) && <span class="mut">{v.adult ? '18 and over' : 'Waits for you'}</span>} />
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>Cancel</Button><Button kind="fill" onClick={() => onDone(videos.filter(v => picked.has(v.id)).map(v => v.id))}>{picked.size ? `Show ${count(picked.size, 'video', 'videos')}` : 'Show none'}</Button></div>
    </Dialog>
  )
}
