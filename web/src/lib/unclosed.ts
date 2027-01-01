/* iPadOS gives the bar with the clock the colour of the strip along the top of an app on the home screen (lib/roof.ts), but it looks at that only until the first touch, and after that only for as long as the page is
   still being read (`document->parsing()` in Page::canSampleTopFixedContainerEdge, WebKit). So there the page is opened once more as soon as it is loaded, and never closed: then the bar can turn black while the player
   covers the app, and go back. Seen on a real iPad with iPadOS 27.2 on 2027-01-01, where the real full screen, which hides the bar, does not exist for an app. Where it does not work the bar keeps its colour, and nothing else is different. */
import { ipad } from './screen'

/** So long it waits for the page, and after it for the styles, in ms. Then the app starts without them. */
const LOADS = 5000, STYLES = 3000
let open = false

/** Whether the page is being read for good, so that an iPad goes on looking at the top of it. */
export const unread = () => open

const within = (ms: number, what: Promise<unknown>) => { let t: ReturnType<typeof setTimeout>; return Promise.race([what.then(() => true), new Promise<false>(done => { t = setTimeout(() => done(false), ms) })]).finally(() => clearTimeout(t)) }

/** Opens the page once more, with all that is in it. Before anything listens to it, as opening takes that away. Null where there is no need. */
export function openAnew(): Promise<void> | null {
  return ipad && (navigator as { standalone?: boolean }).standalone === true ? again() : null
}
async function again() {
  if (document.readyState !== 'complete' && !await within(LOADS, new Promise(done => addEventListener('load', done, { once: true })))) return
  await new Promise(done => setTimeout(done)) // not within that event itself
  const root = document.documentElement, styles = [...root.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')], was = root.style.background
  // The styles are gone for a moment. The colour of the page is not.
  root.style.background = getComputedStyle(root).backgroundColor
  try {
    document.open()
    if (document.documentElement) return
    document.write('<!DOCTYPE html>'); document.append(root); open = true
    await within(STYLES, Promise.all(styles.map(s => new Promise(done => { for (const how of ['load', 'error']) s.addEventListener(how, done, { once: true }) }))))
  } catch { if (!root.isConnected) document.append(root) } finally { root.style.background = was }
}
