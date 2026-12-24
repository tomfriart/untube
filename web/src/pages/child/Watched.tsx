/** What a child watched in the last seven days: title, day and how far. */
import { useGet } from '../../data/get'
import type { Card } from '../../data/me'
import { count, onDay } from '../../lib/format'
import { Loaded, Some } from '../../ui/Loaded'
import { Row, Section } from '../settings/Row'
import { Still } from './Still'

interface Seen { id: string; title: string; at: string; time: number; duration: number }
const TO_THE_END = .95, WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long' }), midnight = (d: Date) => new Date(d).setHours(0, 0, 0, 0)

function day(iso: string): string {
  const d = new Date(iso), ago = Math.round((midnight(new Date()) - midnight(d)) / 86_400_000)
  if (ago > 1 && ago < 7) return WEEKDAY.format(d)
  const said = onDay(iso); return said[0]!.toUpperCase() + said.slice(1)
}
const far = ({ time, duration }: Seen) => time >= duration * TO_THE_END ? 'watched to the end' : time < 60 ? 'less than a minute' : `${Math.floor(time / 60)} of ${count(Math.max(1, Math.round(duration / 60)), 'minute', 'minutes')}`

export function Watched({ child: { id, name } }: { child: Card }) {
  const got = useGet<Seen[]>(`/api/children/${id}/watched`, { every: 60_000 })
  return (
    <Section title="Watched this week" bare><div class="opts week"><Loaded got={got} what="What was watched">{all => all.length
      ? <Some all={all} first={10}>{v => <Row key={v.id} lead={<Still src={`/api/children/${id}/videos/${encodeURIComponent(v.id)}/thumb`} />} title={v.title} text={`${day(v.at)}, ${far(v)}`} />}</Some>
      : <Row title="Nothing yet" text={`What ${name} watches stands here for a week.`} />}</Loaded></div></Section>
  )
}
