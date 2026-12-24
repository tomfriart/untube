import { useState } from 'preact/hooks'
import { me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { download } from '../../lib/download'
import { moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { MORE } from '../../ui/more'
import { filled, PasswordField } from '../../ui/PasswordField'
import { toast } from '../../ui/Toast'
import { Told } from '../../ui/Told'
import { Children } from './Children'
import { ChoosePin } from './ChoosePin'
import { Devices } from './Devices'
import { Messages } from './Messages'
import { Picture } from './Picture'
import { Section, Setting } from './Row'
import { Space } from './Space'

function NewPassword({ onClose }: { onClose: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false)
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const password = filled(e.currentTarget as HTMLFormElement, 'password')
    if (!password || busy) return
    setBusy(true)
    api('/api/me/password', { method: 'PUT', json: { password } }).then(() => { refreshNow(); toast('Your password is changed'); onClose() }, e => { setBusy(false); tries.failed(e) })
  }
  return (
    <Dialog open title="Choose a new password" onClose={onClose}>
      <form class="stack" noValidate onSubmit={submit}>
        <input class="field" type="text" name="username" autocomplete="username" value={me.value!.name} readOnly hidden />
        <PasswordField label="New password" kind="new-password" first bad={tries.bad ? tries.id : undefined} />
        <Note tries={tries}>At least 8 characters.</Note>
        <Told icon={MORE.lock} title="Your other devices are signed out">They ask for the new one. This device stays signed in.</Told>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>Cancel</Button><Button kind="fill" type="submit" busy={busy}>Change</Button></div>
      </form>
    </Dialog>
  )
}

/** "Changed today at 14:02", "Changed on 3 November at 12:00". */
const changed = (at: string) => { const when = moment(at); return `Changed ${/^\d/.test(when) ? 'on ' : ''}${when}` }

const lookAfter = (names: string[]) => names.length ? `${new Intl.ListFormat('en').format(names)} ${names.length > 1 ? 'look' : 'looks'} after downloads, storage and the server.` : ''

export function You() {
  const who = me.value!, { act, busy } = useAct(refreshNow), [open, setOpen] = useState<'' | 'pin' | 'password'>(''), close = () => setOpen('')
  const remove = () => act('pin', 'Not removed', () => api('/api/me/pin', { method: 'PUT', json: { pin: '' } }), 'Your PIN is gone')
  // Asked first: whoever was signed out meanwhile would get a file with an error in it.
  const take = () => act('data', 'Not downloaded', async () => { await api('/api/me'); download('/api/me/data') })
  return (
    <div class="two">
      <div class="two-main">
        <Picture />
        <Section name="signing_in">
          <Setting is="pin"><div class="opt-acts"><Button onClick={() => setOpen('pin')}>{who.pin ? 'Change' : 'Set'}</Button>{!!who.pin && <Button busy={busy('pin')} onClick={() => { void remove() }}>Remove</Button>}</div></Setting>
          <Setting is="password" text={changed(who.password_at)}><Button onClick={() => setOpen('password')}>Change</Button></Setting>
        </Section>
        <Children />
        <Space />
        <Devices />
        <Messages />
        <Section name="your_data"><Setting is="my_data"><Button icon="download" busy={busy('data')} onClick={() => { void take() }}>Download</Button></Setting></Section>
        {who.role !== 'admin' && <p class="mut">{lookAfter(who.others.filter(p => p.role === 'admin').map(p => p.name))}</p>}
      </div>
      {open === 'pin' && <ChoosePin onClose={close} />}
      {open === 'password' && <NewPassword onClose={close} />}
    </div>
  )
}
