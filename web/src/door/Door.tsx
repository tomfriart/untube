import { useEffect, useRef, useState } from 'preact/hooks'
import { openFor } from '../data/child'
import { keep } from '../data/there'
import { anew, change, door, knock, me, type Card } from '../data/me'
import { limit } from '../data/sync'
import { api, type ApiError } from '../lib/api'
import { ios } from '../lib/screen'
import { calm } from '../theme/calm'
import { accent, atDoor, customColour, guests, lastDoor, painted, settle, skin, wear, type DoorLook } from '../theme/theme'
import { Button, IconButton } from '../ui/Button'
import { tintOf } from '../ui/Face'
import { toast } from '../ui/Toast'
import { coatOf, dress } from './coat'
import { close } from './curtain'
import { Again, Choose, Down, Failed, First, NoAccess, Same, type Arrived, type Ways } from './Outside'
import { Password } from './Password'
import { Title } from './Person'
import { Pin } from './Pin'
import { lies, Scatter } from './Scatter'
import { SignIn } from './SignIn'
import { Who } from './Who'
import { msg } from '../lib/words'

/** Someone who signed in on this device before. */
export type Guest = Card & { pin: number; /** Whether they sign in with the service too. */ outside?: boolean; /** Whether they have a password that opens this; not said when there is no service. */ password?: boolean }
interface Answer { on: boolean; at: 'in' | 'who' | 'sign-in'; shared: boolean; /** Who is always in on this device. */ always?: number | null; people: Guest[]; admin: string; /** How an admin wants this page to look. */ look?: DoorLook
  /** People can sign in with another service. */ outside?: { name: string; /** And only so, but for one admin. */ only?: boolean }; /** Somebody is back from it. */ arrived?: Arrived }
export interface Inside { person: number; look: Parameters<typeof settle>[0] }
export type Enter = (how: { pin: string } | { password: string }) => Promise<void>

const RETRY = 5000
/** How long the page waits for the files of a theme before it goes on without them, in ms. */
const PATIENCE = 4000
const inTime = (what: Promise<unknown>) => Promise.race([what, new Promise(r => setTimeout(r, PATIENCE))])
/** Violet, teal and orange, where nobody is known yet. */
const NOBODY = [3, 6, 0]

/** `own`: with a name and password, where there is a service too. */
type Page = { name: 'who' | 'sign-in' | 'own' | 'down' | 'connect' | 'same' } | { name: 'pin' | 'again' | 'password'; who: Guest } | { name: 'arrived'; how: Exclude<Arrived, { what: 'in' | 'down' }> }

