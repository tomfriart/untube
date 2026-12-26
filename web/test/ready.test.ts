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
