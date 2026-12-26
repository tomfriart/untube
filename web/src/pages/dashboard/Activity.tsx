import { useEffect, useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { rights } from '../../data/me'
import { moment, since } from '../../lib/format'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Icon, type IconSource } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { msg, said } from '../../lib/words'

interface Event { id: number; ts: string; level: string; category: string; message: string }
const KINDS = [['', msg`All`], ['download', msg`Downloads`], ['channel', msg`Channels`], ['check', msg`Checks`], ['system', msg`System`], ['storage', msg`Storage`]] as const
/** Lines about the server are for admins. */
const kinds = () => { const { several, admin } = rights(); return several && !admin ? KINDS.filter(([k]) => k !== 'system' && k !== 'storage') : KINDS }
/** 200 is the most the server gives. */
const STEPS = [12, 50, 200]
const LOOK: Record<string, [icon: IconSource, name: string]> = { success: [MORE.check_circle, msg`Done`], error: [MORE.warning, msg`Problem`], warning: [MORE.warning, msg`Warning`] }

export function Activity({ again }: { again: number }) {
  const [kind, setKind] = useState<string>(''), [step, setStep] = useState(0), limit = STEPS[step]!
  const got = useGet<Event[]>(`/api/activity?limit=${limit}${kind && `&category=${kind}`}`, { every: 20_000 })
  useEffect(() => { if (again) void got.reload() }, [again])
  // What was shown stays until the new answer is there.
  const last = useRef<Event[]>(undefined), events = got.data.value ?? last.current
  last.current = events
  return (
    <section class="activity" aria-label={msg`Activity`}>
      <div class="dash-head"><h2>{msg`Activity`}</h2><div class="scroll"><ButtonGroup label={msg`What to show`} value={kind} options={kinds()} onChange={k => { setKind(k); setStep(0) }} /></div></div>
      {!events ? <p class="mut wait">{got.state.value === 'failed' ? msg`The activity could not be loaded.` : msg`Loading`}</p> : !events.length ? <p class="mut">{msg`Nothing here yet.`}</p> : (
        <ul class="opts">{events.map(e => {
          const [icon, name] = LOOK[e.level] ?? [MORE.info as IconSource, '']
          return <li key={e.id} class="opt" data-level={e.level}><Icon name={icon} size={20} />{name && <span class="sr">{name}: </span>}<span class="opt-text" title={said(e.message)}>{said(e.message)}</span><time class="mut" dateTime={e.ts} title={moment(e.ts)}>{since(e.ts)}</time></li>
        })}</ul>)}
      {events && events.length >= limit && step < STEPS.length - 1 && <Button class="after" onClick={() => setStep(step + 1)}>{msg`Show more`}</Button>}
    </section>
  )
}
