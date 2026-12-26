/** What still waits in the present of a child, for who looks after it. Nothing when there is no present. */
import { me } from '../../data/me'
import { since } from '../../lib/format'
import { msg, NUMBERS } from '../../lib/words'
import { Button } from '../../ui/Button'
import { Some } from '../../ui/Loaded'
import { Row, Section } from '../settings/Row'
import type { Child } from './Child'
import { Still } from './Still'
import './child.css'

/** `by`: who sent it. `asked`: as the answer to a question. */
export interface Wrapped { id: string; title: string; thumbnail: string; duration: number; by: number | null; at: string; asked: boolean }

export function Waiting({ child, busy, show }: { child: Child; busy: boolean; show: () => void }) {
  const all = child.present ?? [], { name } = child
  const who = (v: Wrapped) => v.by === me.value?.id ? msg`From you, ${since(v.at)}` : child.guardians.some(g => g.id === v.by) ? msg`From ${child.guardians.find(g => g.id === v.by)!.name}, ${since(v.at)}` : since(v.at)
  if (!all.length) return null
  return (
    <Section title={msg`Waiting to be opened`} note={all.length > 1 ? all.length.toLocaleString(NUMBERS) : ''}>
      <Some all={all} first={5}>{v => (
        <div key={v.id} class="opt coming"><Still src={`/api/children/${child.id}/videos/${encodeURIComponent(v.id)}/thumb`} />
          <div class="opt-text"><strong class="t2">{v.title}</strong><p class="mut">{who(v)}{v.asked && `. ${msg`${name} asked for it.`}`}</p></div></div>
      )}</Some>
      <Row title={msg`Do not wait`} text={msg`They are on the screen of ${name} at once, without the present.`}><Button busy={busy} onClick={show}>{msg`Show now`}</Button></Row>
    </Section>
  )
}
