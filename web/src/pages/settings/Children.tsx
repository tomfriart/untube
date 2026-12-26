/** The children one looks after, for who may. */
import { useState } from 'preact/hooks'
import { me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { Portrait } from '../../kids/Portrait'
import { go, href } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { AddPerson } from '../admin/AddPerson'
import { Row, Section } from './Row'
import { msg } from '../../lib/words'

export function Children() {
  const { children = [], may_look } = me.value!, [adding, setAdding] = useState(false)
  if (!may_look) return null
  return (
    <Section name="kids_profiles" acts={<Button icon="add" onClick={() => setAdding(true)}>{msg`Add`}</Button>}>
      {children.map(c => <a key={c.id} class="opt led to-child" href={href({ page: 'child', id: String(c.id) })}><Portrait who={c} size={44} /><div class="opt-text"><strong>{c.name}</strong></div><Icon name={MORE.chevron_right} size={22} /></a>)}
      {!children.length && <Row title={msg`None yet`} text={msg`A look for children, with only what you choose and a watching time.`} />}
      {adding && <AddPerson kids onClose={() => setAdding(false)} onFailed={refreshNow} onMade={made => { refreshNow(); go({ page: 'child', id: String(made.person) }) }} />}
    </Section>
  )
}
