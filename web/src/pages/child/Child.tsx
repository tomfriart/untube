/** One child, as who looks after it sees it. */
import { useMemo, useState } from 'preact/hooks'
import { openFor } from '../../data/child'
import { useGet, useNews } from '../../data/get'
import { known, me, type Card } from '../../data/me'
import type { Thing, Wish } from '../../data/wishes'
import type { Time } from '../../kids/state'
import { Portrait } from '../../kids/Portrait'
import { api } from '../../lib/api'
import { crossing } from '../../shell/leaving'
import { finish } from '../../shell/Own'
import { PageHead } from '../../shell/PageHead'
import type { Page } from '../../shell/pages'
import { href, up } from '../../shell/router'
import { useAct } from '../../ui/act'
import { confirm } from '../../ui/Confirm'
import { Amount } from '../../ui/Amount'
import { Button, IconButton } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Empty } from '../../ui/Empty'
import { Icon } from '../../ui/Icon'
import { Loaded, Some } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Switch } from '../../ui/Switch'
import { ChoosePin } from '../settings/ChoosePin'
import { TimeField } from '../settings/Clock'
import { Row, Section } from '../settings/Row'
import type { Room } from '../settings/Space'
import { Channels } from './Channels'
import { ComingTo } from './Coming'
import { ChildGames, howGames, type GamesOf } from './Games'
import { Guardians, type Guardian } from './Guardians'
import { useKept } from './kept'
import { LANGUAGES } from './languages'
import { Looks } from './Looks'
import { OwnChannels, OwnDialog, OwnFigure, photoOfOwn, type OwnChannel } from './Own'
import { Singles } from './Singles'
import { Today } from './Today'
import { Watched } from './Watched'
import { OneWish } from './Wishes'
import './child.css'

/** A channel of who looks after the child, or of the child. The limits are there once the child has it. */
export interface Given { id: string; name: string; thumbnail: string; how: 'no' | 'all' | 'first'; videos: number; keep_last_n?: number; max_storage_gb?: number }
export interface Child extends Card, GamesOf {
  time: Time; /** Minutes a day. */ school: number; weekend: number; /** '' without hours. */ opens: string; closes: string; finish: boolean
  language: 'en' | 'nl'; look: 'younger' | 'older'; aloud: boolean; leave_digits: number; channels: Given[]; /** Made for it. */ own: OwnChannel[]; space: Room
  guardians: Guardian[]; /** Who else may look after it. */ could: Card[]
  /** For more time, once the day is over. */ may_ask: boolean; wishes: Wish[]; /** How many single videos it has. */ singles: number
}
const DAY = 24 * 60, MINUTES: [string, string] = ['minute', 'minutes'], HOURS = { opens: '07:00', closes: '19:00' }, NONE = { opens: '', closes: '' }

function Rows({ got, reload }: { got: Child; reload: () => Promise<unknown> }) {
  const { at, child, take, save, post } = useKept(got, reload), { act, busy } = useAct(), [pin, setPin] = useState(false), { name } = child, always = me.value?.always === child.id
  const here = (on: boolean) => act('always', 'Not saved', async () => { await api('/api/door/always', { method: 'PUT', json: { person: on ? child.id : null } }); known({ ...me.peek()!, always: on ? child.id : null }) })
  const open = () => act('open', 'Not opened', async () => { await finish(); await openFor(child, me.peek() ?? {}, () => crossing(child, document.querySelector('.about-child .fig'))) })
  return (
    <div class="about-child">
      <Today child={child} more={minutes => { void save({}, post('more', { minutes })) }} reset={() => { void save({}, post('reset')) }} stop={() => { void save({}, post('stop')) }} />
      {!!child.wishes.length && <Section title="Waiting for you" bare><div class="questions"><Some all={child.wishes} first={10}>{w => <OneWish key={w.id} w={w} after={reload} />}</Some></div></Section>}
      <ComingTo who={child} />
      <Section title="Watching time">
        <Row title="School days"><Amount label="School days" value={child.school} max={DAY} step={15} unit={MINUTES} none="No time" onChange={school => { void save({ school }) }} /></Row>
        <Row title="Weekends"><Amount label="Weekends" value={child.weekend} max={DAY} step={15} unit={MINUTES} none="No time" onChange={weekend => { void save({ weekend }) }} /></Row>
        <Row title="Only between" text="The sun rises and sets with it."><div class="hours">
          {child.opens && <><TimeField label="From" value={child.opens} onChange={opens => { void save({ opens }) }} /><TimeField label="To" value={child.closes} onChange={closes => { void save({ closes }) }} /></>}
          <Switch label="Only between" checked={!!child.opens} onChange={on => { void save(on ? HOURS : NONE) }} />
        </div></Row>
        <Row title="Finish the last video" text="Never stops halfway."><Switch label="Finish the last video" checked={child.finish} onChange={finish => { void save({ finish }) }} /></Row>
        <Row title="May ask for more time" text="When the day is over. The question comes to you."><Switch label="May ask for more time" checked={child.may_ask} onChange={may_ask => { void save({ may_ask }) }} /></Row>
      </Section>
      <Channels child={child} save={save} />
      <OwnChannels child={child} reload={reload} />
      <Section title="Playing"><a class="opt to-singles" href={href({ page: 'child', id: String(child.id), games: true })}><div class="opt-text"><strong>Games</strong><p class="mut">{howGames(child)}</p></div><Icon name={MORE.chevron_right} size={22} /></a></Section>
      <Section title="How it looks">
        <div class="opt full"><Looks look={child.look} onChange={look => { void save({ look }) }} /></div>
        <Row title="Language"><ButtonGroup label="Language" value={child.language} options={LANGUAGES} onChange={language => { void save({ language }) }} /></Row>
        {child.look === 'younger' && <Row title="Read titles aloud" text="With a tap on the loudspeaker, where the device has a voice of its own."><Switch label="Read titles aloud" checked={child.aloud} onChange={aloud => { void save({ aloud }) }} /></Row>}
      </Section>
      <Section title="On this device">
        <Row title={`Open as ${name}`} text="Your own PIN or password leads back."><Button aria-label={`Open as ${name}`} busy={busy('open')} onClick={() => { void open() }}>Open</Button></Row>
        <Row title={`Always open as ${name}`} text="Also after 30 minutes. Others need their PIN or password."><Switch label={`Always open as ${name}`} checked={always} disabled={busy('always')} onChange={on => { void here(on) }} /></Row>
        <Row title="PIN to leave" text={child.leave_digits ? `${child.leave_digits} digits. It leads to “Who’s watching?”, and into nobody’s UnTube.` : 'For somebody who has no PIN here, such as a babysitter.'}><div class="hours">
          {!!child.leave_digits && <Button onClick={() => { void save({ leave_digits: 0 }, () => api<Child>(`${at}/pin`, { method: 'PUT', json: { pin: '' } })) }}>Take away</Button>}
          <Button onClick={() => setPin(true)}>{child.leave_digits ? 'Change' : 'Set a PIN'}</Button>
        </div></Row>
      </Section>
      <Watched child={child} />
      <Guardians child={child} save={save} onSaved={next => { take(next); void reload() }} />
      {pin && <ChoosePin of="PIN to leave" who={child} done="The PIN is set" save={async pin => { take(await api<Child>(`${at}/pin`, { method: 'PUT', json: { pin } })); void reload() }} onClose={() => setPin(false)} />}
    </div>
  )
}

