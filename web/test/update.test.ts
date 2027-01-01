import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offIOS, onIOS } from './ios'

let there: string, asked: number, shown: 'visible' | 'hidden', stop = () => {}
beforeEach(() => {
  vi.useFakeTimers(); vi.resetModules(); there = 'old'; asked = 0; shown = 'visible'; history.replaceState(null, '', '#feed'); vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => shown)
  vi.stubGlobal('fetch', vi.fn(async () => { asked++; if (there === 'gone') throw new TypeError(); return new Response(`<script type="module" src="/assets/index-${there}.js"></script>`) }))
})
afterEach(() => { stop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = '' })
async function start() {
  const { startUpdates, page } = await import('../src/data/update'), router = await import('../src/shell/router'), reload = page.reload = vi.fn(); const end = router.startRouter(), off = startUpdates('/assets/index-old.js'); stop = () => { off(); end() }
  return { reload, router }
}
const back = async (away = 60_000) => { shown = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(away); shown = 'visible'; document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(10) }

it('loads a newer interface when the app is shown again', async () => { const { reload } = await start(); await back(); expect(asked).toBe(1); expect(reload).not.toHaveBeenCalled(); there = 'new'; await back(); expect(reload).toHaveBeenCalledTimes(1) })
it('does not ask while hidden, nor after a short look elsewhere', async () => { await start(); await back(5000); expect(asked).toBe(0) })
it('waits until the video page is left', async () => { const { reload, router } = await start(); router.go({ page: 'watch', id: 'x' }); there = 'new'; await back(); expect(reload).not.toHaveBeenCalled(); router.go({ page: 'feed' }); await vi.advanceTimersByTimeAsync(10); expect(reload).toHaveBeenCalledTimes(1) })
it('waits for an open dialog and for typed text', async () => {
  const { reload } = await start(); there = 'new'; document.body.innerHTML = '<dialog open></dialog>'; await back(); expect(reload).not.toHaveBeenCalled(); document.body.innerHTML = '<input value="half">'; document.querySelector('input')!.focus(); await back(); expect(reload).not.toHaveBeenCalled(); document.body.innerHTML = ''; await back(); expect(reload).toHaveBeenCalledTimes(1)
})
it('stays when the server cannot be reached or answers something else', async () => { const { reload } = await start(); there = 'gone'; await back(); vi.stubGlobal('fetch', async () => new Response('Sign in')); await back(); expect(reload).not.toHaveBeenCalled() })

describe('an iPad that has the colour of another theme along the top', () => {
  // It looks only until the first touch. What is along the top then is what it has until the page is loaded again.
  let say = (_dark: boolean) => {}
  const opened = async (kind: 'iPad' | 'iPhone' = 'iPad') => {
    const look = document.createElement('style'); look.textContent = '.roof { background-color: rgb(250, 250, 250) } [data-theme=dark] .roof { background-color: rgb(20, 20, 20) }'; document.head.append(look); onIOS(kind)
    document.documentElement.dataset.theme = 'light'; const got = await start(), { cover } = await import('../src/lib/roof'), page = cover('') // as Shell does
    say = dark => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; page.turn('') }
    return { ...got, off: () => { page.leave(); look.remove() } }
  }
  const touch = () => { dispatchEvent(new Event('pointerdown')) }, wait = () => vi.advanceTimersByTimeAsync(10)
  afterEach(() => { offIOS(); document.documentElement.removeAttribute('data-theme') })
  it('is loaded anew with the next page one goes to, or when one comes back', async () => {
    const { reload, router, off } = await opened(); touch(); router.go({ page: 'later' }); await wait(); expect(reload).not.toHaveBeenCalled()
    say(true); await wait(); expect(reload).not.toHaveBeenCalled() // somebody is busy with this one
    router.go({ page: 'library' }); await wait(); expect(reload).toHaveBeenCalledTimes(1); reload.mockClear(); await back(5000); expect(reload).toHaveBeenCalledTimes(1); off()
  })
  it('stays as it is over a video, and when the theme is the one of before again', async () => {
    const { reload, router, off } = await opened(); touch(); say(true); router.go({ page: 'watch', id: 'x' }); await wait(); expect(reload).not.toHaveBeenCalled(); say(false); router.go({ page: 'feed' }); await wait(); expect(reload).not.toHaveBeenCalled(); off()
  })
  it('needs nothing before the first touch, and an iPhone never does', async () => {
    const pad = await opened(); say(true); pad.router.go({ page: 'later' }); await wait(); expect(pad.reload).not.toHaveBeenCalled(); pad.off(); stop(); offIOS(); vi.resetModules()
    const phone = await opened('iPhone'); touch(); say(true); phone.router.go({ page: 'library' }); await wait(); expect(phone.reload).not.toHaveBeenCalled(); phone.off()
  })
  it('leaves a screen with a colour of its own alone: the sky of a child, or the door', async () => {
    const { reload, router, off } = await opened(), { cover } = await import('../src/lib/roof'), sky = cover('#8edcff'); touch(); say(true); router.go({ page: 'later' }); await wait(); expect(reload).not.toHaveBeenCalled(); sky.leave(); off()
  })
})
