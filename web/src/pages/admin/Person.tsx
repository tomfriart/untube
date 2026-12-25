/** One person, as an admin looks after them. */
import { signal } from '@preact/signals'
import { useEffect, useMemo } from 'preact/hooks'
import { book } from '../../data/book'
import { settings } from '../../data/library'
import { me, type Card } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { bytes, count, since } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Amount } from '../../ui/Amount'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { confirm } from '../../ui/Confirm'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { DAYS, QUALITIES } from '../settings/fields'
import { Row } from '../settings/Row'
import { given, type Made } from './Once'

const AND = new Intl.ListFormat('en')
/** By whom, starting with who reads it. */
const by = (names: string[], me: string | undefined) => AND.format([...names.filter(n => n === me).map(() => 'you'), ...names.filter(n => n !== me)])

export interface Person extends Card { space: { used: number; /** GB; 0 is no limit. */ most: number }; /** Bytes of what nobody else has. */ only: number; quality: string; asks: boolean; last_here: string; devices: number; pin: boolean; /** Longest an admin of all. */ first: boolean; /** Who looks after a child. Not there before version 3.1. */ cared?: string[]; /** Whether a member may look after children. */ may_look?: boolean; /** Not there before version 3.8. */ password?: boolean
  /** Who they are at the service people sign in with; not there while there is none. `group`: where their role comes from, '' as everyone else there, null when it is chosen here. */ outside?: { name: string; as: string | null; group: string | null } }
/** `space_gb` is there while it is on its way. */
type Decided = Person & { space_gb?: number }
const HIGHEST = [...QUALITIES.filter(([q]) => q !== 'best'), ['', 'As the server']] as const

const becomes = (only: number) => {
  const days = Number(settings.peek().bin_days) || 0
  return !only ? 'No video is deleted.' : days ? `${bytes(only)} that nobody else has goes to the bin and stays there for ${count(days, ...DAYS)}.` : `${bytes(only)} that nobody else has is deleted.`
}

