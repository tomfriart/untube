/** Sends a video to somebody who uses this UnTube too. */
import { useState } from 'preact/hooks'
import { sending } from '../data/actions'
import { useGet } from '../data/get'
import { titleFor } from '../data/dearrow'
import { others } from '../data/me'
import type { Child } from '../pages/child/Child'
import type { Video } from '../data/types'
import { api } from '../lib/api'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Face } from '../ui/Face'
import { radioKeys } from '../ui/radio'
import { Select } from '../ui/Select'
import { toast } from '../ui/Toast'
import { Length, Thumb } from './Card'
import './send.css'

const close = () => { sending.value = null }
export function SendDialog() {
  const v = sending.value
  return v && <Send key={v.id} v={v} />
}
function Send({ v }: { v: Video }) {
  const people = others(), [to, setTo] = useState(people[0]?.id), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  // A child gets no letters: it finds the video itself.
  const who = people.find(p => p.id === to), child = who?.role === 'child', radio = radioKeys(people.map(p => p.id), to, setTo)
  // A child can have channels that were made for it.
  const own = useGet<Child>(child ? `/api/children/${who.id}` : null).data.value?.own ?? [], [put, setPut] = useState(''), into = own.find(o => String(o.id) === put)
  const send = async (e: Event) => {
    e.preventDefault()
    if (busy || !who) return
    setBusy(true); setError('')
    try {
      if (into) await api(`/api/children/${who.id}/videos`, { method: 'POST', json: { video: v.id, own: into.id } })
      else await api(`/api/videos/${encodeURIComponent(v.id)}/send`, { method: 'POST', json: { to, note: child ? '' : note.trim() } })
      toast(into ? `Now in ${into.name} of ${who.name}` : `Sent to ${who.name}`)
      close()
    } catch (e) { setError(`Not sent: ${(e as Error).message}`); setBusy(false) }
  }
  return (
    <Dialog open title="Send to" onClose={close}>
      <form class="stack" onSubmit={send} style={{ gap: '16px' }}>
        <div class="with picked"><span class="th"><Thumb v={v} /><Length s={v.duration} /></span><strong>{titleFor(v)}</strong></div>
        <div class="pick-who" role="radiogroup" aria-label="Send to">{people.map((p, i) => <button key={p.id} {...radio(p.id, i)} data-first={p.id === to ? '' : undefined}><Face who={p} size={56} /><span>{p.name}</span></button>)}</div>
        {!child && <label class="stack"><span class="lbl">A note (optional)</span><input class="field" value={note} maxLength={200} autocomplete="off" aria-describedby="send-hint" onInput={e => setNote(e.currentTarget.value)} /></label>}
        {own.length > 0 && <div class="send-into"><span class="lbl">In a channel</span><Select label="In a channel" value={into ? put : ''} options={[['', 'None'], ...own.map(o => [String(o.id), o.name] as const)]} onChange={setPut} /></div>}
        <p id="send-hint" class={error ? 'bad' : 'mut'} role={error ? 'alert' : undefined}>{error || (who && (child ? `${who.name} finds it on the hill, with your name on it.` : `It is on the server already, so ${who.name} can watch it right away.`))}</p>
        <div class="dlg-acts"><Button kind="text" onClick={close}>Cancel</Button><Button kind="fill" type="submit" icon="send" busy={busy} disabled={!who}>Send</Button></div>
      </form>
    </Dialog>
  )
}
