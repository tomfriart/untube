import { useId, useState } from 'preact/hooks'
import { IconButton } from './Button'
import { msg } from '../lib/words'

interface Props {
  label?: string
  /** `new-password` where one is chosen. */
  kind?: 'current-password' | 'new-password'
  /** The element that says what is wrong with it. */
  bad?: string | undefined
  first?: boolean
}
/** A password that can be shown. The form reads it: a password store does not always say that it filled one in. */
export function PasswordField({ label = msg`Password`, kind = 'current-password', bad, first }: Props) {
  const [shown, setShown] = useState(false), own = useId(), id = kind === 'current-password' ? kind : own
  return (
    <>
      <label class="lbl" for={id}>{label}</label>
      <div class="peek">
        <input id={id} name="password" class="field" {...{ type: shown ? 'text' : 'password' } as { type: 'password' }} autocomplete={kind} autocapitalize="off" spellcheck={false} enterkeyhint="go"
          aria-invalid={!!bad} aria-describedby={bad} data-first={first || undefined} />
        <IconButton icon={shown ? 'visibility_off' : 'visibility'} label={shown ? msg`Hide the password` : msg`Show the password`} onClick={() => setShown(!shown)} />
      </div>
    </>
  )
}
/** What stands in a field of a form. An empty one gets the focus and gives nothing. */
export function filled(form: HTMLFormElement, name: string): string | undefined {
  const field = form.elements.namedItem(name) as HTMLInputElement
  if (field.value.trim()) return field.value
  field.focus()
  return undefined
}
