/** What somebody sees who has only the link: a name, the player, and nothing else of UnTube. */
import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { me } from '../data/me'
import { coatNow, dress, NOBODY } from '../door/coat'
import { Person, Title } from '../door/Person'
import { Scatter } from '../door/Scatter'
import { Note, useTries } from '../door/tries'
import { CARD, sized } from '../lib/images'
import { msg, said } from '../lib/words'
import { Roof } from '../shell/Roof'
import { calm } from '../theme/calm'
import { atDoor, guests, wear, type DoorLook } from '../theme/theme'
import { Button } from '../ui/Button'
import { tintOf } from '../ui/Face'
import { Icon } from '../ui/Icon'
import { MORE } from '../ui/more'
import { filled, PasswordField } from '../ui/PasswordField'
import { Toasts } from '../ui/Toast'
import { Length } from '../video/Card'
import { ended } from './says'
import { Session, type End } from './session'
import { faceOf } from './Strip'
import { talk, type One, type Shown } from './talk'
import { useShown, Watching } from './Watching'

interface About { from: Pick<One, 'name' | 'shape' | 'tint' | 'draw' | 'photo' | 'person'>; password: boolean; /** Not told when there is a password. */ video?: Shown; /** How an admin wants the first page to look. */ look?: DoorLook }
type Host = ReturnType<typeof faceOf>

const RETRY = 5000
/** How long the page waits for the files of a theme before it goes on without them, in ms. */
const PATIENCE = 4000
/** For when this page is loaded anew. */
const NAME = 'untube_together_name'
const kept = () => { try { return sessionStorage.getItem(NAME) } catch { return null } }
const keep = (name: string) => { try { sessionStorage.setItem(NAME, name) } catch { /* typed again next time */ } }

export function Guest({ code }: { code: string }) {
  const [about, setAbout] = useState<About | 'down'>(), [gone, setGone] = useState(false), [s, setS] = useState<Session | null>(null)
  const known = about && about !== 'down' ? about : undefined, host = known && faceOf(known.from as One), end = gone ? 'over' : s?.end.value, inside = !!s && !end
  useEffect(() => {
    if (known || gone) return undefined
    let here = true, timer: ReturnType<typeof setTimeout> | undefined
    const ask = async () => {
      clearTimeout(timer)
      const { status, body } = await talk<About>(`/together/${code}/about`)
      if (!here) return
      if (body?.over) { setGone(true); return }
      if (status !== 200 || !body?.from) { setAbout('down'); timer = setTimeout(() => { void ask() }, RETRY); return }
      await Promise.race([wear(body.look), new Promise(r => setTimeout(r, PATIENCE))])
      if (here) setAbout(body)
    }
    void ask(); addEventListener('online', ask)
    return () => { here = false; clearTimeout(timer); removeEventListener('online', ask) }
  }, [code, !known, gone])
  useEffect(() => () => s?.leave(), [s])
  useEffect(() => { atDoor.value = !inside; guests.value = inside ? [] : host ? [tintOf(host)] : NOBODY; if (!inside) document.title = 'UnTube' }, [inside, !host])

  return <>
    {inside ? <Party s={s!} /> : end ? <Ended why={end} host={host?.name} again={end === 'left' || end === 'full' ? () => setS(null) : undefined} />
      : about === 'down' ? <Front at="down"><Title>{msg`UnTube does not answer`}</Title><p class="mut">{msg`Check the connection. This page tries again by itself.`}</p></Front>
      : known ? <Name code={code} about={known} host={host!} onIn={seat => setS(new Session({ code, seat, how: 'guest', link: '' }))} onOver={() => setGone(true)} /> : <Front at="" />}
    <Toasts />
  </>
}

/** Looks like the door of the app. */
function Front({ at, children }: { /** What it is about; the things around it make room for that. */ at: string; children?: ComponentChildren }) {
  const coat = coatNow()
  return (
    <>
      <Roof of={coat?.sf} />
      <main class={`door ${coat ? 'coat' : ''}`} style={coat && dress(coat)}>
        {at && coat && <Scatter key={calm.value ? 'calm' : ''} calm={calm.value} coat={coat} page={at} />}
        <div class="door-in" key={at}>{children}</div>
      </main>
    </>
  )
}

function Name({ code, about: { password, video }, host, onIn, onOver }: { code: string; about: About; host: Host; onIn: (seat: string) => void; onOver: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false)
  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    if (busy || tries.left) return
    const form = e.currentTarget as HTMLFormElement, name = filled(form, 'who')?.trim(), secret = name && password ? filled(form, 'password') : ''
    if (!name || secret === undefined) { tries.failed({ message: name ? msg`Fill in the password that came with the link` : msg`Fill in a name first` }); return }
    setBusy(true)
    const { status, body } = await talk<{ seat: string }>(`/together/${code}/in`, { name, ...(password && { password: secret }) })
    setBusy(false)
    if (body?.over) onOver()
    else if (status === 200 && body?.seat) { keep(name); onIn(body.seat) }
    else tries.failed({ message: body?.error ? said(body.error) : msg`No connection to UnTube`, more: body })
  }
  return (
    <Front at="name">
      <Person who={{ ...host, role: 'member' }} title={msg`${host.name} asks you to watch along`}>
        {video && <div class="tog-what"><span class="th"><img src={sized(`/together/${code}/picture`, CARD)} alt="" /><Length s={video.duration} /></span><span>{video.title}</span></div>}
      </Person>
      <form class="sign" noValidate onSubmit={e => { void submit(e) }}>
        <label class="lbl" for="tog-name">{msg`Your name`}</label>
        <input id="tog-name" name="who" class="field" type="text" defaultValue={kept() ?? me.peek()?.name ?? ''} maxLength={40} autocomplete="given-name" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint={password ? 'next' : 'go'} />
        {password && <PasswordField bad={tries.bad ? tries.id : undefined} />}
        <Button kind="fill" type="submit" icon="play_arrow" busy={busy} disabled={!!tries.left}>{msg`Watch along`}</Button>
        <Note tries={tries}>{password ? msg`${host.name} sees your name. The password came with the link.` : msg`${host.name} sees your name.`}</Note>
      </form>
    </Front>
  )
}

/** The frame of the app, without its menu. */
function Party({ s }: { s: Session }) {
  const got = useShown(s, true), title = s.state.value?.video.title
  useEffect(() => { if (title) document.title = msg`${title} - UnTube` }, [title])
  useEffect(() => { document.querySelector('h1')?.focus({ preventScroll: true }) }, [!title])
  return (
    <div class="app tog-out"><Roof /><div class="app-row"><main class="pane"><div class="page">
      {title ? <Watching s={s} got={got} guest leave={s.leave}><span class="logo"><span class="mark"><Icon name="play_arrow" /></span>{msg`UnTube`}</span></Watching> : <p class="wait mut" role="status">{msg`Loading`}</p>}
    </div></main></div></div>
  )
}

function Ended({ why, host, again }: { why: End; host: string | undefined; again: (() => void) | undefined }) {
  const { title, text } = why === 'left' ? { title: msg`You left`, text: msg`You can close this page, or come back for as long as it lasts.` }
    : why === 'over' ? { title: msg`It is over`, text: host ? msg`You can close this page. To watch again, ask ${host} for a new link.` : msg`You can close this page. To watch again, ask for a new link.` } : ended(why, host)
  return <Front at={why}><span class="blob"><Icon name={MORE.group} size={40} /></span><Title>{title}</Title><p class="mut says">{text}</p>{again && <Button kind="fill" onClick={again}>{why === 'left' ? msg`Watch along again` : msg`Try again`}</Button>}</Front>
}
