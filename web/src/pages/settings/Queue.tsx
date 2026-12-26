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
import { msg, NUMBERS, said } from '../../lib/words'

interface Job { video_id: string; title: string; state: string; attempts: number; priority: number; waiting_reason: string; next_attempt: string; last_error: string; /** Of everybody's: how many want it. */ people?: number }
const URGENCY: [number, string][] = [[0, msg`Normal`], [50, msg`High`], [100, msg`Urgent`]]
/** Numbers in between exist too: a download asked for by hand has 10. */
const urgencyOf = (p: number) => URGENCY.findLast(([n]) => p >= n)?.[0] ?? 0

function reasonFor(j: Job, most: number): string {
  if (j.state === 'downloading') return msg`Downloading now`
  const why = ({ 'Downloads paused': msg`Waits because downloads are paused`, 'Quiet hours': msg`Waits until the quiet hours end at ${String(settings.value.quiet_hours_end)}`, 'Low disk space': msg`Waits for free space`, 'Channel paused': msg`Waits because its channel is paused`, 'Your space is full': msg`Waits because your space is full`, 'Nobody has room': msg`Waits until somebody who wants it has room`, Queued: msg`Next in line` } as Record<string, string>)[j.waiting_reason]
  const tried = j.attempts > 0 ? msg`Tried ${j.attempts} of ${most} times` : '', again = !why && Date.parse(j.next_attempt) > Date.now() ? msg`again ${moment(j.next_attempt)}` : ''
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
    if (await confirm({ title: msg`Stop it for everybody?`, text: msg`${j.title || j.video_id}\n${count(j.people ?? 0, msg`person wants`, msg`people want`)} this video, and nobody gets it now. A next check can bring it back.`, action: msg`Stop`, danger: true })) void act(j.video_id, msg`Not stopped`, () => api(to(j), { method: 'DELETE' }), msg`Stopped for everybody`)
  }
  const items = (j: Job): MenuItem[] => [
    ...(j.state === 'downloading' ? [] : [
      { label: msg`Download first`, icon: 'arrow_upward' as const, onSelect: () => { void act(j.video_id, msg`Not moved`, () => steer(j, 'first'), msg`Moved to the front`) } },
      { label: msg`Try again now`, icon: 'refresh' as const, onSelect: () => { void act(j.video_id, msg`Not tried again`, () => steer(j, 'again'), msg`Trying again`) } },
      ...URGENCY.map(([n, label], i) => ({ label, checked: urgencyOf(j.priority) === n, ...(!i && { heading: msg`Urgency` }), onSelect: () => { void act(j.video_id, msg`Not changed`, () => steer(j, n)) } })),
    ]),
    all ? { label: msg`Stop for everybody`, icon: 'delete', danger: true, onSelect: () => { void stop(j) } } : { label: msg`Remove from the list`, icon: 'delete', danger: true, onSelect: () => { void act(j.video_id, msg`Not removed`, () => api(to(j), { method: 'DELETE' }), msg`Removed from the list`) } },
  ]
  const line = (j: Job) => {
    const title = j.title || j.video_id, urgent = urgencyOf(j.priority), now = going.find(d => d.id === j.video_id && j.state === 'downloading')
    return <div class="opt" key={j.video_id}><div class="opt-text"><strong>{title}</strong><p class="mut">{reasonFor(j, most)}{urgent > 0 && `, ${urgent === 100 ? msg`Urgent` : msg`High urgency`}`}{j.people !== undefined && msg`, for ${count(j.people, msg`person`, msg`people`)}`}</p>{j.last_error && <p class="mut">{said(j.last_error)}</p>}{now && <Wave value={now.progress} running label={msg`Download of ${title}`} />}</div><Menu label={title} items={items(j)} trigger={t => <IconButton {...t} icon="more_vert" label={msg`Options for ${title}`} />} /></div>
  }
  if (of === 'own' && !jobs.length) return null
  return (
    <Section name="queue" {...(of === 'own' && { title: msg`Your downloads` })} {...(jobs.length > 0 && { note: jobs.length.toLocaleString(NUMBERS) })} acts={waiting && <Button busy={busy('all')} onClick={() => { void act('all', msg`Not tried again`, () => all ? api(base, { method: 'PUT', json: { do: 'again' } }) : api('/api/downloads/queue/retry-all', { method: 'POST' }), msg`Trying all of them again`) }}>{msg`Try all again`}</Button>}>
      {of === 'own' ? <Some all={jobs}>{line}</Some> : <Loaded got={got} what={msg`The list`}>{d => !d.queue.length ? <div class="opt"><p class="opt-text mut">{msg`Nothing is waiting. Downloads that fail come here and are tried again by themselves.`}</p></div> : (
        <Some all={d.queue}>{line}</Some>)}</Loaded>}
    </Section>
  )
}
