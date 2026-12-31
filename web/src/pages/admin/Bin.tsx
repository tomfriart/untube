/** What is in the bin: videos that nobody has any more. Not whose they were. */
import { useGet } from '../../data/get'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { bytes, count, leaves } from '../../lib/format'
import { LINE, sized } from '../../lib/images'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import '../../video/picklist.css'
import { msg } from '../../lib/words'

interface InBin { id: string; title: string; channel: string; size: number; goes: string }
interface Deleted { deleted: number; /** Still in there. */ left: number }

/** A picture that admins may see here although the video is not in their own list. */
export const Picture = ({ of }: { of: { id: string } }) => <span class="pic small-pic"><img loading="lazy" src={sized(`/api/admin/videos/${encodeURIComponent(of.id)}/thumb`, LINE)} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /></span>

export function Bin({ changed, onClose }: { changed: () => unknown; onClose: () => void }) {
  const got = useGet<InBin[]>('/api/admin/bin'), { act, busy } = useAct(() => { void got.reload(); void changed() }), all = got.data.value ?? [], at = (v: InBin) => `/api/admin/bin/${encodeURIComponent(v.id)}`
  const take = (v: InBin) => { void act(v.id, msg`Not taken`, async () => { await api(at(v), { method: 'POST' }); refreshNow() }, msg`In your videos now`) }
  const remove = async (v: InBin) => {
    if (await confirm({ title: msg`Delete it now?`, text: msg`${v.title}\nTo get it back it has to be downloaded again.`, action: msg`Delete now`, danger: true })) void act(v.id, msg`Not deleted`, () => api<Deleted>(at(v), { method: 'DELETE' }), r => r.deleted ? msg`Deleted` : msg`Somebody is watching it. It goes later.`)
  }
  const empty = async () => {
    if (await confirm({ title: msg`Empty the bin?`, text: msg`${count(all.length, msg`video`, msg`videos`)}, ${bytes(all.reduce((n, v) => n + v.size, 0))}. This cannot be undone.`, action: msg`Empty the bin`, danger: true })) void act('all', msg`Not emptied`, () => api<Deleted>('/api/admin/bin', { method: 'DELETE' }), r => r.left ? msg`${count(r.deleted, msg`video`, msg`videos`)} deleted.` + ' ' + (r.left === 1 ? msg`${r.left} is being watched and goes later.` : msg`${r.left} are being watched and go later.`) : msg`The bin is empty`)
  }
  return (
    <Dialog open broad title={msg`In the bin`} onClose={onClose}>
      <Loaded got={got} what={msg`The bin`}>{all => all.length ? <>
        <p class="mut">{msg`Nobody has these any more. Take one, and it is in your videos without a download.`}</p>
        <ul class="picklist in-bin">{all.map(v => (
          <li key={v.id}><div class="choice"><Picture of={v} /><span class="what"><span class="t2">{v.title}</span><span class="mut">{v.channel && `${v.channel}, `}{bytes(v.size)}{msg`, goes ${leaves(v.goes)}`}</span></span></div>
            <Button aria-label={msg`Take ${v.title}`} busy={busy(v.id)} onClick={() => take(v)}>{msg`Take`}</Button><IconButton icon="delete" label={msg`Delete ${v.title} now`} disabled={busy(v.id)} onClick={() => { void remove(v) }} /></li>
        ))}</ul>
      </> : <p class="mut">{msg`The bin is empty.`}</p>}</Loaded>
      <div class="dlg-acts">{all.length > 0 && <Button kind="danger" busy={busy('all')} onClick={() => { void empty() }}>{msg`Empty the bin`}</Button>}<Button kind="fill" onClick={onClose}>{msg`Done`}</Button></div>
    </Dialog>
  )
}
