import { beforeEach, expect, it, vi } from 'vitest'

type See = (seen: { isIntersecting: boolean; target: Element }[], self: unknown) => void
let made: { see: See; root: Element; watched: Set<Element> }[]
beforeEach(() => {
  made = []; vi.resetModules()
  vi.stubGlobal('IntersectionObserver', class {
    watched = new Set<Element>()
    constructor(public see: See, o: { root: Element }) { made.push({ see, root: o.root, watched: this.watched }) }
    observe(e: Element) { this.watched.add(e) }
    unobserve(e: Element) { this.watched.delete(e) }
  })
})
const picture = (page: Element) => { const i = document.createElement('img'); i.loading = 'lazy'; Object.defineProperty(i, 'complete', { value: false }); page.append(i); return i }
const pageBox = () => Object.assign(document.createElement('div'), { className: 'page' })

it('loads a picture once the page gets near it, after those in view', async () => {
  const { loadAhead } = await import('../src/video/ahead'), page = pageBox(), near = picture(page), far = picture(page)
  loadAhead(near); const stop = loadAhead(far); expect(made).toHaveLength(1); expect(made[0]!.root).toBe(page)
  made[0]!.see([{ isIntersecting: true, target: near }, { isIntersecting: false, target: far }], { unobserve: (e: Element) => made[0]!.watched.delete(e) })
  expect([near.loading, near.fetchPriority]).toEqual(['eager', 'low']); expect(far.loading).toBe('lazy'); expect([...made[0]!.watched]).toEqual([far]); stop!(); expect(made[0]!.watched.size).toBe(0)
})
it('leaves pictures outside a page to the browser', async () => { const { loadAhead } = await import('../src/video/ahead'); expect(loadAhead(picture(document.createElement('div')))).toBeUndefined(); expect(made).toHaveLength(0) })
