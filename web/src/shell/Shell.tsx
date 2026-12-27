import { useSignalEffect } from '@preact/signals'
import { useEffect, useErrorBoundary, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { phone } from '../lib/screen'
import { Button } from '../ui/Button'
import { BottomBar } from './BottomBar'
import { OfflineBar } from './OfflineBar'
import { PageHead } from './PageHead'
import { PAGES, type Page } from './pages'
import { Rail } from './Rail'
import { href, isPlace, measureWith, playsFilm, playsVideo, route, startAt, type Route } from './router'
import { loadRest } from './rest'
import { drawn, ready } from './ready'
import { Roof } from './Roof'
import { scroller } from './scroll'
import { titleOf } from './titles'
import { msg } from '../lib/words'

const Failed = ({ title, text }: { title: string; text: string }) => (
  <><PageHead title={title} /><p class="mut">{text}</p><p class="after"><Button kind="fill" onClick={() => location.reload()}>{msg`Reload`}</Button></p></>
)
const NotFetched: Page = () => <Failed title={msg`This page could not be loaded`} text={msg`Check the connection to UnTube, then reload. This can also happen right after an update.`} />

/** The door is not there, for example without a connection. */
export const NotOpened = () => <div class="app"><Roof /><div class="app-row"><main class="pane"><div class="page"><NotFetched route={route.peek()} /></div></main></div></div>

/** A page that breaks takes nothing else down with it. */
function Guard({ page: P, route: r }: { page: Page; route: Route }) {
  const [error] = useErrorBoundary(e => console.error(e))
  return error ? <Failed title={msg`This page stopped working`} text={msg`The rest of UnTube still works. Reload to try this page again.`} /> : <P route={r} />
}

/** Pages with the same key stay in place: settings tabs, the player, and all films whatever one wants to see of them. On a phone one person is a page of its own. */
const keyOf = (r: Route) => r.page === 'admin' && r.tab === 'people' && r.at && phone.value ? href(r) : r.page === 'settings' || r.page === 'admin' || r.page === 'watch' ? r.page : playsFilm(r) ? 'film' : isPlace(r) && r.all !== undefined ? href({ ...r, all: '' }) : href(r)

interface Shown { key: string; route: Route; page: Page }

function Pane() {
  const now = route.value, key = keyOf(now)
  // The page on screen, and while it gets ready the one that takes its place.
  const [pages, setPages] = useState<Shown[]>([]), pane = useRef<HTMLElement>(null), first = useRef(true), start = useRef<number | null>(null)
  const seen = pages[0], current = useRef(seen)
  current.current = seen

  useEffect(() => {
    let wanted = true
    const at = startAt, next = (page: Page): Shown => ({ key, route: now, page })
    void PAGES[now.page]().catch(() => NotFetched).then(async page => {
      if (!wanted) return
      // A video starts at once: its picture grows out of the list.
      const old = current.current, box = () => pane.current?.lastElementChild as HTMLElement | null | undefined
      if (old && old.key !== key && !playsVideo(now)) {
        setPages([old, next(page)])
        await drawn()
        const behind = box()
        if (wanted && behind) await ready(behind, at)
        if (!wanted) return
      }
      start.current = old && old.key !== key ? at : null
      setPages([next(page)])
    })
    return () => { wanted = false }
  }, [key])

  useLayoutEffect(() => {
    if (!seen) return
    // At the moment it is shown, not after: a page that goes to a row by itself would be brought back.
    if (start.current !== null) { pane.current!.lastElementChild!.scrollTop = start.current; start.current = null }
    if (first.current) { first.current = false; return }
    pane.current!.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [seen?.key])

  // While a page gets ready the old one is on screen: what counts is where the new one will start.
  useEffect(() => measureWith(() => pane.current?.querySelector('[data-coming]') ? startAt : scroller().scrollTop), [])
  // Once the first page is done.
  useEffect(() => seen ? loadRest() : undefined, [!seen])
  // Names can arrive, or change, long after the page is shown.
  useSignalEffect(() => { document.title = msg`${titleOf(route.value)} - UnTube` })

  // Until the next page is there the old one keeps the address it was made for.
  // Once it leaves, a page keeps the last address it had: with the one it was opened with it could go somewhere again.
  for (const s of pages) if (s.key === key) s.route = now
  return <main class="pane" ref={pane}>{pages.map((s, i) => <div class="page" key={s.key} data-coming={i > 0 || undefined}><Guard page={s.page} route={s.route} /></div>)}</main>
}

export function Shell() {
  const skip = () => document.querySelector<HTMLElement>('main h1')?.focus()
  return (
    <div class="app">
      <button type="button" class="skip btn fill" onClick={skip}>{msg`Skip to the page`}</button>
      <OfflineBar />
      <Roof />
      <div class="app-row">{!phone.value && <Rail />}<Pane />{phone.value && <BottomBar />}</div>
    </div>
  )
}
