import { useState } from 'preact/hooks'
import { known, me, type Me as Who } from '../data/me'
import { api } from '../lib/api'
import type { ShapeName } from '../lib/shapes'
import { Buddy } from './Buddy'
import { COLOURS, HATS, MOUTHS, ofChild, shapeOfChild, SHAPES, TOYS, wearsOf, written, type Wears } from './looks'
import { Pic } from './Pic'
import { Playground } from './Playground'
import { family, hill, words } from './state'
import { HAT, MOUTH, TOY } from './wear'

const None = () => <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="var(--ink)" stroke-width="9" opacity=".55" /><path d="M27 73 73 27" stroke="var(--ink)" stroke-width="9" opacity=".55" /></svg>
/** One of what it can have, drawn large. */
function One({ part, id }: { part: keyof Wears; id: string }) {
  if (part === 'mouth') return <svg viewBox={id === 'cat' || id === 'moustache' ? '16 50 88 48' : '34 58 52 36'} aria-hidden="true">{id ? MOUTH[id as keyof typeof MOUTH] : <><path d="M42 66h36a18 18 0 0 1-36 0z" fill="var(--ink)" /><path d="M50 79a13 9 0 0 1 20 0 18 18 0 0 1-20 0z" fill="#ff8f8f" /></>}</svg>
  if (!id) return <None />
  return part === 'hat' ? <svg viewBox="14 -62 98 72" aria-hidden="true">{HAT[id as keyof typeof HAT]}</svg> : <svg viewBox={TOY[id as keyof typeof TOY].box} aria-hidden="true">{TOY[id as keyof typeof TOY].draw}</svg>
}
const PARTS = ['body', 'hat', 'mouth', 'toy'] as const, ALL = { hat: HATS, mouth: MOUTHS, toy: TOYS }

/** The child itself, as it wants to look, and the door that only a grown-up opens. */
export function Me({ who, onBack, onLeave }: { who: Who; onBack: () => void; onLeave: () => void }) {
  const w = words.value, [own, setOwn] = useState({ shape: who.shape, tint: who.tint, wears: who.wears ?? '' }), [part, setPart] = useState<typeof PARTS[number]>('body'), [how, setHow] = useState<'' | 'busy' | 'failed'>(''), now = { ...who, ...own }, shape = shapeOfChild(now), look = ofChild(now), wears = wearsOf(own.wears), called = { hat: w.hats, mouth: w.mouths, toy: w.toys } as Record<keyof Wears, Record<string, string>>
  const pick = (what: Partial<typeof own>) => { setHow(''); setOwn(last => ({ ...last, ...what })) }
  const keep = async () => {
    const { wears, ...body } = own, same = wears === (who.wears ?? ''); if (own.shape === who.shape && own.tint === who.tint && same) { onBack(); return }
    setHow('busy')
    try {
      await api('/api/kids/me', { method: 'PUT', json: same ? body : { ...body, wears: wears || '//' } })
      known({ ...me.peek()!, ...own })
      onBack()
    } catch { setHow('failed') }
  }
  const check = <Pic name="check" size={30} />
  return (
    <Playground who={now} page="me" kind="making">
      <button type="button" class="round white" aria-label={w.home} onClick={onBack}><Pic name="home" size={36} /></button>
      <div class="shown"><Buddy look={look} label={w.playWith(who.name)} /><h1>{who.name}</h1></div>
      <div class="parts" style={{ '--c': look.colour, '--ink': look.ink }}>
        <div class="kinds" role="tablist" aria-label={w.itsMe}>{PARTS.map(p => <button type="button" key={p} class="kind" role="tab" aria-selected={p === part} aria-label={w.parts[p]} onClick={() => setPart(p)}>{p === 'body' ? <span class="kind-body" style={{ clipPath: `var(--x-${shape})` }} /> : <One part={p} id={wears[p] || ALL[p][p === 'hat' ? 2 : 1]!} />}</button>)}</div>
        <div class="of-kind">{part !== 'body' ? <div class="worn" role="radiogroup" aria-label={w.parts[part]}>{ALL[part].map(id => <button type="button" key={id} class="wear" role="radio" aria-checked={id === wears[part]} aria-label={called[part][id]} onClick={() => pick({ wears: written({ ...wears, [part]: id }) })}><One part={part} id={id} /></button>)}</div> : <>
        <div role="radiogroup" aria-label={w.shape}>{SHAPES.map((s: ShapeName) => <button type="button" key={s} class="shape" role="radio" aria-checked={s === shape} aria-label={w.shapes[s]} style={{ '--c': ofChild(now).colour, '--ink': ofChild(now).ink }} onClick={() => pick({ shape: s })}><span style={{ clipPath: `var(--x-${s})` }}>{s === shape && check}</span></button>)}</div>
        <div role="radiogroup" aria-label={w.colour}>{COLOURS.map(([c, ink], i) => <button type="button" key={c} class="colour" role="radio" aria-checked={i === own.tint} aria-label={w.colours[i]} style={{ '--c': c, '--ink': ink }} onClick={() => pick({ tint: i })}>{i === own.tint && check}</button>)}</div>
        </>}</div>
        {how === 'failed' && <p role="alert">{w.wrong('')}</p>}
        <button type="button" class="big" disabled={how === 'busy'} onClick={keep}>{w.itsMe}</button>
      </div>
      {hill.value?.look === 'older' && <p class="sees">{w.sees(family.value)}</p>}
      <button type="button" class="quietly" onClick={onLeave}><Pic name="lock" size={20} />{w.grownUps}</button>
    </Playground>
  )
}
