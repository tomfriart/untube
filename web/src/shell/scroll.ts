/** What scrolls: the page on screen, never the document. So the bars of a phone's
    browser stay where they are, and with them everything at the edges. */
export const scroller = (): HTMLElement => document.querySelector<HTMLElement>('.page:not([data-coming])') ?? document.documentElement

/** For a link to the page one is already on: back to its top. */
export function toTop(e: MouseEvent) {
  if ((e.currentTarget as HTMLAnchorElement).hash !== location.hash || e.ctrlKey || e.metaKey || e.shiftKey) return
  scroller().scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
