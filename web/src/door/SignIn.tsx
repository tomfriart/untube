import { useState } from 'preact/hooks'
import { api } from '../lib/api'
import { Button } from '../ui/Button'
import { filled, PasswordField } from '../ui/PasswordField'
import type { Inside } from './Door'
import { thisDevice } from './device'
import { Title } from './Person'
import { Note, useTries } from './tries'
import { msg } from '../lib/words'

/** `connect`: whoever came back from the service types these once, and then both open the same UnTube. */
export function SignIn({ admin = '', connect, only, onIn }: { /** Nobody but one admin gets in with these. */ only?: boolean | undefined; /** Who can help, on a device that somebody signed in on. */ admin?: string; connect?: { /** What they are called there. */ name: string }; onIn: (got: Inside) => Promise<void> }) {
  const tries = useTries(), [busy, setBusy] = useState(false), [stays, setStays] = useState(true)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement, name = filled(form, 'username'), password = name && filled(form, 'password')
    if (!name || !password || busy || tries.left) return
    setBusy(true)
    api<Inside>(`/api/door/${connect ? 'connect' : 'sign-in'}`, { method: 'POST', json: { name, password, ...(!connect && { stays, device: thisDevice() }) } }).then(onIn).catch(e => { setBusy(false); tries.failed(e) })
  }
  return (
    <>
      <Title>{connect ? msg`Which one is yours?` : msg`Sign in to UnTube`}</Title>
      <form class="sign" noValidate onSubmit={submit}>
        {connect && <p class="mut says">{msg`You do this once. Your channels, videos and playlists stay as they are.`}</p>}
        <label class="lbl" for="username">{msg`Name`}</label>
        <input id="username" name="username" class="field" type="text" defaultValue={connect?.name} autocomplete="username" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="next" />
        <PasswordField bad={tries.bad ? tries.id : undefined} />
        {!connect && <label class="tick"><input type="checkbox" checked={stays} onChange={e => setStays(e.currentTarget.checked)} />{msg`Stay signed in on this device`}</label>}
        <Button kind="fill" type="submit" busy={busy} disabled={!!tries.left}>{connect ? msg`Connect` : msg`Sign in`}</Button>
        <Note tries={tries}>{!connect && !only && msg`Forgot your password? ${admin || msg`An admin`} can give you a new one.`}</Note>
      </form>
    </>
  )
}
