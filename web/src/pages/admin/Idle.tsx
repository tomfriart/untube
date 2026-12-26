/** After how long without use somebody is asked who they are. */
import { useGet } from '../../data/get'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { span } from '../../lib/format'
import { useAct } from '../../ui/act'
import { confirm } from '../../ui/Confirm'
import { Loaded } from '../../ui/Loaded'
import { Select } from '../../ui/Select'
import { ITEMS } from '../settings/catalog'
import { Section, Setting } from '../settings/Row'
import { msg } from '../../lib/words'

/** In minutes; 0 is never. */
interface Times { who: number; password: number }
const PATH = '/api/admin/idle', CHOICES = [5, 15, 30, 60, 120, 240, 720, 0].map(m => [String(m), m ? span(m) : msg`Never`] as const)

export function Idle() {
  const got = useGet<Times>(PATH), { act } = useAct()
  const save = async (what: Partial<Times>) => {
    if (what.password === 0 && !await confirm({ title: msg`Never ask for the password?`, text: msg`Whoever opens the profile of an admin can then change everything: people, their passwords and downloads. A PIN is enough for that, and an admin without a PIN has nothing in the way.`, action: msg`Never ask` })) return
    await act('idle', msg`Not saved`, async () => { got.data.value = await api<Times>(PATH, { method: 'PUT', json: what }) })
    refreshNow() // this device counts too
  }
  return (
    <Section name="without_use"><Loaded got={got} what={msg`These times`}>{is => <>
      <Setting is="idle_who"><Select label={ITEMS.idle_who.title} value={String(is.who)} options={CHOICES} onChange={m => { void save({ who: Number(m) }) }} /></Setting>
      <Setting is="idle_password" text={is.password ? undefined : msg`A PIN is enough for everything here. Only for changing your own PIN or password it is still asked.`}>
        <Select label={ITEMS.idle_password.title} value={String(is.password)} options={CHOICES} onChange={m => { void save({ password: Number(m) }) }} /></Setting>
    </>}</Loaded></Section>
  )
}
