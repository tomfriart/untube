/** Signing in with authentik, or another service with OpenID Connect. */
import { useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { me } from '../../data/me'
import { useThere, type Went } from '../../data/there'
import { api } from '../../lib/api'
import { copy } from '../../lib/copy'
import { since } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { ITEMS, type SectionName } from '../settings/catalog'
import { Contents } from '../settings/Contents'
import { Row, Section, Setting } from '../settings/Row'
import { Idle } from './Idle'
import { Served } from './Served'
import { LoginScreen } from '../settings/LoginScreen'
import { msg, NUMBERS } from '../../lib/words'

type Role = 'admin' | 'member'
interface Group { name: string; role: Role }
interface Service { on: boolean; issuer: string; client: string; /** There is one; which one the server keeps to itself. */ secret: boolean; name: string; groups: Group[]; others: '' | 'member'; new: boolean; /** The only one of UnTube that the service knows; '': whichever one somebody is at. */ address: string; /** When it said last that a session is over. */ heard: string; /** Whether names and passwords of here open UnTube too. */ passwords: boolean; /** Whose still does when they do not. */ keeper: string; /** Who does not sign in with it yet. */ unconnected: string[] }
type Some = Partial<Omit<Service, 'secret' | 'heard' | 'keeper' | 'unconnected'>> & { secret?: string }
type Save = (what: Some | ((now: Service) => Some)) => Promise<unknown>
const PATH = '/api/admin/sign-in', CONTENTS: SectionName[] = ['ways_in', 'without_use', 'login_screen', 'copy_over', 'service', 'who_is_what', 'new_people']

const AND = new Intl.ListFormat(NUMBERS)
const ready = (is: Service) => !!is.issuer && !!is.client, FIRST = msg`Fill in the address of authentik and the client ID first.`

/** Saves something, and keeps what the server has against it. */
function useTurn(put: Save) {
  const [why, setWhy] = useState(''), [busy, setBusy] = useState(false)
  const turn = async (what: Some) => {
    setWhy(''); setBusy(true)
    try { await put(what) } catch (e) { setWhy((e as Error).message) } finally { setBusy(false) }
  }
  return { why: why || undefined, busy, turn }
}

function Passwords({ is, put }: { is: Service; put: Save }) {
  const { why, busy, turn } = useTurn(put), waiting = is.unconnected.filter(n => n !== me.value?.name)
  const change = async (passwords: boolean) => {
    const who = AND.format(waiting), not = !waiting.length ? '' : ' ' + (waiting.length === 1 ? msg`${who} is not connected yet: their first time with ${is.name} still takes their name and password.` : msg`${who} are not connected yet: their first time with ${is.name} still takes their name and password.`)
    if (passwords || await confirm({ icon: MORE.key, title: msg`Only with ${is.name}?`, text: msg`Everybody but you signs in with ${is.name} from then on. Devices that are signed in stay so.${not}`, action: msg`Switch off` })) void turn({ passwords })
  }
  const text = !is.passwords ? is.keeper === me.value?.name ? msg`Only you still get in with them, for when ${is.name} does not answer.` : msg`Only ${is.keeper} still gets in with them, for when ${is.name} does not answer.`
    : msg`For everybody who has one. ${is.on ? msg`Switched off, only you keep yours, for when ${is.name} does not answer.` : msg`You can switch it off once ${is.name} is on.`}`
  return <Setting is="passwords_on" text={text} warn={why}><Switch label={ITEMS.passwords_on.title} checked={is.passwords} disabled={busy || (!is.on && is.passwords)} onChange={on => { void change(on) }} /></Setting>
}

function Turn({ is, put }: { is: Service; put: Save }) {
  const { why, busy, turn } = useTurn(put), can = ready(is)
  return <Setting is="outside_on" text={can ? undefined : msg`Fill in the address of authentik and the client ID below first.`} warn={why}><Switch label={ITEMS.outside_on.title} checked={is.on} disabled={busy || (!can && !is.on)} onChange={on => { void turn({ on }) }} /></Setting>
}

/** So many groups are named; some are in dozens. */
const NAMED = 8
/** Goes there and back, and says what came back. Nothing changes. */
function Try({ is }: { is: Service }) {
  const [went, setWent] = useState<Went>(), [bad, setBad] = useState(''), { go, busy } = useThere('try', setWent)
  const run = () => { setWent(undefined); setBad(''); go(`${PATH}/try`).catch(e => setBad((e as Error).message)) }
  const { as, groups = [], role } = went ?? {}, more = groups.length - NAMED, why = bad || went?.bad
  const names = AND.format(more > 0 ? [...groups.slice(0, NAMED), msg`${more} more`] : groups), known = !groups.length ? msg`${is.name} knows you as ${as}, in no group.` : groups.length > 1 ? msg`${is.name} knows you as ${as}, in the groups ${names}.` : msg`${is.name} knows you as ${as}, in the group ${names}.`
  const text = !ready(is) ? FIRST : why ? undefined : !went ? msg`Signs you in there and shows what comes back. Nothing changes here.`
    : role && <span class="it-works"><Icon name={MORE.check_circle} size={18} /><span>{msg`It works. ${known} That makes ${role === 'admin' ? msg`an admin` : msg`a member`}.`}</span></span>
  return <Setting is="outside_try" text={text || undefined} warn={why || (went && !role ? msg`It works, but this account gets no access. ${known}` : undefined)}><Button busy={busy} disabled={!ready(is)} onClick={run}>{went || bad ? msg`Try again` : msg`Try`}</Button></Setting>
}

function Address({ at, title, called, text }: { at: string; title: string; /** After "Copy". */ called: string; text?: string }) {
  const [copied, setCopied] = useState<boolean>(), box = useRef<HTMLDivElement>(null)
  return (
    <Row wide title={title} text={text}>
      <div class="to-copy" ref={box}>
        <input class="field" readOnly value={at} aria-label={title} onFocus={e => e.currentTarget.select()} />
        <IconButton kind="soft" icon={copied ? 'check' : MORE.copy} label={copied ? msg`Copied` : msg`Copy the ${called}`} onClick={() => { void copy(at, box.current!).then(setCopied) }} />
      </div>
      {copied === false && <p class="bad" role="alert">{msg`This browser does not let UnTube copy. Select the line above.`}</p>}
    </Row>
  )
}

function AddGroup({ onAdd, onClose }: { onAdd: (g: Group) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(''), [role, setRole] = useState<Role>('member'), [busy, setBusy] = useState(false)
  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    if (await onAdd({ name: name.trim(), role })) onClose(); else setBusy(false)
  }
  return (
    <Dialog open title={msg`Add a group`} onClose={onClose}>
      <form class="stack" noValidate onSubmit={submit} style={{ gap: '16px' }}>
        <label class="stack"><span class="lbl">{msg`Name of the group`}</span><input class="field" data-first maxLength={200} autocomplete="off" autocapitalize="none" spellcheck={false} value={name} onInput={e => setName(e.currentTarget.value)} /></label>
        <p class="mut">{msg`Exactly as it is called in authentik.`}</p>
        <div class="stack"><span class="lbl">{msg`Role`}</span><ButtonGroup label={msg`Role`} value={role} options={[['member', msg`Member`], ['admin', msg`Admin`]]} onChange={setRole} /></div>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>{msg`Add`}</Button></div>
      </form>
    </Dialog>
  )
}

function Groups({ is, save }: { is: Service; save: Save }) {
  const [adding, setAdding] = useState(false), set = (to: (groups: Group[]) => Group[]) => save(now => ({ groups: to(now.groups) }))
  return (
    <Section name="who_is_what" acts={<Button icon="add" onClick={() => setAdding(true)}>{msg`Add`}</Button>}>
      {is.groups.map(g => (
        <Row key={g.name} title={g.name} text={msg`Group in authentik`}><div class="opt-acts">
          <Select label={msg`${g.name} becomes`} value={g.role} options={[['admin', msg`Admin`], ['member', msg`Member`]]} onChange={(role: Role) => { void set(all => all.map(o => o.name === g.name ? { ...o, role } : o)) }} />
          <IconButton icon="delete" label={msg`Remove ${g.name}`} onClick={() => { void set(all => all.filter(o => o.name !== g.name)) }} />
        </div></Row>
      ))}
      <Row title={msg`Everyone else`}><Select label={msg`Everyone else becomes`} value={is.others} options={[['', msg`No access`], ['member', msg`Member`]]} onChange={others => { void save({ others }) }} /></Row>
      <Row title="" text={msg`Looked at each time somebody signs in; the highest one counts. A group never makes a Kids profile.`} />
      {adding && <AddGroup onAdd={g => set(all => [...all, g])} onClose={() => setAdding(false)} />}
    </Section>
  )
}

export function SignIn() {
  const got = useGet<Service>(PATH), { act } = useAct(), last = useRef<Promise<unknown>>(Promise.resolve()), turn = useRef(0), is = got.data.value
  // One after the other: a tap on the switch also leaves the field one was typing in, and that has to be there first.
  const put: Save = what => {
    const mine = last.current.catch(() => {}).then(async () => { got.data.value = await api<Service>(PATH, { method: 'PUT', json: typeof what === 'function' ? what(got.data.value!) : what }); return true })
    return last.current = mine
  }
  const save: Save = what => act(`save ${++turn.current}`, msg`Not saved`, () => put(what))
  return (
    <div class="two">
      <div class="two-main">
        <Section name="ways_in"><Loaded got={got} what={msg`How people sign in`}>{is => <><Passwords is={is} put={put} /><Turn is={is} put={put} /></>}</Loaded></Section>
        <Idle />
        <Served><LoginScreen /></Served>
        {is && <>
        <Section name="copy_over">
          <Setting is="outside_address" wide><TextField type="url" label={ITEMS.outside_address.title} placeholder={location.origin} value={is.address} onChange={address => { void save({ address }) }} /></Setting>
          <Address at={(is.address || location.origin) + '/signed-in'} title={msg`Redirect URI`} called="redirect URI" text={is.address ? undefined : msg`For the address you have open now. Add one for every address you use.`} />
          <Row title="" text={msg`If you fill in the Logout URI too, signing out in authentik also signs out here. The same happens when a session there runs out. Leave the Logout Method on Back-channel.`} />
          <Address at={(is.address || location.origin) + '/signed-out'} title={msg`Logout URI`} called="logout URI" text={is.heard ? msg`Last heard from authentik ${since(is.heard)}` : msg`Nothing heard from authentik yet. It comes to this address by itself, so nothing in front of UnTube may ask it to sign in.`} />
        </Section>
        <Section name="service">
          <Setting is="outside_issuer" wide><TextField type="url" label={ITEMS.outside_issuer.title} placeholder="https://auth.example.com/application/o/untube/" value={is.issuer} onChange={issuer => { void save({ issuer }) }} /></Setting>
          <Setting is="outside_client" wide><TextField label={ITEMS.outside_client.title} value={is.client} onChange={client => { void save({ client }) }} /></Setting>
          <Setting is="outside_secret" wide><TextField type="password" label={ITEMS.outside_secret.title} placeholder={is.secret ? msg`Saved. Type a new one to change it` : undefined} value="" onChange={secret => { void save({ secret }) }} /></Setting>
          <Setting is="outside_name" wide text={msg`“Continue with ${is.name}”`}><TextField label={ITEMS.outside_name.title} value={is.name} onChange={name => { void save({ name }) }} /></Setting>
          <Try is={is} />
        </Section>
        <Groups is={is} save={save} />
        <Section name="new_people"><Setting is="outside_new"><Switch label={ITEMS.outside_new.title} checked={is.new} onChange={on => { void save({ new: on }) }} /></Setting></Section>
        <div class="opts"><Row lead={<Icon name="person" />} title={msg`Kids profiles stay out of this`} text={msg`They never sign in with authentik. You open them from your own device, as now, and leaving takes a PIN or a password of UnTube.`} /></div>
        </>}
      </div>
      <Contents of={CONTENTS} />
    </div>
  )
}
