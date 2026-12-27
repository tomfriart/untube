/** What a child watched in the last seven days: title, day and how far. */
import { useGet } from '../../data/get'
import { me, type Card } from '../../data/me'
import { count, onDay } from '../../lib/format'
import { Loaded, Some } from '../../ui/Loaded'
import { Row, Section } from '../settings/Row'
import { useLook } from './LookFirst'
import { Still } from './Still'
import { DAYS, msg } from '../../lib/words'

interface Seen { /** A film or an episode, from Cinema. */ film?: boolean; id: string; title: string; /** '' when it is not here any more. */ file?: string; at: string; time: number; duration: number }
const TO_THE_END = .95, WEEKDAY = new Intl.DateTimeFormat(DAYS, { weekday: 'long' }), midnight = (d: Date) => new Date(d).setHours(0, 0, 0, 0)

function day(iso: string): string {
  const d = new Date(iso), ago = Math.round((midnight(new Date()) - midnight(d)) / 86_400_000)
  if (ago > 1 && ago < 7) return WEEKDAY.format(d)
  const said = onDay(iso); return said[0]!.toUpperCase() + said.slice(1)
}
const far = ({ time, duration }: Seen) => time >= duration * TO_THE_END ? msg`watched to the end` : time < 60 ? msg`less than a minute` : msg`${Math.floor(time / 60)} of ${count(Math.max(1, Math.round(duration / 60)), msg`minute`, msg`minutes`)}`

export function Watched({ child: { id, name } }: { child: Card }) {
  const got = useGet<Seen[]>(`/api/children/${id}/watched`, { every: 60_000 })
  const picture = (v: Seen) => v.film ? `/api/children/${id}/films/${v.id}/picture` : `/api/children/${id}/videos/${encodeURIComponent(v.id)}/thumb`, { look, box } = useLook((v: Seen) => ({ title: v.title, picture: picture(v), ...(v.film ? { film: v.id } : { id: v.id, file: v.file! }) }))
  return (
    <Section title={msg`Watched this week`} bare><div class="opts week"><Loaded got={got} what={msg`What was watched`}>{all => all.length
      ? <Some all={all} first={10}>{v => (v.film ? me.value?.films : v.file)
        ? <button type="button" class="opt led" key={v.id} aria-label={msg`Watch ${v.title}`} onClick={() => look(v)}><Still src={picture(v)} plays /><span class="opt-text"><strong>{v.title}</strong><span class="mut said">{`${day(v.at)}, ${far(v)}`}</span></span></button>
        : <Row key={v.id} lead={<Still src={picture(v)} />} title={v.title} text={`${day(v.at)}, ${far(v)}`} />}</Some>
      : <Row title={msg`Nothing yet`} text={msg`What ${name} watches stands here for a week.`} />}</Loaded></div>{box}</Section>
  )
}
