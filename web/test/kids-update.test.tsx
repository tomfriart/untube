/** A newer UnTube does not take a child out of what it is doing. */
import { act, fireEvent, screen } from '@testing-library/preact'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { hub, open, start } from './games'

let stop = () => {}
beforeEach(() => { vi.resetModules() })
afterEach(() => { stop(); vi.restoreAllMocks() })
/** The server has a newer one, and the iPad wakes up. */
async function wakes() {
  const { startUpdates, page } = await import('../src/data/update'), reload = vi.spyOn(page, 'reload').mockImplementation(() => {}), real = globalThis.fetch, now = vi.spyOn(Date, 'now')
  vi.stubGlobal('fetch', (...a: Parameters<typeof fetch>) => a[0] === '/' ? Promise.resolve(new Response('<script src="/assets/index-new.js"></script>')) : real(...a))
  stop = startUpdates('/assets/index-old.js'); const at = new Date().getTime(); now.mockReturnValue(at + 60_000)
  const wake = async () => { await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 30)) }) }
  return { reload, wake }
}
it('not out of a game, nor out of choosing one', async () => {
  await open(); await hub(); const { reload, wake } = await wakes(); await wake(); expect(reload).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Drawing' })); await screen.findByRole('region', { name: 'Drawing' }); await wake(); expect(reload).not.toHaveBeenCalled()
})
it('not out of a question, but on the hill it may', async () => {
  await open(); const { reload, wake } = await wakes(); fireEvent.click(await screen.findByRole('button', { name: 'Ask for something' })); await wake(); expect(reload).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Back to all videos' })); await screen.findByRole('button', { name: 'Ask for something' }); await wake(); expect(reload).toHaveBeenCalled()
})
void start
