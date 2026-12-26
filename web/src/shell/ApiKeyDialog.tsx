import { useId, useState } from 'preact/hooks'
import { cancelKey, enterKey, needsKey } from '../lib/api'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { msg } from '../lib/words'

/** Appears by itself when the server refuses a change without the right key. */
export function ApiKeyDialog() {
  const [value, setValue] = useState(''), id = useId()
  const wrong = needsKey.value === 'wrong'
  const submit = (e: Event) => { e.preventDefault(); if (value.trim()) { enterKey(value); setValue('') } }
  return (
    <Dialog open={needsKey.value !== null} title={msg`Enter the API key`} onClose={cancelKey}>
      <form class="stack" onSubmit={submit}>
        <p class="mut" id={`${id}-why`}>{msg`This UnTube only accepts changes with its key. This device remembers it.`}</p>
        <label class="lbl" for={id}>{msg`API key`}</label>
        <input id={id} class="field" type="password" autocomplete="off" data-first
          value={value} onInput={e => setValue(e.currentTarget.value)} aria-invalid={wrong} aria-describedby={wrong ? `${id}-bad` : `${id}-why`} />
        {wrong && <p class="bad" role="alert" id={`${id}-bad`}>{msg`That key was not accepted. Check it and try again.`}</p>}
        <div class="dlg-acts"><Button kind="text" onClick={cancelKey}>{msg`Not now`}</Button><Button kind="fill" type="submit">{msg`Continue`}</Button></div>
      </form>
    </Dialog>
  )
}
