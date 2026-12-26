import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { me, type Card } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { Dots, Keys, useDigits } from '../../door/Pad'
import { Person } from '../../door/Person'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { guests } from '../../theme/theme'
import { IconButton } from '../../ui/Button'
import { useModal } from '../../ui/Dialog'
import { tintOf } from '../../ui/Face'
import { toast } from '../../ui/Toast'
import { msg } from '../../lib/words'

const LEAST = 4, MOST = 6

const mine = (pin: string) => api('/api/me/pin', { method: 'PUT', json: { pin } }).then(refreshNow)

/** Choosing a PIN: typed twice, on a page like the one that asks for it. One's own, unless `save` does something else with it. */
export function ChoosePin({ of: what = msg`Your PIN`, who = me.value!, done = msg`Your PIN is set`, save: keep = mine, first: newcomer = false, onClose }: { of?: string; /** Somebody is here for the first time. */ first?: boolean; who?: Card; done?: string; save?: (pin: string) => Promise<unknown>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), tries = useTries(), [first, setFirst] = useState('')
  useModal(ref)
  useLayoutEffect(() => {
    ref.current!.querySelector('h1')!.focus()
    guests.value = [tintOf(who)]
    return () => { guests.value = [] }
  }, [])

  const restart = (e?: Error) => { setFirst(''); clear(); if (e) tries.failed(e) }
  const save = (pin: string) => {
    if (pin !== first) { restart(new Error(msg`Those two were not the same. Start again.`)); return }
    keep(pin).then(() => { toast(done); onClose() }, restart)
  }
  const most = first.length || MOST
  const { digits, typed, add, back, clear } = useDigits({ most, onType: tries.clear, onKey: key => { if (key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') next() }, ...(first && { onFull: save }) })
  const next = () => { if (!first && typed.current.length >= LEAST) { setFirst(typed.current); clear() } }

  return (
    <dialog ref={ref} class="door on-top" aria-label={what} onCancel={e => { e.preventDefault(); onClose() }}>
      <IconButton class="door-back" icon="close" label={newcomer ? msg`Not now` : msg`Cancel`} onClick={onClose} />
      <div class="door-in"><div class="pin">
        <Person who={who} title={first ? msg`Once more` : msg`Choose a PIN`}><Dots n={digits.length} of={most} bad={tries.bad} /><Note tries={tries}>{first ? msg`Type the same digits again.` : newcomer ? msg`4 to 6 digits. For shared devices, and to leave the Kids look.` : msg`4 to 6 digits. You type it once more after this.`}</Note></Person>
        <Keys add={add} back={back}>{first ? <button type="button" class="plain" onClick={() => restart()}>{msg`Start again`}</button> : <button type="button" class="plain" disabled={digits.length < LEAST} onClick={next}>{msg`Next`}</button>}</Keys>
      </div></div>
    </dialog>
  )
}
