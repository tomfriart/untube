/** The pages of the door for authentik, or another service that knows people. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { api, type ApiError } from '../lib/api'
import { page } from '../data/update'
import { Button } from '../ui/Button'
import { MORE } from '../ui/more'
import type { Guest, Inside } from './Door'
import { thisDevice } from './device'
import { Person, Title } from './Person'
import { Note, useTries } from './tries'
import { msg } from '../lib/words'

/** How it went at the service, as the server tells it. */
export type Arrived = { what: 'in'; person: number; look: Inside['look'] } | { what: 'first'; as: string; name: string; /** Whether an account is made by itself. */ new: boolean; /** Somebody here with the same name, who may be the same person. */ same?: string } | { what: 'no-access'; as: string } | { what: 'down' } | { what: 'failed'; why: 'lost' | 'refused' | /** It let somebody through who had to sign in once more. */ 'again' | 'wrong' }
/** What the door does around going there. */
export interface Ways { /** What the service is called. */ service: string; /** Everybody signs in with it; only one admin still has a password too. */ only: boolean; onLeave: () => void; onDown: () => void; onOff: () => void }

/** After this one may press again: whoever comes back with the button of the browser finds this page as it was. */
const GONE = 4000

/** The button to the service. */
export function Continue({ ways, stays = true, other, icon = true, children }: { ways: Ways; stays?: boolean; /** With another account than the one that is open there. */ other?: boolean; icon?: boolean; children?: ComponentChildren }) {
  const tries = useTries(), [busy, setBusy] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const go = async () => {
    setBusy(true); tries.clear()
    try {
      const { to } = await api<{ to: string }>('/api/door/away', { method: 'POST', json: { stays, device: thisDevice(), ...(other && { other }) } })
      ways.onLeave(); page.leave(to)
      timer.current = setTimeout(() => setBusy(false), GONE)
    } catch (e) {
      const { status } = e as ApiError
      setBusy(false)
      if (status === 502) ways.onDown(); else if (status === 409) ways.onOff(); else tries.failed(e)
    }
  }
  return <><Button kind="fill" {...(icon && { icon: MORE.key })} busy={busy} onClick={() => { void go() }}>{children ?? msg`Continue with ${ways.service}`}</Button>{tries.said && <Note tries={tries} />}</>
}

/** A heading, what there is to say, and what one can do. */
const Told = ({ title, text, children }: { title: string; text: ComponentChildren; children: ComponentChildren }) => <><Title>{title}</Title><div class="sign"><p class="mut says">{text}</p>{children}</div></>
const Instead = ({ ways, onOwn }: { ways: Ways; onOwn: () => void }) => <Button kind="text" onClick={onOwn}>{ways.only ? msg`Name and password, for an admin` : msg`Name and password instead`}</Button>

export function Choose({ ways, onOwn }: { ways: Ways; onOwn: () => void }) {
  const [stays, setStays] = useState(true)
  return (
    <><Title>{msg`Sign in to UnTube`}</Title><div class="sign">
      <Continue ways={ways} stays={stays} />
      <label class="tick"><input type="checkbox" checked={stays} onChange={e => setStays(e.currentTarget.checked)} />{msg`Stay signed in on this device`}</label>
      <Instead ways={ways} onOwn={onOwn} />
    </div></>
  )
}

/** For who signed in here before with the service. */
export const Again = ({ who, ways, onPassword }: { who: Guest; ways: Ways; onPassword: () => void }) => (
  <><Person who={who} /><div class="sign">
    <Continue ways={ways} />
    {who.password && <Button kind="text" onClick={onPassword}>{msg`Password instead`}</Button>}
    <p class="door-note mut">{msg`${ways.service} asks you to sign in again.`}{!who.pin && msg` Choose a PIN under Settings, You, and this goes faster.`}</p>
  </div></>
)

export const Down = ({ ways, onOwn }: { ways: Ways; onOwn: () => void }) => (
  <Told title={msg`${ways.service} does not answer`} text={msg`Devices that are signed in stay so. ${ways.only ? msg`One admin can still get in with a name and password.` : msg`With a name and password you can still get in.`}`}><Continue ways={ways} icon={false}>{msg`Try again`}</Continue><Instead ways={ways} onOwn={onOwn} /></Told>
)

export const NoAccess = ({ as, ways, onOwn }: { as: string; ways: Ways; onOwn: () => void }) => (
  <Told title={msg`No access yet`} text={msg`${ways.service} knows you as ${as}, but you are in none of the groups that may use this UnTube. An admin can change that.`}><Continue ways={ways} icon={false} other>{msg`Use another account`}</Continue><Instead ways={ways} onOwn={onOwn} /></Told>
)

export function Failed({ why, ways, onOwn }: { why: 'lost' | 'refused' | 'again' | 'wrong'; ways: Ways; onOwn: () => void }) {
  const text = why === 'lost' ? msg`You came back in another browser, or it took too long. Begin again here.` : why === 'again' ? msg`${ways.service} let you through without asking who you are. Sign out there, then try again here.` : msg`${why === 'refused' ? msg`${ways.service} said no.` : msg`What ${ways.service} said did not hold.`} An admin finds the reason under Admin, System, Log.`
  return <Told title={msg`That did not work`} text={text}><Continue ways={ways} icon={false}>{msg`Try again`}</Continue><Instead ways={ways} onOwn={onOwn} /></Told>
}

/** Makes a new account. */
function New({ onIn, children }: { onIn: (got: Inside) => Promise<void>; children: ComponentChildren }) {
  const tries = useTries(), [busy, setBusy] = useState(false)
  const make = () => { setBusy(true); api<Inside>('/api/door/new', { method: 'POST' }).then(onIn).catch(e => { setBusy(false); tries.failed(e) }) }
  return <><Button busy={busy} onClick={make}>{children}</Button>{tries.said && <Note tries={tries} />}</>
}

/** `onSame`: somebody here has that name, so it is asked once more. */
export function First({ who, ways, onConnect, onSame, onIn }: { who: { name: string; new: boolean }; ways: Ways; onConnect: () => void; onSame?: (() => void) | undefined; onIn: (got: Inside) => Promise<void> }) {
  const first = msg`This is your first time here with ${ways.service}.`
  return (
    <Told title={msg`Welcome, ${who.name}`} text={who.new ? msg`${first} Do you already have a name and password for this UnTube?` : msg`${first} Connect it with the name and password you have for this UnTube. None yet? An admin can add you.`}>
      <Button kind="fill" onClick={onConnect}>{who.new ? msg`Yes, connect the two` : msg`Connect the two`}</Button>
      {who.new && (onSame ? <Button onClick={onSame}>{msg`No, I’m new here`}</Button> : <New onIn={onIn}>{msg`No, I’m new here`}</New>)}
    </Told>
  )
}

/** An empty second account is easily made, and then the service always opens that one. */
export const Same = ({ name, onConnect, onIn }: { name: string; onConnect: () => void; onIn: (got: Inside) => Promise<void> }) => (
  <Told title={msg`Is that you?`} text={msg`There is already a ${name} here. If that is you, connect the two: a new account begins without your channels and videos.`}>
    <Button kind="fill" onClick={onConnect}>{msg`Yes, connect the two`}</Button>
    <New onIn={onIn}>{msg`No, make a new account`}</New>
  </Told>
)
