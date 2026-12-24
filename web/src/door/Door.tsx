import { useEffect, useRef, useState } from 'preact/hooks'
import { openFor } from '../data/child'
import { anew, change, me, type Card } from '../data/me'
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
import { Password } from './Password'
import { Title } from './Person'
import { Pin } from './Pin'
import { lies, Scatter } from './Scatter'
import { SignIn } from './SignIn'
import { Who } from './Who'

/** Someone who signed in on this device before. */
export type Guest = Card & { pin: number }
interface Answer { on: boolean; at: 'in' | 'who' | 'sign-in'; shared: boolean; /** The child for whom this device opens by itself. */ always?: number | null; people: Guest[]; admin: string; /** How an admin wants this page to look. */ look?: DoorLook }
export interface Inside { person: number; look: Parameters<typeof settle>[0] }
export type Enter = (how: { pin: string } | { password: string }) => Promise<void>

const RETRY = 5000
/** How long the page waits for the files of a theme before it goes on without them, in ms. */
const PATIENCE = 4000
const inTime = (what: Promise<unknown>) => Promise.race([what, new Promise(r => setTimeout(r, PATIENCE))])
/** Violet, teal and orange, where nobody is known yet. */
const NOBODY = [3, 6, 0]

type Page = { name: 'who' | 'sign-in' } | { name: 'pin' | 'password'; who: Guest }

/** Instead of the app, until somebody is in. Every way in loads the page anew. */
export function Door() {
  const [state, setState] = useState<Answer | 'down'>(), [at, setAt] = useState<Page>({ name: 'who' }), turn = useRef(0)
  const ask = async () => {
    const mine = ++turn.current
    try {
      const got = await api<Answer>('/api/door', { signal: limit() })
      if (mine !== turn.current) return
      const child = anew() && got.on ? got.people.find(p => p.id === got.always) : undefined
      if (child && await openFor(child, got).then(() => true, () => false)) return
      // Nobody has to sign in any more, or somebody went in through another tab.
      if (!got.on || (got.at === 'in' && !(anew() && (got.shared || child)))) { change(me.peek() ?? undefined); return }
      await inTime(wear(got.look))
      if (mine !== turn.current) return
      setState(got); setAt({ name: got.people.length ? 'who' : 'sign-in' })
    } catch { if (mine === turn.current) setState('down') }
  }
  useEffect(() => { document.title = 'UnTube'; void wear(lastDoor()); void ask() }, [])
  useEffect(() => {
    if (state !== 'down') return undefined
    const again = () => { if (document.visibilityState !== 'hidden') void ask() }, t = setInterval(again, RETRY)
    addEventListener('online', again)
    return () => { clearInterval(t); removeEventListener('online', again) }
  }, [state])

  const { people, admin, shared, always = null } = state && state !== 'down' ? state : { people: [], admin: '', shared: false }, who = 'who' in at ? at.who : undefined
  useEffect(() => { atDoor.value = true }, [])
  useEffect(() => { if (state) guests.value = who ? [tintOf(who)] : people.length ? people.map(tintOf) : NOBODY }, [state, who])

  const box = useRef<HTMLElement>(null), shut = (who?: Guest) => close(box.current!, who, coat, lies())
  const go = async (got: Inside, guest?: Guest) => {
    await shut(guest)
    await inTime(settle(got.look))
    change(guest ? { ...guest, asks: false, password_at: '', shared, always, others: [] } : { id: got.person })
  }
  const enter = (guest: Guest): Enter => async how => {
    try { await go(await api<Inside>('/api/door/open', { method: 'POST', json: { person: guest.id, ...how } }), guest) } catch (e) {
      // This device was signed out meanwhile, or nobody has to sign in any more.
      if (![401, 404, 409].includes((e as ApiError).status)) throw e
      await ask()
    }
  }
  /** A child has nothing to type. */
  const pick = (p: Guest) => {
    if (p.role !== 'child') setAt({ name: p.pin ? 'pin' : 'password', who: p })
    else openFor(p, { shared, always }, () => shut(p)).catch(e => { if (![401, 404, 409].includes((e as ApiError).status)) toast(`Not opened: ${(e as Error).message}`, { kind: 'error' }); void ask() })
  }
  const toWho = () => setAt({ name: 'who' }), usual = who?.pin && at.name === 'password'
  const back = usual ? () => setAt({ name: 'pin', who: who! }) : at.name !== 'who' && people.length ? toWho : undefined

  const coat = painted.value >= 0 && skin.value === 'expressive' ? coatOf(accent.value, customColour.value, document.documentElement.dataset.theme !== 'light') : undefined
  const own = coat && dress(coat)

  return (
    <>
      {ios && <div class="roof" key={painted.value} style={own} />}
      <main ref={box} class={`door ${coat ? 'coat' : ''}`} style={own}>
        {state && coat && <Scatter key={calm.value ? 'calm' : ''} calm={calm.value} coat={coat} page={state === 'down' ? 'down' : `${at.name} ${who?.id ?? people.length}`} />}
        {back && <IconButton class="door-back" icon="arrow_back" label={usual ? 'Back to the PIN' : 'Back to who’s watching'} onClick={back} />}
        {state === 'down' ? <div class="door-in" key="down"><Title>UnTube does not answer</Title><p class="mut">Check the connection. This page tries again by itself.</p><Button kind="fill" onClick={() => { void ask() }}>Try again</Button></div>
          : state && <div class="door-in" key={at.name}>
            {at.name === 'who' ? <Who people={people} onPick={pick} onOther={() => setAt({ name: 'sign-in' })} />
              : at.name === 'sign-in' ? <SignIn admin={admin} onIn={go} />
              : at.name === 'pin' ? <Pin who={who!} enter={enter(who!)} onBack={toWho} onPassword={() => setAt({ name: 'password', who: who! })} />
              : <Password who={who!} enter={enter(who!)} onBack={back!} />}
          </div>}
      </main>
    </>
  )
}
