/** A channel of which a child only has what somebody picked: everything it has on YouTube, and what the child has of it. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { coming } from '../../data/library'
import { rights } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { count, duration } from '../../lib/format'
import { msg } from '../../lib/words'
import { useAct } from '../../ui/act'
import { IconButton } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { confirm } from '../../ui/Confirm'
import { Empty } from '../../ui/Empty'
import { Loaded } from '../../ui/Loaded'
import { toast } from '../../ui/Toast'
import { OnYouTube, type Found } from '../../video/OnYouTube'
import type { Child, Given } from './Child'
import { useLook } from './LookFirst'
import type { ToPick } from './Pick'
import { Still } from './Still'

const VIDEOS: [string, string] = [msg`video`, msg`videos`]

export function FromChannel({ child, channel, reload }: { child: Child; channel: Given; reload: () => Promise<unknown> }) {
  const { id, name } = child, at = `/api/children/${id}/channels/${encodeURIComponent(channel.id)}`, [show, setShow] = useState<'all' | 'theirs'>('all')
  // What it has changes while this is open; YouTube is only asked when somebody wants that.
  const here = useGet<ToPick[]>(`${at}/videos`, { every: 15_000 }), of = new Map(here.data.value?.map(v => [v.id, v])), theirs = here.data.value?.filter(v => v.there || v.waits) ?? []
  const { act, busy } = useAct(() => { void here.reload(); void reload() })
  const way = coming.value.filter(c => c.child === id).map(c => c.id), going = way.join(), before = useRef(going)
  useEffect(() => { if (going !== before.current) { before.current = going; void here.reload() } }, [going])
  const picture = (v: { id: string }) => { const h = of.get(v.id); return h?.there || h?.waits ? `/api/children/${id}/videos/${encodeURIComponent(v.id)}/thumb` : `/api/videos/${encodeURIComponent(v.id)}/thumb` }
  const { look, box } = useLook((v: { id: string; title: string; file?: string }) => ({ title: v.title, picture: picture(v), ...(v.file ? { id: v.id, file: v.file } : { tube: v.id }) })), { asks } = rights()
  const now = (v: Found): Found => { const h = of.get(v.id); return { ...v, file: h?.file ?? v.file ?? '', status: way.includes(v.id) ? 'downloading' : h?.there ? 'downloaded' : h?.waits ? 'waiting' : here.data.value && (v.status === 'downloaded' || v.status === 'waiting') ? 'available' : v.status } }
  const send = async (chosen: Found[]) => {
    const { given, coming: later, too_long: long } = await api<{ given: number; coming: number; too_long: number }>(`${at}/picked`, { method: 'POST', json: { videos: chosen.map(({ id: vid, title, duration: seconds, short }) => ({ id: vid, title, duration: seconds, ...(short && { short }) })) } })
    const more = given && msg`${name} has ${count(given, ...VIDEOS)} more`, comes = later && (later === 1 ? msg`${count(later, ...VIDEOS)} is on its way` : msg`${count(later, ...VIDEOS)} are on their way`), not = long && (long === 1 ? msg`${count(long, ...VIDEOS)} is longer than you allow` : msg`${count(long, ...VIDEOS)} are longer than you allow`)
    toast([more && comes ? msg`${more}, and ${comes}` : more || comes, not].filter(Boolean).join('. ')); refreshNow(); await Promise.all([here.reload(), reload()])
  }
  const back = async (v: { id: string; title: string }) => {
    if (await confirm({ title: msg`Take it back?`, text: msg`${v.title}\n${name} does not see it any more.`, action: msg`Take back` })) void act(v.id, msg`Not taken back`, () => api(`/api/children/${id}/videos/${encodeURIComponent(v.id)}`, { method: 'DELETE' }))
  }
  const buttons = (v: { id: string; title: string; file?: string }, has: boolean) => <>{(v.file || !asks) && <IconButton icon="play_arrow" label={msg`Watch ${v.title}`} onClick={() => look(v)} />}{has && <IconButton icon="delete" label={msg`Take back ${v.title}`} disabled={busy(v.id)} onClick={() => { void back(v) }} />}</>
  const WORDS: Partial<Record<Found['status'], string>> = { downloaded: msg`${name} has it`, downloading: msg`On its way`, single: msg`A single video`, waiting: msg`Waits for you` }
  const tag = (v: Found) => <>{WORDS[v.status] && <span class={`browse-tag ${v.status}`}>{WORDS[v.status]}</span>}{buttons(v, v.status === 'downloaded' || v.status === 'waiting')}</>
  return (
    <div class="about-child">
      <ButtonGroup label={msg`Which videos`} value={show} options={[['all', msg`On YouTube`], ['theirs', here.data.value ? msg`${name} has ${theirs.length}` : msg`What ${name} has`]]} onChange={setShow} />
      <div class="after">{show === 'all'
        ? <OnYouTube at={`${at}/browse`} now={now} fixed={v => !['available', 'single', 'deleted'].includes(v.status)} tag={tag} send={send}
          some={shown => { const has = shown.filter(v => v.status === 'downloaded').length; return has ? msg`Tick what ${name} may have. ${has} of these ${name} has already.` : msg`Tick what ${name} may have.` }} sends={n => msg`Give ${name} ${count(n, ...VIDEOS)}`} />
        : <Loaded got={here} what={msg`What ${name} has`}>{() => theirs.length
          ? <ul class="picklist finds" aria-label={msg`What ${name} has`}>{theirs.map(v => <li key={v.id}><div class="choice"><Still src={picture(v)} /><span class="what"><span class="t2">{v.title}</span><span class="mut">{[duration(v.duration), v.waits && msg`Waits for you`].filter(Boolean).join(', ')}</span></span></div>{buttons(v, true)}</li>)}</ul>
          : <Empty icon="video_library" title={msg`Nothing picked yet`} text={msg`Tick what ${name} may have under On YouTube.`} />}</Loaded>}</div>
      {box}
    </div>
  )
}
