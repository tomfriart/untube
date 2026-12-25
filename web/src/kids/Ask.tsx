import { useEffect, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { Figure } from './Figure'
import { ofChild } from './looks'
import { Pic } from './Pic'
import { Playground } from './Playground'
import { family, hill, wish, words } from './state'
import { Drawing, lookOf, SUBJECTS, type Subject } from './subjects'

/** So long it says who knows now. */
const SAID = 4000
/** So many questions in its own words can wait, as on the server. */
const AT_ONCE = 5

/** A child picks what it would like to see, and who looks after it hears that. */
export function Ask({ who, own = '', onBack }: { who: Me; /** What it was looking for. */ own?: string; onBack: () => void }) {
  const { asks, look } = hill.value!, guardians = family.value, w = words.value, wait = asks.words ?? [], [text, setText] = useState(own), said = text.trim(), [picked, setPicked] = useState<Subject>(), [how, setHow] = useState<'' | 'busy' | 'failed' | 'asked'>('')
  useEffect(() => {
    if (how !== 'asked') return undefined
    const t = setTimeout(onBack, SAID)
    return () => clearTimeout(t)
  }, [how])
  const ask = () => { setHow('busy'); wish(said ? { words: said } : { subject: picked! }).then(() => setHow('asked'), () => setHow('failed')) }
  const home = <button type="button" class="round white" aria-label={w.home} onClick={onBack}><Pic name="home" size={36} /></button>

  if (how === 'asked') return (
    <Playground who={who} page="asked" kind="asking">
      {home}
      <div class="big-me"><i aria-hidden="true" /><Figure look={ofChild(who)} glad /></div>
      <div role="status"><h1>{w.knows(guardians)}</h1></div>
    </Playground>
  )
  return (
    <Playground who={who} page="ask" kind="asking">
      {home}
      <h1 id="wish">{w.wish}</h1>
      <div class="wishes" role="radiogroup" aria-labelledby="wish">
        {SUBJECTS.map(s => { const { colour, ink } = lookOf(s), waits = asks.subjects.includes(s); return (
          <button type="button" key={s} role="radio" aria-checked={picked === s} disabled={waits} aria-label={waits ? w.waits(w.subjects[s]) : undefined} style={{ '--c': colour, '--ink': ink }} onClick={() => { setPicked(s); setText(''); setHow('') }}>
            <Drawing of={s} /><span>{w.subjects[s]}</span>{(waits || picked === s) && <i class="badge" aria-hidden="true"><Pic name={waits ? 'send' : 'check'} size={22} /></i>}
          </button>
        ) })}
      </div>
      {look === 'older' && <div class="telling">
        {wait.length < AT_ONCE ? <label><span>{w.ownWords}</span><input type="text" maxLength={80} enterKeyHint="send" autocomplete="off" value={text} onInput={e => { setText(e.currentTarget.value); setPicked(undefined); setHow('') }} onKeyDown={e => { if (e.key === 'Enter' && said && how !== 'busy') ask() }} /></label> : <p>{w.enough}</p>}
        {wait.length > 0 && <ul aria-label={w.askedNow}>{wait.map(x => <li key={x}><Pic name="send" size={15} />{x}</li>)}</ul>}
      </div>}
      {how === 'failed' && <p role="alert">{w.wrong('')}</p>}
      <button type="button" class="big" disabled={!(picked || said) || how === 'busy'} onClick={ask}><Pic name="send" size={26} />{w.ask(guardians)}</button>
    </Playground>
  )
}
