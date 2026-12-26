import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Button } from '../ui/Button'
import { filled, PasswordField } from '../ui/PasswordField'
import type { Enter, Guest } from './Door'
import { Person } from './Person'
import { Note, useTries } from './tries'
import { msg } from '../lib/words'

export function Password({ who, enter, onBack }: { who: Guest; enter: Enter; onBack: () => void }) {
  const tries = useTries(), [busy, setBusy] = useState(false), form = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack()
      // The heading has the focus, so that the keyboard of a phone does not cover the page; typing still works at once.
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(document.activeElement as HTMLElement | null)?.closest('input, button')) (form.current!.elements.namedItem('password') as HTMLElement).focus()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onBack])
  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const password = filled(e.currentTarget as HTMLFormElement, 'password')
    if (!password || busy || tries.left) return
    setBusy(true)
    enter({ password }).catch(e => { setBusy(false); tries.failed(e) })
  }
  return (
    <>
      <Person who={who} />
      <form class="sign" ref={form} noValidate onSubmit={submit}>
        {/* For the password store of the browser: whose password it is. */}
        <input class="field" type="text" name="username" autocomplete="username" value={who.name} readOnly hidden />
        <PasswordField bad={tries.bad ? tries.id : undefined} />
        <Button kind="fill" type="submit" busy={busy} disabled={!!tries.left}>{msg`Open`}</Button>
        <Note tries={tries}>{!who.pin && msg`Choose a PIN under Settings, You, and this goes faster.`}</Note>
      </form>
    </>
  )
}
