/** What is in the bin: videos that nobody has any more. Not whose they were. */
import { useGet } from '../../data/get'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { bytes, count, leaves } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import '../../video/picklist.css'

interface InBin { id: string; title: string; channel: string; size: number; goes: string }
interface Deleted { deleted: number; /** Still in there. */ left: number }

/** A picture that admins may see here although the video is not in their own list. */
export const Picture = ({ of }: { of: { id: string } }) => <span class="pic small-pic"><img src={`/api/admin/videos/${encodeURIComponent(of.id)}/thumb`} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /></span>

export function Bin({ changed, onClose }: { changed: () => unknown; onClose: () => void }) {
  const got = useGet<InBin[]>('/api/admin/bin'), { act, busy } = useAct(() => { void got.reload(); void changed() }), all = got.data.value ?? [], at = (v: InBin) => `/api/admin/bin/${encodeURIComponent(v.id)}`
  const take = (v: InBin) => { void act(v.id, 'Not taken', async () => { await api(at(v), { method: 'POST' }); refreshNow() }, 'In your videos now') }
  const remove = async (v: InBin) => {
    if (await confirm({ title: 'Delete it now?', text: `${v.title}\nTo get it back it has to be downloaded again.`, action: 'Delete now', danger: true })) void act(v.id, 'Not deleted', () => api<Deleted>(at(v), { method: 'DELETE' }), r => r.deleted ? 'Deleted' : 'Somebody is watching it. It goes later.')
  }
  const empty = async () => {
    if (await confirm({ title: 'Empty the bin?', text: `${count(all.length, 'video', 'videos')}, ${bytes(all.reduce((n, v) => n + v.size, 0))}. This cannot be undone.`, action: 'Empty the bin', danger: true })) void act('all', 'Not emptied', () => api<Deleted>('/api/admin/bin', { method: 'DELETE' }), r => r.left ? `${count(r.deleted, 'video', 'videos')} deleted. ${r.left} ${r.left === 1 ? 'is' : 'are'} being watched and ${r.left === 1 ? 'goes' : 'go'} later.` : 'The bin is empty')
  }
  return (
    <Dialog open broad title="In the bin" onClose={onClose}>
      <Loaded got={got} what="The bin">{all => all.length ? <>
        <p class="mut">Nobody has these any more. Take one, and it is in your videos without a download.</p>
        <ul class="picklist in-bin">{all.map(v => (
          <li key={v.id}><div class="choice"><Picture of={v} /><span class="what"><span class="t2">{v.title}</span><span class="mut">{v.channel && `${v.channel}, `}{bytes(v.size)}, goes {leaves(v.goes)}</span></span></div>
            <Button aria-label={`Take ${v.title}`} busy={busy(v.id)} onClick={() => take(v)}>Take</Button><IconButton icon="delete" label={`Delete ${v.title} now`} disabled={busy(v.id)} onClick={() => { void remove(v) }} /></li>
        ))}</ul>
      </> : <p class="mut">The bin is empty.</p>}</Loaded>
      <div class="dlg-acts">{all.length > 0 && <Button kind="danger" busy={busy('all')} onClick={() => { void empty() }}>Empty the bin</Button>}<Button kind="fill" onClick={onClose}>Done</Button></div>
    </Dialog>
  )
}
