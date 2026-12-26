/** Glass takes its colours from the pictures on screen, without holding up the page for it. */
import { signal } from '@preact/signals'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('../src/theme/theme', () => ({ colours: signal(true), glassStrength: signal(60), guests: signal<number[]>([]), painted: signal(0) }))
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
