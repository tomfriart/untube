/** Downloads as one page while nobody signs in. Once people do, its sections stand under Channels and on the admin pages. */
import { useContext, useState } from 'preact/hooks'
import { adding } from '../../add/AddButton'
import { checking, checkNow } from '../../data/actions'
import { setPaused, settings } from '../../data/library'
import { mayCheck, me, rights } from '../../data/me'
import { Button } from '../../ui/Button'
import { Switch } from '../../ui/Switch'
import { Films } from '../admin/Films'
import { ITEMS, type SectionName } from './catalog'
import { Contents } from './Contents'
import { Cookies } from './Cookies'
import { Book, Choice, DAYS, KBPS, MINUTES, Num, Quality, Text, Time, Toggle } from './fields'
import { Import } from './Import'
import { Notify } from './Notify'
import { Queue } from './Queue'
import { Section, Setting } from './Row'
import { Skipped } from './Skipped'
import { Storage } from './Storage'
import { MissingSubtitles } from './Subtitles'
import { msg } from '../../lib/words'

export const Pause = () => <Setting is="downloads_paused"><Switch label={ITEMS.downloads_paused.title} checked={!!settings.value.downloads_paused} onChange={on => { void setPaused(on) }} /></Setting>

export function GetVideos() {
  const [importing, setImporting] = useState(false)
  return (
    <Section name="get">
      {mayCheck() && <Setting is="check_now"><Button icon="refresh" busy={checking.value} onClick={() => { void checkNow() }}>{checking.value ? msg`Checking` : msg`Check now`}</Button></Setting>}
      <Setting is="add_video"><Button icon="link" onClick={() => { adding.value = 'video' }}>{msg`Add a link`}</Button></Setting>
      {!rights().asks && <Setting is="import_list"><Button icon="queue_music" onClick={() => setImporting(true)}>{msg`Import`}</Button></Setting>}
      {me.value ? <Quality /> : <Pause />}
      {importing && <Import onClose={() => setImporting(false)} />}
    </Section>
  )
}

export const FileType = () => <Choice is="codec_preference" options={[['compatibility', msg`Compatible`], ['efficiency', msg`Small`]]} />
export const Shorts = () => <Toggle is="skip_shorts" />
export const Longest = () => <Num is="max_video_duration" max={1440} step={15} unit={MINUTES} none={msg`No limit`} />
export const Checked = () => <Toggle is="verify_downloads" />

export function Checking() {
  const s = useContext(Book).values.value
  return (
    <Section name="checking">
      <Num is="check_interval" min={1} max={1440} step={30} unit={MINUTES} warn={n => n < 30 && msg`YouTube may block UnTube for a while when it asks this often.`} />
      <Num is="check_fetch_count" min={1} max={200} step={10} unit={[msg`video`, msg`videos`]} />
      <Num is="latest_recover_hours" max={720} step={12} unit={[msg`hour`, msg`hours`]} none={msg`Off`} />
      <Toggle is="auto_pause_failed_channels" />
      {s.auto_pause_failed_channels ? <Num is="auto_pause_after" min={1} max={100} unit={[msg`failure`, msg`failures`]} /> : null}
    </Section>
  )
}

export function Speed() {
  const s = useContext(Book).values.value
  return (
    <Section name="speed">
      <Num is="max_concurrent" min={1} max={10} unit={[msg`download`, msg`downloads`]} warn={n => n > 3 && msg`YouTube may block UnTube for a while with this many at once.`} />
      <Num is="download_rate_limit_kbps" max={10_000_000} step={500} unit={KBPS} none={msg`No limit`} />
      {rights().several && <Toggle is="take_turns" />}
      <Toggle is="quiet_hours_enabled" />
      {s.quiet_hours_enabled ? <><Time is="quiet_hours_start" /><Time is="quiet_hours_end" /></> : null}
    </Section>
  )
}

export const Subtitles = () => (
  <Section name="subtitles">
    <Text is="subtitle_langs" placeholder="en" />
    <Toggle is="subtitle_backfill" />
    <MissingSubtitles />
  </Section>
)

export const Cleaning = () => (
  <Section name="cleaning">
    <Num is="auto_delete_days" max={3650} unit={DAYS} none={msg`Never`} />
    <Num is="smart_retention_days" max={365} unit={DAYS} none={msg`Never`} />
    {Number(settings.value.smart_retention_days) > 0 && <Toggle is="smart_retention_protect_liked" />}
    <Num is="rejected_retention_days" max={365} unit={DAYS} none={msg`Never`} />
  </Section>
)

const CONTENTS: SectionName[] = ['get', 'queue', 'files', 'checking', 'speed', 'subtitles', 'cleaning', 'storage', 'film_folders', 'film_intros', 'film_details', 'notifications', 'skipped', 'cookies']
export const Downloads = () => (
  <div class="two">
    <div class="two-main">
      <GetVideos />
      <Queue />
      <Section name="files"><Quality /><FileType /><Shorts /><Longest /><Checked /></Section>
      <Checking />
      <Speed />
      <Subtitles />
      <Cleaning />
      <Storage />
      <Films />
      <Notify />
      <Skipped />
      <Cookies />
    </div>
    <Contents of={CONTENTS} />
  </div>
)
