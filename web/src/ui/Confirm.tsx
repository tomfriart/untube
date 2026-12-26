/** Asks before something that cannot simply be undone. */
import { signal } from '@preact/signals'
import { useState } from 'preact/hooks'
import { Button } from './Button'
import { Dialog } from './Dialog'
import type { IconSource } from './Icon'
import { msg } from '../lib/words'

interface Question { title: string; text: string; action: string; icon?: IconSource; danger?: boolean; /** A choice shown with a tick box. */ option?: string }
type Answer = false | { option: boolean }
const asked = signal<(Question & { answer: (a: Answer) => void }) | null>(null)

export function confirm(q: Question): Promise<Answer> {
  asked.peek()?.answer(false)
  return new Promise(done => { asked.value = { ...q, answer: a => { asked.value = null; done(a) } } })
}

export function Confirms() {
  const q = asked.value
  return q && <Asking key={q.title + q.text} {...q} />
}
function Asking({ title, text, action, danger, icon = danger ? 'delete' : 'check', option, answer }: Question & { answer: (a: Answer) => void }) {
  const [on, setOn] = useState(false), lines = text.split('\n').filter(Boolean)
  return (
    <Dialog open icon={icon} {...(danger && { danger })} title={title} onClose={() => answer(false)}>
      {lines.map((t, i) => <p key={t} class={!i && lines.length > 1 ? 'subject' : 'mut'}>{t}</p>)}
      {option && <label class="tick"><input type="checkbox" checked={on} onChange={e => setOn(e.currentTarget.checked)} />{option}</label>}
      <div class="dlg-acts"><Button kind="text" data-first onClick={() => answer(false)}>{msg`Cancel`}</Button><Button kind={danger ? 'danger' : 'fill'} onClick={() => answer({ option: on })}>{action}</Button></div>
    </Dialog>
  )
}
