/** Checks for something new in the folders behind a page of Cinema, and shows how far that is. */
import { useEffect, useRef } from 'preact/hooks'
import { useGet } from '../../data/get'
import { asks, type Place } from '../../films/list'
import { changed } from '../../films/seen'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { msg, said } from '../../lib/words'
import { useAct } from '../../ui/act'
import { IconButton } from '../../ui/Button'
import { Ring } from '../../ui/Progress'
import { toast } from '../../ui/Toast'

/** `waits`: another part is first. `films`, `episodes`: how many the last time brought. `away`: folders that could not be read. `wrong`: why themoviedb.org did not answer. */
interface Look { busy: boolean; waits: boolean; percent: number; films: number; episodes: number; away: string[]; wrong: string; failed: boolean }
const every = (now: Look) => now.busy ? 1000 : 0

const NAMES: Record<Place['page'], [string, string]> = {
  films: [msg`Check for new films`, msg`Checking for new films`], series: [msg`Check for new episodes`, msg`Checking for new episodes`], folder: [msg`Check for new videos`, msg`Checking for new videos`],
}

/** What came of it, on this page. */
function brought(at: Place, now: Look): string {
  const films = at.page !== 'series' && now.films > 0 && count(now.films, msg`new film`, msg`new films`)
  const others = at.page === 'series' ? now.episodes > 0 && count(now.episodes, msg`new episode`, msg`new episodes`) : at.page === 'folder' && now.episodes > 0 && count(now.episodes, msg`new video`, msg`new videos`)
  return [[films, others].filter(Boolean).join(', ') || msg`Nothing new`, now.wrong && said(now.wrong)].filter(Boolean).join('. ')
}

export function Check({ at }: { at: Place }) {
  const path = `/api/films/look?${asks(at)}`, got = useGet<Look>(path, { every }), now = got.data.value, was = useRef(false), { act, busy } = useAct(), [name, doing] = NAMES[at.page]
  useEffect(() => {
    if (!now) return
    if (was.current && !now.busy) {
      changed()
      if (now.failed) toast(msg`UnTube could not look`, { kind: 'error' })
      else if (now.away.length) toast(msg`The folder ${now.away.join(', ')} was empty or could not be read completely. What UnTube knows of it stays.`, { kind: 'error' })
      else toast(brought(at, now))
    }
    was.current = now.busy
  }, [now])
  if (now?.busy) return (
    <span class="btn soft ci-check" role="progressbar" aria-label={doing} aria-valuemin={0} aria-valuemax={100} aria-valuenow={now.percent} title={now.waits ? msg`Waits until another check is ready` : doing}>
      <Ring value={now.percent} busy={now.waits && 'asks'} size={28} /><span aria-hidden="true">{now.percent}%</span>
    </span>
  )
  return <IconButton kind="soft" icon="refresh" label={name} disabled={busy('look')} onClick={() => { void act('look', msg`UnTube could not look`, async () => got.take(await api<Look>(path, { method: 'POST' }))) }} />
}
