import { useSignalEffect } from '@preact/signals'
import { useGet } from '../../data/get'
import { downloads, settings } from '../../data/library'
import { api } from '../../lib/api'
import { moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { Loaded, Some } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { Section } from './Row'

interface Job { video_id: string; title: string; state: string; attempts: number; priority: number; waiting_reason: string; next_attempt: string; last_error: string }
const URGENCY: [number, string][] = [[0, 'Normal'], [50, 'High'], [100, 'Urgent']]
/** Numbers in between exist too: a download asked for by hand has 10. */
const urgencyOf = (p: number) => URGENCY.findLast(([n]) => p >= n)?.[0] ?? 0

function reasonFor(j: Job, most: number): string {
  if (j.state === 'downloading') return 'Downloading now'
  const why = ({ 'Downloads paused': 'Waits because downloads are paused', 'Quiet hours': `Waits until the quiet hours end at ${settings.value.quiet_hours_end}`, 'Low disk space': 'Waits for free space', Queued: 'Next in line' } as Record<string, string>)[j.waiting_reason]
  const tried = j.attempts > 0 ? `Tried ${j.attempts} of ${most} times` : '', again = !why && Date.parse(j.next_attempt) > Date.now() ? `again ${moment(j.next_attempt)}` : ''
  return [tried, again || (why && tried ? why[0]!.toLowerCase() + why.slice(1) : why) || (tried ? '' : j.waiting_reason)].filter(Boolean).join(', ')
}

export function Queue() {
  const got = useGet<{ queue: Job[]; max_attempts: number }>('/api/downloads/queue', { every: 10_000 }), { act, busy } = useAct(got.reload)
  // A download that starts or ends changes this list as well.
  useSignalEffect(() => { downloads.value.map(d => d.id).join(); void got.reload() })
  const jobs = got.data.value?.queue ?? [], waiting = jobs.some(j => j.state !== 'downloading')
  const to = (j: Job, rest = '') => `/api/downloads/queue/${encodeURIComponent(j.video_id)}${rest}`
  const items = (j: Job): MenuItem[] => [
    ...(j.state === 'downloading' ? [] : [
      { label: 'Download first', icon: 'arrow_upward' as const, onSelect: () => { void act(j.video_id, 'Not moved', () => api(to(j, '/run'), { method: 'POST' }), 'Moved to the front') } },
      { label: 'Try again now', icon: 'refresh' as const, onSelect: () => { void act(j.video_id, 'Not tried again', () => api(to(j, '/retry'), { method: 'POST' }), 'Trying again') } },
      ...URGENCY.map(([n, label], i) => ({ label, checked: urgencyOf(j.priority) === n, ...(!i && { heading: 'Urgency' }), onSelect: () => { void act(j.video_id, 'Not changed', () => api(to(j, '/priority'), { method: 'PUT', json: { priority: n } })) } })),
    ]),
    { label: 'Remove from the list', icon: 'delete', danger: true, onSelect: () => { void act(j.video_id, 'Not removed', () => api(to(j), { method: 'DELETE' }), 'Removed from the list') } },
  ]
  return (
    <Section name="queue" {...(jobs.length > 0 && { note: jobs.length.toLocaleString('en') })} acts={waiting && <Button busy={busy('all')} onClick={() => { void act('all', 'Not tried again', () => api('/api/downloads/queue/retry-all', { method: 'POST' }), 'Trying all of them again') }}>Try all again</Button>}>
      <Loaded got={got} what="The list">{d => !d.queue.length ? <div class="opt"><p class="opt-text mut">Nothing is waiting. Downloads that fail come here and are tried again by themselves.</p></div> : (
        <Some all={d.queue}>{j => {
          const title = j.title || j.video_id, urgent = urgencyOf(j.priority)
          return <div class="opt" key={j.video_id}><div class="opt-text"><strong>{title}</strong><p class="mut">{reasonFor(j, d.max_attempts || 6)}{urgent > 0 && `, ${urgent === 100 ? 'Urgent' : 'High urgency'}`}</p>{j.last_error && <p class="mut">{j.last_error}</p>}</div><Menu label={title} items={items(j)} trigger={t => <IconButton {...t} icon="more_vert" label={`Options for ${title}`} />} /></div>
        }}</Some>)}</Loaded>
    </Section>
  )
}
