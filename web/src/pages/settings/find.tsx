/** Finding a setting and going to its row. */
import { channels, settings } from '../../data/library'
import { rights } from '../../data/me'
import { href, keep, type Route } from '../../shell/router'
import { Empty } from '../../ui/Empty'
import { CHANNEL_ITEMS, ITEMS, placeOf, search, SECTIONS, settingsTabs, type Hit, type Item } from './catalog'
import { found } from './Row'
import { msg } from '../../lib/words'

/** Where an address leads now. Old ones name a page that somebody does not have, or a row that moved. */
export function homeOf(r: Route, several: boolean, admin: boolean): Route {
  if (r.page === 'admin') return r.tab !== 'people' && r.at !== undefined && several && admin && placeOf(r.at, several, admin) || r
  if (r.page !== 'settings') return r
  const there = settingsTabs(several).includes(r.tab)
  if (!several) return there ? r : { page: 'settings', tab: 'downloads' }
  const place = r.at === undefined ? null : placeOf(r.at, several, admin)
  if (place) return place
  if (there) return r
  if (r.tab === 'downloads') return admin ? { page: 'admin', tab: 'downloads' } : { page: 'settings', tab: 'channels' }
  return admin ? { page: 'admin', tab: 'system' } : { page: 'settings', tab: 'you' }
}

export const hitsFor = (q: string) => search(q, { ...rights(), shorts: settings.value.skip_shorts === false }, channels.value.filter(c => c.id !== 'uncategorized'))
/** The row an address leads to. On People it is a person, who is no row to jump to. */
export const atOf = (r: Route) => 'at' in r && !(r.page === 'admin' && r.tab === 'people') ? r.at : undefined

export function Hits({ q, open }: { q: string; open: (h: Hit) => void }) {
  const hits = hitsFor(q)
  if (!hits.length) return <Empty icon="search" title={msg`No setting matches`} text={msg`Try another word, such as quality, space or backup.`} />
  return <ul class="opts hits">{hits.map(h => <li key={h.key}><a class="opt" href={href(h.to)} onClick={() => open(h)}><span class="opt-text"><strong>{h.title}</strong><span class="mut">{h.text}</span></span><span class="mut">{h.where}</span></a></li>)}</ul>
}

const LONGEST = 1500, MARKED = 2500
let turn = 0
/** Brings a row into view once its page is on screen and complete, and marks it. Gives back how to stop it:
    a page that goes must not stop what the one after it began. */
export function jump(at: string) {
  const mine = ++turn
  void bring(at, mine)
  return () => { if (mine === turn) { turn++; found.value = '' } }
}
async function bring(at: string, mine: number) {
  const end = Date.now() + LONGEST, known: Record<string, Item | undefined> = { ...SECTIONS, ...ITEMS, ...CHANNEL_ITEMS }
  for (;;) {
    await new Promise(r => setTimeout(r, 16))
    if (mine !== turn) return
    const page = document.querySelector<HTMLElement>('.page:not([data-coming])'), late = Date.now() > end
    if (!page || (page.querySelector('.wait') && !late)) { if (late) return; continue }
    const all = [...page.querySelectorAll<HTMLElement>('[data-at]')], row = all.find(e => e.dataset.at === at) ?? all.find(e => e.dataset.at === known[at]?.under)
    if (!row) { if (late) return; continue }
    keep('jumped', at)
    found.value = row.dataset.at!
    row.scrollIntoView?.({ block: row.tagName === 'SECTION' ? 'start' : 'center' })
    row.focus({ preventScroll: true })
    setTimeout(() => { if (mine === turn) found.value = '' }, MARKED)
    return
  }
}
