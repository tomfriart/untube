import { useState } from 'preact/hooks'
import type { Title } from '../../films/list'
import { rights } from '../../data/me'
import { api } from '../../lib/api'
import { msg } from '../../lib/words'
import { useAct } from '../../ui/act'
import { Icon } from '../../ui/Icon'
import { Switch } from '../../ui/Switch'
import { Row, Section } from '../settings/Row'

/** On the page of a film or series: whether each child one looks after sees it. An admin switches it there. */
export function ForChildren({ of, kind, children }: { of: number; kind: Title['kind']; children: { id: number; name: string; on: boolean }[] }) {
  const { act, busy } = useAct(), [put, setPut] = useState<Record<number, boolean>>({})
  if (!children.length) return null
  const change = (id: number, on: boolean) => {
    setPut(p => ({ ...p, [id]: on }))
    void act(`${id}`, msg`Not saved`, () => api(`/api/children/${id}/films/${of}`, { method: 'PUT', json: { on } }).catch((e: Error) => { setPut(p => ({ ...p, [id]: !on })); throw e }))
  }
  return (
    <div class="for-kids"><Section title={msg`For the children`}>
      {children.map(c => <Row key={c.id} title={c.name} text={(put[c.id] ?? c.on) ? kind === 'film' ? msg`Sees it under “Films”` : msg`Sees it under “TV”` : msg`Does not see it`}>{rights().all ? <Switch label={msg`${c.name} may see it`} checked={put[c.id] ?? c.on} disabled={busy(`${c.id}`)} onChange={on => change(c.id, on)} /> : c.on && <Icon name="check" size={24} />}</Row>)}
    </Section></div>
  )
}
