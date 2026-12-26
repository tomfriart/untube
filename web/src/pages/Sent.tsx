/** What others sent, on top of the feed until it is opened. */
import { useState } from 'preact/hooks'
import { useVideos } from '../data/list'
import { phone } from '../lib/screen'
import { Button } from '../ui/Button'
import { Face } from '../ui/Face'
import { Row } from '../video/Row'
import './sent.css'
import { msg } from '../lib/words'

export function Sent() {
  const { videos } = useVideos({ list: 'sent' }), [all, setAll] = useState(false), n = videos.value.length, most = phone.value ? 3 : 6
  if (!n) return null
  return (
    <section class="sent-to" aria-label={msg`Sent to you`}>
      <h2>{msg`Sent to you`}</h2>
      <ul>{(all ? videos.value : videos.value.slice(0, most)).map(v => <Row key={v.id} v={v} under={(v.from || v.note) && <span class="from">{v.from && <Face who={v.from} size={24} />}<span>{v.from && (v.note ? <b>{v.from.name}: </b> : msg`From ${v.from.name}`)}{v.note}</span></span>} />)}</ul>
      {n > most && !all && <Button kind="text" onClick={() => setAll(true)}>{msg`Show all ${n}`}</Button>}
    </section>
  )
}
