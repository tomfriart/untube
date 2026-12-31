/** An app on the home screen can stay open for weeks. When it is shown again and
    the server has a newer interface, that one is loaded, once it disturbs nothing. */
import { effect, signal } from '@preact/signals'
import { playsFilm, playsVideo, route } from '../shell/router'
import { party } from '../together/now'

const AT_MOST_EVERY = 30_000
const NAME = /\/assets\/index-[\w-]+\.js/
const newer = signal(false)
export const page = { reload: () => location.reload(), /** To another website. */ leave: (to: string) => { location.assign(to) } }

/** Not over a video, an open dialog or half-typed text, nor while somebody shares what they watch. */
const busy = () => !!party.peek() || playsVideo(route.peek()) || playsFilm(route.peek()) || !!document.querySelector('dialog[open]') || [...document.querySelectorAll<HTMLInputElement>('input:not([type=checkbox],[type=range],[type=radio],[type=file]), textarea')].some(e => e === document.activeElement && !!e.value)
const go = () => { if (newer.peek() && !busy()) { newer.value = false; page.reload() } }

export function startUpdates(mine = NAME.exec(document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.src ?? '')?.[0]): () => void {
  if (!mine) return () => {}
  let last = Date.now()
  const look = async () => {
    if (document.visibilityState === 'hidden') return
    if (newer.peek()) { go(); return }
    if (Date.now() - last < AT_MOST_EVERY) return
    last = Date.now()
    const html = await fetch('/', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => ''), there = NAME.exec(html)?.[0]
    if (there && there !== mine) { newer.value = true; go() }
  }
  const shown = () => { void look() }
  document.addEventListener('visibilitychange', shown)
  const stop = effect(() => { route.value.page; if (newer.value) setTimeout(go, 0) })
  return () => { document.removeEventListener('visibilitychange', shown); stop(); newer.value = false }
}
