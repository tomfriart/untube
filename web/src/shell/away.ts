/** Out of the app: it closes into one's own picture, the page to sign in is loaded behind that, and then it fades. The other way round from door/curtain.ts. Only decoration: nobody stays in because of it. */
import { me, type Card } from '../data/me'
import { coatOf } from '../door/coat'
import { faceOn, ground, light, looksOf } from '../door/curtain'
import { calm } from '../theme/calm'
import { GROUND, outlinesOf, skin } from '../theme/skin'
import { accent, customColour, lastDoor, theme } from '../theme/theme'
import { done, hole, KEPT, move, raise, type Curtain } from './curtain'
import { loadDoor } from './rest'

/** One's own picture, at the top or in the side menu. */
const mine = () => [...document.querySelectorAll('.own .av, .rail-me .av')].find(e => e.getBoundingClientRect().width)
const child = () => me.peek()?.role === 'child'

/** Closed, in the look that the page to sign in will have: that of the device, or the one an admin chose for it. */
function drawn(from: Element | null | undefined, who: Card | null, wide: boolean, look = lastDoor()): Curtain {
  const s = look?.skin ?? skin.peek(), how = look?.theme ?? theme.peek(), dark = how === 'dark' || (how === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  const b = from?.getBoundingClientRect(), there = !!b?.width && b.bottom > 0 && b.top < innerHeight, x = there ? b!.left + b!.width / 2 : innerWidth / 2, y = there ? b!.top + b!.height / 2 : innerHeight / 2, r = wide && there ? b!.width / 2 : 0
  const { colour, shape } = looksOf(who ?? undefined), own = from ? getComputedStyle(from).backgroundColor : ''
  // The page of Glass is already the one it will have: it stays, and only the app goes.
  const back = s === 'expressive' ? coatOf(look?.accent ?? accent.peek(), customColour.peek(), dark).sf : s === 'glass' && !look && !child() ? ground() : GROUND[s][dark ? 'dark' : 'light']
  const tint = colour ?? (s === 'dot' ? look ? dark ? '#ffffff' : '#111111' : light() : own || (dark ? '#ffffff' : '#8f8f98'))
  return { skin: s, back, tint, x, y, r, shape, hole: hole(x, y, r, shape, innerWidth, innerHeight), ...(s !== 'expressive' && { face: '' }), ...(wide && faceOn(s, x, y, r, tint)), things: [], fade: calm.peek() }
}
/** Whether the screen is covered. */
async function shut(c: Curtain): Promise<boolean> {
  if (!window.drawCurtain || !Element.prototype.animate) return false
  try { await done(move(window.drawCurtain(c), c, true)); return true } catch { document.getElementById('curtain')?.remove(); return false }
}
const keep = (c: Curtain | null) => { try { if (c) sessionStorage.setItem(KEPT, JSON.stringify(c)); else sessionStorage.removeItem(KEPT); return true } catch { return false } }

/** `then`: what shows the page to sign in. `from`: where it closes, when that is not one's own picture. */
export async function away(then: () => unknown, from: Element | null | undefined = mine()): Promise<void> {
  void loadDoor().catch(() => {}); const look = lastDoor(); if (look) void outlinesOf(look.skin).catch(() => {})
  let closed = false
  try {
    const c: Curtain = { ...drawn(from, me.peek(), false, look), out: true }
    closed = await shut(c)
    // Out of Kids the page is loaded anew.
    if (closed && child()) keep({ ...c, face: '', fade: true })
  } catch { /* then without it */ }
  try { await then() } finally { if (closed) await raise().catch(() => {}) }
}

/** Into Kids from the page of a child: closed on its figure, and kept for the page that is loaded next, where it opens again. */
export async function across(who: Card, from: Element | null): Promise<void> {
  try { const c = drawn(from, { ...who, role: 'child' }, true, null); if (keep(c) && !await shut(c)) keep(null) } catch { keep(null) }
}
