import { useEffect, useState } from 'preact/hooks'
import { limit } from '../data/sync'
import { api } from '../lib/api'
import { words } from '../kids/state'
import { Roof } from '../shell/Roof'
import { Hung as Door, signFor } from './AfterWriting'
import { Bar } from './Level'
import type { Words } from './words'

export interface Hung { id: number; made: string; picture: string }
/** Where the drawings hang. A tap shows one as large as it can be. */
export function Room({ who, w, onBack, onSheet }: { who: number; w: Words; onBack: () => void; onSheet: () => void }) {
  const [all, setAll] = useState<Hung[] | null>(null), [failed, setFailed] = useState(false), [one, setOne] = useState<Hung | null>(null), [sign] = useState(() => signFor(who))
  const load = () => { setFailed(false); api<{ drawings: Hung[] }>('/api/kids/drawings', { signal: limit() }).then(r => setAll(r.drawings), () => setFailed(true)) }
  useEffect(load, [])
  return (
    <section class="g-game g-room" style={{ '--back': '#ffe3b8', '--deco': '#ffd79a' }} aria-label={w.room}>
      <Roof sheet of={one ? 'color-mix(in srgb, #0e2350 80%, #ffe3b8)' : '#ffe3b8'} />
      <Bar w={w} onHome={onBack} end={<button type="button" class="g-round" aria-label={w.blank} onClick={onSheet}><svg viewBox="0 0 40 40" width="36" aria-hidden="true"><path d="M9 5h15l7 7v23H9z" fill="#fff" stroke="#0e2350" stroke-width="3.500" stroke-linejoin="round" /><path d="M20 17v12M14 23h12" stroke="#f2543d" stroke-width="4" stroke-linecap="round" /></svg></button>}><h1 class="g-task">{w.room}</h1></Bar>
      {sign && <Door sign={sign} label={`${w.plate.name}: ${sign.signs.map(s => s.sign).join('')}`} />}
      {failed ? <div class="g-none" role="alert"><p>{words.value.down}</p><button type="button" class="g-big" onClick={load}>{words.value.again}</button></div>
        : all && !all.length ? <div class="g-none"><p>{w.noDrawings}</p><button type="button" class="g-big" onClick={onSheet}>{w.blank}</button></div>
        : <div class="g-wall">{all?.map((d, i) => <button type="button" key={d.id} aria-label={`${w.names.drawing} ${all.length - i}`} style={{ '--turn': `${(d.id * 7 % 5 - 2) * .8}deg` }} onClick={() => setOne(d)}><img loading="lazy" src={d.picture} alt="" decoding="async" draggable={false} /></button>)}</div>}
      {one && <button type="button" class="g-large" aria-label={words.value.return} ref={el => el?.focus({ preventScroll: true })} onClick={() => setOne(null)}><img src={one.picture} alt="" draggable={false} /></button>}
    </section>
  )
}
