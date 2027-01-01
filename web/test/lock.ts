/** The lock screen of a phone, as far as a page can tell it something. */
import { vi } from 'vitest'

export interface Shows { title: string; artist: string; artwork?: { src: string; sizes?: string; type?: string }[] }
/** `told`: everything it heard, also that there is nothing. A phone drops the picture with each new one it hears, and gets it anew. */
export function lockScreen() {
  const does: Record<string, ((d: object) => void) | null> = {}, told: (Shows | null)[] = []; let is: Shows | null = null
  const s = { get metadata() { return is }, set metadata(v: Shows | null) { is = v; told.push(v) }, told, playbackState: 'none', does, setActionHandler: (n: string, f: never) => { does[n] = f }, setPositionState: vi.fn() }
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: s }); vi.stubGlobal('MediaMetadata', class { constructor(init: object) { Object.assign(this, init) } })
  vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 640, height: 360, close: () => {} }))
  return s
}
export const noLockScreen = () => { Reflect.deleteProperty(navigator, 'mediaSession'); vi.unstubAllGlobals() }
/** A picture as the server gives it, and the same as a phone gets it. */
export const picture = (says = 'x', type = 'image/jpeg') => () => new Response(says, { headers: { 'Content-Type': type } })
export const asData = (says = 'x', type = 'image/jpeg') => [{ src: `data:${type};base64,${btoa(says)}`, sizes: '640x360', type }]
