import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import type { Settings } from '../../data/types'
import type { Card } from '../../data/me'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { Amount } from '../../ui/Amount'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Dialog } from '../../ui/Dialog'
import { LANGUAGES } from '../child/languages'
import type { Made } from './Once'
import { msg } from '../../lib/words'

/** `kids`: only a Kids profile, also for who is no admin. `onFailed`: the server said no, or its answer got lost and somebody was added after all. */
export function AddPerson({ kids = false, onClose, onMade, onFailed }: { kids?: boolean; onClose: () => void; onMade: (made: Made) => void; onFailed: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false), [name, setName] = useState(''), [role, setRole] = useState<Card['role']>(kids ? 'child' : 'member'), [language, setLanguage] = useState<'en' | 'nl'>('en'), [asks, setAsks] = useState<'no' | 'yes'>('no'), [chosen, setSpace] = useState<number | null>(null)
  const usual = useGet<Partial<Settings>>(kids ? null : '/api/admin/settings').data.value?.space_new, space = chosen ?? Number(usual ?? 50)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const json = { name: name.trim(), ...(kids ? { language } : { role, ...(role === 'child' ? { language } : { asks: role === 'member' && asks === 'yes' }), space_gb: space }) }
    api<Made>(kids ? '/api/children' : '/api/admin/people', { method: 'POST', json }).then(onMade, e => { setBusy(false); tries.failed(e); onFailed() })
  }
  return (
    <Dialog open title={kids ? msg`Add a Kids profile` : msg`Add a person`} onClose={onClose}>
      <form class="stack" noValidate onSubmit={submit} style={{ gap: '16px' }}>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" data-first maxLength={40} autocomplete="off" value={name} aria-describedby={tries.bad ? tries.id : undefined} onInput={e => { setName(e.currentTarget.value); tries.clear() }} /></label>
        {!kids && <div class="stack"><span class="lbl">{msg`Role`}</span><ButtonGroup label={msg`Role`} value={role} options={[['member', msg`Member`], ['admin', msg`Admin`], ['child', msg`Kids`]]} onChange={setRole} />{role === 'child' && <p class="mut">{msg`You look after a Kids profile yourself. It has no password.`}</p>}</div>}
        {role === 'child' && <div class="stack"><span class="lbl">{msg`Language`}</span><ButtonGroup label={msg`Language`} value={language} options={LANGUAGES} onChange={setLanguage} /></div>}
        {role === 'member' && <div class="stack"><span class="lbl">{msg`Channels the server does not have yet`}</span><ButtonGroup label={msg`Channels the server does not have yet`} value={asks} options={[['no', msg`Add freely`], ['yes', msg`Ask me first`]]} onChange={setAsks} /></div>}
        {!kids && <div class="stack"><span class="lbl">{msg`Most space`}</span><Amount label={msg`Most space`} value={space} max={100_000} step={5} unit={['GB', 'GB']} none={msg`No limit`} onChange={setSpace} /></div>}
        {tries.said && <Note tries={tries} />}
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>{name.trim() ? msg`Add ${name.trim()}` : msg`Add`}</Button></div>
      </form>
    </Dialog>
  )
}