export const ChildPage: Page = ({ route }) => {
  const { id, videos, games, wish, own } = route.page === 'child' ? route : { id: '' }, at = `/api/children/${encodeURIComponent(id)}`, got = useGet<Child>(at, { every: 30_000 }), known = me.value?.children?.find(c => String(c.id) === id), who = got.data.value ?? known
  // One added just now is not among one's own yet. One that was, or whose page was open before, is so no longer.
  const seen = useMemo(() => ({ before: !!got.data.peek() }), [got]), gone = !known && (seen.before || (got.state.value === 'failed' && !got.data.value))
  if (known) seen.before = true
  useNews(got, 'asked')
  const made = got.data.value?.own.find(o => o.id === own), [editing, setEditing] = useState(false), { act, busy } = useAct(), home = { page: 'child' as const, id }
  const drop = async (o: OwnChannel) => {
    if (await confirm({ title: `Delete ${o.name}?`, text: `${who?.name ?? ''} keeps the videos that are in it.`, action: 'Delete', danger: true })) await act('drop', 'Not deleted', async () => { await api(`${at}/own/${o.id}`, { method: 'DELETE' }); up(home); await got.reload() }, `${o.name} is gone`)
  }
  return (
    <>
      <PageHead title={videos ? 'Single videos' : games ? 'Games' : own ? made?.name ?? 'Channel' : who?.name ?? 'Kids profile'} lead={<><IconButton class="to-list" icon="arrow_back" label="Back" onClick={() => up(videos || games || own ? home : undefined)} />{made ? <OwnFigure of={made} src={photoOfOwn(Number(id), made)} size={44} /> : who && <Portrait who={who} size={44} />}</>}>
        {made && <><Button icon="edit" onClick={() => setEditing(true)}>Edit</Button><IconButton icon="delete" label="Delete the channel" disabled={busy('drop')} onClick={() => { void drop(made) }} /></>}
      </PageHead>
      {made && editing && <OwnDialog child={got.data.value!} was={made} onClose={() => setEditing(false)} onDone={async () => { await got.reload(); setEditing(false) }} />}
      {gone ? <Empty icon={MORE.group} title="You do not look after this child" text="Only who looks after a child gets here." />
        : <Loaded got={got} what="This profile">{child => own && !made ? <Empty icon="video_library" title="This channel is not here" text="Somebody may have deleted it." /> : videos || made ? <Singles key={`${child.id} ${made?.id ?? ''}`} child={child} own={made} reload={got.reload} wish={child.wishes.find((w): w is Thing => w.id === wish && (w.kind === 'subject' || w.kind === 'words'))} /> : games ? <ChildGames key={child.id} child={child} reload={got.reload} /> : <Rows key={child.id} got={child} reload={got.reload} />}</Loaded>}
    </>
  )
}
