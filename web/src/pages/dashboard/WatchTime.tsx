import { useGet } from '../../data/get'
import { watchTime } from '../../lib/format'
import { msg } from '../../lib/words'
import { Section } from '../settings/Row'

interface Watched { today: number; this_week: number; this_month: number; all_time: number }
/** How long one watched. */
export function WatchTime() {
  const got = useGet<Watched>('/api/watch-stats'), t = got.data.value
  if (!t && got.state.value === 'failed') return null
  return <Section name="watch_time"><dl class="figures">{([[msg`Today`, t?.today], [msg`This week`, t?.this_week], [msg`This month`, t?.this_month], [msg`In all`, t?.all_time]] as const).map(([name, s]) => <div key={name} class={t ? '' : 'wait'}><dt class="mut">{name}</dt><dd>{t ? watchTime(s) : '–'}</dd></div>)}</dl></Section>
}
