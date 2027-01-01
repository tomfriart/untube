/** The things in the background are drawn on the page. Where a browser is too slow for that, they are images that are only moved. */
import { act, render } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COATS } from '../src/door/coat'
import { outline, picture } from '../src/door/drawn'
import { Scatter } from '../src/door/Scatter'
import type { Kind, Thing } from '../src/door/scatter'
import { SHAPES } from '../src/lib/shapes'

const KINDS = [...Object.keys(SHAPES), 'play', 'wave', 'pill', 'dots', 'half', 'ring'] as Kind[]
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('a picture of each', () => {
  it.each(KINDS)('%s', kind => { const { d, fill, line } = outline(kind); expect(d).toMatch(/^M[\d.]+ [\d.]+/); expect(d).not.toMatch(/undefined|NaN|%/); expect(fill || line > 0).toBe(true) })
  it('is an image in its colour', () => { const src = decodeURIComponent(picture('play', '#ff8ccb')); expect(src).toMatch(/^data:image\/svg\+xml,<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/); expect(src).toContain('fill="#ff8ccb" stroke="#ff8ccb" stroke-width="12"'); expect(picture('play', '#ff8ccb')).not.toContain('#'); expect(decodeURIComponent(picture('wave', '#ffcb2e'))).toContain('fill="none" stroke="#ffcb2e"') })
})

describe('the background', () => {
  let size = [390, 844]
  /** What one reads stands at the top first, and then everywhere but there. */
  const page = (at: string, calm = true) => <div class="coat"><Scatter page={at} coat={COATS.violet.dark} calm={calm} /><h1 data-at={at}>{at}</h1></div>
  beforeEach(() => {
    // The same page each time: by chance one thing more can find a place.
    let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = n * 16807 % 2147483647) / 2147483647)
    size = [390, 844]; vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => size[0]!); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => size[1]!)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return (this.getAttribute('data-at') === 'one' ? new DOMRect(0, 0, 390, 90) : this.getAttribute('data-at') === 'two' ? new DOMRect(0, 90, 390, 700) : new DOMRect(0, 0, 0, 0)) })
  })
  const things = () => [...document.querySelectorAll<HTMLElement>('.scatter > i')].map(i => ({ width: i.style.width, at: i.style.transform }))
  it('is drawn on the page, and what makes room changes its size', () => {
    vi.stubGlobal('DOMRect', class { constructor(public x: number, public y: number, public width: number, public height: number) {} })
    const { rerender } = render(page('one', false)), before = things(), drawn = [...document.querySelectorAll('.scatter svg')]; expect(before.length).toBeGreaterThan(8); expect(drawn).toHaveLength(before.length); expect(document.querySelector('.scatter img')).toBeNull(); expect(document.querySelector('.scatter')).not.toHaveClass('calm')
    rerender(page('two', false)); const after = things(); expect(after.slice(0, 3)).toEqual(before.slice(0, 3)); expect(after.some((t, i) => t.width !== before[i]!.width)).toBe(true); expect(after.every(t => !t.at.includes('scale'))).toBe(true); for (const p of document.querySelectorAll('.scatter svg')) expect(drawn).toContain(p)
  })
  it('turned and turned back everything lies as it did: nothing has become smaller, gone, or something else', () => {
    vi.stubGlobal('DOMRect', class { constructor(public x: number, public y: number, public width: number, public height: number) {} }); let turned = () => {}
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { turned = f } observe() {} disconnect() {} })
    const face = (t: Thing) => t.size >= 30 && t.id % 2 === 0 ? <svg class="face" /> : undefined, turn = (w: number, h: number) => { size = [w, h]; act(turned) }
    const all = () => [...document.querySelectorAll('.scatter > i > *')]; render(<div class="coat"><Scatter page="one" coat={COATS.violet.dark} calm alive={face} /><h1 data-at="one">one</h1></div>)
    const upright = things(), drawn = all(); expect(drawn.filter(e => e.matches('.face')).length).toBeGreaterThan(2); turn(844, 390); const side = things(); expect(side).not.toEqual(upright)
    for (let i = 0; i < 4; i++) { turn(390, 844); expect(things()).toEqual(upright); expect(all()).toEqual(drawn); turn(844, 390); expect(things()).toEqual(side); expect(all().every((e, i) => e === drawn[i])).toBe(true) }
  })
  it('can be made of pictures, and what makes room is the same one, only moved and scaled', () => {
    vi.stubGlobal('DOMRect', class { constructor(public x: number, public y: number, public width: number, public height: number) {} })
    const { rerender } = render(page('one')), before = things(), images = [...document.querySelectorAll('.scatter img')]; expect(before.length).toBeGreaterThan(8); expect(images).toHaveLength(before.length); expect(document.querySelector('.scatter svg')).toBeNull()
    rerender(page('two')); const after = things(); expect(after.map(t => t.at)).not.toEqual(before.map(t => t.at)); expect(after.slice(0, 3)).toEqual(before.slice(0, 3))
    for (const t of after) expect(before.map(b => b.width)).toContain(t.width); expect(after.some(t => /scale\(0?\.\d+\)/.test(t.at))).toBe(true); for (const p of document.querySelectorAll('.scatter img')) expect(images).toContain(p)
  })
})
