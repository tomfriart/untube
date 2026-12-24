import { useGet } from '../../data/get'
import { saveSettings, settings } from '../../data/library'
import { watchTime } from '../../lib/format'
import { QUALITIES } from '../../player/logic'
import { Select } from '../../ui/Select'
import { ITEMS } from './catalog'
import { Choice, Num, playable, title, Toggle } from './fields'
import { Section, Setting } from './Row'

const KINDS = [['sponsor', 'Sponsor'], ['selfpromo', 'Self-promotion'], ['interaction', 'Interaction'], ['intro', 'Intro'], ['outro', 'Outro'], ['music_offtopic', 'Non-music']] as const

function Kinds() {
  const now = settings.value.sponsorblock_categories ?? '', on = Array.isArray(now) ? now : now.split(',').filter(Boolean)
  // Without any the server would go back to its own three, so the last one stays.
  const flip = (k: string) => { const next = on.includes(k) ? on.filter(x => x !== k) : [...on, k]; if (next.length) void saveSettings({ sponsorblock_categories: next.join(',') }) }
  return (
    <Setting is="sponsorblock_categories" text="At least one." wide>
      <div class="chips" role="group" aria-label={ITEMS.sponsorblock_categories.title}>{KINDS.map(([k, name]) => <button key={k} type="button" class="chip" aria-pressed={on.includes(k)} onClick={() => flip(k)}>{name}</button>)}</div>
    </Setting>
  )
}

interface Watched { today: number; this_week: number; this_month: number; all_time: number }
function WatchTime() {
  const t = useGet<Watched>('/api/watch-stats').data.value
  return <dl class="figures">{([['Today', t?.today], ['This week', t?.this_week], ['This month', t?.this_month], ['In all', t?.all_time]] as const).map(([name, s]) => <div key={name} class={t ? '' : 'wait'}><dt class="mut">{name}</dt><dd>{t ? watchTime(s) : '–'}</dd></div>)}</dl>
}

/** What was chosen and is too much by now counts as the best there is. */
function Watching() {
  const all = playable(QUALITIES), now = String(settings.value.playback_quality ?? 'original')
  return <Setting is="playback_quality"><Select label={title('playback_quality')} value={all.some(([q]) => q === now) ? now : all[1]?.[0] ?? 'original'} options={all} onChange={playback_quality => { void saveSettings({ playback_quality }) }} /></Setting>
}

export function Playback() {
  const s = settings.value
  return (
    <div class="two"><div class="two-main">
      <Section name="player">
        <Choice is="player_mode" otherwise="custom" options={[['custom', 'UnTube'], ['default', 'Browser']]} />
        <Watching />
        <Toggle is="player_rounded" />
        <Toggle is="autoplay" />
        <Toggle is="loop_video" />
        <Num is="playlist_countdown" max={30} unit={['second', 'seconds']} none="None" />
      </Section>
      <Section name="captions">
        <Choice is="subtitle_size" options={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} />
        <Choice is="subtitle_bg" options={[['none', 'None'], ['semi', 'See-through'], ['solid', 'Solid']]} />
      </Section>
      <Section name="sponsors"><Toggle is="sponsorblock_enabled" />{s.sponsorblock_enabled && <Kinds />}</Section>
      <Section name="dearrow"><Toggle is="dearrow_enabled" />{s.dearrow_enabled && <><Toggle is="dearrow_titles" /><Toggle is="dearrow_thumbnails" /></>}</Section>
      <Section name="below"><Toggle is="comments_enabled" /></Section>
      <Section name="watch_time"><WatchTime /></Section>
    </div></div>
  )
}
