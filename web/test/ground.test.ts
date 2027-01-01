/** Glass takes its colours from the pictures on screen, without holding up the page for it. */
import { readFileSync } from 'node:fs'
import { signal } from '@preact/signals'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { offIOS, onIOS, strip } from './ios'

vi.mock('../src/theme/theme', () => ({ colours: signal(true), glassStrength: signal(60), guests: signal<number[]>([]), painted: signal(0), skin: signal('glass') }))
let asked: string[] = []
beforeEach(() => {
  vi.useFakeTimers(); asked = []
  vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(w: number | Uint8ClampedArray, h: number) { this.data = typeof w === 'number' ? new Uint8ClampedArray(w * h * 4) : w } })
  vi.stubGlobal('createImageBitmap', async (img: HTMLImageElement) => { asked.push(img.getAttribute('src')!); return { close() {} } })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ drawImage() {}, putImageData() {}, createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) }) as never)
  HTMLCanvasElement.prototype.toDataURL = () => 'data:,'; Element.prototype.animate = () => ({ finished: new Promise(() => {}), cancel() {}, finish() {} }) as never
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

it('many pictures at once: first the one in the middle, then a few at a time', async () => {
  document.body.innerHTML = `<div class="page">${Array.from({ length: 30 }, (_, i) => `<span class="th"><img src="/p${i}.jpg"></span>`).join('')}</div>`
  // Six beside each other, five rows; the middle is a little above half of the screen.
  document.querySelectorAll('img').forEach((img, i) => { Object.defineProperties(img, { complete: { value: true }, naturalWidth: { value: 300 } }); img.getBoundingClientRect = () => { const left = i % 6 * 160, top = Math.floor(i / 6) * 150; return { left, top, width: 140, height: 140, right: left + 140, bottom: top + 140 } as DOMRect } })
  const { startGround } = await import('../src/skins/ground'); startGround(); await vi.advanceTimersByTimeAsync(85)
  expect(asked.length).toBeGreaterThan(0); expect(asked.length).toBeLessThanOrEqual(3); expect(['/p14.jpg', '/p15.jpg']).toContain(asked[0])
  await vi.advanceTimersByTimeAsync(3000); expect(new Set(asked).size).toBe(30); expect(asked).toHaveLength(30)
})
it('the large part of the page has the colours too, and not only what is around it', () => {
  const over = [...readFileSync('src/skins/ground.css', 'utf8').matchAll(/\.pane \{ background: (?:none|color-mix\(in srgb, var\(--sf\) (\d+)%, transparent\)) \}/g)].map(m => Number(m[1] ?? 0))
  expect(over).toHaveLength(2); expect(Math.max(...over)).toBeLessThanOrEqual(15)
})
it('names its colour along the top for iOS, and lays nothing over the page there', async () => {
  vi.stubGlobal('CSS', { supports: (what: string) => what === '-webkit-touch-callout' }); vi.resetModules(); document.documentElement.style.removeProperty('--roof')
  document.body.innerHTML = '<div class="page"><span class="th"><img src="/a.jpg"></span></div>'; const img = document.querySelector('img')!
  Object.defineProperties(img, { complete: { value: true }, naturalWidth: { value: 300 } }); img.getBoundingClientRect = () => ({ left: 0, top: 0, width: 140, height: 140, right: 140, bottom: 140 }) as DOMRect
  const { colours } = await import('../src/theme/theme'), { roof } = await import('../src/lib/roof'), { startGround } = await import('../src/skins/ground'); (colours as { value: boolean }).value = true; startGround(); await vi.advanceTimersByTimeAsync(300)
  const page = document.querySelector<HTMLElement>('.ground')!; expect(document.querySelectorAll('.ground, .ground-top')).toHaveLength(1); expect(roof.value).toMatch(/^rgb\(\d+ \d+ \d+\)$/); expect(page.style.getPropertyValue('--roof')).toBe(roof.value); expect(document.documentElement.style.getPropertyValue('--roof')).toBe('');
  // In Dot a sheet with holes lies over the colours: they are neither along the top nor behind the page.
  const { painted, skin } = await import('../src/theme/theme'); skin.value = 'dot'; painted.value++; await vi.advanceTimersByTimeAsync(1000); expect(roof.value).toBe(''); expect(page.style.getPropertyValue('--roof')).toBe(''); skin.value = 'glass'; painted.value++; await vi.advanceTimersByTimeAsync(1000); expect(roof.value).toMatch(/^rgb/);
  (colours as { value: boolean }).value = false; expect(roof.value).toBe('')
})
it('on an iPad the page begins with the colour that iOS keeps from the first touch on', async () => {
  onIOS('iPad'); vi.resetModules(); const { colours } = await import('../src/theme/theme'), { roof, stays, turnRoof } = await import('../src/lib/roof'), { startGround } = await import('../src/skins/ground'); (colours as { value: boolean }).value = true; startGround(); turnRoof([1, 2, 3])
  const page = document.querySelector<HTMLElement>('.ground')!; expect(page.style.getPropertyValue('--roof')).toBe('rgb(1 2 3)'); strip().style.backgroundColor = 'rgb(1, 2, 3)'; document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); expect(stays.value).toBe('rgb(1, 2, 3)')
  turnRoof([9, 9, 9]); expect(roof.value).toBe('rgb(9 9 9)'); expect(page.style.getPropertyValue('--roof')).toBe('rgb(1, 2, 3)'); offIOS()
})
