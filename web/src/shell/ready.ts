/** Changing pages without a blank moment in between. */
const LONGEST = 350
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
/** Resolves once what was just asked for is in the document. */
export const drawn = () => pause(0)

/** Waits until a page has its content and the pictures in view, but not for long:
    on a slow connection the placeholders are better than nothing happening. */
export async function ready(page: HTMLElement, at: number, longest = LONGEST): Promise<void> {
  const end = Date.now() + longest, left = () => Math.max(0, end - Date.now())
  while (page.querySelector('.wait, [data-wait]') && left()) await pause(16)
  page.scrollTop = at
  const view = page.getBoundingClientRect()
  // Measuring what the browser skips makes it lay that out after all, one by one: seconds, with a thousand posters.
  const drawnNow = (i: Element) => i.checkVisibility?.({ contentVisibilityAuto: true }) ?? true
  const pictures = [...page.querySelectorAll('img')].filter(drawnNow).filter(i => { const b = i.getBoundingClientRect(); return b.width > 0 && b.bottom > view.top && b.top < view.bottom })
  await Promise.race([Promise.allSettled(pictures.map(i => i.decode?.())), pause(left())])
}
