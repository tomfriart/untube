import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { PageHead } from '../../shell/PageHead'
import { go, href, recall, startAt, type Route } from '../../shell/router'
import { scroller } from '../../shell/scroll'
import { Search } from '../../ui/Search'
import type { Hit } from './catalog'
import { atOf, Hits, hitsFor, jump } from './find'
import './settings.css'

interface Props<T extends string> { title: string; tabs: readonly T[]; tab: T; to: (tab: T) => Route; route: Route; /** Whether one can find a setting here. */ find?: boolean; children: ComponentChildren }
/** A page with tabs, on which one can find a setting and is brought to its row: Settings and Admin. */
export function Paged<T extends string>({ title, tabs: all, tab, to, route, find = true, children }: Props<T>) {
  const at = atOf(route), [q, setQ] = useState(''), arriving = useRef(true), tabs = useRef<HTMLElement>(null), searching = !!q.trim()
  // Tabs share this page, so it places them itself; the first is placed by the shell.
  useLayoutEffect(() => { if (arriving.current) arriving.current = false; else scroller().scrollTop = startAt }, [tab])
  // Only the bar with the tabs moves, and only for another tab: every saved setting draws this page again.
  useLayoutEffect(() => {
    const bar = tabs.current, now = bar?.querySelector('[aria-current]'); if (!bar || !now) return
    const a = now.getBoundingClientRect(), b = bar.getBoundingClientRect(); bar.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2)
  }, [tab, searching])
  // Going back to where one was is not a new jump.
  useEffect(() => at && recall('jumped') !== at ? jump(at) : undefined, [route])

  const open = (h: Hit) => { setQ(''); const row = atOf(h.to); if (row && href(h.to) === location.hash) jump(row) }
  const enter = (text: string) => { const h = hitsFor(text)[0]; if (h) { open(h); go(h.to) } }
  return (
    <>
      <PageHead title={title}>{find && <Search label="Find a setting" value={q} onChange={setQ} onEnter={enter} wait={60} />}</PageHead>
      {searching ? <Hits q={q} open={open} /> : <>
        <nav class="grp tabs" aria-label={title} ref={tabs}>{all.map(t => (
          <a key={t} href={href(to(t))} aria-current={t === tab ? 'page' : undefined}>{t[0]!.toUpperCase() + t.slice(1)}</a>
        ))}</nav>
        {children}
      </>}
    </>
  )
}
