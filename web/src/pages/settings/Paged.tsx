import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { PageHead } from '../../shell/PageHead'
import { go, href, recall, startAt, type AdminTab, type Route, type Tab } from '../../shell/router'
import { scroller } from '../../shell/scroll'
import { Search } from '../../ui/Search'
import { Tabs } from '../../ui/Tabs'
import { cap, type Hit } from './catalog'
import { atOf, Hits, hitsFor, jump } from './find'
import './settings.css'
import { msg } from '../../lib/words'

interface Props<T extends Tab | AdminTab> { title: string; tabs: readonly T[]; tab: T; to: (tab: T) => Route; route: Route; /** Whether one can find a setting here. */ find?: boolean; children: ComponentChildren }
/** A page with tabs, on which one can find a setting and is brought to its row: Settings and Admin. */
export function Paged<T extends Tab | AdminTab>({ title, tabs: all, tab, to, route, find = true, children }: Props<T>) {
  const at = atOf(route), [q, setQ] = useState(''), arriving = useRef(true), searching = !!q.trim()
  // Tabs share this page, so it places them itself; the first is placed by the shell.
  useLayoutEffect(() => { if (arriving.current) arriving.current = false; else scroller().scrollTop = startAt }, [tab])
  // Going back to where one was is not a new jump.
  useEffect(() => at && recall('jumped') !== at ? jump(at) : undefined, [route])

  const open = (h: Hit) => { setQ(''); const row = atOf(h.to); if (row && href(h.to) === location.hash) jump(row) }
  const enter = (text: string) => { const h = hitsFor(text)[0]; if (h) { open(h); go(h.to) } }
  return (
    <>
      <PageHead title={title}>{find && <Search label={msg`Find a setting`} value={q} onChange={setQ} onEnter={enter} wait={60} />}</PageHead>
      {searching ? <Hits q={q} open={open} /> : <>
        <Tabs label={title} tabs={all.map(t => ({ to: href(to(t)), name: cap(t), on: t === tab }))} />
        {children}
      </>}
    </>
  )
}
