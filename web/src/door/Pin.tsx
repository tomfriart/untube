import type { Enter, Guest } from './Door'
import { Dots, Keys, useDigits } from './Pad'
import { Person } from './Person'
import { Note, useTries } from './tries'
import { msg } from '../lib/words'

export function Pin({ who, enter, onBack, onPassword, instead = msg`Password instead` }: { who: Guest; enter: Enter; onBack: () => void; onPassword: () => void; instead?: string }) {
  const tries = useTries(), off = !!tries.left
  const { digits, add, back, clear } = useDigits({
    most: who.pin, off, onType: tries.clear, onKey: key => { if (key === 'Escape') onBack() },
    // When it opens the page is loaded anew.
    onFull: pin => { enter({ pin }).catch(e => { clear(); tries.failed(e) }) },
  })
  return (
    <div class="pin">
      <Person who={who}><Dots n={digits.length} of={who.pin} bad={tries.bad} /><Note tries={tries}>{msg`Your PIN`}</Note></Person>
      <Keys add={add} back={back} off={off}><button type="button" class="plain" onClick={onPassword}>{instead}</button></Keys>
    </div>
  )
}
