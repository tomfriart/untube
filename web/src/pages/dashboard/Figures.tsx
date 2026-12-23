import type { ComponentChildren } from 'preact'
import { checking, checkNow } from '../../data/actions'
import { downloads, settings } from '../../data/library'
import { count, since } from '../../lib/format'
import type { ShapeName } from '../../lib/shapes'
import { href, type Route } from '../../shell/router'
import { confirm } from '../../ui/Confirm'
import { Icon, type IconSource } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { Wave } from '../../ui/Progress'

export interface Status {
  channels: { total: number; enabled: number; paused: number; with_errors: number; errors: { id: string; name: string; last_error: string; error_count: number }[] }
  videos: { active: number; missing_subtitles: number }; downloads: { active: number; queue: number }; subtitles: { jobs: number }
  storage: { total_gb: number; free_gb: number; used_pct: number; min_free_gb: number }
  health: { last_check: string }; ytdlp: { installed: string; loaded: string; restart_required: boolean }
}
export const gb = (n: number) => `${n.toLocaleString('en', { maximumFractionDigits: n < 10 ? 1 : 0 })} GB`

interface TileProps { icon: IconSource; shape: ShapeName; tint: number; name: string; value: string; note: string; big?: boolean; to?: Route; act?: () => void; busy?: boolean; children?: ComponentChildren }
/** The number apart from its word: Dot writes it large. */
const Value = ({ text }: { text: string }) => { const [, n, word] = /^([\d.,]+)( .+)?$/.exec(text) ?? []; return <strong>{n ? <><span class={`num ${n.length > 4 ? 'long' : ''}`}>{n}</span>{word}</> : text}</strong> }
/** One figure: what it is, how much, and the way to more. */
function Tile({ icon, shape, tint, name, value, note, big, to, act, busy, children }: TileProps) {
  const inside = <>
    <span class="tile-mark" data-tint={tint} style={{ clipPath: `var(--x-${shape})` }}><Icon name={icon} /></span>
    <span class="tile-in"><span class="mut">{name}</span><Value text={value} /><span class="mut t1">{note}</span>{children}</span>
  </>
  const look = `tile ${big ? 'big' : ''}`
  return to ? <a class={look} href={href(to)}>{inside}</a> : <button type="button" class={look} disabled={busy} onClick={act}>{inside}</button>
}

export function Figures({ s }: { s: Status }) {
  const going = downloads.value, first = going[0], waiting = s.downloads.queue
  const free = s.storage.free_gb, { installed, loaded, restart_required: restart } = s.ytdlp
  const last = since(s.health.last_check)
  const again = async () => { if (await confirm({ icon: 'refresh', title: 'Check all channels now?', text: `${last ? `The last check was ${last}. ` : ''}UnTube looks for new videos on YouTube and downloads them.`, action: 'Check now' })) void checkNow() }
  return (
    <div class="tiles">
      <Tile big icon="download" shape="c9" tint={1} name="Downloads" to={{ page: 'settings', tab: 'downloads', at: 'queue' }}
        value={going.length ? `${going.length} downloading` : waiting ? `${waiting} waiting` : 'Nothing now'} note={first ? first.title : waiting ? settings.value.downloads_paused ? 'Until you resume' : 'They start by themselves' : 'New videos come by themselves'}>
        {first && <Wave value={first.progress} running label={`Download of ${first.title}`} />}
      </Tile>
      <Tile big icon={MORE.hard_drive} shape="clover" tint={5} name="Storage" to={{ page: 'settings', tab: 'downloads', at: 'storage' }} value={`${gb(free)} free`} note={`of ${gb(s.storage.total_gb)}`}><Wave value={s.storage.used_pct} label="Space in use" /></Tile>
      <Tile icon="subscriptions" shape="sun" tint={7} name="Channels" to={{ page: 'settings', tab: 'channels' }} value={String(s.channels.total)} note={s.channels.with_errors ? `${s.channels.with_errors} failing` : s.channels.paused ? `${s.channels.paused} paused` : 'All are checked'} />
      <Tile icon="video_library" shape="c6" tint={4} name="Library" to={{ page: 'feed' }} value={count(s.videos.active, 'video', 'videos')} note={s.subtitles.jobs ? `Looking for subtitles of ${s.subtitles.jobs}` : s.videos.missing_subtitles ? `${s.videos.missing_subtitles.toLocaleString('en')} without subtitles` : 'All with subtitles'} />
      <Tile icon={MORE.bolt} shape="c4" tint={0} name="yt-dlp" to={{ page: 'settings', tab: 'system', at: 'ytdlp' }} value={installed || 'Unknown'} note={restart || installed !== loaded ? 'Needs a restart' : 'Up and running'} />
      <Tile icon="history" shape="circle" tint={3} name="Last check" act={() => { void again() }} busy={checking.value} value={checking.value ? 'Checking' : last || 'Never'} note="Check again" />
    </div>
  )
}
