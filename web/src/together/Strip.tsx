/** Watching together, on the page with the player: who is here and what happened last below the picture, and what others do over it. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { copy } from '../lib/copy'
import { phone } from '../lib/screen'
import { msg } from '../lib/words'
import type { Playback } from '../player/playback'
import { Button, IconButton } from '../ui/Button'
import { Face } from '../ui/Face'
import { Icon, type IconSource } from '../ui/Icon'
import { MORE } from '../ui/more'
import { Switch } from '../ui/Switch'
import { happened, host, named } from './says'
import type { Session } from './session'
import type { One, State } from './talk'
import './together.css'

/** Until somebody chose a face their number gives one; without a number in UnTube the party gives them one. */
export const faceOf = (p: One) => ({ id: p.person || p.draw, name: p.name, shape: p.shape, tint: p.tint, photo: p.photo })
const SHOWN = 4
const Faces = ({ all }: { all: One[] }) => <span class="tog-faces" aria-hidden="true">{all.slice(0, SHOWN).map(p => <Face key={p.id} who={faceOf(p)} size={phone.value ? 30 : 36} />)}{all.length > SHOWN && <b>+{all.length - SHOWN}</b>}</span>

export function CopyLink({ link, kind }: { link: string; kind?: 'fill' }) {
  const [copied, setCopied] = useState(false), at = useRef<HTMLSpanElement>(null)
  return <span ref={at}><Button {...(kind && { kind })} icon={copied ? 'check' : MORE.copy} onClick={() => { void copy(link, at.current!).then(setCopied) }}>{copied ? msg`Copied` : msg`Copy link`}</Button></span>
}

/** `at`: the address of this page, to come back to. `leave`: for who watches along. */
export function Strip({ s, p, at = '', leave }: { s: Session; p: Playback; at?: string; leave?: () => void }) {
  const st = s.state.value, [open, setOpen] = useState(false)
  useLayoutEffect(() => s.tie(p), [s, p])
  useLayoutEffect(() => { if (at) s.place = at }, [s, at])
  if (!st) return null
  const all = st.people, n = all.length
  return (
    <section class="tog" aria-label={msg`Watching together`}>
      <div class="tog-line">
        <Faces all={all} />
        <div class="tog-text"><strong>{n < 2 ? msg`Waiting for the others` : s.host || n > 3 ? msg`${n} watching together` : msg`Watching with ${named(all.filter(o => o.id !== st.you).map(o => o.name))}`}</strong><span class="mut" role="status">{happened(st)}</span></div>
        <IconButton icon="expand_more" class={open ? 'tog-up' : ''} label={msg`Who is here`} aria-expanded={open} onClick={() => setOpen(!open)} />
        <div class="tog-acts">{s.host && s.at.link && <CopyLink link={s.at.link} />}{s.host ? <Button kind="danger" onClick={s.leave}>{msg`Stop`}</Button> : <Button onClick={leave}>{msg`Leave`}</Button>}</div>
      </div>
      {open && <All s={s} st={st} />}
    </section>
  )
}

/** Everybody, and what only the host decides. */
function All({ s, st }: { s: Session; st: State }) {
  return (
    <div class="tog-all">
      <ul class="opts">
        {st.people.map(p => (
          <li key={p.id} class="opt"><Face who={faceOf(p)} size={40} /><div class="opt-text"><strong>{p.id === st.you ? msg`You` : p.name}</strong><p class="mut">{p.id === st.host ? msg`Shares the video` : p.how === 'guest' ? msg`Came in with the link` : msg`Uses UnTube`}</p></div>
            {s.host && p.id !== st.host && <Button onClick={() => s.did({ what: 'remove', who: p.id })}>{msg`Remove`}</Button>}</li>
        ))}
        {st.asked?.map(p => <li key={`asked ${p.id}`} class="opt tog-wait"><Face who={p} size={40} /><div class="opt-text"><strong>{p.name}</strong><p class="mut">{msg`Asked, not here yet`}</p></div></li>)}
      </ul>
      {s.host && <div class="opts"><div class="opt"><div class="opt-text"><strong>{msg`Others may pause and jump`}</strong></div><Switch label={msg`Others may pause and jump`} checked={st.may} onChange={may => s.did({ what: 'may', may })} /></div></div>}
      {s.host && s.at.password && <p class="mut">{msg`The password is ${s.at.password}`}</p>}
    </div>
  )
}

/** For how long something is shown, and from when on it is worth telling, in ms. */
const FOR = 4000, WAITS = 1500
/** The same for the host who is not heard, in seconds; and when it is over without one. */
const QUIET = 5, GONE = 30
interface Told { text: string; who?: One | undefined }

/** Over the picture, also when that fills the screen. */
export function Notice({ s, p }: { s: Session; p: Playback }) {
  const st = s.state.value, tries = s.refused.value, along = !s.host, [told, setTold] = useState<Told | null>(null), [late, setLate] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef<number | undefined>(undefined), waits = along && !!st?.waits
  const tell = (what: Told) => { clearTimeout(timer.current); setTold(what); timer.current = setTimeout(() => setTold(null), FOR) }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!st) return
    const before = last.current, by = st.said
    last.current = by?.n ?? 0
    if (by && before !== undefined && by.n > before && by.who !== st.you) tell({ text: happened(st), who: st.people.find(o => o.id === by.who) })
  }, [st?.said?.n, !st])
  useEffect(() => { if (tries && st) tell({ text: msg`Only ${host(st)?.name ?? ''} can pause and jump` }) }, [tries])
  useEffect(() => { const t = waits && setTimeout(() => setLate(true), WAITS); return () => { if (t) clearTimeout(t); setLate(false) } }, [waits])
  if (s.lost.value) return <Said icon="cloud_off">{msg`No connection to UnTube`}</Said>
  if (!st) return null
  const robin = host(st)?.name ?? ''
  if (along && st.quiet >= QUIET) return <Said icon="cloud_off">{msg`${robin} lost the connection. Waiting ${Math.max(1, GONE - st.quiet)} s`}</Said>
  if (along && s.blocked) return <button type="button" class="pc tog-said" onClick={() => p.play()}><Icon name="play_arrow" size={24} /><span>{msg`Press play to watch along`}</span></button>
  if (along && st.looking) return <Said icon="search">{msg`${robin} is looking for another video`}</Said>
  if (late) return <Said icon="schedule">{msg`Waiting for ${robin}`}</Said>
  return told && <div class="pc tog-said" role="status">{told.who ? <Face who={faceOf(told.who)} size={26} /> : <Icon name={MORE.group} size={20} />}<span>{told.text}</span></div>
}
const Said = ({ icon, children }: { icon: IconSource; children: string }) => <div class="pc tog-said" role="status"><Icon name={icon} size={20} /><span>{children}</span></div>
