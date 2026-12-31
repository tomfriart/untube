/** Goes anywhere and does things by typing a few letters. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { adding } from '../add/AddButton'
import { checkNow } from '../data/actions'
import { thumbFor } from '../data/dearrow'
import { channels, shelves } from '../data/library'
import { firstTab, mayCheck, rights } from '../data/me'
import type { Video, VideoPage } from '../data/types'
import { linesOf, pictureOf, placeFor, small, type Found as Films } from '../films/list'
import { api } from '../lib/api'
import { duration } from '../lib/format'
import { LINE } from '../lib/images'
import { plain } from '../lib/text'
import { search } from '../pages/settings/catalog'
import { go, type Route } from '../shell/router'
import { Avatar } from '../ui/Avatar'
import { Dialog } from '../ui/Dialog'
import { Icon, type IconName } from '../ui/Icon'
import './palette.css'
import { msg } from '../lib/words'

interface Item { key: string; label: string; hint: string; icon?: IconName; picture?: string; channel?: { id: string; name: string; thumbnail: string }; run: () => void }
const to = (r: Route) => () => go(r)
const ACTIONS: Item[] = [
  { key: 'dashboard', label: msg`Dashboard`, hint: msg`Go to`, icon: 'space_dashboard', run: to({ page: 'dashboard' }) },
  { key: 'feed', label: msg`Feed`, hint: msg`Go to`, icon: 'home', run: to({ page: 'feed' }) },
  { key: 'later', label: msg`Watch Later`, hint: msg`Go to`, icon: 'schedule', run: to({ page: 'later' }) },
  { key: 'rejected', label: msg`Rejected`, hint: msg`Go to`, icon: 'archive', run: to({ page: 'rejected' }) },
  { key: 'settings', label: msg`Settings`, hint: msg`Go to`, icon: 'settings', run: () => go({ page: 'settings', tab: firstTab() }) },
  { key: 'channel', label: msg`Add a channel`, hint: msg`Do`, icon: 'add', run: () => { adding.value = 'channel' } },
  { key: 'video', label: msg`Download a video`, hint: msg`Do`, icon: 'link', run: () => { adding.value = 'video' } },
  { key: 'check', label: msg`Check for new videos`, hint: msg`Do`, icon: 'refresh', run: () => { void checkNow() } },
]
const actions = () => ACTIONS.filter(a => a.key !== 'check' || mayCheck())
const CHANNELS = 5, FILMS = 5, SETTINGS = 4, VIDEOS = 6, PAUSE = 180, NOTHING: Films = { titles: [], videos: [] }
const inWords = (t: Films['titles'][number]) => t.kind === 'series' ? msg`Series` : [msg`Film`, t.year].filter(Boolean).join(', ')

export function Palette({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(''), [at, setAt] = useState(0), [found, setFound] = useState<{ q: string; videos: Video[]; films: Films }>({ q: '', videos: [], films: NOTHING })
  const id = useId(), list = useRef<HTMLUListElement>(null), q = text.trim(), words = plain(q)
  useEffect(() => {
    if (!q) return
    const stop = new AbortController(), ask = <T,>(path: string) => api<T>(path, { signal: stop.signal })
    const timer = setTimeout(() => {
      void Promise.all([
        ask<VideoPage>(`/api/feed?${new URLSearchParams({ q, ghosts: '0', page: '1', per_page: String(VIDEOS) })}`).then(r => r.videos, () => []),
        shelves.peek() ? ask<Films>(`/api/films/find?${new URLSearchParams({ q })}`).catch(() => NOTHING) : NOTHING,
      ]).then(([videos, films]) => { if (!stop.signal.aborted) setFound({ q, videos, films }) })
    }, PAUSE)
    return () => { clearTimeout(timer); stop.abort() }
  }, [q])

  // The videos of the previous words stay until the new ones are there, so the list does not jump.
  const items: Item[] = !q ? actions() : [
    ...actions().filter(a => plain(a.label).includes(words)),
    ...channels.value.filter(c => plain(c.name || c.id).includes(words)).slice(0, CHANNELS).map(c => ({ key: `c ${c.id}`, label: c.name || c.id, hint: msg`Channel`, channel: c, run: to({ page: 'feed', channel: c.id }) })),
    ...found.films.titles.slice(0, FILMS).map(t => ({ key: `t ${t.id}`, label: t.title, hint: inWords(t), icon: 'movie' as const, picture: small(t.backdrop || t.poster), run: to({ ...placeFor(t), id: String(t.id) }) })),
    ...found.films.videos.slice(0, FILMS).map(v => ({ key: `f ${v.id}`, label: linesOf(v)[0], hint: linesOf(v)[1], picture: pictureOf(v), run: to({ ...placeFor(v), id: v.id }) })),
    ...search(q, rights(), []).filter(h => 'at' in h.to).slice(0, SETTINGS).map(h => ({ key: `s ${h.key}`, label: h.title, hint: msg`Setting`, icon: 'settings' as const, run: to(h.to) })),
    ...found.videos.map(v => ({ key: `v ${v.id}`, label: v.title || v.id, hint: duration(v.duration) || msg`Video`, picture: thumbFor(v, LINE), run: to({ page: 'watch', id: v.id }) })),
  ]
  const now = Math.min(at, items.length - 1)
  useLayoutEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest' }) }, [now, items.length])

  const run = (i: Item | undefined) => { if (i) { onClose(); i.run() } }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && items.length) { e.preventDefault(); setAt((now + step + items.length) % items.length) }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); run(items[now]) }
  }
  return (
    <Dialog open broad bare title={msg`Search and commands`} onClose={onClose}>
      <div class="find palette-find"><Icon name="search" /><input data-first type="text" role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={items.length ? `${id}-${now}` : undefined} aria-label={msg`Search and commands`} aria-autocomplete="list"
        placeholder={msg`Videos, channels, settings, or what to do`} autocomplete="off" spellcheck={false} value={text} onInput={e => { setText(e.currentTarget.value); setAt(0) }} onKeyDown={keys} /></div>
      <ul class="palette" role="listbox" id={id} aria-label={msg`Results`} ref={list}>{items.map((i, n) => (
        <li key={i.key} id={`${id}-${n}`} role="option" aria-selected={n === now} onPointerMove={() => { if (n !== now) setAt(n) }} onClick={() => run(i)}>
          {i.picture ? <img src={i.picture} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /> : i.channel ? <Avatar id={i.channel.id} name={i.label} src={i.channel.thumbnail} size={36} /> : <span class="palette-icon"><Icon name={i.icon!} /></span>}
          <strong class="t1">{i.label}</strong><span class="mut">{i.hint}</span>
        </li>))}
      </ul>
      {!items.length && <p class="mut" role="status">{found.q === q ? msg`Nothing found` : msg`Searching`}</p>}
    </Dialog>
  )
}
