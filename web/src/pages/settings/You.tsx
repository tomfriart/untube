import { useState } from 'preact/hooks'
import { me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { taken } from '../../data/there'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { download } from '../../lib/download'
import { moment } from '../../lib/format'
import { href } from '../../shell/router'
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
import { Outside } from './Outside'
import { Picture } from './Picture'
import { Section, Setting } from './Row'
import { Space } from './Space'
import { msg, NUMBERS } from '../../lib/words'

function NewPassword({ onClose }: { onClose: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false), first = !me.value!.password_at
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const password = filled(e.currentTarget as HTMLFormElement, 'password')
    if (!password || busy) return
    setBusy(true)
    api('/api/me/password', { method: 'PUT', json: { password } }).then(() => { refreshNow(); toast(first ? msg`Your password is kept` : msg`Your password is changed`); onClose() }, e => { setBusy(false); tries.failed(e) })
  }
  return (
    <Dialog open title={first ? msg`Choose a password` : msg`Choose a new password`} onClose={onClose}>
      <form class="stack" noValidate onSubmit={submit}>
        <input class="field" type="text" name="username" autocomplete="username" value={me.value!.name} readOnly hidden />
        <PasswordField label={msg`New password`} kind="new-password" first bad={tries.bad ? tries.id : undefined} />
        <Note tries={tries}>{msg`At least 8 characters.`}</Note>
        <Told icon={MORE.lock} title={msg`Your other devices are signed out`}>{msg`They ask for the new one. This device stays signed in.`}</Told>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy}>{first ? msg`Choose` : msg`Change`}</Button></div>
      </form>
    </Dialog>
  )
}

/** "Changed today at 14:02", "Changed on 3 November at 12:00". */
const changed = (at: string) => { const when = moment(at); return /^\d/.test(when) ? msg`Changed on ${when}` : msg`Changed ${when}` }

const lookAfter = (names: string[]) => names.length > 1 ? msg`${new Intl.ListFormat(NUMBERS).format(names)} look after downloads, storage and the server.` : names.length ? msg`${names[0]} looks after downloads, storage and the server.` : ''

export function You() {
  const who = me.value!, { act, busy } = useAct(refreshNow), [open, setOpen] = useState<'' | 'first' | 'pin' | 'password'>(() => taken('untube_first_pin') && !who.pin ? 'first' : ''), close = () => setOpen('')
  const remove = () => act('pin', msg`Not removed`, () => api('/api/me/pin', { method: 'PUT', json: { pin: '' } }), msg`Your PIN is gone`)
  // Asked first: whoever was signed out meanwhile would get a file with an error in it.
  const take = () => act('data', msg`Not downloaded`, async () => { await api('/api/me'); download('/api/me/data') })
  return (
    <div class="two">
      <div class="two-main">
        <Picture />
        <Section name="signing_in">
          <Outside />
          <Setting is="pin"><div class="opt-acts"><Button onClick={() => setOpen('pin')}>{who.pin ? msg`Change` : msg`Set`}</Button>{!!who.pin && <Button busy={busy('pin')} onClick={() => { void remove() }}>{msg`Remove`}</Button>}</div></Setting>
          <Setting is="password" text={who.outside?.only ? msg`Only for the way out of the Kids look. Here everybody signs in with ${who.outside.name}.` : who.password_at ? changed(who.password_at) : msg`You have none yet. With one you can also get in when ${who.outside?.name ?? msg`authentik`} does not answer.`}><Button onClick={() => setOpen('password')}>{who.password_at ? msg`Change` : msg`Choose`}</Button></Setting>
        </Section>
        <Children />
        <Space />
        <Devices />
        <Messages />
        <Section name="your_data"><Setting is="my_data"><Button icon="download" busy={busy('data')} onClick={() => { void take() }}>{msg`Download`}</Button></Setting><Setting is="seen_now"><Button href={href({ page: 'settings', tab: 'appearance', at: 'incognito' })}>{msg`Incognito`}</Button></Setting></Section>
        {who.role !== 'admin' && <p class="mut">{lookAfter(who.others.filter(p => p.role === 'admin').map(p => p.name))}</p>}
      </div>
      {(open === 'pin' || open === 'first') && <ChoosePin first={open === 'first'} onClose={close} />}
      {open === 'password' && <NewPassword onClose={close} />}
    </div>
  )
}
