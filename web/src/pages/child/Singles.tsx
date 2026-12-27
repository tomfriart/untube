/** The single videos of a child, or those in a channel that was made for it: finding them in one's own list and on YouTube, sending them, and taking them back. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { howFar } from '../../data/coming'
import { useGet } from '../../data/get'
import { useOnce } from '../../data/once'
import { coming } from '../../data/library'
import { rights } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { thing, type Thing } from '../../data/wishes'
import { api } from '../../lib/api'
import { duration } from '../../lib/format'
import { pictureUrl } from '../../lib/images'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Empty } from '../../ui/Empty'
import { Loaded } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { Wave } from '../../ui/Progress'
import { Search } from '../../ui/Search'
import { Section } from '../settings/Row'
import type { Child } from './Child'
import { useLook } from './LookFirst'
import type { OwnChannel } from './Own'
import { Still } from './Still'
import '../../video/picklist.css'
import { msg } from '../../lib/words'

interface Single { id: string; title: string; /** '' while it is not here. */ file?: string; thumbnail: string; duration: number; channel: string; state: 'active' | 'waiting' | 'wanted'; watched: boolean; /** Still in the present. */ wrapped?: boolean; /** The channels made for the child in which it is. */ own?: number[] }
interface Found { id: string; title: string; file?: string; thumbnail: string; duration: number; channel: string; /** Of one from YouTube: when the child has that channel, it goes there. */ channel_id?: string; /** Whether the child has it. */ there: boolean }
const TYPED = 800 // ms without a key before YouTube is asked
const about = (v: Single | Found, more = '') => [v.channel, v.duration > 0 && duration(v.duration), more].filter(Boolean).join(', ')
const what = (title: string, text: string, more?: ComponentChildren) => <span class="what"><span class="t2">{title}</span><span class="mut">{text}</span>{more}</span>

