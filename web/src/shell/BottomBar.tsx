import { firstTab } from '../data/me'
import { Icon, type IconName } from '../ui/Icon'
import { href, route, type Route } from './router'
import { toTop } from './scroll'
import { msg } from '../lib/words'

const items = (): [Route, IconName, IconName, string, Route['page'][]][] => [
  [{ page: 'feed' }, 'home', 'home_fill', msg`Feed`, []],
  [{ page: 'dashboard' }, 'space_dashboard', 'space_dashboard_fill', msg`Dashboard`, []],
  [{ page: 'later' }, 'schedule', 'schedule_fill', msg`Later`, []],
  [{ page: 'library' }, 'video_library', 'video_library_fill', msg`Library`, ['playlist', 'rejected', 'browse', 'cinema', 'films', 'series', 'folder']],
  [{ page: 'settings', tab: firstTab() }, 'settings', 'settings_fill', msg`Settings`, ['admin']],
]

export function BottomBar() {
  const r = route.value
  return (
    <nav class="bar" aria-label={msg`Main`}>{items().map(([to, icon, filled, name, within]) => {
      // "page" is this very page, "true" a page that belongs to this item.
      const channel = r.page === 'feed' && !!r.channel
      const on = r.page === to.page ? channel ? 'true' as const : 'page' as const : within.includes(r.page) ? 'true' as const : undefined
      return <a key={name} href={href(to)} onClick={toTop} aria-current={on}><i><Icon name={on ? filled : icon} /></i>{name}</a>
    })}</nav>
  )
}
