import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { useGet, useNews } from '../../data/get'
import { settings } from '../../data/library'
import { change, me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { ofSpace, since } from '../../lib/format'
import { phone } from '../../lib/screen'
import { ROLE } from '../../shell/Own'
import { PageHead } from '../../shell/PageHead'
import { go, href, up, type Route } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Empty } from '../../ui/Empty'
import { Portrait as Face } from '../../kids/Portrait'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Wave } from '../../ui/Progress'
import { Table } from '../../ui/Table'
import { Row, Section } from '../settings/Row'
import { AddPerson } from './AddPerson'
import { Forgot } from './Forgot'
import { given, Once } from './Once'
import { PersonRows, type Person } from './Person'

const LIST: Route = { page: 'admin', tab: 'people' }, one = (p: Person) => ({ ...LIST, at: String(p.id) })
const usePeople = () => { const got = useGet<Person[]>('/api/admin/people'); useNews(got, 'me'); return got }
const adminsOf = (all: Person[]) => all.filter(p => p.role === 'admin').length
const left = () => go(LIST, { replace: true })
const isMe = (p: Person) => p.id === me.value?.id
const here = (p: Person) => { const last = isMe(p) ? 'now' : since(p.last_here) || 'not yet'; return last[0]!.toUpperCase() + last.slice(1) }

const COLUMNS = [['Name', 32], ['Role', 18], ['Space', 27], ['Last here', 23]] as const
function InTable({ all, open }: { all: Person[]; open: Person | undefined }) {
  return <Table label="People" columns={COLUMNS} opens>{all.map(p => (
    // The link is for the keyboard and for reading aloud; with a mouse the whole row does the same.
    <tr key={p.id} class={p === open ? 'now' : ''} onClick={e => { if (!(e.target as Element).closest('a')) go(one(p)) }}>
      <th scope="row"><div class="with"><Face who={p} size={44} /><div><a href={href(one(p))} aria-current={p === open ? 'true' : undefined}>{p.name}</a>{isMe(p) && <span class="mut">You</span>}</div></div></th>
      <td>{ROLE[p.role]}</td><td>{ofSpace(p.space.used, p.space.most)}{!!p.space.most && <Wave value={p.space.used / 1024 ** 3 / p.space.most * 100} />}</td><td>{here(p)}</td>
    </tr>
  ))}</Table>
}
const InRows = ({ all }: { all: Person[] }) => <>{all.map(p => (
  <a key={p.id} class="opt led to-one" href={href(one(p))}><Face who={p} size={44} /><div class="opt-text"><strong>{p.name}</strong><p class="mut">{ROLE[p.role]}, {ofSpace(p.space.used, p.space.most)}</p></div><Icon name={MORE.chevron_right} size={20} /></a>
))}</>

/** The opened person beside the table, or under it where there is no room. */
function Beside({ person, all, reload }: { person: Person; all: Person[]; reload: () => unknown }) {
  const box = useRef<HTMLElement>(null)
  useLayoutEffect(() => { if (matchMedia('(max-width: 1180px)').matches) box.current?.scrollIntoView?.({ block: 'nearest' }) }, [person.id])
  // Back to the row it was opened from, also for the keyboard.
  const close = () => { document.querySelector<HTMLElement>(`.t a[href="${href(one(person))}"]`)?.focus(); up(LIST) }
  return (
    <aside class="one" ref={box} aria-label={person.name}>
      <Section lead={<Face who={person} size={44} />} title={person.name} acts={<IconButton icon="close" label="Close" onClick={close} />} bare><PersonRows key={person.id} person={person} all={all} reload={reload} onGone={left} /></Section>
    </aside>
  )
}

export function People({ at }: { at: string | undefined }) {
  const got = usePeople(), { act, busy } = useAct(), [adding, setAdding] = useState(false), all = got.data.value, open = all?.find(p => String(p.id) === at)
  const alone = all?.length === 1, add = (label: string) => <Button kind="fill" icon={MORE.person_add} onClick={() => setAdding(true)}>{label}</Button>
  const off = async () => {
    const bin = Number(settings.peek().bin_days) ? ' What is in the bin is deleted.' : ''
    if (!await confirm({ title: 'Turn it off?', text: `Nobody has to sign in any more, on any device. Your channels, videos and settings stay. Your name, password and PIN are forgotten.${bin}`, action: 'Turn off', icon: MORE.group })) return
    await act('off', 'Not turned off', async () => { await api('/api/several', { method: 'DELETE' }); change() })
  }
  const acts = !!all && !alone && add(phone.value ? 'Add' : 'Add a person')
  return (
    <div class={`two ${open ? 'with-one' : ''}`}>
      <div class="two-main">
        <Section title="People" acts={acts}>
          <Loaded got={got} what="People">{all => alone ? <Row lead={<Face who={all[0]!} size={44} />} title={all[0]!.name} text="Admin, that is you"><Button href={href(one(all[0]!))}>Open</Button></Row> : phone.value ? <InRows all={all} /> : <InTable all={all} open={open} />}</Loaded>
        </Section>
        {alone && <>
          <section class="invite"><Icon name={MORE.group} size={40} /><h2>Who else watches here?</h2><p class="mut">Each person starts with an empty feed. Channels you already have are there for them at once.</p>{add('Add a person')}</section>
          <div class="opts"><Row title="Several people" text="You can still turn it off, because you are the only one."><Button busy={busy('off')} onClick={() => { void off() }}>Turn off</Button></Row><Forgot others={false} /></div>
        </>}
        {all && !alone && <>
          <p class="mut aside">You cannot see what others watch. If you give someone a new password you could sign in as them, and they would notice.</p>
          <div class="opts">{adminsOf(all) === 1 && <Row title="Always one admin" text="You are the only one, so your role cannot be taken away." />}<Forgot others={adminsOf(all) > 1} /></div>
        </>}
      </div>
      {open && all && <Beside person={open} all={all} reload={got.reload} />}
      {adding && <AddPerson onClose={() => setAdding(false)} onFailed={got.reload} onMade={made => { setAdding(false); void got.reload(); refreshNow(); if (made.password) given.value = made; else go({ page: 'child', id: String(made.person) }) }} />}
      <Once />
    </div>
  )
}

/** On a phone one person is a page of its own. */
export function OnePerson({ at }: { at: string }) {
  const got = usePeople(), all = got.data.value, p = all?.find(p => String(p.id) === at), known = p ?? [me.value!, ...me.value!.others].find(o => String(o.id) === at)
  return (
    <>
      <PageHead title={known?.name ?? 'Person'} lead={<><IconButton class="to-list" icon="arrow_back" label="Back to People" onClick={() => up(LIST)} />{known && <Face who={known} size={44} />}</>} />
      {p && all ? <PersonRows person={p} all={all} reload={got.reload} onGone={left} /> : <Loaded got={got} what="People">{() => <Empty icon={MORE.group} title="This person is not here any more" text="Another admin may have removed them." />}</Loaded>}
      <Once />
    </>
  )
}
