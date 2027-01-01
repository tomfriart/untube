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
import { msg, NUMBERS } from '../../lib/words'

const AND = new Intl.ListFormat(NUMBERS)
/** By whom, starting with who reads it. */
const by = (names: string[], me: string | undefined) => AND.format([...names.filter(n => n === me).map(() => msg`you`), ...names.filter(n => n !== me)])

export interface Person extends Card { space: { used: number; /** GB; 0 is no limit. */ most: number }; /** Bytes of what nobody else has. */ only: number; quality: string; asks: boolean; last_here: string; devices: number; pin: boolean; /** Whether an admin let this member into Cinema. */ cinema?: boolean; /** Longest an admin of all. */ first: boolean; /** Who looks after a child. Not there before version 3.1. */ cared?: string[]; /** Whether a member may look after children. */ may_look?: boolean; /** Not there before version 3.8. */ password?: boolean
  /** Who they are at the service people sign in with; not there while there is none. `group`: where their role comes from, '' as everyone else there, null when it is chosen here. */ outside?: { name: string; as: string | null; group: string | null } }
/** `space_gb` is there while it is on its way. */
type Decided = Person & { space_gb?: number }
const HIGHEST = [...QUALITIES.filter(([q]) => q !== 'best'), ['', msg`As the server`]] as const

const becomes = (only: number) => {
  const days = Number(settings.peek().bin_days) || 0
  return !only ? msg`No video is deleted.` : days ? msg`${bytes(only)} that nobody else has goes to the bin and stays there for ${count(days, ...DAYS)}.` : msg`${bytes(only)} that nobody else has is deleted.`
}

