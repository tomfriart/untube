import { signal } from '@preact/signals'
import { useId } from 'preact/hooks'
import { AddButton, adding } from '../add/AddButton'
import { laterCount, rejectedCount, shelves } from '../data/library'
import { firstTab, me } from '../data/me'
import { read, write } from '../lib/storage'
import { Icon, type IconName } from '../ui/Icon'
import { IconButton } from '../ui/Button'
import { ChannelLinks, Count, PlaylistLinks, videos } from './Entries'
import { toTop } from './scroll'
import { Incognito } from './Incognito'
import { Own } from './Own'
import { href, inCinema, playsVideo, route, type Route } from './router'
import { msg } from '../lib/words'

const KEY = 'sb_collapsed'
const collapsed = signal(read(KEY, false, (v): v is boolean => typeof v === 'boolean'))
/** The video page starts collapsed; opening it there is not remembered. */
const openOnVideo = signal(false)

const pages = (): [Route, IconName, IconName, string][] => [
  [{ page: 'dashboard' }, 'space_dashboard', 'space_dashboard_fill', msg`Dashboard`], [{ page: 'feed' }, 'home', 'home_fill', msg`Feed`],
  [{ page: 'later' }, 'schedule', 'schedule_fill', msg`Watch Later`], [{ page: 'rejected' }, 'archive', 'archive_fill', msg`Rejected`],
  ...(shelves.value ? [[{ page: 'cinema' }, 'movie', 'movie_fill', msg`Cinema`] satisfies [Route, IconName, IconName, string]] : []),
  [{ page: 'settings', tab: firstTab() }, 'settings', 'settings_fill', msg`Settings`],
  ...(me.value?.role === 'admin' ? [[{ page: 'admin', tab: 'people' }, 'shield_person', 'shield_person_fill', msg`Admin`] satisfies [Route, IconName, IconName, string]] : []),
]

export function Rail() {
  const r = route.value, video = playsVideo(r), id = useId()
  const mini = video ? !openOnVideo.value : collapsed.value
  const toggle = () => { if (video) openOnVideo.value = mini; else { collapsed.value = !mini; write(KEY, !mini) } }
  const counts: Partial<Record<Route['page'], number>> = { later: laterCount.value, rejected: rejectedCount.value }
  return (
    <nav class={`rail ${mini ? 'mini' : ''}`} aria-label={msg`Main`}>
      <div class="rail-in">
      <div class="rail-top">
        <a class="logo" href="#feed"><span class="mark"><Icon name="play_arrow" /></span><span class="t1">{msg`UnTube`}</span></a>
        <IconButton icon="menu" label={mini ? msg`Expand the menu` : msg`Collapse the menu`} aria-expanded={!mini} onClick={toggle} />
      </div>
      <Incognito />
      <ul>{pages().map(([to, icon, filled, name]) => {
        const on = to.page === 'cinema' ? inCinema(r) : r.page === to.page && !(r.page === 'feed' && r.channel)
        return <li key={href(to)}><a class="nv main" href={href(to)} onClick={toTop} aria-current={on ? 'page' : undefined}><Icon name={on ? filled : icon} /><span class="t1">{name}</span><Count n={counts[to.page] ?? 0} {...videos} /></a></li>
      })}</ul>
      <section aria-labelledby={`${id}p`}><div class="sec"><h2 id={`${id}p`}>{msg`Playlists`}</h2><IconButton icon="add" label={msg`New playlist`} onClick={() => { adding.value = 'playlist' }} /></div><PlaylistLinks /></section>
      <section aria-labelledby={`${id}c`}><AddButton heading={<h2 id={`${id}c`}>{msg`Channels`}</h2>} /><ChannelLinks /></section>
      </div>
      <Own wide />
    </nav>
  )
}
