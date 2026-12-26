/** What is on its way to a child, for who looks after it. Nothing when nothing is. */
import { howFar } from '../../data/coming'
import { coming } from '../../data/library'
import { refreshNow } from '../../data/sync'
import type { Coming } from '../../data/types'
import { api } from '../../lib/api'
import { pictureUrl } from '../../lib/images'
import { useAct } from '../../ui/act'
import { IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Some } from '../../ui/Loaded'
import { Wave } from '../../ui/Progress'
import { Section } from '../settings/Row'
import { Still } from './Still'
import './child.css'
import { msg, NUMBERS } from '../../lib/words'

export function ComingTo({ who: { id, name } }: { who: { id: number; name: string } }) {
  const all = coming.value.filter(c => c.child === id), { act, busy } = useAct(refreshNow)
  const back = async (c: Coming) => {
    if (await confirm({ title: msg`Take it back?`, text: msg`${c.title}\n${name} does not get it.`, action: msg`Take back` })) void act(c.id, msg`Not taken back`, () => api(`/api/children/${id}/videos/${encodeURIComponent(c.id)}`, { method: 'DELETE' }))
  }
  if (!all.length) return null
  return (
    <Section title={msg`On its way to ${name}`} note={all.length > 1 ? all.length.toLocaleString(NUMBERS) : ''}>
      <Some all={all} first={5}>{c => (
        <div key={c.id} class="opt coming">
          <Still src={pictureUrl(c.thumbnail)} />
          <div class="opt-text"><strong class="t2">{c.title || c.id}</strong><p class="mut">{howFar(c, name)}</p>{c.error && <p class="mut t2">{c.error}</p>}</div>
          <IconButton icon="close" label={msg`Take back ${c.title || c.id}`} disabled={busy(c.id)} onClick={() => { void back(c) }} />
          {c.status === 'downloading' && <Wave value={c.progress} running label={msg`Download of ${c.title || c.id}`} />}
        </div>
      )}</Some>
    </Section>
  )
}
