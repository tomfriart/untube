import { useSignalEffect } from '@preact/signals'
import { useGet } from '../../data/get'
import { downloads, settings } from '../../data/library'
import type { Download } from '../../data/types'
import { api } from '../../lib/api'
import { count, moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Loaded, Some } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { Wave } from '../../ui/Progress'
import { Section } from './Row'

interface Job { video_id: string; title: string; state: string; attempts: number; priority: number; waiting_reason: string; next_attempt: string; last_error: string; /** Of everybody's: how many want it. */ people?: number }
const URGENCY: [number, string][] = [[0, 'Normal'], [50, 'High'], [100, 'Urgent']]
/** Numbers in between exist too: a download asked for by hand has 10. */
const urgencyOf = (p: number) => URGENCY.findLast(([n]) => p >= n)?.[0] ?? 0

function reasonFor(j: Job, most: number): string {
  if (j.state === 'downloading') return 'Downloading now'
  const why = ({ 'Downloads paused': 'Waits because downloads are paused', 'Quiet hours': `Waits until the quiet hours end at ${settings.value.quiet_hours_end}`, 'Low disk space': 'Waits for free space', 'Channel paused': 'Waits because its channel is paused', 'Your space is full': 'Waits because your space is full', 'Nobody has room': 'Waits until somebody who wants it has room', Queued: 'Next in line' } as Record<string, string>)[j.waiting_reason]
  const tried = j.attempts > 0 ? `Tried ${j.attempts} of ${most} times` : '', again = !why && Date.parse(j.next_attempt) > Date.now() ? `again ${moment(j.next_attempt)}` : ''
  return [tried, again || (why && tried ? why[0]!.toLowerCase() + why.slice(1) : why) || (tried ? '' : j.waiting_reason)].filter(Boolean).join(', ')
}

/** What is on its way, as if it was on the list: that has only what runs, what failed, and what can not start. */
const asJob = (d: Download, j?: Job): Job => ({ video_id: d.id, title: d.title, attempts: 0, priority: 0, waiting_reason: 'Queued', next_attempt: '', last_error: '', ...j, state: d.status === 'queued' ? 'queued' : 'downloading' })

/** Alone: everything. Once people sign in: one's `own` on the dashboard, and that of `all` for admins. */
export function Queue({ of }: { of?: 'own' | 'all' }) {
  const all = of === 'all', base = all ? '/api/admin/downloads' : '/api/downloads/queue', got = useGet<{ queue: Job[]; max_attempts: number }>(base, { every: 10_000 }), { act, busy } = useAct(got.reload)
  // A download that starts or ends changes this list as well.
  useSignalEffect(() => { downloads.value.map(d => d.id).join(); void got.reload() })
  const listed = got.data.value?.queue ?? [], going = of === 'own' ? downloads.value : [], jobs = [...going.map(d => asJob(d, listed.find(j => j.video_id === d.id))), ...listed.filter(j => !going.some(d => d.id === j.video_id))]
  const waiting = jobs.some(j => j.state !== 'downloading' && (!of || j.attempts > 0)), most = got.data.value?.max_attempts || 6
  const to = (j: Job, rest = '') => `${base}/${encodeURIComponent(j.video_id)}${rest}`
  /** Before others, once more from the start, or how urgent. */
  const steer = (j: Job, what: 'first' | 'again' | number) => typeof what === 'number' ? api(to(j, all ? '' : '/priority'), { method: 'PUT', json: { priority: what } })
    : all ? api(to(j), { method: 'PUT', json: { do: what } }) : api(to(j, what === 'first' ? '/run' : '/retry'), { method: 'POST' })
  const stop = async (j: Job) => {
    if (await confirm({ title: 'Stop it for everybody?', text: `${j.title || j.video_id}\n${count(j.people ?? 0, 'person wants', 'people want')} this video, and nobody gets it now. A next check can bring it back.`, action: 'Stop', danger: true })) void act(j.video_id, 'Not stopped', () => api(to(j), { method: 'DELETE' }), 'Stopped for everybody')
  }
  const items = (j: Job): MenuItem[] => [
    ...(j.state === 'downloading' ? [] : [
      { label: 'Download first', icon: 'arrow_upward' as const, onSelect: () => { void act(j.video_id, 'Not moved', () => steer(j, 'first'), 'Moved to the front') } },
      { label: 'Try again now', icon: 'refresh' as const, onSelect: () => { void act(j.video_id, 'Not tried again', () => steer(j, 'again'), 'Trying again') } },
      ...URGENCY.map(([n, label], i) => ({ label, checked: urgencyOf(j.priority) === n, ...(!i && { heading: 'Urgency' }), onSelect: () => { void act(j.video_id, 'Not changed', () => steer(j, n)) } })),
    ]),
    all ? { label: 'Stop for everybody', icon: 'delete', danger: true, onSelect: () => { void stop(j) } } : { label: 'Remove from the list', icon: 'delete', danger: true, onSelect: () => { void act(j.video_id, 'Not removed', () => api(to(j), { method: 'DELETE' }), 'Removed from the list') } },
  ]
  const line = (j: Job) => {
    const title = j.title || j.video_id, urgent = urgencyOf(j.priority), now = going.find(d => d.id === j.video_id && j.state === 'downloading')
    return <div class="opt" key={j.video_id}><div class="opt-text"><strong>{title}</strong><p class="mut">{reasonFor(j, most)}{urgent > 0 && `, ${urgent === 100 ? 'Urgent' : 'High urgency'}`}{j.people !== undefined && `, for ${count(j.people, 'person', 'people')}`}</p>{j.last_error && <p class="mut">{j.last_error}</p>}{now && <Wave value={now.progress} running label={`Download of ${title}`} />}</div><Menu label={title} items={items(j)} trigger={t => <IconButton {...t} icon="more_vert" label={`Options for ${title}`} />} /></div>
  }
  if (of === 'own' && !jobs.length) return null
  return (
    <Section name="queue" {...(of === 'own' && { title: 'Your downloads' })} {...(jobs.length > 0 && { note: jobs.length.toLocaleString('en') })} acts={waiting && <Button busy={busy('all')} onClick={() => { void act('all', 'Not tried again', () => all ? api(base, { method: 'PUT', json: { do: 'again' } }) : api('/api/downloads/queue/retry-all', { method: 'POST' }), 'Trying all of them again') }}>Try all again</Button>}>
      {of === 'own' ? <Some all={jobs}>{line}</Some> : <Loaded got={got} what="The list">{d => !d.queue.length ? <div class="opt"><p class="opt-text mut">Nothing is waiting. Downloads that fail come here and are tried again by themselves.</p></div> : (
        <Some all={d.queue}>{line}</Some>)}</Loaded>}
    </Section>
  )
}
