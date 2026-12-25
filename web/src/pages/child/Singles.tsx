/** The single videos of a child, or those in a channel that was made for it: finding them in one's own list and on YouTube, sending them, and taking them back. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { howFar } from '../../data/coming'
import { useGet } from '../../data/get'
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
import type { OwnChannel } from './Own'
import { Still } from './Still'
import '../../video/picklist.css'

interface Single { id: string; title: string; thumbnail: string; duration: number; channel: string; state: 'active' | 'waiting' | 'wanted'; watched: boolean; /** The channels made for the child in which it is. */ own?: number[] }
interface Found { id: string; title: string; thumbnail: string; duration: number; channel: string; /** Whether the child has it. */ there: boolean }
const TYPED = 800 // ms without a key before YouTube is asked
const about = (v: Single | Found, more = '') => [v.channel, v.duration > 0 && duration(v.duration), more].filter(Boolean).join(', ')
const what = (title: string, text: string, more?: ComponentChildren) => <span class="what"><span class="t2">{title}</span><span class="mut">{text}</span>{more}</span>

/** Asks YouTube, so only when wanted: never again by itself. */
function useYouTube(path: string | null) {
  const [got, setGot] = useState<{ videos?: Found[]; error?: string }>({}), [turn, setTurn] = useState(0)
  useEffect(() => {
    setGot({}); if (path === null) return undefined
    const stop = new AbortController()
    api<Found[]>(path, { signal: stop.signal }).then(videos => setGot({ videos }), (e: Error) => { if (!stop.signal.aborted) setGot({ error: e.message }) })
    return () => stop.abort()
  }, [path, turn])
  return { ...got, again: () => setTurn(t => t + 1) }
}

