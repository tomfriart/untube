/** Everything one channel can have for itself. */
import { inFeed, saveChannel } from '../../data/channels'
import { useGet } from '../../data/get'
import { settings } from '../../data/library'
import { me, rights } from '../../data/me'
import type { Channel, Tag } from '../../data/types'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Amount } from '../../ui/Amount'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { CHANNEL_ITEMS, channelItem, type ChannelItem } from './catalog'
import { DAYS, GB, KBPS, MINUTES, qualities, within } from './fields'
import { Row } from './Row'
import { msg } from '../../lib/words'

const SPEEDS = [.5, .75, 1, 1.25, 1.5, 1.75, 2].map(n => [String(n), n === 1 ? msg`Normal` : `${n}×`] as const)
/** Nothing when it is not for this person. */
function Field({ is, children, wide, text }: { is: ChannelItem; children: preact.ComponentChildren; wide?: boolean; text?: string | false }) {
  const i = channelItem(is, { ...rights(), shorts: settings.value.skip_shorts === false })
  return i ? <Row title={i.title} text={text || i.text} {...(wide && { wide })}>{children}</Row> : null
}
/** What a channel follows when it has nothing of its own. */
const general = (value: string) => `${me.value ? msg`As for all channels` : msg`As in Downloads`} (${value})`

interface OwnProps { is: 'max_video_duration' | 'auto_delete_days'; value: number | null; max: number; step: number; unit: [string, string]; none: string; first: number; save: (n: number | null) => void }
/** Follows the other channels, has no limit, or its own. */
function Own({ is, value, max, step, unit, none, first, save }: OwnProps) {
  const label = CHANNEL_ITEMS[is].title, usual = Number(settings.value[is]) || 0
  const options = [['', general(usual ? count(usual, ...unit) : none)], ['0', none], ['own', msg`Its own`]] as const
  return (
    <div class="opt-acts">
      {value !== null && value > 0 && <Amount label={label} value={value} min={1} max={max} step={step} unit={unit} onChange={save} />}
      <Select label={label} value={value == null ? '' : value > 0 ? 'own' : '0'} options={options} onChange={v => save(v === '' ? null : v === '0' ? 0 : usual || first)} />
    </div>
  )
}

function Tags({ id }: { id: string }) {
  const all = useGet<Tag[]>('/api/tags'), path = `/api/channels/${encodeURIComponent(id)}/tags`, mine = useGet<Tag[]>(path), { act, busy } = useAct(mine.reload)
  const on = new Set(mine.data.value?.map(t => t.id)), tags = all.data.value
  if (!tags || !mine.data.value) return <p class="mut">{all.state.value === 'failed' || mine.state.value === 'failed' ? msg`The tags could not be loaded.` : msg`Loading`}</p>
  if (!tags.length) return <Button icon="add" href={href({ page: 'settings', tab: 'tags' })}>{msg`Make a tag`}</Button>
  const flip = (t: Tag) => { void act(String(t.id), msg`Not saved`, () => on.has(t.id) ? api(`${path}/${t.id}`, { method: 'DELETE' }) : api(path, { method: 'POST', json: { tag_id: t.id } })) }
  return <div class="chips" role="group" aria-label={msg`Tags`}>{tags.map(t => <button key={t.id} type="button" class="chip" aria-pressed={on.has(t.id)} disabled={busy(String(t.id))} onClick={() => flip(t)}><i class="spot" style={{ background: t.color }} />{t.name}</button>)}</div>
}

export function ChannelFields({ c }: { c: Channel }) {
  const save = (patch: Partial<Channel>) => { void saveChannel(c, patch) }
  const { all: older, asks } = rights(), latest = c.download_mode === 'latest', stuck = !older && !asks
  const all = qualities(), usual = within(settings.value.quality)
  const number = (is: 'max_days_old' | 'rate_limit_kbps' | 'keep_last_n' | 'max_storage_gb', max: number, step: number, unit: [string, string], none: string) => <Field is={is}><Amount label={CHANNEL_ITEMS[is].title} value={c[is] || 0} max={max} step={step} unit={unit} none={none} onChange={n => save({ [is]: n })} /></Field>
  return (
    <div class="chan-more">
      <Field is="enabled"><Switch label={CHANNEL_ITEMS.enabled.title} checked={!!c.enabled} onChange={enabled => save({ enabled })} /></Field>
      <Field is="in_feed"><Switch label={CHANNEL_ITEMS.in_feed.title} checked={inFeed(c)} onChange={in_feed => save({ in_feed })} /></Field>
      {!(latest && stuck) && <Field is="download_mode" text={stuck && msg`Only an admin can choose all videos again.`}><ButtonGroup label={CHANNEL_ITEMS.download_mode.title} value={c.download_mode || 'all'} options={[['all', msg`All`], ['latest', msg`Newest`]]} onChange={download_mode => save({ download_mode })} /></Field>}
      {!latest && number('max_days_old', 36500, 7, DAYS, msg`Any age`)}
      <Field is="max_video_duration"><Own is="max_video_duration" value={c.max_video_duration ?? null} max={100000} step={15} unit={MINUTES} none={msg`No limit`} first={60} save={n => save({ max_video_duration: n })} /></Field>
      <Field is="skip_shorts"><Switch label={CHANNEL_ITEMS.skip_shorts.title} checked={!!c.skip_shorts} onChange={skip_shorts => save({ skip_shorts })} /></Field>
      <Field is="quality"><Select label={CHANNEL_ITEMS.quality.title} value={within(c.quality)} options={[['', general(all.find(([q]) => q === usual)?.[1] ?? usual)], ...all]} onChange={quality => save({ quality })} /></Field>
      {number('rate_limit_kbps', 10_000_000, 500, KBPS, me.value ? msg`As for all downloads` : msg`As in Downloads`)}
      {number('keep_last_n', 100_000, 5, [msg`video`, msg`videos`], msg`All`)}
      {number('max_storage_gb', 100_000, .5, GB, msg`No limit`)}
      <Field is="auto_delete_days"><Own is="auto_delete_days" value={c.auto_delete_days ?? null} max={36500} step={1} unit={DAYS} none={msg`Never`} first={30} save={n => save({ auto_delete_days: n })} /></Field>
      <Field is="playback_speed"><Select label={CHANNEL_ITEMS.playback_speed.title} value={String(c.playback_speed || 1)} options={SPEEDS} onChange={v => save({ playback_speed: Number(v) })} /></Field>
      <Field is="notify"><Switch label={CHANNEL_ITEMS.notify.title} checked={!!c.notify} onChange={notify => save({ notify })} /></Field>
      <Field is="tags" wide><Tags id={c.id} /></Field>
      <Field is="url" wide><TextField type="url" label={CHANNEL_ITEMS.url.title} value={c.url ?? ''} onChange={url => { if (url) save({ url }) }} /></Field>
    </div>
  )
}
