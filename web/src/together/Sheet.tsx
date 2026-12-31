/** "Watch together": whom to ask, and what they may. Then the link, when there is one. */
import { useRef, useState } from 'preact/hooks'
import { me } from '../data/me'
import { api } from '../lib/api'
import { LINE, sized } from '../lib/images'
import { read, write } from '../lib/storage'
import { msg } from '../lib/words'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Face } from '../ui/Face'
import { MORE } from '../ui/more'
import { Switch } from '../ui/Switch'
import { toast } from '../ui/Toast'
import { Length } from '../video/Card'
import '../video/send.css'
import { company, mayLink, useStopped } from './may'
import { planning, type Plan } from './now'
import { named } from './says'
import { share } from './session'
import { CopyLink } from './Strip'

/** What the others are called by, where nobody signs in. */
const NAME = 'untube_together_name', isName = (v: unknown): v is string => typeof v === 'string'
const close = () => { planning.value = null }

export function Sheet() {
  const plan = planning.value
  return plan && <Choosing key={plan.id} plan={plan} />
}

function Ready({ link, password, who }: { link: string; password: string; who: string }) {
  const stopped = useStopped({ link })
  return (
    <Dialog open title={msg`The link is ready`} onClose={close}>
      <div class="stack" style={{ gap: '16px' }}>
        <p class="mut">{msg`Send it to whoever may watch along. It works until you stop.`}</p>
        <p class="tog-link">{link}</p>
        {stopped && <p class="bad" role="status">{stopped}</p>}
        {link.startsWith('http:') && <p class="mut">{msg`This link may only work in your home network. With an address for outside under "Address in messages" it works everywhere.`}</p>}
        {password && <p>{msg`They also need the password:`} <strong>{password}</strong></p>}
        <div class="tog-two"><CopyLink link={link} {...(!('share' in navigator) && { kind: 'fill' })} />{'share' in navigator && <Button kind="fill" icon="send" onClick={() => { navigator.share({ title: msg`Watch together`, url: link }).catch(() => { /* not sent after all */ }) }}>{msg`Share`}</Button>}</div>
        {who && <p class="mut">{msg`${who} got a message.`}</p>}
        <div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Done`}</Button></div>
      </div>
    </Dialog>
  )
}

function Choosing({ plan }: { plan: Plan }) {
  const people = company(), links = mayLink(), only = links && !people.length, nameless = !me.value
  const [asked, setAsked] = useState<number[]>([]), [open, setOpen] = useState(only), [password, setPassword] = useState(''), [may, setMay] = useState(true), [name, setName] = useState(() => read(NAME, '', isName))
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [ready, setReady] = useState(''), field = useRef<HTMLInputElement>(null)
  const turn = (id: number) => setAsked(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]), who = named(people.filter(p => asked.includes(p.id)).map(p => p.name)), secret = open ? password.trim() : ''
  const start = async (e: Event) => {
    e.preventDefault()
    if (busy) return
    if (nameless && !name.trim()) { setError(msg`Fill in a name first`); field.current?.focus(); return }
    setBusy(true); setError('')
    try {
      const { code, seat, link } = await api<{ code: string; seat: string; link: string }>('/api/together', { method: 'POST', json: { video: plan.id, asked, link: open, password: secret, may, ...(nameless && { name: name.trim() }) } })
      if (nameless) write(NAME, name.trim())
      plan.rest()
      share({ code, seat, how: 'host', link, password: secret })
      if (link) setReady(link); else { close(); toast(msg`${who} got a message`) }
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  if (ready) return <Ready link={ready} password={secret} who={who} />
  return (
    <Dialog open title={msg`Watch together`} onClose={close}>
      <form class="stack" noValidate onSubmit={start} style={{ gap: '16px' }}>
        <div class="with picked"><span class="th"><img src={sized(plan.picture, LINE)} alt="" /><Length s={plan.duration} /></span><strong>{plan.title}</strong></div>
        {nameless && <label class="stack"><span class="lbl">{msg`Your name`}</span><input ref={field} class="field" value={name} maxLength={40} autocomplete="given-name" enterkeyhint="done" onInput={e => { setName(e.currentTarget.value); setError('') }} /></label>}
        {people.length > 0 && <div class="stack" style={{ gap: '8px' }}><span class="lbl" id="tog-ask">{msg`Ask`}</span>
          <div class="pick-who" role="group" aria-labelledby="tog-ask">{people.map(p => <button key={p.id} type="button" role="checkbox" aria-checked={asked.includes(p.id)} onClick={() => turn(p.id)}><Face who={p} size={56} /><span>{p.name}</span></button>)}</div>
        </div>}
        <div class="opts tog-sheet">
          {links && <div class="opt"><div class="opt-text"><strong>{msg`Anyone with the link`}</strong><p class="mut">{msg`For people without UnTube. They fill in a name, and see only what you play.`}</p></div>{!only && <Switch label={msg`Anyone with the link`} checked={open} onChange={setOpen} />}</div>}
          {open && <label class="opt tog-pass"><span class="opt-text"><strong>{msg`Password (optional)`}</strong></span><input class="field" value={password} maxLength={60} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={e => setPassword(e.currentTarget.value)} /></label>}
          <div class="opt"><div class="opt-text"><strong>{msg`Others may pause and jump`}</strong><p class="mut">{msg`You always can. Volume and subtitles are up to each person.`}</p></div><Switch label={msg`Others may pause and jump`} checked={may} onChange={setMay} /></div>
        </div>
        <p class={error ? 'bad' : 'mut'} role={error ? 'alert' : undefined}>{error || msg`It ends when you stop it, or close this page.`}</p>
        <div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Cancel`}</Button><Button kind="fill" type="submit" icon={MORE.group} busy={busy} disabled={!open && !asked.length}>{msg`Start`}</Button></div>
      </form>
    </Dialog>
  )
}
