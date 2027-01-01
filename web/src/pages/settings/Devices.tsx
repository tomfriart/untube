/** Where one is signed in. */
import { useGet } from '../../data/get'
import { asks, known, me, type Me } from '../../data/me'
import { calledHere } from '../../door/device'
import { api } from '../../lib/api'
import { moment, span } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Switch } from '../../ui/Switch'
import { ITEMS } from './catalog'
import { Row, Section, Setting } from './Row'
import { msg } from '../../lib/words'

interface Device { id: number; name: string; kind: string; used: string; shared: boolean; this: boolean }
const icon = (kind: string) => kind === 'phone' ? MORE.phone_iphone : kind === 'tablet' ? MORE.tablet : MORE.computer
const when = (d: Device) => { const m = moment(d.used); return `${m[0]?.toUpperCase() ?? ''}${m.slice(1)}${d.shared ? msg`, shared` : ''}` }

const idleText = () => { const { idle = 30 } = me.value ?? {}; return msg`On this device. When it is off, UnTube opens with “Who’s watching?”${idle ? msg`, also after ${span(idle)} without use` : ''}. “Switch person” turns it off.` }

export function Devices() {
  const got = useGet<Device[]>('/api/me/devices'), { act, busy } = useAct(got.reload)
  const signOut = async (d: Device) => {
    if (await confirm({ icon: 'logout', title: msg`Sign out on ${calledHere(d.name)}?`, text: msg`To come back there you need your name and password.`, action: msg`Sign out` })) void act(String(d.id), msg`Not signed out`, () => api(`/api/me/devices/${d.id}`, { method: 'DELETE' }), msg`Signed out on ${calledHere(d.name)}`)
  }
  const always = (on: boolean) => act('always', msg`Not saved`, async () => { known(await api<Me>('/api/me', { method: 'PUT', json: { shared: !on } })) })
  return (
    <Section name="your_devices">
      <Loaded got={got} what={msg`Your devices`}>{all => <>{[...all].sort((a, b) => Number(b.this) - Number(a.this)).map(d => (
        <Row key={d.id} lead={<Icon name={icon(d.kind)} />} title={calledHere(d.name)} text={d.this ? msg`This one` : when(d)}>{!d.this && <Button busy={busy(String(d.id))} aria-label={msg`Sign out on ${calledHere(d.name)}`} onClick={() => { void signOut(d) }}>{msg`Sign out`}</Button>}</Row>
      ))}</>}</Loaded>
      <Setting is="always_me" text={idleText()}><Switch label={ITEMS.always_me.title} checked={!asks(me.value)} onChange={on => { void always(on) }} /></Setting>
    </Section>
  )
}
