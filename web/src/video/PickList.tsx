import type { ComponentChildren } from 'preact'
import { duration } from '../lib/format'
import { pictureUrl } from '../lib/images'
import './picklist.css'

export interface Pickable { id: string; title: string; thumbnail?: string; duration?: number; channel_name?: string }

/** Videos on YouTube to choose from. What cannot be chosen has no box but may have a word beside it. */
export function PickList<T extends Pickable>({ label, videos, picked, flip, fixed, after, pictures }: { label: string; videos: readonly T[]; picked: ReadonlySet<string>; flip: (id: string) => void; fixed?: (v: T) => boolean; after?: (v: T) => ComponentChildren; /** It is about how they look: beside each other, and large. */ pictures?: boolean }) {
  return (
    <ul class={`picklist ${pictures ? 'pictures' : ''}`} aria-label={label}>{videos.map(v => {
      const src = pictureUrl(v.thumbnail), still = fixed?.(v), note = [v.channel_name, duration(v.duration)].filter(Boolean).join(', ')
      const inside = <>{still ? <span class="nobox" /> : <input type="checkbox" checked={picked.has(v.id)} onChange={() => flip(v.id)} />}<span class="pic">{src && <img src={src} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true }} />}</span><span class="what"><span class="t2">{v.title}</span> {note && <span class="mut">{note}</span>}</span></>
      return <li key={v.id} class={still ? 'still' : ''}>{still ? <div class="choice">{inside}</div> : <label class="choice">{inside}</label>}{after?.(v)}</li>
    })}</ul>
  )
}
