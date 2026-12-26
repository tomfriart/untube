import { useState } from 'preact/hooks'
import { me } from '../data/me'
import { keep, taken, useThere } from '../data/there'
import { Note, useTries } from '../door/tries'
import { api, proved } from '../lib/api'
import { span } from '../lib/format'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { MORE } from '../ui/more'
import { filled, PasswordField } from '../ui/PasswordField'
import { msg } from '../lib/words'

/** Appears by itself when the server wants to be sure who it is. */
export function Prove() {
  const who = me.value, there = who?.outside?.as != null ? who.outside : undefined, own = !there || (!!who!.password_at && !there.only)
  const tries = useTries(), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), cancel = () => proved(false)
  const { go, busy: gone } = useThere('prove', went => { taken('untube_proving'); if (went.bad) setBad(went.bad); else proved(true) }, !!there)
  const away = () => { setBad(''); keep('untube_proving'); go('/api/door/prove/away', { at: location.hash }).catch(e => { taken('untube_proving'); setBad((e as Error).message) }) }
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const password = filled(e.currentTarget as HTMLFormElement, 'password')
    if (!password || busy || tries.left) return
    setBusy(true)
    api('/api/door/prove', { method: 'POST', json: { password } }).then(() => proved(true), e => { setBusy(false); tries.failed(e) })
  }
  const again = who?.again === 0 ? '' : msg`, and again after ${span(who?.again ?? 15)} without use`
  const Cancel = <Button kind="text" onClick={cancel}>{msg`Cancel`}</Button>, wrong = bad && <p class="bad" role="alert">{bad}</p>
  return (
    <Dialog open title={who ? msg`It’s you, ${who.name}?` : msg`It’s you?`} onClose={cancel}>
      {own ? (
        <form class="stack" noValidate onSubmit={submit}>
          <p class="mut">{msg`This asks for your password${again}. A PIN is not enough here.`}</p>
          <input class="field" type="text" name="username" autocomplete="username" value={who?.name} readOnly hidden />
          <PasswordField first bad={tries.bad ? tries.id : undefined} />
          <Note tries={tries} />
          {there && <Button icon={MORE.key} busy={gone} onClick={away}>{msg`With ${there.name} instead`}</Button>}
          {wrong}
          <div class="dlg-acts">{Cancel}<Button kind="fill" type="submit" busy={busy} disabled={!!tries.left}>{msg`Continue`}</Button></div>
        </form>
      ) : (
        <div class="stack">
          <p class="mut">{msg`This asks you to sign in with ${there!.name}${again}. A PIN is not enough here.`}</p>
          {wrong}
          <div class="dlg-acts">{Cancel}<Button kind="fill" icon={MORE.key} data-first busy={gone} onClick={away}>{msg`Continue with ${there!.name}`}</Button></div>
        </div>
      )}
    </Dialog>
  )
}