/** Instead of the app, until somebody is in. Every way in loads the page anew. */
export function Door() {
  const [state, setState] = useState<Answer | 'down'>(), [at, setAt] = useState<Page>({ name: 'who' }), turn = useRef(0), away = useRef(false)
  const ask = async () => {
    const mine = ++turn.current
    try {
      const got = await api<Answer>('/api/door', { signal: limit() })
      if (mine !== turn.current) return
      const back = got.on ? got.arrived : undefined
      if (back?.what === 'in') { away.current = false; await inTime(settle(back.look)); change({ id: back.person }); return }
      const child = !back && anew() && got.on ? got.people.find(p => p.id === got.always && p.role === 'child') : undefined
      if (child && await openFor(child, got).then(() => true, () => false)) return
      // Nobody has to sign in any more, or somebody went in through another tab.
      if (!got.on || (got.at === 'in' && !(anew() && (got.shared || child)))) { change(me.peek() ?? undefined); return }
      await inTime(wear(got.look))
      if (mine !== turn.current) return
      if (back) away.current = false
      setState(got); setAt(back ? back.what === 'down' ? { name: 'down' } : { name: 'arrived', how: back } : { name: got.people.length ? 'who' : 'sign-in' })
    } catch { if (mine === turn.current) setState('down') }
  }
  useEffect(() => { document.title = 'UnTube'; void wear(lastDoor()); void ask() }, [])
  useEffect(() => {
    if (state !== 'down') return undefined
    const again = () => { if (document.visibilityState !== 'hidden') void ask() }, t = setInterval(again, RETRY)
    addEventListener('online', again)
    return () => { clearInterval(t); removeEventListener('online', again) }
  }, [state])

  // On some devices the service opens over this page, which is still here afterwards.
  useEffect(() => {
    const seen = () => { if (away.current && document.visibilityState !== 'hidden') void ask() }
    document.addEventListener('visibilitychange', seen); addEventListener('pageshow', seen)
    return () => { document.removeEventListener('visibilitychange', seen); removeEventListener('pageshow', seen) }
  }, [])

  const { people, admin, shared, always = null, outside, arrived } = state && state !== 'down' ? state : { people: [], admin: '', shared: false }, who = 'who' in at ? at.who : undefined
  useEffect(() => { atDoor.value = true }, [])
  useEffect(() => { if (state) guests.value = who ? [tintOf(who)] : people.length ? people.map(tintOf) : NOBODY }, [state, who])

  const box = useRef<HTMLElement>(null), shut = (who?: Guest) => close(box.current!, who, coat, lies())
  const go = async (got: Inside, guest?: Guest, at?: string) => {
    await shut(guest)
    await inTime(settle(got.look))
    change(guest ? { ...guest, asks: false, password_at: '', shared, always, others: [] } : { id: got.person }, at)
  }
  /** Somebody new has no PIN and no password: that comes first, and can be skipped. */
  const welcome = (got: Inside) => { keep('untube_first_pin'); return go(got, undefined, '#settings/you') }
  const enter = (guest: Guest): Enter => async how => {
    try { await go(await api<Inside>('/api/door/open', { method: 'POST', json: { person: guest.id, ...how } }), guest) } catch (e) {
      // This device was signed out meanwhile, or nobody has to sign in any more.
      if (![401, 404, 409].includes((e as ApiError).status)) throw e
      await ask()
    }
  }
  /** How somebody without a PIN gets in. */
  const typed = (p: Guest) => outside && (p.outside || p.password === false) ? 'again' as const : 'password' as const
  /** A child has nothing to type. */
  const pick = (p: Guest) => {
    if (p.role !== 'child') setAt({ name: p.pin ? 'pin' : typed(p), who: p })
    else openFor(p, { always }, () => shut(p)).catch(e => { if (![401, 404, 409].includes((e as ApiError).status)) toast(msg`Not opened: ${(e as Error).message}`, { kind: 'error' }); void ask() })
  }
  const start = () => setAt({ name: people.length ? 'who' : 'sign-in' }), choose = () => setAt({ name: 'sign-in' }), own = () => setAt({ name: 'own' })
  const connect = () => setAt({ name: 'connect' }), first = arrived?.what === 'first' ? arrived : undefined
  /** Away from what somebody came back with. */
  const giveUp = () => { void api('/api/door/arrived', { method: 'DELETE' }).catch(() => {}); start() }
  const usual = who?.pin && (at.name === 'again' || (at.name === 'password' && typed(who) === 'password'))
  const back = usual ? () => setAt({ name: 'pin', who: who! }) : at.name === 'password' && typed(who!) === 'again' ? () => setAt({ name: 'again', who: who! })
    : at.name === 'connect' || at.name === 'same' ? () => setAt({ name: 'arrived', how: arrived as Exclude<Arrived, { what: 'in' | 'down' }> }) : at.name === 'arrived' || (at.name === 'down' && arrived) ? giveUp : at.name === 'own' || at.name === 'down' ? choose : at.name !== 'who' && people.length ? start : undefined
  const said = usual ? msg`Back to the PIN` : back === start ? msg`Back to who’s watching` : msg`Back`
  const ways: Ways = { service: outside?.name ?? '', only: !!outside?.only, onLeave: () => { away.current = true; knock(door.peek() || 'sign-in', false) }, onDown: () => setAt({ name: 'down' }), onOff: () => { void ask() } }

  const coat = painted.value >= 0 && skin.value === 'expressive' ? coatOf(accent.value, customColour.value, document.documentElement.dataset.theme !== 'light') : undefined
  const dressed = coat && dress(coat)

  return (
    <>
      {ios && <div class="roof" key={painted.value} style={dressed} />}
      <main ref={box} class={`door ${coat ? 'coat' : ''}`} style={dressed}>
        {state && coat && <Scatter key={calm.value ? 'calm' : ''} calm={calm.value} coat={coat} page={state === 'down' ? 'down' : `${at.name} ${who?.id ?? people.length}`} />}
        {back && <IconButton class="door-back" icon="arrow_back" label={said} onClick={back} />}
        {state === 'down' ? <div class="door-in" key="down"><Title>{msg`UnTube does not answer`}</Title><p class="mut">{msg`Check the connection. This page tries again by itself.`}</p><Button kind="fill" onClick={() => { void ask() }}>{msg`Try again`}</Button></div>
          : state && <div class="door-in" key={at.name}>
            {at.name === 'who' ? <Who people={people} onPick={pick} onOther={() => setAt({ name: 'sign-in' })} />
              : at.name === 'sign-in' && outside ? <Choose ways={ways} onOwn={own} />
              : at.name === 'sign-in' || at.name === 'own' ? <SignIn admin={admin} only={outside?.only} onIn={go} />
              : at.name === 'down' ? <Down ways={ways} onOwn={own} />
              : at.name === 'connect' ? <SignIn connect={{ name: first?.same ?? first?.name ?? '' }} onIn={go} />
              : at.name === 'same' ? <Same name={first?.same ?? ''} onConnect={connect} onIn={welcome} />
              : at.name === 'arrived' ? at.how.what === 'first' ? <First who={at.how} ways={ways} onConnect={connect} onSame={at.how.same ? () => setAt({ name: 'same' }) : undefined} onIn={welcome} />
                : at.how.what === 'no-access' ? <NoAccess as={at.how.as} ways={ways} onOwn={own} /> : <Failed why={at.how.why} ways={ways} onOwn={own} />
              : at.name === 'pin' ? <Pin who={who!} enter={enter(who!)} onBack={start} {...(typed(who!) === 'again' && { instead: msg`Another way` })} onPassword={() => setAt({ name: typed(who!), who: who! })} />
              : at.name === 'again' ? <Again who={who!} ways={ways} onPassword={() => setAt({ name: 'password', who: who! })} />
              : <Password who={who!} enter={enter(who!)} onBack={back!} />}
          </div>}
      </main>
    </>
  )
}
