/** A page is shown when the pictures in view are there. */
import { expect, it, vi } from 'vitest'
import { ready } from '../src/shell/ready'

it('does not measure what the browser skips', async () => {
  const page = document.createElement('div'), seen = vi.fn(() => new DOMRect(0, 0, 10, 10)); page.innerHTML = '<img><img><img>'
  ;[...page.children].forEach((i, n) => Object.assign(i, { checkVisibility: (o: object) => { expect(o).toEqual({ contentVisibilityAuto: true }); return n === 0 }, getBoundingClientRect: seen, decode: () => Promise.resolve() }))
  await ready(page, 0); expect(seen).toHaveBeenCalledTimes(1)
})
it('looks at all of them where the browser can not say', async () => {
  const page = document.createElement('div'), seen = vi.fn(() => new DOMRect(0, 0, 10, 10)); page.innerHTML = '<img><img>'
  ;[...page.children].forEach(i => Object.assign(i, { checkVisibility: undefined, getBoundingClientRect: seen, decode: () => Promise.resolve() }))
  await ready(page, 0); expect(seen).toHaveBeenCalledTimes(2)
})
it('starts what will be in view at once, and leaves the rest until it comes near', async () => {
  const page = document.createElement('div'); page.innerHTML = '<img loading="lazy"><img loading="lazy">'; page.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
  const [near, far] = [...page.querySelectorAll('img')], asked: string[] = []
  Object.assign(near!, { checkVisibility: () => true, getBoundingClientRect: () => new DOMRect(0, 10, 10, 10), decode: () => { asked.push(near!.getAttribute('loading')!); return Promise.resolve() } })
  Object.assign(far!, { checkVisibility: () => true, getBoundingClientRect: () => new DOMRect(0, 900, 10, 10), decode: () => { asked.push('far'); return Promise.resolve() } })
  await ready(page, 0); expect(asked).toEqual(['eager']); expect(far!.getAttribute('loading')).toBe('lazy')
})
it('shows a picture that is there from the first moment on', async () => {
  const page = document.createElement('div'); page.innerHTML = '<img><img>'; page.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
  const [whole, late] = [...page.querySelectorAll('img')]
  for (const [i, n] of [[whole!, 360], [late!, 0]] as const) { Object.defineProperty(i, 'complete', { value: n > 0 }); Object.defineProperty(i, 'naturalWidth', { value: n }); Object.assign(i, { checkVisibility: () => true, getBoundingClientRect: () => new DOMRect(0, 0, 10, 10), decode: () => Promise.resolve() }) }
  await ready(page, 0); expect(whole!.dataset.whole).toBe(''); expect(late!.dataset.whole).toBeUndefined()
})
