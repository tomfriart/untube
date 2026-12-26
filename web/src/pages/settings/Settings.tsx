import type { ComponentType } from 'preact'
import { useLayoutEffect } from 'preact/hooks'
import { loaded, online, settings } from '../../data/library'
import { rights } from '../../data/me'
import { refreshNow } from '../../data/sync'
import type { Page } from '../../shell/pages'
import { go, href, type Tab } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Failed } from '../../ui/Empty'
import { Appearance } from './Appearance'
import { settingsTabs } from './catalog'
import { Channels } from './Channels'
import { Downloads } from './Downloads'
import { homeOf } from './find'
import { Paged } from './Paged'
import { Playback } from './Playback'
import { Rules } from './Rules'
import { System } from './System'
import { Tags } from './Tags'
import { You } from './You'
import { msg } from '../../lib/words'

const PAGES: Record<Tab, ComponentType> = { you: You, downloads: Downloads, playback: Playback, channels: Channels, tags: Tags, rules: Rules, appearance: Appearance, system: System }

const Loading = () => <><p class="wait mut" role="status">{msg`Loading`}</p>{!online.value && <Failed what={msg`Your settings`} retry={<Button kind="fill" onClick={refreshNow}>{msg`Try again`}</Button>} />}</>

export const Settings: Page = ({ route }) => {
  const { several, admin } = rights(), home = homeOf(route, several, admin)
  // "You" may well be right: this browser does not know yet whether somebody signed in.
  const unsure = route.page === 'settings' && route.tab === 'you' && !several && !loaded.value, moved = !unsure && route.page === 'settings' && href(home) !== href(route)
  useLayoutEffect(() => { if (moved) go(home, { replace: true }) })
  const tabs = settingsTabs(several), tab = route.page === 'settings' && tabs.includes(route.tab) ? route.tab : tabs[0]!, Tab = PAGES[tab]
  return (
    <Paged title={msg`Settings`} tabs={tabs} tab={tab} to={tab => ({ page: 'settings', tab })} route={route}>
      {moved || unsure || (tab !== 'appearance' && tab !== 'you' && settings.value.quality === undefined) ? <Loading /> : <Tab />}
    </Paged>
  )
}
