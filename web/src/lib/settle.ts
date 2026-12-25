import { ios } from './screen'

/** When iOS is ready with its keyboard, or with turning, differs. */
const LOOKS = [0, 150, 450, 1000]
/** What the keyboard comes for. */
const typing = () => !!document.activeElement?.matches('input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit]), textarea, [contenteditable]')

/** iOS shifts the page for its keyboard and does not always put it back, nor after turning: then a finger lands beside what one sees. The page itself never scrolls, so it always belongs at the top. */
export function startSettling() {
  if (!ios) return () => {}
  const eye = globalThis.visualViewport, root = document.documentElement
  let looks: ReturnType<typeof setTimeout>[] = []
  const look = () => {
    if (typing() || (eye?.scale ?? 1) > 1.01 || !(scrollY || scrollX || eye?.offsetTop || eye?.offsetLeft)) return
    // To where it already is does nothing, so there and back again.
    if (!scrollY) { root.style.height = 'calc(100% + 1px)'; scrollTo(0, 1) }
    scrollTo(0, 0); root.style.height = ''
  }
  const soon = () => { looks.forEach(clearTimeout); looks = LOOKS.map(ms => setTimeout(look, ms)) }
  eye?.addEventListener('resize', soon); for (const e of WHEN) addEventListener(e, soon)
  return () => { looks.forEach(clearTimeout); eye?.removeEventListener('resize', soon); for (const e of WHEN) removeEventListener(e, soon) }
}
const WHEN = ['focusout', 'orientationchange', 'pageshow']
