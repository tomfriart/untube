import type { ComponentChildren } from 'preact'
import { useRef } from 'preact/hooks'
import { titleFor } from '../data/dearrow'
import { launch } from '../data/motion'
import { LINE } from '../lib/images'
import type { Video } from '../data/types'
import { href } from '../shell/router'
import { Wave } from '../ui/Progress'
import { byFor, gone, Reached, share, Thumb } from './Card'
import { msg } from '../lib/words'

/** A small video, for queues, suggestions and Continue watching. */
export function Row({ v, playlist, note, current, wave, under, children }: { v: Video; playlist?: string; note?: string; current?: boolean; /** Progress under the title. */ wave?: boolean; /** Instead of the channel. */ under?: ComponentChildren; children?: ComponentChildren }) {
  const li = useRef<HTMLLIElement>(null), p = share(v)
  return (
    <li ref={li} class={`row ${v.ghost ? 'ghost' : ''}`} data-video-id={v.id} data-now={current ? '' : undefined}>
      <div class="th"><Thumb v={v} w={LINE} />{!wave && <Reached p={p} s={v.duration} />}</div>
      <div class="info">
        {v.ghost ? <span class="ti">{titleFor(v)}</span>
          : <a class="ti go" aria-current={current ? 'true' : undefined} href={href({ page: 'watch', id: v.id, ...(playlist && { list: playlist }) })} onClick={() => launch(v.id, li.current?.querySelector('.th'))}>{titleFor(v)}</a>}
        {under ?? (wave ? <Wave value={p} label={msg`Watched`} /> : <span class="by t1">{v.ghost ? gone() : note ?? byFor(v)}</span>)}
      </div>
      {children}
    </li>
  )
}
