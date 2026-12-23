import type { ComponentType } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { online, settings } from '../../data/library'
import { refreshNow } from '../../data/sync'
import type { Page } from '../../shell/pages'
import { go, href, recall, startAt, TABS, type Tab } from '../../shell/router'
import { PageHead } from '../../shell/PageHead'
import { scroller } from '../../shell/scroll'
import { Button } from '../../ui/Button'
import { Failed } from '../../ui/Empty'
import { Search } from '../../ui/Search'
import { Appearance } from './Appearance'
import type { Hit } from './catalog'
import { Channels } from './Channels'
import { Downloads } from './Downloads'
import { addressOf, Hits, hitsFor, jump, stopJump } from './find'
import { Playback } from './Playback'
import { Rules } from './Rules'
import { System } from './System'
import { Tags } from './Tags'
import './settings.css'

const PAGES: Record<Tab, ComponentType> = { downloads: Downloads, playback: Playback, channels: Channels, tags: Tags, rules: Rules, appearance: Appearance, system: System }
const name = (t: string) => t[0]!.toUpperCase() + t.slice(1)

const Loading = () => <><p class="wait mut" role="status">Loading</p>{!online.value && <Failed what="Your settings" retry={<Button kind="fill" onClick={refreshNow}>Try again</Button>} />}</>

export const Settings: Page = ({ route }) => {
  const tab = route.page === 'settings' ? route.tab : 'downloads', at = route.page === 'settings' ? route.at : undefined
  const [q, setQ] = useState(''), arriving = useRef(true), tabs = useRef<HTMLElement>(null), searching = !!q.trim()
  // Tabs share this page, so it places them itself; the first is placed by the shell.
  useLayoutEffect(() => { if (arriving.current) arriving.current = false; else scroller().scrollTop = startAt }, [tab])
  // Only the bar with the tabs moves, and only for another tab: every saved setting draws this page again.
  useLayoutEffect(() => {
    const bar = tabs.current, now = bar?.querySelector('[aria-current]'); if (!bar || !now) return
    const a = now.getBoundingClientRect(), b = bar.getBoundingClientRect(); bar.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2)
  }, [tab, searching])
  // Going back to where one was is not a new jump.
  useEffect(() => { if (at && recall('jumped') !== at) void jump(at); return stopJump }, [route])

  const open = (h: Hit) => { setQ(''); if (h.at && addressOf(h) === location.hash) void jump(h.at) }
  const enter = (text: string) => { const h = hitsFor(text)[0]; if (h) { open(h); go({ page: 'settings', tab: h.tab, ...(h.at && { at: h.at }) }) } }
  const Tab = PAGES[tab]
  return (
    <>
      <PageHead title="Settings"><Search label="Find a setting" value={q} onChange={setQ} onEnter={enter} wait={60} /></PageHead>
      {searching ? <Hits q={q} open={open} /> : <>
        <nav class="grp tabs" aria-label="Settings" ref={tabs}>{TABS.map(t => (
          <a key={t} href={href({ page: 'settings', tab: t })} aria-current={t === tab ? 'page' : undefined}>{name(t)}</a>
        ))}</nav>
        {tab !== 'appearance' && settings.value.check_interval === undefined ? <Loading /> : <Tab />}
      </>}
    </>
  )
}
