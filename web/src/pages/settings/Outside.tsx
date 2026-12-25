/** My account at authentik, or another service that people can sign in with. */
import { useState } from 'preact/hooks'
import { known, me, type Me } from '../../data/me'
import { useThere } from '../../data/there'
import { api } from '../../lib/api'
import { onDay } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { toast } from '../../ui/Toast'
import { Setting } from './Row'

const PATH = '/api/me/outside', again = async () => known(await api<Me>('/api/me'))

export function Outside() {
  const is = me.value!.outside, { act, busy } = useAct(), [bad, setBad] = useState(''), name = is?.name ?? ''
  const { go, busy: gone } = useThere('connect', went => { if (went.bad) setBad(went.bad); else void again().catch(() => {}).then(() => toast(`${name} is connected`)) }, !!name)
  if (!is) return null
  const connect = () => { setBad(''); void act('connect', 'Not connected', () => go(PATH)) }
  const disconnect = async () => {
    if (await confirm({ title: `Disconnect ${name}?`, text: `From then on you sign in with your name and your password of UnTube. Devices where you came in with ${name} are signed out, except this one.`, action: 'Disconnect' }))
      void act('disconnect', 'Not disconnected', async () => { await api(PATH, { method: 'DELETE' }); await again() }, `${name} is disconnected`)
  }
  if (is.as === null) return <Setting is="my_outside" title={name} text="Sign in with your account there. Everything you have here stays." warn={bad || undefined}><Button busy={gone} onClick={connect}>Connect</Button></Setting>
  const locked = !me.value!.password_at, since = `Connected as ${is.as || name} since ${onDay(is.since ?? '').replace(/^on /, '')}`
  return (
    <Setting is="my_outside" title={name} text={is.only ? `${since}. Here everybody signs in with it.` : locked ? `${since}. To disconnect, choose a password first.` : since} warn={bad || undefined}>
      {!is.only && <Button busy={busy('disconnect')} disabled={locked} onClick={() => { void disconnect() }}>Disconnect</Button>}
    </Setting>
  )
}
