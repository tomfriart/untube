import { useState } from 'preact/hooks'
import { known, me, type Me as Who } from '../data/me'
import { api } from '../lib/api'
import type { ShapeName } from '../lib/shapes'
import { Figure } from './Figure'
import { COLOURS, ofChild, shapeOfChild, SHAPES } from './looks'
import { Pic } from './Pic'
import { Playground } from './Playground'
import { family, hill, words } from './state'

/** The child itself, as it wants to look, and the door that only a grown-up opens. */
export function Me({ who, onBack, onLeave }: { who: Who; onBack: () => void; onLeave: () => void }) {
  const w = words.value, [own, setOwn] = useState({ shape: who.shape, tint: who.tint }), [how, setHow] = useState<'' | 'busy' | 'failed'>(''), now = { ...who, ...own }, shape = shapeOfChild(now)
  const pick = (what: Partial<typeof own>) => { setHow(''); setOwn(last => ({ ...last, ...what })) }
  const keep = async () => {
    if (own.shape === who.shape && own.tint === who.tint) { onBack(); return }
    setHow('busy')
    try {
      await api('/api/kids/me', { method: 'PUT', json: own })
      known({ ...me.peek()!, ...own })
      onBack()
    } catch { setHow('failed') }
  }
  const check = <Pic name="check" size={30} />
  return (
    <Playground who={now} page="me" kind="making">
      <button type="button" class="round white" aria-label={w.home} onClick={onBack}><Pic name="home" size={36} /></button>
      <div class="shown"><div class="big-me"><i aria-hidden="true" /><Figure look={ofChild(now)} glad /></div><h1>{who.name}</h1></div>
      <div class="parts">
        <div role="radiogroup" aria-label={w.shape}>{SHAPES.map((s: ShapeName) => <button type="button" key={s} class="shape" role="radio" aria-checked={s === shape} aria-label={w.shapes[s]} style={{ '--c': ofChild(now).colour, '--ink': ofChild(now).ink }} onClick={() => pick({ shape: s })}><span style={{ clipPath: `var(--x-${s})` }}>{s === shape && check}</span></button>)}</div>
        <div role="radiogroup" aria-label={w.colour}>{COLOURS.map(([c, ink], i) => <button type="button" key={c} class="colour" role="radio" aria-checked={i === own.tint} aria-label={w.colours[i]} style={{ '--c': c, '--ink': ink }} onClick={() => pick({ tint: i })}>{i === own.tint && check}</button>)}</div>
        {how === 'failed' && <p role="alert">{w.wrong('')}</p>}
        <button type="button" class="big" disabled={how === 'busy'} onClick={keep}>{w.itsMe}</button>
      </div>
      {hill.value?.look === 'older' && <p class="sees">{w.sees(family.value)}</p>}
      <button type="button" class="quietly" onClick={onLeave}><Pic name="lock" size={20} />{w.grownUps}</button>
    </Playground>
  )
}
