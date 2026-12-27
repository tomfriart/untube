/** An iPhone or an iPad: what the app knows them by, and the strip that index.html lays down before anything else. */
import { readFileSync } from 'node:fs'
import { vi } from 'vitest'

export const strip = () => document.querySelector<HTMLElement>('html > .roof')!
export const colour = () => strip().style.getPropertyValue('--roof')
export function onIOS(kind: 'iPhone' | 'iPad' = 'iPhone') {
  vi.stubGlobal('CSS', { supports: (what: string) => what === '-webkit-touch-callout' })
  // An iPad says that it is a Mac.
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(kind === 'iPhone' ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)' : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
  document.querySelectorAll('.roof, .knock').forEach(e => e.remove())
  new Function(/<script id="boot">([\s\S]*?)<\/script>/.exec(readFileSync('index.html', 'utf8'))![1]!)()
}
export function offIOS() { document.querySelectorAll('.roof, .knock').forEach(e => e.remove()); vi.restoreAllMocks(); vi.unstubAllGlobals() }
