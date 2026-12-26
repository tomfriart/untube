import { useRef, useState } from 'preact/hooks'
import { setWatched } from '../data/actions'
import { useVideos } from '../data/list'
import { count } from '../lib/format'
import { Button } from '../ui/Button'
import { Row } from './Row'
import { Sideways } from './Sideways'
import './continue.css'
import { msg } from '../lib/words'

/** Videos that were started. Several can be marked as watched in one go. */
export function Continue() {
  const { videos } = useVideos({ list: 'continue' }), [picked, setPicked] = useState<Set<string> | null>(null), row = useRef<HTMLUListElement>(null)
  if (!videos.value.length) return null
  const flip = (id: string) => setPicked(p => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n })
  const done = () => { videos.value.filter(v => picked!.has(v.id)).forEach(v => { void setWatched(v, true) }); setPicked(null) }
  return (
    <section class="cont" aria-label={msg`Continue watching`}>
      <div class="cont-head"><h2>{msg`Continue watching`}</h2>
        {picked ? <><Button kind="fill" icon="check" disabled={!picked.size} onClick={done}>{picked.size ? msg`Mark ${count(picked.size, msg`video`, msg`videos`)} as watched` : msg`Mark as watched`}</Button><Button kind="text" onClick={() => setPicked(null)}>{msg`Cancel`}</Button></>
          : <Button kind="text" onClick={() => setPicked(new Set())}>{msg`Select`}</Button>}
        <Sideways row={row} n={videos.value.length} /></div>
      <ul class="scroll" ref={row}>{videos.value.map(v => <Row key={v.id} v={v} wave>{picked && <label class="over"><input type="checkbox" checked={picked.has(v.id)} aria-label={v.title} onChange={() => flip(v.id)} /></label>}</Row>)}</ul>
    </section>
  )
}