export function Singles({ child, own: into, reload, wish: asked }: { child: Child; /** The channel it is about; without one, all single videos. */ own: OwnChannel | undefined; reload: () => Promise<unknown>; wish: Thing | undefined }) {
  // Once it is answered it is no longer among the questions; the page still knows what it was about.
  const { id, name } = child, [wish] = useState(asked), at = `/api/children/${id}`, subject = !wish ? '' : wish.kind === 'words' ? wish.subject : thing(wish), [text, setText] = useState(subject), [tube, setTube] = useState(subject), [sent, setSent] = useState<ReadonlySet<string>>(new Set())
  const list = useGet<{ videos: Single[] }>(into ? `${at}/own/${into.id}/videos` : `${at}/videos`, { every: 15_000 }), { act, busy } = useAct(() => { void list.reload(); void reload() }), looking = !!text.trim(), { asks } = rights()
  // The words of the question stand for more than themselves: in the language of the child, and what goes with them.
  const query = (t: string) => wish?.kind === 'subject' && t === subject ? `subject=${wish.subject}` : `q=${encodeURIComponent(t.trim())}`
  const own = useGet<Found[]>(looking ? `${at}/find?${query(text)}` : null), last = useRef<Found[]>(undefined), online = useOnce<Found[]>(looking && tube.trim() && !asks ? `${at}/find/youtube?${query(tube)}` : null)
  useEffect(() => { const t = setTimeout(() => setTube(text), TYPED); return () => clearTimeout(t) }, [text])
  // What was on its way may be there now.
  const way = coming.value.filter(c => c.child === id), going = way.map(c => c.id).join(), before = useRef(going)
  useEffect(() => { if (going !== before.current) { before.current = going; void list.reload() } }, [going])
  // What was found last stays until the next answer is there.
  if (own.data.value) last.current = own.data.value
  const mine = own.data.value ?? (own.state.value === 'failed' ? undefined : last.current), here = new Set(mine?.map(v => v.id))

  const send = (v: Found, done: string) => act(v.id, msg`Not sent`, async () => {
    await api(`${at}/videos`, { method: 'POST', json: { video: v.id, title: v.title, duration: v.duration, ...(v.channel_id && { channel: v.channel_id }), ...(wish && { wish: wish.id }), ...(into && { own: into.id }) } })
    setSent(s => new Set([...s, v.id])); refreshNow()
  }, done)
  const back = async (v: Single) => {
    if (await confirm({ title: msg`Take it back?`, text: msg`${v.title}\n${name} does not see it any more.`, action: msg`Take back` })) void act(v.id, msg`Not taken back`, () => api(`${at}/videos/${encodeURIComponent(v.id)}`, { method: 'DELETE' }))
  }
  const put = (v: Single, o: OwnChannel, on: boolean) => { void act(v.id, msg`Not changed`, () => api(`${at}/own/${o.id}/videos/${encodeURIComponent(v.id)}`, { method: on ? 'PUT' : 'DELETE' }), on ? msg`Now in ${o.name}${v.own?.length ? msg` too` : ''}` : msg`Taken out of ${o.name}. ${name} still has it.`) }
  const items = (v: Single): MenuItem[] => [
    ...(into ? [{ label: msg`Take out of ${into.name}`, icon: 'close' as const, onSelect: () => put(v, into, false) }] : []),
    ...child.own.filter(o => o.id !== into?.id).map((o, i) => { const on = !!v.own?.includes(o.id); return { label: o.name, checked: on, each: true, ...(!i && { heading: into ? msg`Also in` : msg`In a channel` }), onSelect: () => put(v, o, !on) } }),
    { label: msg`Take back from ${name}`, icon: 'delete', danger: true, onSelect: () => { void back(v) } },
  ]
  const inside = new Set(into && list.data.value?.videos.map(v => v.id)), has = (v: Found) => sent.has(v.id) || (into ? inside.has(v.id) : v.there), verb = into ? msg`Add` : msg`Send`
  const state = (v: Single) => { const c = way.find(c => c.id === v.id), text = c && howFar(c, name); return v.state === 'wanted' ? text ? text[0]!.toLowerCase() + text.slice(1) : msg`on its way` : v.state === 'waiting' ? msg`for 18 and over, so not shown` : v.wrapped ? msg`still in the present` : v.watched ? msg`watched to the end` : '' }
  const line = (v: Single) => { const c = way.find(c => c.id === v.id); return c?.status === 'downloading' && <Wave value={c.progress} running label={msg`Download of ${v.title}`} /> }
  const mineAt = (v: Found) => `/api/videos/${encodeURIComponent(v.id)}/thumb`, theirsAt = (v: Single) => v.state === 'wanted' ? pictureUrl(v.thumbnail) : `${at}/videos/${encodeURIComponent(v.id)}/thumb`
  const { look, box } = useLook((v: Single | Found) => ({ title: v.title, picture: 'state' in v ? theirsAt(v) : mineAt(v), ...(v.file ? { file: v.file } : { tube: v.id }) }),
    (v, close) => !('state' in v) && !has(v) && <Button kind="fill" busy={busy(v.id)} onClick={() => { void send(v, into ? msg`Now in ${into.name}` : msg`Sent to ${name}`); close() }}>{verb}</Button>)
  /** A tap on what is here plays it, and what was found on YouTube comes from there. */
  const choice = (v: Single | Found, src: string, inside: ComponentChildren) => v.file || !('state' in v) ? <button type="button" class="choice" aria-label={msg`Watch ${v.title}`} onClick={() => look(v)}><Still src={src} plays />{inside}</button> : <div class="choice"><Still src={src} />{inside}</div>
  const results = (videos: Found[], none: string, src: (v: Found) => string, done: string) => videos.length ? (
    <ul class="picklist finds">{videos.map(v => (
      <li key={v.id}>{choice(v, src(v), what(v.title, about(v)))}
        {has(v) ? <span class="mut">{into ? msg`In ${into.name}` : msg`${name} has it`}</span> : <Button aria-label={`${verb} ${v.title}`} busy={busy(v.id)} onClick={() => { void send(v, done) }}>{verb}</Button>}</li>
    ))}</ul>
  ) : <p class="mut">{none}</p>

  return (
    <div class="about-child">
      <div class="finder">
        <Search label={msg`Find something for ${into?.name ?? name}`} value={text} onChange={setText} onEnter={setTube} />
        {wish && <p class="mut" role="status">{sent.size ? msg`Answered. You can send more.` : msg`${name} asked for this. What you send is the answer.`}</p>}
      </div>
      {looking ? <>
        <Section title={msg`In your videos`} bare>{mine ? results(mine, msg`None of your videos fits.`, mineAt, into ? msg`Now in ${into.name}` : msg`Sent to ${name}`) : <Loaded got={own} what={msg`Your videos`}>{() => null}</Loaded>}</Section>
        {!asks && <Section title={msg`On YouTube`} bare>
          {online.got ? results(online.got.filter(v => !here.has(v.id)), msg`Nothing on YouTube that fits.`, v => pictureUrl(v.thumbnail), msg`On its way to ${name}`)
            : online.error ? <div class="opt"><p class="opt-text mut" role="alert">{online.error}</p><Button onClick={online.again}>{msg`Try again`}</Button></div> : <p class="mut wait" role="status">{msg`Looking on YouTube`}</p>}
        </Section>}
      </> : <Loaded got={list} what={msg`The single videos`}>{({ videos }) => videos.length ? <ul class="picklist finds">{videos.map(v => (
        <li key={v.id}>{choice(v, theirsAt(v), what(v.title, about(v, state(v)), line(v)))}
          {child.own.length ? <Menu label={msg`Options for ${v.title}`} items={items(v)} trigger={t => <IconButton icon="more_vert" label={msg`Options for ${v.title}`} disabled={busy(v.id)} {...t} />} /> : <IconButton icon="delete" label={msg`Take back ${v.title}`} disabled={busy(v.id)} onClick={() => { void back(v) }} />}</li>
      ))}</ul> : into ? <Empty icon="video_library" title={msg`Nothing in ${into.name} yet`} text={msg`${name} sees the channel once a video in it is ready to watch.`} /> : <Empty icon="send" title={msg`No single videos yet`} text={msg`Look for something above, or choose Send with one of your own videos.`} />}</Loaded>}
      {box}
    </div>
  )
}
