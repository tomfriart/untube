import { afterEach, beforeEach, expect, it, vi } from 'vitest'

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
