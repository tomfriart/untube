/** Fetches the other pages while nothing else happens: opening one then needs no
    waiting, and works without a connection too. */
import { PAGES } from './pages'
import { me } from '../data/me'
import type { Route } from './router'

const START = 1500, GAP = 300
/** What is opened most comes first. */
const ORDER: Route['page'][] = ['watch', 'feed', 'dashboard', 'settings', 'library', 'later', 'playlist', 'browse', 'youtube', 'rejected']

export const loadShare = () => import('../together/Sheet').then(m => m.Sheet), loadStrip = () => import('../together/Strip').then(m => m.Strip), loadNotice = () => import('../together/Strip').then(m => m.Notice), loadBar = () => import('../together/Bar').then(m => m.Bar), loadInvites = () => import('../together/Invite').then(m => m.Invites)
export const loadInSearch = () => import('../pages/films/InSearch').then(m => m.InSearch), loadDoor = () => import('../door/Door').then(m => m.Door), loadKids = () => import('../kids/Kids').then(m => m.Kids), loadProve = () => import('./Prove').then(m => m.Prove), loadAsking = () => import('./Asking').then(m => m.Asking), loadSend = () => import('../video/SendDialog').then(m => m.SendDialog), loadSent = () => import('../pages/Sent').then(m => m.Sent), loadPlaylists = () => import('../video/PlaylistDialog').then(m => m.PlaylistDialog)

export function loadRest(): () => void {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return () => {}
  const left: (() => Promise<unknown>)[] = [...ORDER.map(name => () => PAGES[name]()), ...(me.peek()?.role === 'admin' ? [PAGES.admin] : []), ...(me.peek()?.children?.length ? [PAGES.child, loadAsking] : []), () => import('../palette/Palette'), loadPlaylists, ...(me.peek() ? [loadDoor, () => import('./away'), loadProve, loadSend, loadSent] : [])]
  let timer: ReturnType<typeof setTimeout>
  const plan = (ms: number) => { clearTimeout(timer); timer = setTimeout(next, ms) }
  const next = () => {
    if (document.visibilityState === 'hidden') return
    // Without a connection the others would fail as well.
    left.shift()?.().then(() => { if (left.length) plan(GAP) }, stop)
  }
  const seen = () => { if (document.visibilityState !== 'hidden') plan(START) }
  const stop = () => { clearTimeout(timer); left.length = 0; document.removeEventListener('visibilitychange', seen) }
  document.addEventListener('visibilitychange', seen)
  plan(START)
  return stop
}
