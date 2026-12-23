/** Finding a setting and going to its row. */
import { channels } from '../../data/library'
import { href, keep, TABS } from '../../shell/router'
import { Empty } from '../../ui/Empty'
import { CHANNEL_ITEMS, ITEMS, search, SECTIONS, type Hit, type Item } from './catalog'
import { found } from './Row'

export const hitsFor = (q: string) => search(q, TABS, channels.value.filter(c => c.id !== 'uncategorized'))
export const addressOf = (h: Hit) => href({ page: 'settings', tab: h.tab, ...(h.at && { at: h.at }) })
const pageName = (tab: string) => tab[0]!.toUpperCase() + tab.slice(1)

export function Hits({ q, open }: { q: string; open: (h: Hit) => void }) {
  const hits = hitsFor(q)
  if (!hits.length) return <Empty icon="search" title="No setting matches" text="Try another word, such as quality, space or backup." />
  return <ul class="opts hits">{hits.map(h => <li key={h.key}><a class="opt" href={addressOf(h)} onClick={() => open(h)}><span class="opt-text"><strong>{h.title}</strong><span class="mut">{h.text}</span></span><span class="mut">{pageName(h.tab)}</span></a></li>)}</ul>
}

const LONGEST = 1500, MARKED = 2500
let turn = 0
/** Brings a row into view once its page is on screen and complete, and marks it. */
export async function jump(at: string) {
  const mine = ++turn, end = Date.now() + LONGEST, known: Record<string, Item | undefined> = { ...SECTIONS, ...ITEMS, ...CHANNEL_ITEMS }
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
export const stopJump = () => { turn++; found.value = '' }
