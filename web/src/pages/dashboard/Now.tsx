import { useEffect, useMemo, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { calledHere } from '../../door/device'
import { rights, type Card } from '../../data/me'
import { linesOf, pictureOf, whichOne, type Card as Film } from '../../films/list'
import { Portrait } from '../../kids/Portrait'
import { duration } from '../../lib/format'
import { LINE, pictureUrl, sized } from '../../lib/images'
import { msg } from '../../lib/words'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { CardLoad } from '../admin/CardLoad'
import './now.css'

interface Play {
  id: string; who: Card; title: string; /** Its channel. */ of: string; thumbnail: string; /** When it is one of Cinema. */ film?: Film; at: number; duration: number; paused: boolean
  /** How it gets there, and the height it is converted to; `chip`: by the graphics chip. */ how: 'copy' | 'made' | 'direct'; made: number; chip: boolean
  device: { name: string; kind: string } | null
}
interface Playing { plays: Play[]; /** What the graphics chip is called, '' when nobody knows; null: none is at work. */ chip: string | null; /** So many films at once. */ most: number }

const EVERY = 5000
const machine = (kind: string) => kind === 'phone' ? MORE.phone_iphone : kind === 'tablet' ? MORE.tablet : MORE.computer
const how = (p: Play) => p.how === 'direct' ? msg`directly from YouTube` : p.how === 'copy' ? msg`direct play` : p.chip ? msg`converted to ${p.made}p by the graphics chip` : msg`converted to ${p.made}p by the processor`

/** What it is called, and where it belongs: how far this admin is in it does not matter here. */
function linesFor({ title, of, film }: Play): [string, string] {
  if (!film) return [title, of]
  const [first, second] = linesOf({ ...film, time: 0 })
  return film.kind === 'film' ? [first, [msg`Film`, film.year].filter(Boolean).join(', ')] : [first, film.season === null ? second : [whichOne(film), film.title].filter(Boolean).join(': ')]
}

/** What plays at this moment, for admins. Nothing of it is kept. */
export function Now() {
  const { several, admin } = rights(), data = useGet<Playing>(several && admin ? '/api/now' : null, { every: EVERY }).data.value, came = useMemo(() => Date.now(), [data]), [, tick] = useState(0), any = !!data?.plays.length
  // Between two answers the time goes on by itself.
  useEffect(() => { if (!any) return undefined; const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [any])
  if (!data || !any) return null
  const { plays, chip, most } = data, gone = (Date.now() - came) / 1000, made = plays.filter(p => p.film && p.how === 'made').length, onChip = plays.some(p => p.how === 'made' && p.chip)
  return (
    <section class="now" aria-label={msg`Now playing`}>
      <div class="dash-head"><h2>{msg`Now playing`}</h2><span class="mut">{plays.length}</span></div>
      <ul class="opts">{plays.map(p => {
        const [title, of] = linesFor(p), at = Math.min(p.at + (p.paused ? 0 : gone), p.duration || Infinity), time = duration(at) || '0:00', src = p.film ? pictureOf(p.film) : sized(pictureUrl(p.thumbnail), LINE)
        return (
          <li key={p.id} class="opt">
            <span class="now-still">{src && <img key={src} src={src} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />}<i style={{ width: `${p.duration ? at / p.duration * 100 : 0}%` }} />{p.paused && <span class="now-rests"><Icon name={MORE.pause} size={22} /><span class="sr">{msg`Paused`}</span></span>}</span>
            <span class="opt-text now-what"><strong>{title}</strong>{of && <span class="mut">{of}</span>}<span class="mut now-at">{p.paused ? msg`Paused at ${time}` : p.duration ? msg`${time} of ${duration(p.duration)}` : time}, {how(p)}</span></span>
            <span class="now-who"><Portrait who={p.who} size={36} /><span><strong>{p.who.name}</strong>{p.device && <span class="mut"><Icon name={machine(p.device.kind)} size={16} />{calledHere(p.device.name)}</span>}</span></span>
          </li>
        )
      })}</ul>
      {(made > 0 || onChip) && <p class="mut now-chip"><Icon name={MORE.bolt} size={18} />{!made ? chip ? msg`${chip} graphics chip` : msg`The graphics chip` : chip ? msg`${chip} graphics chip: ${made} of ${most} conversions at once` : chip === null ? msg`Processor: ${made} of ${most} conversions at once` : msg`Graphics chip: ${made} of ${most} conversions at once`}</p>}
      {onChip && <CardLoad />}
    </section>
  )
}
