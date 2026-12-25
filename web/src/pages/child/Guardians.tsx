/** Who looks after the child. Everybody who does can say who; at least one stays. */
import { useState } from 'preact/hooks'
import { me, type Card } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { api } from '../../lib/api'
import { go } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Face } from '../../ui/Face'
import { toast } from '../../ui/Toast'
import { Select } from '../../ui/Select'
import { TextField } from '../../ui/TextField'
import { callsFor, isRelative, type Relative } from '../../kids/family'
import { Row, Section } from '../settings/Row'
import type { Child } from './Child'

export interface Guardian extends Card { /** What the child calls them: one of the relatives, a word of their own, or '' for the name. */ called?: string }
const RELATIVES: [Relative, string][] = [['dad', 'Dad'], ['mom', 'Mom'], ['brother', 'Brother'], ['sister', 'Sister'], ['grandpa', 'Grandpa'], ['grandma', 'Grandma'], ['uncle', 'Uncle'], ['aunt', 'Aunt']]

const isMe = (p: Card) => p.id === me.value?.id
/** "Noor, Sam and you": oneself comes last. */
export function namesOf(all: readonly Card[]) {
  const names = [...all].sort((a, b) => Number(isMe(a)) - Number(isMe(b))).map(p => isMe(p) ? 'you' : p.name), last = names.pop() ?? ''
  const text = names.length ? `${names.join(', ')} and ${last}` : last
  return text === 'you' ? 'You' : text
}

type Save = (patch: Partial<Child>, send?: () => Promise<Child>) => Promise<void>

export function Guardians({ child, save, onSaved }: { child: Child; save: Save; onSaved: (got: Child) => void }) {
  const { guardians: all, could } = child, [open, setOpen] = useState(false)
  return (
    <Section title="Looked after by">
      <div class="opt led">
        <span class="faces">{all.map(p => <Face key={p.id} who={p} size={40} />)}</span>
        <div class="opt-text"><strong>{namesOf(all)}</strong><p class="mut">{all.length > 2 ? 'All get the questions.' : all.length > 1 ? 'Both get the questions.' : `You get the questions.${could.length ? '' : ' An admin chooses who else may look after children.'}`}</p></div>
        {all.length + could.length > 1 && <Button onClick={() => setOpen(true)}>Change</Button>}
      </div>
      {all.map(p => <Calls key={p.id} child={child} who={p} save={save} />)}
      {open && <Choose child={child} onSaved={onSaved} onClose={() => setOpen(false)} />}
    </Section>
  )
}

/** Dad, mom, or by name: what the child reads. */
function Calls({ child, who, save }: { child: Child; who: Guardian; save: Save }) {
  const { name, language, guardians } = child, { called = '' } = who, own = !!called && !isRelative(called), [typing, setTyping] = useState(false), you = isMe(who) ? 'you' : who.name, title = `${name} calls ${you}`
  const choose = (word: string) => { setTyping(false); if (word !== called) void save({ guardians: guardians.map(g => g.id === who.id ? { ...g, called: word } : g) }, () => api<Child>(`/api/children/${child.id}/guardians/${who.id}`, { method: 'PUT', json: { called: word } })) }
  const shown = callsFor(who.name, Object.fromEntries(guardians.filter(g => g.called).map(g => [g.name, g.called!])), language)
  return (
    <Row title={title} text={called ? `“${shown}” on ${name}’s screen.` : `By name, on ${name}’s screen.`}><div class="hours">
      {(own || typing) && <TextField label={`The word for ${you}`} value={own ? called : ''} onChange={choose} />}
      <Select label={title} value={own || typing ? 'own' : called} options={[['', who.name], ...RELATIVES, ['own', 'Another word']]} onChange={word => { if (word === 'own') setTyping(true); else choose(word) }} />
    </div></Row>
  )
}

function Choose({ child, onSaved, onClose }: { child: Child; onSaved: (got: Child) => void; onClose: () => void }) {
  const { name, guardians, could } = child, all = [...guardians, ...could], [picked, setPicked] = useState<ReadonlySet<number>>(new Set(guardians.map(p => p.id))), { act, busy } = useAct()
  const flip = (id: number) => setPicked(was => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now })
  const save = async () => {
    const people = all.filter(p => picked.has(p.id)), stays = people.some(isMe)
    if (!stays && !await confirm({ title: `Not look after ${name} any more?`, text: `Only ${namesOf(people).replace(/ and (?=[^,]*$)/, ' or ')} can change that back.`, action: 'Stop' })) return
    await act('save', 'Not saved', async () => {
      const got = await api<Child | { mine: false }>(`/api/children/${child.id}/guardians`, { method: 'PUT', json: { people: people.map(p => p.id) } })
      refreshNow(); onClose()
      if ('mine' in got) { go({ page: 'feed' }); toast(`You do not look after ${name} any more`) } else onSaved(got)
    })
  }
  return (
    <Dialog open title={`Who looks after ${name}?`} onClose={onClose}>
      <p class="mut">They all get the questions, and can change everything here.</p>
      <div class="opts">{all.map(p => <label key={p.id} class="opt led one-of"><Face who={p} size={40} /><span class="opt-text"><strong>{isMe(p) ? 'You' : p.name}</strong></span><input type="checkbox" checked={picked.has(p.id)} onChange={() => flip(p.id)} /></label>)}</div>
      {!picked.size && <p class="bad" role="status">At least one person looks after {name}.</p>}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>Cancel</Button><Button kind="fill" busy={busy('save')} disabled={!picked.size} onClick={() => { void save() }}>Save</Button></div>
    </Dialog>
  )
}
