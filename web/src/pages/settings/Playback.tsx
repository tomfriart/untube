import { useGet } from '../../data/get'
import { saveSettings, settings } from '../../data/library'
import { rights } from '../../data/me'
import { watchTime } from '../../lib/format'
import { QUALITIES } from '../../player/logic'
import { Select } from '../../ui/Select'
import { ITEMS } from './catalog'
import { Choice, Num, Pick, playable, title, Toggle } from './fields'
import { Section, Setting } from './Row'
import { msg } from '../../lib/words'

const KINDS = [['sponsor', msg`Sponsor`], ['selfpromo', msg`Self-promotion`], ['interaction', msg`Interaction`], ['intro', msg`Intro`], ['outro', msg`Outro`], ['music_offtopic', msg`Non-music`]] as const

function Kinds() {
  const now = settings.value.sponsorblock_categories ?? '', on = Array.isArray(now) ? now : now.split(',').filter(Boolean)
  // Without any the server would go back to its own three, so the last one stays.
  const flip = (k: string) => { const next = on.includes(k) ? on.filter(x => x !== k) : [...on, k]; if (next.length) void saveSettings({ sponsorblock_categories: next.join(',') }) }
  return (
    <Setting is="sponsorblock_categories" text={msg`At least one.`} wide>
      <div class="chips" role="group" aria-label={ITEMS.sponsorblock_categories.title}>{KINDS.map(([k, name]) => <button key={k} type="button" class="chip" aria-pressed={on.includes(k)} onClick={() => flip(k)}>{name}</button>)}</div>
    </Setting>
  )
}

const SKIPS: [string, string][] = [['5', msg`After 5 seconds`], ['3', msg`After 3 seconds`], ['now', msg`At once`], ['button', msg`Only a button`], ['off', msg`Off`]]

interface Watched { today: number; this_week: number; this_month: number; all_time: number }
function WatchTime() {
  const t = useGet<Watched>('/api/watch-stats').data.value
  return <dl class="figures">{([[msg`Today`, t?.today], [msg`This week`, t?.this_week], [msg`This month`, t?.this_month], [msg`In all`, t?.all_time]] as const).map(([name, s]) => <div key={name} class={t ? '' : 'wait'}><dt class="mut">{name}</dt><dd>{t ? watchTime(s) : '–'}</dd></div>)}</dl>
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
        <Choice is="player_mode" otherwise="custom" options={[['custom', 'UnTube'], ['default', msg`Browser`]]} />
        <Watching />
        <Toggle is="player_rounded" />
        <Toggle is="autoplay" />
        <Toggle is="loop_video" />
        <Num is="playlist_countdown" max={30} unit={[msg`second`, msg`seconds`]} none={msg`None`} />
      </Section>
      <Section name="captions">
        <Choice is="subtitle_size" options={[['small', msg`Small`], ['medium', msg`Medium`], ['large', msg`Large`]]} />
        <Choice is="subtitle_bg" options={[['none', msg`None`], ['semi', msg`See-through`], ['solid', msg`Solid`]]} />
      </Section>
      <Section name="sponsors"><Toggle is="sponsorblock_enabled" />{s.sponsorblock_enabled && <Kinds />}</Section>
      {rights().all && <Section name="intros"><Pick is="intro_skip" options={SKIPS} otherwise="5" /><Pick is="ending_skip" options={SKIPS} otherwise="5" /></Section>}
      <Section name="dearrow"><Toggle is="dearrow_enabled" />{s.dearrow_enabled && <><Toggle is="dearrow_titles" /><Toggle is="dearrow_thumbnails" /></>}</Section>
      <Section name="below"><Toggle is="comments_enabled" /></Section>
      <Section name="watch_time"><WatchTime /></Section>
    </div></div>
  )
}
