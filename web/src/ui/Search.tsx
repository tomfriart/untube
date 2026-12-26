import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from './Icon'
import { IconButton } from './Button'
import { msg } from '../lib/words'

/** A search field that waits until typing pauses. */
export function Search({ label, value, onChange, focus, wait = 250, onEnter }: { label: string; value: string; onChange: (q: string) => void; focus?: boolean; wait?: number; onEnter?: (q: string) => void }) {
  const [text, setText] = useState(value), timer = useRef<ReturnType<typeof setTimeout>>(undefined), field = useRef<HTMLInputElement>(null), sent = useRef(value)
  useEffect(() => { if (focus) field.current?.focus(); return () => clearTimeout(timer.current) }, [])
  // Only what the page itself changed: our own text comes back late, when more may have been typed.
  useEffect(() => { if (value !== sent.current) { sent.current = value; clearTimeout(timer.current); setText(value) } }, [value])
  const send = (q: string) => { sent.current = q; onChange(q) }
  const change = (q: string, now = false) => { setText(q); clearTimeout(timer.current); if (now) send(q); else timer.current = setTimeout(() => send(q), wait) }
  return (
    <form class="find" role="search" onSubmit={e => { e.preventDefault(); change(text, true); onEnter?.(text) }}>
      <Icon name="search" /><input ref={field} type="text" enterKeyHint="search" aria-label={label} placeholder={label} value={text} autocomplete="off" spellcheck={false}
        onInput={e => change(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape' && text) { e.stopPropagation(); change('', true) } }} />
      {text && <IconButton icon="close" label={msg`Clear the search`} onClick={() => { change('', true); field.current?.focus() }} />}
    </form>
  )
}
