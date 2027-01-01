import type { ComponentChildren } from 'preact'
import { checking, checkNow } from '../../data/actions'
import { downloads, settings } from '../../data/library'
import { rights } from '../../data/me'
import { bytes, count, ofSpace, since } from '../../lib/format'
import type { ShapeName } from '../../lib/shapes'
import { href, type Route } from '../../shell/router'
import { confirm } from '../../ui/Confirm'
import { Icon, type IconSource } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { Wave } from '../../ui/Progress'
import { placeOf } from '../settings/catalog'
import type { Room } from '../settings/Space'
import { msg, NUMBERS } from '../../lib/words'

/** The state of the server only comes for admins, and `space` once people sign in. */
export interface Status {
  channels: { total: number; enabled: number; paused: number; with_errors: number; errors: { id: string; name: string; last_error: string; error_count: number }[] }
  videos: { active: number; missing_subtitles?: number }; downloads: { active: number; queue: number }; subtitles?: { jobs: number }; space?: Room
  storage?: { total_gb: number; free_gb: number; used_pct: number; min_free_gb: number }
  /** What did not arrive last, on a phone or at the webhook. */
  messages?: { to: 'phone' | 'webhook'; at: string; why: string } | null
  health: { last_check: string }; ytdlp?: { installed: string; loaded: string; restart_required: boolean }
}
export const gb = (n: number) => msg`${n.toLocaleString(NUMBERS, { maximumFractionDigits: n < 10 ? 1 : 0 })} GB`

/** Where somebody finds a section or row of the settings. */
export const way = (name: string): Route => { const { several, admin } = rights(); return placeOf(name, several, admin) ?? { page: 'dashboard' } }
const toList = () => { const list = document.querySelector<HTMLElement>('.dash [data-at=queue]'); list?.scrollIntoView({ block: 'start', behavior: 'smooth' }); list?.focus({ preventScroll: true }) }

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
  return to ? <a class={look} href={href(to)}>{inside}</a> : !act ? <div class={look}>{inside}</div> : <button type="button" class={look} disabled={busy} onClick={act}>{inside}</button>
}

export function Figures({ s }: { s: Status }) {
  const going = downloads.value, first = going[0], waiting = s.downloads.queue
  const { several, admin } = rights(), { storage: disk, ytdlp: tool, space, subtitles } = s, member = several && !admin
  const last = since(s.health.last_check)
  const again = async () => { if (await confirm({ icon: 'refresh', title: several ? msg`Check your channels now?` : msg`Check all channels now?`, text: msg`${last ? msg`The last check was ${last}. ` : ''}UnTube looks for new videos on YouTube and downloads them.`, action: msg`Check now` })) void checkNow() }
  return (
    <div class={`tiles ${member ? 'five' : ''}`}>
      <Tile big icon="download" shape="c9" tint={1} name={msg`Downloads`} {...(!member ? { to: way('queue') } : going.length || waiting ? { act: toList } : { to: { page: 'feed' } })}
        value={going.length ? msg`${going.length} downloading` : waiting ? msg`${waiting} waiting` : msg`Nothing now`} note={first ? first.title : waiting ? settings.value.downloads_paused ? member ? msg`They are paused` : msg`Until you resume` : msg`They start by themselves` : msg`New videos come by themselves`}>
        {first && <Wave value={first.progress} running label={msg`Download of ${first.title}`} />}
      </Tile>
      {disk ? <Tile big icon={MORE.hard_drive} shape="clover" tint={5} name={msg`Storage`} to={way('storage')} value={msg`${gb(disk.free_gb)} free`} note={msg`of ${gb(disk.total_gb)}`}><Wave value={disk.used_pct} label={msg`Space in use`} /></Tile>
        : space && <Tile big icon={MORE.hard_drive} shape="clover" tint={5} name={msg`Your space`} to={way('your_space')} value={ofSpace(space.used, space.most)} note={!space.most ? msg`No limit` : space.full ? msg`Full` : msg`${bytes(space.most * 1024 ** 3 - space.used)} left`}>{space.most > 0 && <Wave value={space.used / 1024 ** 3 / space.most * 100} label={msg`Your space in use`} />}</Tile>}
      <Tile icon="subscriptions" shape="sun" tint={7} name={msg`Channels`} to={{ page: 'settings', tab: 'channels' }} value={String(s.channels.total)} note={s.channels.with_errors ? msg`${s.channels.with_errors} failing` : s.channels.paused ? msg`${s.channels.paused} paused` : msg`All are checked`} />
      <Tile icon="video_library" shape="c6" tint={4} name={msg`Library`} to={{ page: 'feed' }} value={count(s.videos.active, msg`video`, msg`videos`)} note={!subtitles ? msg`Open the feed` : subtitles.jobs ? msg`Looking for subtitles of ${subtitles.jobs}` : s.videos.missing_subtitles ? msg`${s.videos.missing_subtitles.toLocaleString(NUMBERS)} without subtitles` : msg`All with subtitles`} />
      {tool && <Tile icon={MORE.bolt} shape="c4" tint={0} name="yt-dlp" to={way('ytdlp')} value={tool.installed || msg`Unknown`} note={tool.restart_required || tool.installed !== tool.loaded ? msg`Needs a restart` : msg`Up and running`} />}
      <Tile icon={MORE.history} shape="circle" tint={3} name={msg`Last check`} {...(!member && { act: () => { void again() } })} busy={checking.value} value={checking.value ? msg`Checking` : last || msg`Never`} note={member ? msg`By itself` : msg`Check again`} />
    </div>
  )
}
