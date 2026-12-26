/** Going to the service people sign in with while one is in already, and hearing how it went. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { api } from '../lib/api'
import { toast } from '../ui/Toast'
import { page } from './update'
import { msg } from '../lib/words'

/** How it went there. `as` and the rest only for who tries it. */
export interface Went { back: boolean; /** Why it did not go. */ bad: string; as?: string; groups?: string[]; role?: '' | 'member' | 'admin' }
type What = 'connect' | 'prove' | 'try'

/** After this one may press again: whoever comes back with the button of the browser finds this page as it was. */
const GONE = 4000
const how = (what: What) => api<Went>(`/api/me/outside?for=${what}`)

/** `onBack` hears it once. `look`: whether somebody can be back already when this is first shown. */
export function useThere(what: What, onBack: (went: Went) => void, look = true) {
  const [busy, setBusy] = useState(false), left = useRef(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), hear = useRef(onBack)
  hear.current = onBack
  useEffect(() => {
    const ask = () => { how(what).then(went => { if (went.back) { left.current = false; setBusy(false); hear.current(went) } }).catch(() => {}) }
    // On some devices the service opens over this page, which is still here afterwards.
    const seen = () => { if (left.current && document.visibilityState !== 'hidden') ask() }
    if (look) ask()
    document.addEventListener('visibilitychange', seen); addEventListener('pageshow', seen)
    return () => { clearTimeout(timer.current); document.removeEventListener('visibilitychange', seen); removeEventListener('pageshow', seen) }
  }, [what, look])
  /** Asks the server where to go, and goes. */
  const go = async (path: string, json: object = {}) => {
    setBusy(true)
    try {
      const { to } = await api<{ to: string }>(path, { method: 'POST', json })
      left.current = true; page.leave(to)
      timer.current = setTimeout(() => setBusy(false), GONE)
    } catch (e) { setBusy(false); throw e }
  }
  return { busy, go }
}

/** Something to do once the page is loaded anew, in this tab only. */
export type Later = 'untube_first_pin' | 'untube_proving'
export const keep = (what: Later) => { try { sessionStorage.setItem(what, '1') } catch { /* then it is not done */ } }
export function taken(what: Later): boolean {
  try { const was = sessionStorage.getItem(what); sessionStorage.removeItem(what); return !!was } catch { return false }
}

/** Whoever said who they are with the service comes back to a page that forgot what they were doing. The admin pages ask for what they need by themselves. */
export function backFromProof() {
  if (!taken('untube_proving') || location.hash.startsWith('#admin')) return
  how('prove').then(went => { if (went.back) toast(went.bad || msg`It’s you. Now do that once more.`, went.bad ? { kind: 'error' } : undefined) }, () => {})
}