export function Singles({ child, own: into, reload, wish: asked }: { child: Child; /** The channel it is about; without one, all single videos. */ own: OwnChannel | undefined; reload: () => Promise<unknown>; wish: Thing | undefined }) {
  // Once it is answered it is no longer among the questions; the page still knows what it was about.
  const { id, name } = child, [wish] = useState(asked), at = `/api/children/${id}`, subject = !wish ? '' : wish.kind === 'words' ? wish.subject : thing(wish), [text, setText] = useState(subject), [tube, setTube] = useState(subject), [sent, setSent] = useState<ReadonlySet<string>>(new Set())
  const list = useGet<{ videos: Single[] }>(into ? `${at}/own/${into.id}/videos` : `${at}/videos`, { every: 15_000 }), { act, busy } = useAct(() => { void list.reload(); void reload() }), looking = !!text.trim(), { asks } = rights()
  // The words of the question stand for more than themselves: in the language of the child, and what goes with them.
  const query = (t: string) => wish?.kind === 'subject' && t === subject ? `subject=${wish.subject}` : `q=${encodeURIComponent(t.trim())}`
  const own = useGet<Found[]>(looking ? `${at}/find?${query(text)}` : null), last = useRef<Found[]>(undefined), online = useYouTube(looking && tube.trim() && !asks ? `${at}/find/youtube?${query(tube)}` : null)
  useEffect(() => { const t = setTimeout(() => setTube(text), TYPED); return () => clearTimeout(t) }, [text])
  // What was on its way may be there now.
  const way = coming.value.filter(c => c.child === id), going = way.map(c => c.id).join(), before = useRef(going)
  useEffect(() => { if (going !== before.current) { before.current = going; void list.reload() } }, [going])
  // What was found last stays until the next answer is there.
  if (own.data.value) last.current = own.data.value
  const mine = own.data.value ?? (own.state.value === 'failed' ? undefined : last.current), here = new Set(mine?.map(v => v.id))

  const send = (v: Found, done: string) => act(v.id, 'Not sent', async () => {
    await api(`${at}/videos`, { method: 'POST', json: { video: v.id, title: v.title, duration: v.duration, ...(wish && { wish: wish.id }), ...(into && { own: into.id }) } })
    setSent(s => new Set([...s, v.id])); refreshNow()
  }, done)
  const back = async (v: Single) => {
    if (await confirm({ title: 'Take it back?', text: `${v.title}\n${name} does not see it any more.`, action: 'Take back' })) void act(v.id, 'Not taken back', () => api(`${at}/videos/${encodeURIComponent(v.id)}`, { method: 'DELETE' }))
  }
  const put = (v: Single, o: OwnChannel, on: boolean) => { void act(v.id, 'Not changed', () => api(`${at}/own/${o.id}/videos/${encodeURIComponent(v.id)}`, { method: on ? 'PUT' : 'DELETE' }), on ? `Now in ${o.name}${v.own?.length ? ' too' : ''}` : `Taken out of ${o.name}. ${name} still has it.`) }
  const items = (v: Single): MenuItem[] => [
    ...(into ? [{ label: `Take out of ${into.name}`, icon: 'close' as const, onSelect: () => put(v, into, false) }] : []),
    ...child.own.filter(o => o.id !== into?.id).map((o, i) => { const on = !!v.own?.includes(o.id); return { label: o.name, checked: on, each: true, ...(!i && { heading: into ? 'Also in' : 'In a channel' }), onSelect: () => put(v, o, !on) } }),
    { label: `Take back from ${name}`, icon: 'delete', danger: true, onSelect: () => { void back(v) } },
  ]
  const inside = new Set(into && list.data.value?.videos.map(v => v.id)), has = (v: Found) => sent.has(v.id) || (into ? inside.has(v.id) : v.there), verb = into ? 'Add' : 'Send'
  const state = (v: Single) => { const c = way.find(c => c.id === v.id), text = c && howFar(c, name); return v.state === 'wanted' ? text ? text[0]!.toLowerCase() + text.slice(1) : 'on its way' : v.state === 'waiting' ? 'for 18 and over, so not shown' : v.watched ? 'watched to the end' : '' }
  const line = (v: Single) => { const c = way.find(c => c.id === v.id); return c?.status === 'downloading' && <Wave value={c.progress} running label={`Download of ${v.title}`} /> }
  const results = (videos: Found[], none: string, src: (v: Found) => string, done: string) => videos.length ? (
    <ul class="picklist finds">{videos.map(v => (
      <li key={v.id}><div class="choice"><Still src={src(v)} />{what(v.title, about(v))}</div>
        {has(v) ? <span class="mut">{into ? `In ${into.name}` : `${name} has it`}</span> : <Button aria-label={`${verb} ${v.title}`} busy={busy(v.id)} onClick={() => { void send(v, done) }}>{verb}</Button>}</li>
    ))}</ul>
  ) : <p class="mut">{none}</p>

  return (
    <div class="about-child">
      <div class="finder">
        <Search label={`Find something for ${into?.name ?? name}`} value={text} onChange={setText} onEnter={setTube} />
        {wish && <p class="mut" role="status">{sent.size ? 'Answered. You can send more.' : `${name} asked for this. What you send is the answer.`}</p>}
      </div>
      {looking ? <>
        <Section title="In your videos" bare>{mine ? results(mine, 'None of your videos fits.', v => `/api/videos/${encodeURIComponent(v.id)}/thumb`, into ? `Now in ${into.name}` : `Sent to ${name}`) : <Loaded got={own} what="Your videos">{() => null}</Loaded>}</Section>
        {!asks && <Section title="On YouTube" bare>
          {online.videos ? results(online.videos.filter(v => !here.has(v.id)), 'Nothing on YouTube that fits.', v => pictureUrl(v.thumbnail), `On its way to ${name}`)
            : online.error ? <div class="opt"><p class="opt-text mut" role="alert">{online.error}</p><Button onClick={online.again}>Try again</Button></div> : <p class="mut wait" role="status">Looking on YouTube</p>}
        </Section>}
      </> : <Loaded got={list} what="The single videos">{({ videos }) => videos.length ? <ul class="picklist finds">{videos.map(v => (
        <li key={v.id}><div class="choice"><Still src={v.state === 'wanted' ? pictureUrl(v.thumbnail) : `${at}/videos/${encodeURIComponent(v.id)}/thumb`} />{what(v.title, about(v, state(v)), line(v))}</div>
          {child.own.length ? <Menu label={`Options for ${v.title}`} items={items(v)} trigger={t => <IconButton icon="more_vert" label={`Options for ${v.title}`} disabled={busy(v.id)} {...t} />} /> : <IconButton icon="delete" label={`Take back ${v.title}`} disabled={busy(v.id)} onClick={() => { void back(v) }} />}</li>
      ))}</ul> : into ? <Empty icon="video_library" title={`Nothing in ${into.name} yet`} text={`${name} sees the channel once a video in it is ready to watch.`} /> : <Empty icon="send" title="No single videos yet" text="Look for something above, or choose Send with one of your own videos." />}</Loaded>}
    </div>
  )
}