export function PersonRows({ person, all, reload, onGone }: { person: Person; all: Person[]; reload: () => unknown; onGone: () => void }) {
  const kept = useMemo(() => book<Decided>(`/api/admin/people/${person.id}`, signal<Partial<Decided>>(person)), [person.id])
  useEffect(() => { kept.take(person) }, [kept, person])
  const p: Decided = { ...person, ...kept.values.value }, { name } = p, mine = p.id === me.value?.id, at = `/api/admin/people/${p.id}`, most = p.space_gb ?? p.space.most
  const { act, busy } = useAct(reload), save = async (patch: Partial<Decided>) => { await kept.save(patch); void reload(); if ('role' in patch) refreshNow() }
  const role = async (role: 'member' | 'admin') => {
    if (mine && role !== 'admin' && !await confirm({ icon: MORE.group, title: msg`Give up your role?`, text: msg`You no longer get to these pages. Only another admin can give the role back.`, action: msg`Give up` })) return
    void save({ role })
  }
  const none = p.password === false, there = p.outside
  const password = async () => {
    if (await confirm({ icon: MORE.lock, title: none ? msg`Give ${name} a password?` : msg`Give ${name} a new password?`, text: none ? msg`${name} is signed out everywhere.` : msg`The old one stops working, and ${name} is signed out everywhere.`, action: none ? msg`Give one` : msg`Give a new one` })) void act('password', msg`No new password`, async () => { given.value = await api<Made>(`${at}/password`, { method: 'POST' }) })
  }
  const disconnect = async () => {
    if (await confirm({ icon: MORE.key, title: msg`Disconnect ${name} from ${there!.name}?`, text: msg`Devices where ${name} came in with ${there!.name} are signed out. ${name} can connect again with a name and password of UnTube.`, action: msg`Disconnect` })) void act('outside', msg`Not disconnected`, () => api(`${at}/outside`, { method: 'DELETE' }), msg`${name} is disconnected`)
  }
  const signOut = async () => {
    if (await confirm({ icon: 'logout', title: msg`Sign ${name} out everywhere?`, text: msg`To come back ${name} needs a name and password.`, action: msg`Sign out all` })) void act('devices', msg`Not signed out`, () => api(`${at}/devices`, { method: 'DELETE' }), msg`${name} is signed out everywhere`)
  }
  const remove = async () => {
    if (!await confirm({ title: msg`Remove ${name}?`, text: msg`The channels, playlists and progress of ${name} are gone for good. ${becomes(p.only)}`, action: msg`Remove`, danger: true })) return
    await act('remove', msg`Not removed`, async () => { await api(at, { method: 'DELETE' }); onGone(); refreshNow() }, msg`${name} is removed`)
  }
  const looks = async (may_look: boolean) => {
    const of = all.filter(c => c.cared?.includes(name)), alone = of.filter(c => c.cared!.length === 1), names = (l: Person[]) => AND.format(l.map(c => c.name))
    const text = `${of.length > 1 ? msg`${name} no longer gets to the pages of ${names(of)}.` : msg`${name} no longer gets to the page of ${names(of)}.`}${alone.length ? msg` Nobody else looks after ${names(alone)}, so you will.` : ''}`
    if (may_look || !of.length || await confirm({ icon: MORE.group, title: msg`${name} no longer looks after children?`, text, action: msg`Take away` })) void save({ may_look }).then(refreshNow)
  }
  const grow = async () => {
    const text = msg`${name} keeps all videos, favourites and channels, gets a password, and sees everything that waited for you. There is no watching time any more. A member cannot become a Kids profile again.`
    if (await confirm({ icon: MORE.group, title: msg`Make ${name} a member?`, text, action: msg`Make a member` })) void act('grow', msg`Not changed`, async () => { given.value = await api<Made>(`${at}/member`, { method: 'POST' }); refreshNow() })
  }
  const last = since(p.last_here)
  const space = <Row title={msg`Most space`}><Amount label={msg`Most space`} value={most} max={100_000} step={5} unit={['GB', 'GB']} none={msg`No limit`} onChange={space_gb => { void save({ space_gb }) }} /></Row>
  const quality = <Row title={msg`Highest quality`} text={msg`At most what the server allows.`}><Select label={msg`Highest quality`} value={p.quality} options={HIGHEST} onChange={quality => { void save({ quality }) }} /></Row>
  const gone = <Row title={msg`Remove ${name}`} text={msg`What nobody else has goes to the bin.`}><Button kind="danger" busy={busy('remove')} onClick={() => { void remove() }}>{msg`Remove`}</Button></Row>
  if (p.role === 'child') {
    const { cared = [] } = p, own = cared.includes(me.value?.name ?? '')
    return (
      <div class="opts person">
        <Row title={msg`Kids profile`} text={cared.length ? msg`Looked after by ${by(cared, me.value?.name)}` : msg`Nobody looks after it.`}>{own ? <Button href={href({ page: 'child', id: String(p.id) })}>{msg`Open`}</Button>
          : <Button busy={busy('look')} onClick={() => { void act('look', msg`Not changed`, async () => { await api(`${at}/look-after`, { method: 'POST' }); refreshNow() }, msg`You look after ${name} too`) }}>{msg`Look after`}</Button>}</Row>
        {space}{quality}
        <Row title={msg`Old enough`} text={msg`Then it is somebody like all others, with a password.`}><Button busy={busy('grow')} onClick={() => { void grow() }}>{msg`Make a member`}</Button></Row>
        {gone}
      </div>
    )
  }
  return (
    <div class="opts person">
      {mine && p.first ? <Row title={msg`Role`} text={msg`You are the first admin, so you cannot make yourself a member.`} />
        : there?.group != null ? <Row title={msg`Role`} text={`${p.role === 'admin' ? msg`Admin` : msg`Member`}, ${there.group ? msg`because of the group ${there.group} in ${there.name}.` : msg`as everyone in ${there.name} who is in none of the groups.`}`} />
        : <Row title={msg`Role`}><ButtonGroup label={msg`Role`} value={p.role} options={[['member', msg`Member`], ['admin', msg`Admin`]]} onChange={r => { void role(r) }} /></Row>}
      {space}{quality}
      {p.role === 'member' && <Row title={msg`New channels`} text={msg`Only those the server does not have yet.`}><ButtonGroup label={msg`New channels`} value={p.asks ? 'ask' : 'freely'} options={[['freely', msg`Freely`], ['ask', msg`Ask`]]} onChange={v => { void save({ asks: v === 'ask' }) }} /></Row>}
      {p.role === 'member' && <Row title={msg`May look after children`} text={msg`Adds Kids profiles, and answers their questions.`}><Switch label={msg`May look after children`} checked={!!p.may_look} onChange={on => { void looks(on) }} /></Row>}
      {p.role === 'member' && me.value?.films && <Row title={msg`Cinema`} text={msg`May watch the films and series of this server.`}><Switch label={msg`Cinema`} checked={!!p.cinema} onChange={cinema => { void save({ cinema }) }} /></Row>}
      {mine ? <Row title={msg`Your picture, PIN and password`}><Button href={href({ page: 'settings', tab: 'you' })}>{msg`Open`}</Button></Row> : <>
        {there && <Row title={there.name} text={there.as === null ? msg`Not connected yet` : msg`Connected as ${there.as || name}${none ? msg`. To disconnect, first give ${name} a password.` : ''}`}>{there.as !== null && <Button busy={busy('outside')} disabled={none} onClick={() => { void disconnect() }}>{msg`Disconnect`}</Button>}</Row>}
        {p.pin && <Row title={msg`PIN`} text={msg`Set by ${name}`}><Button busy={busy('pin')} onClick={() => { void act('pin', msg`Not taken away`, () => api(`${at}/pin`, { method: 'DELETE' }), msg`${name} has no PIN any more`) }}>{msg`Take away`}</Button></Row>}
        <Row title={msg`Password`} text={none ? msg`${name} has none yet.` : undefined}><Button busy={busy('password')} onClick={() => { void password() }}>{none ? msg`Give one` : msg`Give a new one`}</Button></Row>
        <Row title={msg`Devices`} text={!p.devices ? msg`Signed in nowhere` : p.devices === 1 ? msg`1, used ${last}` : msg`${p.devices}, the last one ${last}`}><Button busy={busy('devices')} disabled={!p.devices} onClick={() => { void signOut() }}>{msg`Sign out all`}</Button></Row>
        {gone}
      </>}
    </div>
  )
}
