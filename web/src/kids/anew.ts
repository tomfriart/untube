/** After a video an iPad has the colour of the sky behind the clock only when the page is loaded anew (lib/roof.ts). That happens below a page in the colour of the sky, and the hill is as it was. */
import { page } from '../data/update'
import { KEPT, type Curtain } from '../shell/curtain'

const PLACE = 'untube_hill'
/** What was chosen, how much of it was there, the order of the cards, and the one in the middle. */
export interface Place { only: string; pages: number; order: string[]; id: string; place: number; /** How far down the older look was. */ top?: number }

/** Whether it could be kept: without that it is better not to begin. */
export function loadAnew(sky: string, at: Place): boolean {
  const curtain: Curtain = { skin: 'expressive', back: sky, tint: sky, x: 0, y: 0, r: 0, shape: 'circle', hole: '', face: '', things: [], fade: true }
  try { sessionStorage.setItem(PLACE, JSON.stringify(at)); sessionStorage.setItem(KEPT, JSON.stringify(curtain)) } catch { return false }
  page.reload()
  return true
}
/** Where the hill was, once. */
export function left(): Place | null {
  try {
    const at = JSON.parse(sessionStorage.getItem(PLACE) ?? 'null') as Place | null
    sessionStorage.removeItem(PLACE)
    return at && typeof at.only === 'string' && at.pages > 0 && Array.isArray(at.order) && typeof at.place === 'number' ? at : null
  } catch { return null }
}
