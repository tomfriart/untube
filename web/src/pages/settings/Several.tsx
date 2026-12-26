import { useState } from 'preact/hooks'
import { change, type Me } from '../../data/me'
import { thisDevice } from '../../door/device'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { href } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { MORE } from '../../ui/more'
import { filled, PasswordField } from '../../ui/PasswordField'
import { Told } from '../../ui/Told'
import { Row, Section, Setting } from './Row'
import { msg } from '../../lib/words'

function SetUp({ onClose }: { onClose: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement, name = filled(form, 'name'), password = name && filled(form, 'password')
    if (!password || busy) return
    setBusy(true)
    api('/api/several', { method: 'POST', json: { name, password, device: thisDevice() } }).then(async () => {
      const who = await api<Me>('/api/me').catch(() => undefined) // the page asks again
      history.replaceState(history.state, '', href({ page: 'admin', tab: 'people' }))
      change(who)
    }, e => { setBusy(false); tries.failed(e) })
  }
  return (
    <Dialog open title={msg`Who are you?`} onClose={onClose}>
      <form class="stack" noValidate onSubmit={submit}>
        <p class="mut">{msg`Everything that is here now becomes yours: channels, videos and history. You also become the admin.`}</p>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" name="name" autocomplete="username" maxLength={40} data-first aria-describedby={tries.bad ? tries.id : undefined} /></label>
        <PasswordField kind="new-password" bad={tries.bad ? tries.id : undefined} />
        <Note tries={tries}>{msg`At least 8 characters.`}</Note>
        <Told icon={MORE.lock} title={msg`From now on people sign in`}>{msg`This device stays signed in. All others ask for a name and password.`}</Told>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy}>{msg`Turn on`}</Button></div>
      </form>
    </Dialog>
  )
}

/** While nobody signs in: what it is, and how to begin. */
export function Several() {
  const [open, setOpen] = useState(false)
  return <>
    <Section name="several">
      <Row title={msg`Everybody their own UnTube`} text={msg`Own feed, channels, playlists and place in each video. A video that several people have is stored once.`} />
      <Setting is="set_up"><Button kind="fill" onClick={() => setOpen(true)}>{msg`Set up`}</Button></Setting>
    </Section>
    {open && <SetUp onClose={() => setOpen(false)} />}
  </>
}
