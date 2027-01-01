/** A device that is turned. iOS lays the page out in its new shape before a script hears of it, so the styles have to see it by themselves: by how the device was held until a moment ago. */
import { act } from '@testing-library/preact'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offIOS, onIOS, strip } from './ios'

const held = () => document.documentElement.dataset.held, css = readFileSync('src/styles/shell.css', 'utf8')
let up = true, hears: (() => void)[] = []
const turn = (to: boolean) => { up = to; act(() => hears.forEach(f => f())) }
beforeEach(() => {
  up = true; hears = []; vi.useFakeTimers(); vi.resetModules()
  vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return q.includes('portrait') ? up : false }, addEventListener: (_: string, f: () => void) => { if (q.includes('portrait')) hears.push(f) }, removeEventListener() {} }))
})
afterEach(() => { offIOS(); vi.useRealTimers(); delete document.documentElement.dataset.held; document.querySelectorAll('.veil').forEach(e => e.remove()) })
const begin = async () => (await import('../src/lib/turn')).startTurning()

it('knows how it was held until it has been still for a moment', async () => {
  await begin(); expect(held()).toBe('up'); turn(false); expect(held()).toBe('up'); await vi.advanceTimersByTimeAsync(300); expect(held()).toBe('up'); await vi.advanceTimersByTimeAsync(300); expect(held()).toBe('side')
})
it('turned back at once: as if nothing happened', async () => {
  await begin(); turn(false); await vi.advanceTimersByTimeAsync(200); turn(true); await vi.advanceTimersByTimeAsync(300); expect(held()).toBe('up'); await vi.advanceTimersByTimeAsync(1000); expect(held()).toBe('up')
})
it('the styles let nothing glide for that long, whichever way it is turned', () => {
  for (const [now, was] of [['landscape', 'up'], ['portrait', 'side']]) expect(css).toMatch(new RegExp(`@media \\(orientation: ${now}\\) \\{[^@]*:root\\[data-held=${was}\\] \\*[^{]*\\{ transition: none !important \\}`))
})
describe('an iPhone, where iOS has its blur over the top for that long', () => {
  const veil = () => document.querySelector<HTMLElement>('html > .veil')
  it('has the colour of the page there, which is that of the strip', async () => {
    onIOS(); const { cover } = await import('../src/lib/roof'); expect(veil()).not.toBeNull(); const sky = cover('#8edcff'); expect(veil()!.style.getPropertyValue('--roof')).toBe('#8edcff'); sky.leave(); expect(veil()!.style.getPropertyValue('--roof')).toBe('')
    expect(strip().nextElementSibling).toBe(veil()) // before the page itself, as the styles that look for a page after it need
  })
  it('over the page only while it is being turned, and never over the strip', () => {
    const z = (of: string) => Number(new RegExp(`\\.${of} \\{[^}]*z-index: (\\d+)`).exec(css)![1]); expect(z('veil')).toBeLessThan(z('roof')); expect(css).toMatch(/\.veil \{[^}]*opacity: 0[^}]*pointer-events: none/)
    for (const [now, was] of [['landscape', 'up'], ['portrait', 'side']]) expect(css).toMatch(new RegExp(`@media \\(orientation: ${now}\\) \\{[^@]*:root\\[data-held=${was}\\] > \\.veil \\{ opacity: 1 \\}`))
  })
  it('ends where the picture of a video begins, which stands right below the clock', () => {
    const phone = /@media \(max-width: 760px\) \{([\s\S]*?)\n\}/.exec(readFileSync('src/pages/watch/watch.css', 'utf8'))![1]!; expect(phone).toMatch(/\.stage \{[^}]*margin: var\(--clock\)/)
    expect(phone).toMatch(/\n {2}\.veil:has\(~ body \.page:not\(\[data-coming\]\) \.stage:not\(\[data-in\]\)\) \{ height: env\(safe-area-inset-top\); background: var\(--strip\) \}/)
  })
  it('on its side the strip has the black that it needs again once the phone stands up, as iOS begins with the colour it found last', () => {
    const watch = readFileSync('src/pages/watch/watch.css', 'utf8'), player = readFileSync('src/player/player.css', 'utf8'), SIDE = '(orientation: landscape) and (max-height: 500px) {'
    // Not what lies over the top while it turns: without full screen a light page stands below it there.
    expect(watch.split(`@media ${SIDE}`)[1]?.split('\n')[0]).toBe(' .roof:has(~ body .page:not([data-coming]) .stage:not([data-in])):not(:has(~ body .offline)) { --strip: #000 } }')
    expect(player.split(`@media (max-width: 760px), ${SIDE}`)[1]?.split('\n}')[0]).toMatch(/:is\(\.roof, \.veil\):has\(~ body \.pseudo\) \{ --strip: #000 \}/)
  })
  it('not on an iPad, which has no blur there, nor elsewhere', async () => { onIOS('iPad'); await import('../src/lib/roof'); expect(veil()).toBeNull(); offIOS(); vi.resetModules(); await import('../src/lib/roof'); expect(veil()).toBeNull() })
})
