import { phone } from '../lib/screen'
import { Portrait } from '../kids/Portrait'
import { Icon } from '../ui/Icon'
import { MORE } from '../ui/more'
import type { Guest } from './Door'
import { Title } from './Person'
import { msg } from '../lib/words'

export function Who({ people, onPick, onOther }: { people: Guest[]; onPick: (who: Guest) => void; onOther: () => void }) {
  // A phone on its side is wide enough for the large ones, but not high enough.
  const size = phone.value || innerHeight < 560 ? 112 : 164
  return (
    <>
      <Title>{msg`Who’s watching?`}</Title>
      <div class="who" style={{ '--face': `${size}px` }}>
        {people.map(p => <button type="button" key={p.id} onClick={() => onPick(p)}><span class="halo" data-who={p.id}><Portrait who={p} size={size} /></span><span>{p.name}</span></button>)}
        <button type="button" onClick={onOther}><span class="halo else"><Icon name={MORE.person_add} size={size * .36} /></span><span>{msg`Someone else`}</span></button>
      </div>
    </>
  )
}
