/** Page addresses. They are the same as in version 1, so old links keep working. */
import { signal } from '@preact/signals'

/** `you` is there once people sign in. */
export const TABS = ['you', 'downloads', 'playback', 'channels', 'tags', 'rules', 'appearance', 'system'] as const
export type Tab = typeof TABS[number]
export const ADMIN_TABS = ['people', 'requests', 'storage', 'downloads', 'sign-in', 'system'] as const
export type AdminTab = typeof ADMIN_TABS[number]

export type Route =
  | { page: 'dashboard' | 'rejected' | 'later' | 'library' }
  | { page: 'feed'; channel?: string }
  | { page: 'watch'; id: string; /** The playlist it plays in. */ list?: string }
  | { page: 'playlist'; id: string }
  | { page: 'browse'; channel: string }
  | { page: 'child'; id: string; /** Its single videos. */ videos?: true; /** Its games. */ games?: true; /** The question that one of them will answer. */ wish?: number; /** A channel that was made for it. */ own?: number }
  | { page: 'settings'; tab: Tab; /** The row, section or channel to go to. */ at?: string }
  | { page: 'admin'; tab: AdminTab; at?: string }

export function parse(hash: string): Route {
  const [text = '', more = ''] = hash.replace(/^#/, '').split(/\?(.*)/s), cut = text.indexOf('/')
  const name = cut < 0 ? text : text.slice(0, cut)
  let id = ''
  try { id = cut < 0 ? '' : decodeURIComponent(text.slice(cut + 1)) } catch { return { page: 'feed' } }
  switch (name) {
    case 'dashboard': case 'rejected': case 'library': return { page: name }
    case 'watch-later': return { page: 'later' }
    case 'watch': {
      const list = new URLSearchParams(more).get('list')
      return id ? { page: 'watch', id, ...(list && { list }) } : { page: 'feed' }
    }
    case 'child': {
      const [, child] = /^(\d+)\/videos$/.exec(id) ?? [], wish = Number(new URLSearchParams(more).get('wish'))
      if (child) return { page: 'child', id: child, videos: true, ...(wish && { wish }) }
      const [, plays] = /^(\d+)\/games$/.exec(id) ?? []
      if (plays) return { page: 'child', id: plays, games: true }
      const [, of, own] = /^(\d+)\/own\/(\d+)$/.exec(id) ?? []
      if (of) return { page: 'child', id: of, own: Number(own) }
    } // falls through
    case 'playlist': return id ? { page: name, id } : { page: 'feed' }
    case 'browse': return id ? { page: 'browse', channel: id } : { page: 'feed' }
    case 'settings': {
      const at = new URLSearchParams(more).get('at')
      return { page: 'settings', tab: TABS.find(t => t === id) ?? 'downloads', ...(at && { at }) }
    }
    case 'admin': {
      const at = new URLSearchParams(more).get('at')
      return { page: 'admin', tab: ADMIN_TABS.find(t => t === id) ?? 'people', ...(at && { at }) }
    }
    default: return name === 'feed' && id ? { page: 'feed', channel: id } : { page: 'feed' }
  }
}

export function href(r: Route): string {
  switch (r.page) {
    case 'later': return '#watch-later'
    case 'feed': return r.channel ? `#feed/${encodeURIComponent(r.channel)}` : '#feed'
    case 'browse': return `#browse/${encodeURIComponent(r.channel)}`
    case 'watch': return `#watch/${encodeURIComponent(r.id)}${r.list ? `?list=${encodeURIComponent(r.list)}` : ''}`
    case 'playlist': return `#playlist/${encodeURIComponent(r.id)}`
    case 'child': return `#child/${encodeURIComponent(r.id)}${r.videos ? `/videos${r.wish ? `?wish=${r.wish}` : ''}` : r.games ? '/games' : r.own ? `/own/${r.own}` : ''}`
    case 'settings': case 'admin': return `#${r.page}/${r.tab}${r.at ? `?at=${encodeURIComponent(r.at)}` : ''}`
    default: return `#${r.page}`
  }
}

export const route = signal<Route>(parse(location.hash))

// Every address visited gets a number, so Back can return to where it was left.
const positions = new Map<number, number>()
let here = 0, last = 0, measure = () => 0
/** How far down the page now being opened should start. */
export let startAt = 0
/** From where each address was opened. */
const cameFrom = new Map<number, string>()
/** Small things a page wants back when one returns to it, such as a search. */
const memory = new Map<number, Record<string, unknown>>()
export const recall = <T>(name: string): T | undefined => memory.get(here)?.[name] as T | undefined
export const keep = (name: string, value: unknown) => { memory.set(here, { ...memory.get(here), [name]: value }) }
/** Says how to find out how far down the current page is. */
export const measureWith = (how: () => number) => { measure = how }

function read() {
  positions.set(here, measure())
  const known = (history.state as { n?: unknown } | null)?.n
  if (typeof known === 'number') { here = known; last = Math.max(last, known) } else {
    here = ++last
    history.replaceState({ n: here }, '')
  }
  startAt = positions.get(here) ?? 0
  route.value = parse(location.hash)
}

/** Opens an address of the app. The browser must not do this, neither for a link nor
    for a changed `location.hash`: on the home screen of an iPhone it then loads the
    whole app again. */
function open(address: string) {
  if (address === location.hash) return
  const from = location.hash
  history.pushState({ n: last + 1 }, '', address)
  read()
  cameFrom.set(here, from)
}

function follow(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = (e.target as Element).closest?.('a')
  if (!link || link.target || !link.getAttribute('href')?.startsWith('#')) return
  e.preventDefault()
  open(link.hash)
}

// Back, forward and an address typed by hand. Browsers announce some of these twice.
const moved = () => { if ((history.state as { n?: unknown } | null)?.n !== here) read() }

export function go(r: Route, { replace = false } = {}) {
  if (!replace) { open(href(r)); return }
  history.replaceState(history.state, '', href(r))
  read()
}

/** For an arrow that leads to the page above this one: like Back when one came from there. Without a page: to where one came from. */
export function up(to: Route = parse(cameFrom.get(here) ?? '')) { if (cameFrom.get(here) === href(to)) history.back(); else go(to) }

export function startRouter(): () => void {
  history.scrollRestoration = 'manual'
  read()
  // On the window, after the handlers of the link itself.
  addEventListener('click', follow)
  addEventListener('popstate', moved)
  addEventListener('hashchange', moved)
  return () => { removeEventListener('click', follow); removeEventListener('popstate', moved); removeEventListener('hashchange', moved) }
}
