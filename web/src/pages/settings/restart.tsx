/** Restarting the server, and waiting until the new one answers. */
import { signal } from '@preact/signals'
import { useEffect, useState } from 'preact/hooks'
import { api } from '../../lib/api'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { MORE } from '../../ui/more'
import { toast } from '../../ui/Toast'

/** Replaced in tests. */
export const page = { reload: () => location.reload() }
export const patience = { ms: 60_000 }
const EVERY = 1000
/** When the restart was asked for. */
const since = signal(0)

/** Shows that UnTube is on its way back, and loads the page again once it is. */
export const awaitRestart = () => { since.value = Date.now() }

export async function restart() {
  if (!await confirm({ icon: MORE.restart_alt, title: 'Restart UnTube?', text: 'It is away for a few seconds. Downloads must be finished first.', action: 'Restart' })) return
  try { await api('/api/app/restart', { method: 'POST' }); awaitRestart() } catch (e) { toast(`Not restarted: ${(e as Error).message}`, { kind: 'error' }) }
}

export function Restarting() { return since.value ? <Waiting key={since.value} from={since.value} /> : null }
function Waiting({ from }: { from: number }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const stop = new AbortController()
    const look = async () => {
      // The old one still answers for a moment: only one that started after the request counts.
      const up = await api<{ uptime_seconds: number }>('/api/version', { signal: stop.signal }).then(v => v.uptime_seconds, () => Infinity)
      if (stop.signal.aborted) return
      if (up * 1000 < Date.now() - from) { page.reload(); return }
      if (Date.now() - from > patience.ms) { setLate(true); return }
      timer = setTimeout(look, EVERY)
    }
    timer = setTimeout(look, EVERY)
    return () => { clearTimeout(timer); stop.abort() }
  }, [])
  const close = () => { since.value = 0 }
  return (
    <Dialog open icon={MORE.restart_alt} title="UnTube is restarting" onClose={() => { if (late) close() }}>
      {late ? <><p role="alert">UnTube did not come back within a minute. Look at the log of its container.</p><div class="dlg-acts"><Button kind="text" onClick={close}>Close</Button><Button kind="fill" onClick={() => page.reload()}>Load the page again</Button></div></>
        : <p role="status">This page loads again by itself as soon as it is back.</p>}
    </Dialog>
  )
}
