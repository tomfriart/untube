/** Restarting the server, and waiting until the new one answers. */
import { useEffect, useState } from 'preact/hooks'
import { api, restarting, type ApiError } from '../../lib/api'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { MORE } from '../../ui/more'
import { toast } from '../../ui/Toast'
import { msg } from '../../lib/words'

/** Replaced in tests. */
export const page = { reload: () => location.reload() }
export const patience = { ms: 60_000 }
const EVERY = 1000, SURE = 10_000

/** Shows that UnTube is on its way back, and loads the page again once it is. */
export const awaitRestart = () => { restarting.value = Date.now() }

export async function restart() {
  if (!await confirm({ icon: MORE.restart_alt, title: msg`Restart UnTube?`, text: msg`It is away for a few seconds. Downloads must be finished first.`, action: msg`Restart` })) return
  try { await api('/api/app/restart', { method: 'POST' }); awaitRestart() } catch (e) { toast(msg`Not restarted: ${(e as Error).message}`, { kind: 'error' }) }
}

export function Restarting() { return restarting.value ? <Waiting key={restarting.value} from={restarting.value} /> : null }
function Waiting({ from }: { from: number }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, away = false
    const stop = new AbortController()
    const look = async () => {
      // The old one still answers for a moment: only one that started after the request counts.
      const up = await api<{ uptime_seconds: number }>('/api/version', { signal: stop.signal, quiet: true }).then(v => v.uptime_seconds, (e: ApiError) => {
        // After a backup was put back both of them ask who this is. Only the new one does so after nobody answered, or after a while.
        if (e.status === 401 || e.status === 403) return away || Date.now() - from > SURE ? 0 : Infinity
        away = true
        return Infinity
      })
      if (stop.signal.aborted) return
      if (up * 1000 < Date.now() - from) { page.reload(); return }
      if (Date.now() - from > patience.ms) { setLate(true); return }
      timer = setTimeout(look, EVERY)
    }
    timer = setTimeout(look, EVERY)
    return () => { clearTimeout(timer); stop.abort() }
  }, [])
  const close = () => { restarting.value = 0 }
  return (
    <Dialog open icon={MORE.restart_alt} title={msg`UnTube is restarting`} onClose={() => { if (late) close() }}>
      {late ? <><p role="alert">{msg`UnTube did not come back within a minute. Look at the log of its container.`}</p><div class="dlg-acts"><Button kind="text" onClick={close}>{msg`Close`}</Button><Button kind="fill" onClick={() => page.reload()}>{msg`Load the page again`}</Button></div></>
        : <p role="status">{msg`This page loads again by itself as soon as it is back.`}</p>}
    </Dialog>
  )
}
