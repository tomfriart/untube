import { useState } from 'preact/hooks'
import { me } from '../data/me'
import { Note, useTries } from '../door/tries'
import { api, proved } from '../lib/api'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { filled, PasswordField } from '../ui/PasswordField'

/** Appears by itself when the server wants to be sure who it is. */
export function Prove() {
  const tries = useTries(), [busy, setBusy] = useState(false), cancel = () => proved(false)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const password = filled(e.currentTarget as HTMLFormElement, 'password')
    if (!password || busy || tries.left) return
    setBusy(true)
    api('/api/door/prove', { method: 'POST', json: { password } }).then(() => proved(true), e => { setBusy(false); tries.failed(e) })
  }
  return (
    <Dialog open title={me.value ? `It’s you, ${me.value.name}?` : 'It’s you?'} onClose={cancel}>
      <form class="stack" noValidate onSubmit={submit}>
        <p class="mut">This asks for your password, and again after 15 minutes without use. A PIN is not enough here.</p>
        <input class="field" type="text" name="username" autocomplete="username" value={me.value?.name} readOnly hidden />
        <PasswordField first bad={tries.bad ? tries.id : undefined} />
        <Note tries={tries} />
        <div class="dlg-acts"><Button kind="text" onClick={cancel}>Cancel</Button><Button kind="fill" type="submit" busy={busy} disabled={!!tries.left}>Continue</Button></div>
      </form>
    </Dialog>
  )
}
