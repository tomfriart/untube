/** Where one is signed in. */
import { useGet } from '../../data/get'
import { known, me, type Me } from '../../data/me'
import { api } from '../../lib/api'
import { moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Switch } from '../../ui/Switch'
import { ITEMS } from './catalog'
import { Row, Section, Setting } from './Row'

interface Device { id: number; name: string; kind: string; used: string; shared: boolean; this: boolean }
const icon = (kind: string) => kind === 'phone' ? MORE.phone_iphone : kind === 'tablet' ? MORE.tablet : MORE.computer
const when = (d: Device) => { const m = moment(d.used); return `${m[0]?.toUpperCase() ?? ''}${m.slice(1)}${d.shared ? ', shared' : ''}` }

export function Devices() {
  const got = useGet<Device[]>('/api/me/devices'), { act, busy } = useAct(got.reload)
  const signOut = async (d: Device) => {
    if (await confirm({ icon: 'logout', title: `Sign out on ${d.name}?`, text: 'To come back there you need your name and password.', action: 'Sign out' })) void act(String(d.id), 'Not signed out', () => api(`/api/me/devices/${d.id}`, { method: 'DELETE' }), `Signed out on ${d.name}`)
  }
  const share = (on: boolean) => act('shared', 'Not saved', async () => { known(await api<Me>('/api/me', { method: 'PUT', json: { shared: on } })) })
  return (
    <Section name="your_devices">
      <Loaded got={got} what="Your devices">{all => <>{[...all].sort((a, b) => Number(b.this) - Number(a.this)).map(d => (
        <Row key={d.id} lead={<Icon name={icon(d.kind)} />} title={d.name} text={d.this ? 'This one' : when(d)}>{!d.this && <Button busy={busy(String(d.id))} aria-label={`Sign out on ${d.name}`} onClick={() => { void signOut(d) }}>Sign out</Button>}</Row>
      ))}</>}</Loaded>
      <Setting is="shared_device"><Switch label={ITEMS.shared_device.title} checked={!!me.value?.shared} onChange={on => { void share(on) }} /></Setting>
    </Section>
  )
}
