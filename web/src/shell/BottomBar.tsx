import { Icon, type IconName } from '../ui/Icon'
import { href, route, type Route } from './router'
import { toTop } from './scroll'

const ITEMS: [Route, IconName, IconName, string, Route['page'][]][] = [
  [{ page: 'feed' }, 'home', 'home_fill', 'Feed', []],
  [{ page: 'dashboard' }, 'space_dashboard', 'space_dashboard_fill', 'Dashboard', []],
  [{ page: 'later' }, 'schedule', 'schedule_fill', 'Later', []],
  [{ page: 'library' }, 'video_library', 'video_library_fill', 'Library', ['playlist', 'rejected', 'browse']],
  [{ page: 'settings', tab: 'downloads' }, 'settings', 'settings_fill', 'Settings', []],
]

export function BottomBar() {
  const r = route.value
  return (
    <nav class="bar" aria-label="Main">{ITEMS.map(([to, icon, filled, name, within]) => {
      // "page" is this very page, "true" a page that belongs to this item.
      const channel = r.page === 'feed' && !!r.channel
      const on = r.page === to.page ? channel ? 'true' as const : 'page' as const : within.includes(r.page) ? 'true' as const : undefined
      return <a key={name} href={href(to)} onClick={toTop} aria-current={on}><i><Icon name={on ? filled : icon} /></i>{name}</a>
    })}</nav>
  )
}
