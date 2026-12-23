import { useState } from 'preact/hooks'
import { adding } from '../../add/AddButton'
import { checking, checkNow } from '../../data/actions'
import { setPaused, settings } from '../../data/library'
import { href } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Switch } from '../../ui/Switch'
import { ITEMS, SECTIONS, type SectionName } from './catalog'
import { Cookies } from './Cookies'
import { Choice, DAYS, KBPS, MINUTES, Num, Pick, QUALITIES, Text, Time, Toggle } from './fields'
import { Import } from './Import'
import { Notify } from './Notify'
import { Queue } from './Queue'
import { Section, Setting } from './Row'
import { Skipped } from './Skipped'
import { Storage } from './Storage'
import { MissingSubtitles } from './Subtitles'

const CONTENTS: SectionName[] = ['get', 'queue', 'files', 'checking', 'speed', 'subtitles', 'cleaning', 'storage', 'notifications', 'skipped', 'cookies']

export function Downloads() {
  const s = settings.value, [importing, setImporting] = useState(false)
  return (
    <div class="two">
      <div class="two-main">
        <Section name="get">
          <Setting is="check_now"><Button icon="refresh" busy={checking.value} onClick={() => { void checkNow() }}>{checking.value ? 'Checking' : 'Check now'}</Button></Setting>
          <Setting is="add_video"><Button icon="link" onClick={() => { adding.value = 'video' }}>Add a link</Button></Setting>
          <Setting is="import_list"><Button icon="queue_music" onClick={() => setImporting(true)}>Import</Button></Setting>
          <Setting is="downloads_paused"><Switch label={ITEMS.downloads_paused.title} checked={!!s.downloads_paused} onChange={on => { void setPaused(on) }} /></Setting>
        </Section>
        <Queue />
        <Section name="files">
          <Pick is="quality" options={QUALITIES} />
          <Choice is="codec_preference" options={[['compatibility', 'Compatible'], ['efficiency', 'Small']]} />
          <Toggle is="skip_shorts" />
          <Num is="max_video_duration" max={1440} step={15} unit={MINUTES} none="No limit" />
          <Toggle is="verify_downloads" />
        </Section>
        <Section name="checking">
          <Num is="check_interval" min={1} max={1440} step={30} unit={MINUTES} warn={n => n < 30 && 'YouTube may block UnTube for a while when it asks this often.'} />
          <Num is="check_fetch_count" min={1} max={200} step={10} unit={['video', 'videos']} />
          <Num is="latest_recover_hours" max={720} step={12} unit={['hour', 'hours']} none="Off" />
          <Toggle is="auto_pause_failed_channels" />
          {s.auto_pause_failed_channels ? <Num is="auto_pause_after" min={1} max={100} unit={['failure', 'failures']} /> : null}
        </Section>
        <Section name="speed">
          <Num is="max_concurrent" min={1} max={10} unit={['download', 'downloads']} warn={n => n > 3 && 'YouTube may block UnTube for a while with this many at once.'} />
          <Num is="download_rate_limit_kbps" max={10_000_000} step={500} unit={KBPS} none="No limit" />
          <Toggle is="quiet_hours_enabled" />
          {s.quiet_hours_enabled ? <><Time is="quiet_hours_start" /><Time is="quiet_hours_end" /></> : null}
        </Section>
        <Section name="subtitles">
          <Text is="subtitle_langs" placeholder="en" />
          <Toggle is="subtitle_backfill" />
          <MissingSubtitles />
        </Section>
        <Section name="cleaning">
          <Num is="auto_delete_days" max={3650} unit={DAYS} none="Never" />
          <Num is="smart_retention_days" max={365} unit={DAYS} none="Never" />
          {Number(s.smart_retention_days) > 0 && <Toggle is="smart_retention_protect_liked" />}
          <Num is="rejected_retention_days" max={365} unit={DAYS} none="Never" />
        </Section>
        <Storage />
        <Notify />
        <Skipped />
        <Cookies />
      </div>
      <nav class="contents" aria-label="On this page"><h2 aria-hidden="true">On this page</h2><ul>{CONTENTS.map(at => <li key={at}><a href={href({ page: 'settings', tab: 'downloads', at })}>{SECTIONS[at].title}</a></li>)}</ul></nav>
      {importing && <Import onClose={() => setImporting(false)} />}
    </div>
  )
}
