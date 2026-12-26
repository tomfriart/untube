/** My account at authentik, or another service that people can sign in with. */
import { useState } from 'preact/hooks'
import { known, me, type Me } from '../../data/me'
import { useThere } from '../../data/there'
import { api } from '../../lib/api'
import { theDay } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { toast } from '../../ui/Toast'
import { Setting } from './Row'
import { msg } from '../../lib/words'

const PATH = '/api/me/outside', again = async () => known(await api<Me>('/api/me'))

export function Outside() {
  const is = me.value!.outside, { act, busy } = useAct(), [bad, setBad] = useState(''), name = is?.name ?? ''
  const { go, busy: gone } = useThere('connect', went => { if (went.bad) setBad(went.bad); else void again().catch(() => {}).then(() => toast(msg`${name} is connected`)) }, !!name)
  if (!is) return null
  const connect = () => { setBad(''); void act('connect', msg`Not connected`, () => go(PATH)) }
  const disconnect = async () => {
    if (await confirm({ title: msg`Disconnect ${name}?`, text: msg`From then on you sign in with your name and your password of UnTube. Devices where you came in with ${name} are signed out, except this one.`, action: msg`Disconnect` }))
      void act('disconnect', msg`Not disconnected`, async () => { await api(PATH, { method: 'DELETE' }); await again() }, msg`${name} is disconnected`)
  }
  if (is.as === null) return <Setting is="my_outside" title={name} text={msg`Sign in with your account there. Everything you have here stays.`} warn={bad || undefined}><Button busy={gone} onClick={connect}>{msg`Connect`}</Button></Setting>
  const locked = !me.value!.password_at, since = msg`Connected as ${is.as || name} since ${is.since ? theDay(is.since) : ''}`
  return (
    <Setting is="my_outside" title={name} text={is.only ? msg`${since}. Here everybody signs in with it.` : locked ? msg`${since}. To disconnect, choose a password first.` : since} warn={bad || undefined}>
      {!is.only && <Button busy={busy('disconnect')} disabled={locked} onClick={() => { void disconnect() }}>{msg`Disconnect`}</Button>}
    </Setting>
  )
}