export function PersonRows({ person, all, reload, onGone }: { person: Person; all: Person[]; reload: () => unknown; onGone: () => void }) {
  const kept = useMemo(() => book<Decided>(`/api/admin/people/${person.id}`, signal<Partial<Decided>>(person)), [person.id])
  useEffect(() => { kept.take(person) }, [kept, person])
  const p: Decided = { ...person, ...kept.values.value }, { name } = p, mine = p.id === me.value?.id, at = `/api/admin/people/${p.id}`, most = p.space_gb ?? p.space.most
  const { act, busy } = useAct(reload), save = async (patch: Partial<Decided>) => { await kept.save(patch); void reload(); if ('role' in patch) refreshNow() }
  const role = async (role: 'member' | 'admin') => {
    if (mine && role !== 'admin' && !await confirm({ icon: MORE.group, title: 'Give up your role?', text: 'You no longer get to these pages. Only another admin can give the role back.', action: 'Give up' })) return
    void save({ role })
  }
  const none = p.password === false, there = p.outside
  const password = async () => {
    if (await confirm({ icon: MORE.lock, title: `Give ${name} a ${none ? '' : 'new '}password?`, text: none ? `${name} is signed out everywhere.` : `The old one stops working, and ${name} is signed out everywhere.`, action: none ? 'Give one' : 'Give a new one' })) void act('password', 'No new password', async () => { given.value = await api<Made>(`${at}/password`, { method: 'POST' }) })
  }
  const disconnect = async () => {
    if (await confirm({ icon: MORE.key, title: `Disconnect ${name} from ${there!.name}?`, text: `Devices where ${name} came in with ${there!.name} are signed out. ${name} can connect again with a name and password of UnTube.`, action: 'Disconnect' })) void act('outside', 'Not disconnected', () => api(`${at}/outside`, { method: 'DELETE' }), `${name} is disconnected`)
  }
  const signOut = async () => {
    if (await confirm({ icon: 'logout', title: `Sign ${name} out everywhere?`, text: `To come back ${name} needs a name and password.`, action: 'Sign out all' })) void act('devices', 'Not signed out', () => api(`${at}/devices`, { method: 'DELETE' }), `${name} is signed out everywhere`)
  }
  const remove = async () => {
    if (!await confirm({ title: `Remove ${name}?`, text: `The channels, playlists and progress of ${name} are gone for good. ${becomes(p.only)}`, action: 'Remove', danger: true })) return
    await act('remove', 'Not removed', async () => { await api(at, { method: 'DELETE' }); onGone(); refreshNow() }, `${name} is removed`)
  }
  const looks = async (may_look: boolean) => {
    const of = all.filter(c => c.cared?.includes(name)), alone = of.filter(c => c.cared!.length === 1), names = (l: Person[]) => AND.format(l.map(c => c.name))
    const text = `${name} no longer gets to the ${of.length > 1 ? 'pages' : 'page'} of ${names(of)}.${alone.length ? ` Nobody else looks after ${names(alone)}, so you will.` : ''}`
    if (may_look || !of.length || await confirm({ icon: MORE.group, title: `${name} no longer looks after children?`, text, action: 'Take away' })) void save({ may_look }).then(refreshNow)
  }
  const grow = async () => {
    const text = `${name} keeps all videos, favourites and channels, gets a password, and sees everything that waited for you. There is no watching time any more. A member cannot become a Kids profile again.`
    if (await confirm({ icon: MORE.group, title: `Make ${name} a member?`, text, action: 'Make a member' })) void act('grow', 'Not changed', async () => { given.value = await api<Made>(`${at}/member`, { method: 'POST' }); refreshNow() })
  }
  const last = since(p.last_here)
  const space = <Row title="Most space"><Amount label="Most space" value={most} max={100_000} step={5} unit={['GB', 'GB']} none="No limit" onChange={space_gb => { void save({ space_gb }) }} /></Row>
  const quality = <Row title="Highest quality" text="At most what the server allows."><Select label="Highest quality" value={p.quality} options={HIGHEST} onChange={quality => { void save({ quality }) }} /></Row>
  const gone = <Row title={`Remove ${name}`} text="What nobody else has goes to the bin."><Button kind="danger" busy={busy('remove')} onClick={() => { void remove() }}>Remove</Button></Row>
  if (p.role === 'child') {
    const { cared = [] } = p, own = cared.includes(me.value?.name ?? '')
    return (
      <div class="opts person">
        <Row title="Kids profile" text={cared.length ? `Looked after by ${by(cared, me.value?.name)}` : 'Nobody looks after it.'}>{own ? <Button href={href({ page: 'child', id: String(p.id) })}>Open</Button>
          : <Button busy={busy('look')} onClick={() => { void act('look', 'Not changed', async () => { await api(`${at}/look-after`, { method: 'POST' }); refreshNow() }, `You look after ${name} too`) }}>Look after</Button>}</Row>
        {space}{quality}
        <Row title="Old enough" text="Then it is somebody like all others, with a password."><Button busy={busy('grow')} onClick={() => { void grow() }}>Make a member</Button></Row>
        {gone}
      </div>
    )
  }
  return (
    <div class="opts person">
      {mine && p.first ? <Row title="Role" text="You are the first admin, so you cannot make yourself a member." />
        : there?.group != null ? <Row title="Role" text={`${p.role === 'admin' ? 'Admin' : 'Member'}, ${there.group ? `because of the group ${there.group} in ${there.name}.` : `as everyone in ${there.name} who is in none of the groups.`}`} />
        : <Row title="Role"><ButtonGroup label="Role" value={p.role} options={[['member', 'Member'], ['admin', 'Admin']]} onChange={r => { void role(r) }} /></Row>}
      {space}{quality}
      {p.role === 'member' && <Row title="New channels" text="Only those the server does not have yet."><ButtonGroup label="New channels" value={p.asks ? 'ask' : 'freely'} options={[['freely', 'Freely'], ['ask', 'Ask']]} onChange={v => { void save({ asks: v === 'ask' }) }} /></Row>}
      {p.role === 'member' && <Row title="May look after children" text="Adds Kids profiles, and answers their questions."><Switch label="May look after children" checked={!!p.may_look} onChange={on => { void looks(on) }} /></Row>}
      {mine ? <Row title="Your picture, PIN and password"><Button href={href({ page: 'settings', tab: 'you' })}>Open</Button></Row> : <>
        {there && <Row title={there.name} text={there.as === null ? 'Not connected yet' : `Connected as ${there.as || name}${none ? `. To disconnect, first give ${name} a password.` : ''}`}>{there.as !== null && <Button busy={busy('outside')} disabled={none} onClick={() => { void disconnect() }}>Disconnect</Button>}</Row>}
        {p.pin && <Row title="PIN" text={`Set by ${name}`}><Button busy={busy('pin')} onClick={() => { void act('pin', 'Not taken away', () => api(`${at}/pin`, { method: 'DELETE' }), `${name} has no PIN any more`) }}>Take away</Button></Row>}
        <Row title="Password" text={none ? `${name} has none yet.` : undefined}><Button busy={busy('password')} onClick={() => { void password() }}>{none ? 'Give one' : 'Give a new one'}</Button></Row>
        <Row title="Devices" text={!p.devices ? 'Signed in nowhere' : p.devices === 1 ? `1, used ${last}` : `${p.devices}, the last one ${last}`}><Button busy={busy('devices')} disabled={!p.devices} onClick={() => { void signOut() }}>Sign out all</Button></Row>
        {gone}
      </>}
    </div>
  )
}
