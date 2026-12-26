import { signal } from '@preact/signals'
import { useRef, useState } from 'preact/hooks'
import { copy } from '../../lib/copy'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { MORE } from '../../ui/more'
import { msg } from '../../lib/words'

export interface Made { person: number; name: string; /** A child has none. */ password?: string; /** Where everybody signs in with it, the password is only for connecting the two. */ service?: string }
/** What is shown now. Not part of a page: a phone that is turned draws another one, and this does not come back. */
export const given = signal<Made | null>(null)

/** The password somebody got, once. */
export function Once() {
  return given.value?.password && <Shown {...given.value} onClose={() => { given.value = null }} />
}
function Shown({ name, password, service, onClose }: Made & { onClose: () => void }) {
  const [copied, setCopied] = useState<boolean>(), at = useRef<HTMLDivElement>(null)
  return (
    <Dialog open firm title={msg`${name} can sign in now`} onClose={onClose}>
      <p class="mut">{msg`Give ${name} this password. It is shown only now.`}{' '}{service ? msg`Here everybody signs in with ${service}: the first time, ${name} connects the two with this name and password.` : msg`${name} can choose another one under Settings, You.`}</p>
      <div class="once" ref={at}>{password}</div>
      <Button class="across" icon={copied ? 'check' : MORE.copy} onClick={() => { void copy(msg`Name: ${name}\nPassword: ${password}`, at.current!).then(setCopied) }}>{copied ? msg`Copied` : msg`Copy name and password`}</Button>
      {copied === false && <p class="bad" role="alert">{msg`This browser does not let UnTube copy. Select the password above.`}</p>}
      <div class="dlg-acts"><Button kind="fill" data-first onClick={onClose}>{msg`Done`}</Button></div>
    </Dialog>
  )
}
