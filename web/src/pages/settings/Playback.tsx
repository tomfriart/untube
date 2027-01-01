import { saveSettings, settings } from '../../data/library'
import { rights } from '../../data/me'
import { QUALITIES } from '../../player/logic'
import { Select } from '../../ui/Select'
import { ITEMS } from './catalog'
import { Choice, Num, Pick, playable, title, Toggle } from './fields'
import { Row, Section, Setting } from './Row'
import { api } from '../../lib/api'
import { moves, seen, told } from '../../lib/network'
import { Button } from '../../ui/Button'
import { toast } from '../../ui/Toast'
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

/** What was chosen and is too much by now counts as the best there is. */
function Watching() {
  const s = settings.value, all = playable(QUALITIES), within = (q: string) => all.some(([x]) => x === q) ? q : all[1]?.[0] ?? 'original'
  return (
    <>
      <Toggle is="auto_quality" />
      {s.auto_quality !== false && <>
        <Setting is="playback_quality"><Select label={title('playback_quality')} value={within(String(s.playback_quality ?? 'original'))} options={all} onChange={playback_quality => { void saveSettings({ playback_quality }) }} /></Setting>
        <Setting is="playback_quality_mobile"><Select label={title('playback_quality_mobile')} value={s.playback_quality_mobile ? within(s.playback_quality_mobile) : ''} options={[['', msg`As on Wi-Fi`], ...all]} onChange={playback_quality_mobile => { void saveSettings({ playback_quality_mobile }) }} /></Setting>
        <Here />
      </>}
    </>
  )
}

/** What a phone or tablet counts as at this moment. One that does not know it itself can be told. */
function Here() {
  const name = msg`This network`
  if (!moves || !(told.value || seen.value)) return null
  if (told.value) return <Row title={name} text={told.value === 'wifi' ? msg`This device is on Wi-Fi.` : msg`This device is on mobile data.`} />
  if (seen.value === 'home') return <Row title={name} text={msg`The same network as UnTube, so this counts as Wi-Fi.`} />
  const known = seen.value === 'known', say = () => api('/api/me/network', { method: 'PUT', json: { wifi: !known } }).catch((e: Error) => { toast(e.message, { kind: 'error' }) })
  return <Row title={name} text={known ? msg`You said that this is Wi-Fi.` : msg`UnTube does not know this network, so it counts as mobile data.`}><Button onClick={() => { void say() }}>{known ? msg`It is not Wi-Fi` : msg`It is Wi-Fi`}</Button></Row>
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
      {rights().cinema && <Section name="intros"><Pick is="intro_skip" options={SKIPS} otherwise="5" /><Pick is="ending_skip" options={SKIPS} otherwise="5" /></Section>}
      <Section name="dearrow"><Toggle is="dearrow_enabled" />{s.dearrow_enabled && <><Toggle is="dearrow_titles" /><Toggle is="dearrow_thumbnails" /></>}</Section>
      <Section name="below"><Toggle is="comments_enabled" /></Section>
    </div></div>
  )
}
