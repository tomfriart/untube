import { useState } from 'preact/hooks'
import { change, knock, me } from '../data/me'
import { Dots, Keys, useDigits } from '../door/Pad'
import { Note, useTries } from '../door/tries'
import { api } from '../lib/api'
import { adoptSettings } from '../theme/theme'
import { Pic } from './Pic'
import { Playground } from './Playground'
import { hill, words } from './state'

type Out = { at: 'who' } | { at: 'in'; person: number; look: Parameters<typeof adoptSettings>[0] }
const LEAST = 4, MOST = 6

/** Out of the Kids look: with a PIN, or with the password of who signed in on this device. */
export function Leave({ onBack }: { onBack: () => void }) {
  const { pin, people } = hill.value!.leave, w = words.value, [typing, setTyping] = useState(!pin)
  const leave = async (how: object) => {
    const got = await api<Out>('/api/kids/leave', { method: 'POST', json: how })
    if (got.at === 'who') { knock('who'); return }
    await adoptSettings(got.look)
    change({ id: got.person })
  }
  return (
    <Playground who={me.value} page={typing ? 'password' : 'pin'} kind="leaving">
      <button type="button" class="round white" aria-label={w.return} onClick={() => { if (typing && pin) setTyping(false); else onBack() }}><Pic name="back" size={36} /></button>
      <h1>{w.grownUps}</h1>
      {typing ? <WithPassword people={people} leave={leave} /> : <WithPin leave={leave} onPassword={() => setTyping(true)} onBack={onBack} />}
    </Playground>
  )
}

function WithPin({ leave, onPassword, onBack }: { leave: (how: object) => Promise<void>; onPassword: () => void; onBack: () => void }) {
  const w = words.value, tries = useTries(w), [busy, setBusy] = useState(false), off = !!tries.left || busy
  const send = () => {
    const digits = pad.typed.current
    if (off || digits.length < LEAST) return
    setBusy(true)
    leave({ pin: digits }).catch(e => { pad.clear(); tries.failed(e) }).finally(() => setBusy(false))
  }
  const pad = useDigits({ most: MOST, off, onType: tries.clear, onKey: key => { if (key === 'Enter') send(); else if (key === 'Escape') onBack() } })
  return (
    <div class="pin">
      <Dots n={pad.digits.length} of={Math.max(LEAST, pad.digits.length)} bad={tries.bad} label={w.digits(pad.digits.length)} />
      <Note tries={tries}>{w.pin}</Note>
      <Keys add={pad.add} back={pad.back} off={off} erase={w.erase}><button type="button" class="plain" disabled={off || pad.digits.length < LEAST} onClick={send}>{w.ok}</button></Keys>
      <button type="button" class="quietly" onClick={onPassword}>{w.instead}</button>
    </div>
  )
}

function WithPassword({ people, leave }: { people: { id: number; name: string }[]; leave: (how: object) => Promise<void> }) {
  const w = words.value, tries = useTries(w), [person, setPerson] = useState(people[0]?.id), [busy, setBusy] = useState(false)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const field = (e.currentTarget as HTMLFormElement).elements.namedItem('password') as HTMLInputElement
    if (!field.value || busy || tries.left) return
    setBusy(true)
    leave({ person, password: field.value }).catch(e => { tries.failed(e) }).finally(() => setBusy(false))
  }
  return (
    <form class="with-password" noValidate onSubmit={submit}>
      {people.length > 1 && <div class="whose" role="radiogroup" aria-label={w.whose}>{people.map(p => <button type="button" key={p.id} role="radio" aria-checked={p.id === person} onClick={() => setPerson(p.id)}>{p.name}</button>)}</div>}
      <input class="field" type="text" name="username" autocomplete="username" value={people.find(p => p.id === person)?.name} readOnly hidden />
      <label>{w.password}<input class="field" type="password" name="password" autocomplete="current-password" autocapitalize="none" spellcheck={false} aria-describedby={tries.bad ? tries.id : undefined} /></label>
      <button type="submit" class="big" disabled={busy || !!tries.left}>{w.ok}</button>
      <Note tries={tries} />
    </form>
  )
}
