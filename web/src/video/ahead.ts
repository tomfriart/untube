/** Loads pictures a few rows before they are reached. Browsers look ahead by
    themselves too, but not all of them inside a box that scrolls, as our pages do. */
const watchers = new WeakMap<Element, IntersectionObserver>()

export function loadAhead(picture: HTMLImageElement): (() => void) | undefined {
  const page = picture.closest('.page')
  if (!page || typeof IntersectionObserver === 'undefined') return
  let watcher = watchers.get(page)
  if (!watcher) {
    watcher = new IntersectionObserver((seen, self) => {
      for (const { isIntersecting, target } of seen) if (isIntersecting) {
        const picture = target as HTMLImageElement
        self.unobserve(picture)
        // After the pictures already in view.
        if (!picture.complete) { picture.fetchPriority = 'low'; picture.loading = 'eager' }
      }
    }, { root: page, rootMargin: '0px 0px 1250px 0px' })
    watchers.set(page, watcher)
  }
  const mine = watcher
  mine.observe(picture)
  return () => mine.unobserve(picture)
}
