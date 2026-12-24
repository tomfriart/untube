import { useState } from 'preact/hooks'
import { api } from '../lib/api'
import { Button } from '../ui/Button'
import { filled, PasswordField } from '../ui/PasswordField'
import type { Inside } from './Door'
import { thisDevice } from './device'
import { Title } from './Person'
import { Note, useTries } from './tries'

export function SignIn({ admin, onIn }: { /** Who can help, on a device that somebody signed in on. */ admin: string; onIn: (got: Inside) => Promise<void> }) {
  const tries = useTries(), [busy, setBusy] = useState(false), [stays, setStays] = useState(true)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement, name = filled(form, 'username'), password = name && filled(form, 'password')
    if (!name || !password || busy || tries.left) return
    setBusy(true)
    api<Inside>('/api/door/sign-in', { method: 'POST', json: { name, password, stays, device: thisDevice() } }).then(onIn).catch(e => { setBusy(false); tries.failed(e) })
  }
  return (
    <>
      <Title>Sign in to UnTube</Title>
      <form class="sign" noValidate onSubmit={submit}>
        <label class="lbl" for="username">Name</label>
        <input id="username" name="username" class="field" type="text" autocomplete="username" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="next" />
        <PasswordField bad={tries.bad ? tries.id : undefined} />
        <label class="tick"><input type="checkbox" checked={stays} onChange={e => setStays(e.currentTarget.checked)} />Stay signed in on this device</label>
        <Button kind="fill" type="submit" busy={busy} disabled={!!tries.left}>Sign in</Button>
        <Note tries={tries}>Forgot your password? {admin || 'An admin'} can give you a new one.</Note>
      </form>
    </>
  )
}
