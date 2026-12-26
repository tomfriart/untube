import { ACCENTS, type Accent } from '../../theme/accents'
import { SWATCHES } from '../../theme/swatches.generated'
import { Icon } from '../../ui/Icon'
import { radioKeys } from '../../ui/radio'
import { msg } from '../../lib/words'

const NAMES: Record<Accent, string> = { blue: msg`Blue`, red: msg`Red`, teal: msg`Teal`, amber: msg`Amber`, violet: msg`Violet`, green: msg`Green`, pink: msg`Pink`, none: msg`None` }

/** The colours of the themes, to choose one. */
export function Swatches({ label, value, of = ACCENTS, onPick }: { label: string; value: string; of?: readonly Accent[]; onPick: (a: Accent) => void }) {
  const radio = radioKeys<Accent>(of, value, onPick)
  return (
    <div class="swatches" role="radiogroup" aria-label={label}>{of.map((a, i) => {
      const s = SWATCHES[a]
      return <button key={a} {...radio(a, i)}><i style={{ background: `linear-gradient(135deg, ${s.main} 62%, ${s.second} 62%)`, color: s.mark }}><Icon name="check" size={28} /></i>{NAMES[a]}</button>
    })}</div>
  )
}
