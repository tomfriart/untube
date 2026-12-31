/** Sends a video to somebody who uses this UnTube too. */
import { useState } from 'preact/hooks'
import { sending } from '../data/actions'
import { useGet } from '../data/get'
import { titleFor } from '../data/dearrow'
import { others } from '../data/me'
import type { Child } from '../pages/child/Child'
import type { Video } from '../data/types'
import { api } from '../lib/api'
import { LINE } from '../lib/images'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Face } from '../ui/Face'
import { radioKeys } from '../ui/radio'
import { Select } from '../ui/Select'
import { toast } from '../ui/Toast'
import { Length, Thumb } from './Card'
import './send.css'
import { msg } from '../lib/words'

const close = () => { sending.value = null }
export function SendDialog() {
  const v = sending.value
  return v && <Send key={v.id} v={v} />
}
function Send({ v }: { v: Video }) {
  const people = others(), [to, setTo] = useState(people[0]?.id), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  // A child gets no letters: it finds the video itself.
  const who = people.find(p => p.id === to), child = who?.role === 'child', radio = radioKeys(people.map(p => p.id), to, setTo)
  // It can go in one of the channels of the child: made for it, or of YouTube.
  const its = useGet<Child>(child ? `/api/children/${who.id}` : null).data.value, own = [...its?.own ?? [], ...(its?.channels ?? []).filter(c => c.how !== 'no')], [put, setPut] = useState(''), into = own.find(o => String(o.id) === put)
  const send = async (e: Event) => {
    e.preventDefault()
    if (busy || !who) return
    setBusy(true); setError('')
    try {
      if (into) await api(`/api/children/${who.id}/videos`, { method: 'POST', json: { video: v.id, [typeof into.id === 'string' ? 'under' : 'own']: into.id } })
      else await api(`/api/videos/${encodeURIComponent(v.id)}/send`, { method: 'POST', json: { to, note: child ? '' : note.trim() } })
      toast(into ? msg`Now in ${into.name} of ${who.name}` : msg`Sent to ${who.name}`)
      close()
    } catch (e) { setError(msg`Not sent: ${(e as Error).message}`); setBusy(false) }
  }
  return (
    <Dialog open title={msg`Send to`} onClose={close}>
      <form class="stack" onSubmit={send} style={{ gap: '16px' }}>
        <div class="with picked"><span class="th"><Thumb v={v} w={LINE} /><Length s={v.duration} /></span><strong>{titleFor(v)}</strong></div>
        <div class="pick-who" role="radiogroup" aria-label={msg`Send to`}>{people.map((p, i) => <button key={p.id} {...radio(p.id, i)} data-first={p.id === to ? '' : undefined}><Face who={p} size={56} /><span>{p.name}</span></button>)}</div>
        {!child && <label class="stack"><span class="lbl">{msg`A note (optional)`}</span><input class="field" value={note} maxLength={200} autocomplete="off" aria-describedby="send-hint" onInput={e => setNote(e.currentTarget.value)} /></label>}
        {own.length > 0 && <div class="send-into"><span class="lbl">{msg`In a channel`}</span><Select label={msg`In a channel`} value={into ? put : ''} options={[['', msg`None`], ...own.map(o => [String(o.id), o.name] as const)]} onChange={setPut} /></div>}
        <p id="send-hint" class={error ? 'bad' : 'mut'} role={error ? 'alert' : undefined}>{error || (who && (child ? msg`${who.name} finds it on the hill, with your name on it.` : msg`It is on the server already, so ${who.name} can watch it right away.`))}</p>
        <div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Cancel`}</Button><Button kind="fill" type="submit" icon="send" busy={busy} disabled={!who}>{msg`Send`}</Button></div>
      </form>
    </Dialog>
  )
}
