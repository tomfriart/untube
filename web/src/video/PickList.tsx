import type { ComponentChildren, Ref } from 'preact'
import { duration } from '../lib/format'
import { CARD, LINE, pictureUrl, sized } from '../lib/images'
import { msg } from '../lib/words'
import './picklist.css'

export interface Pickable { id: string; title: string; thumbnail?: string; duration?: number | null; channel_name?: string; short?: boolean }

/** Videos on YouTube to choose from. What cannot be chosen has no box but may have a word beside it. */
export function PickList<T extends Pickable>({ label, videos, picked, flip, fixed, after, pictures, upright, row, end }: { label: string; videos: readonly T[]; picked: ReadonlySet<string>; flip: (id: string) => void; fixed?: (v: T) => boolean; after?: (v: T) => ComponentChildren; /** It is about how they look: beside each other, and large. */ pictures?: boolean; /** Shorts, in a row that moves sideways. */ upright?: boolean; row?: Ref<HTMLUListElement>; /** Stands behind the last one. */ end?: ComponentChildren }) {
  return (
    <ul class={`picklist ${pictures ? 'pictures' : upright ? 'upright scroll' : ''}`} aria-label={label} {...(row && { ref: row })}>{videos.map(v => {
      const src = sized(pictureUrl(v.thumbnail), pictures ? CARD : LINE), still = fixed?.(v), note = [v.channel_name, v.short && !upright && msg`Short`, duration(v.duration ?? 0)].filter(Boolean).join(', ')
      const inside = <>{still ? <span class="nobox" /> : <input type="checkbox" checked={picked.has(v.id)} onChange={() => flip(v.id)} />}<span class="pic">{src && <img loading="lazy" src={src} alt="" decoding="async" onError={e => { e.currentTarget.hidden = true }} />}</span><span class="what"><span class="t2">{v.title}</span> {note && <span class="mut">{note}</span>}</span></>
      return <li key={v.id} class={still ? 'still' : ''}>{still ? <div class="choice">{inside}</div> : <label class="choice">{inside}</label>}{after?.(v)}</li>
    })}{end && <li class="further">{end}</li>}</ul>
  )
}
