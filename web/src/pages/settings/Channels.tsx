import { useEffect, useState } from 'preact/hooks'
import { adding } from '../../add/AddButton'
import { checkNow, removeChannel } from '../../data/actions'
import { feedAct, inFeed, saveChannel, turnInFeed } from '../../data/channels'
import { useGet, useNews } from '../../data/get'
import { channels } from '../../data/library'
import { outcome, type Question } from '../../data/questions'
import { mayCheck, me, rights } from '../../data/me'
import type { Channel } from '../../data/types'
import { api } from '../../lib/api'
import { bytes, count } from '../../lib/format'
import { plain } from '../../lib/text'
import { go, recall, route } from '../../shell/router'
import { useAct } from '../../ui/act'
import { Avatar } from '../../ui/Avatar'
import { Button, IconButton } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { Menu, type MenuItem } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { Search } from '../../ui/Search'
import { toast } from '../../ui/Toast'
import { Subscriptions } from './Backups'
import { LISTS, type SectionName } from './catalog'
import { ChannelFields } from './ChannelFields'
import { Contents } from './Contents'
import { Cleaning, GetVideos } from './Downloads'
import { QUALITIES } from './fields'
import { found, Row, Section } from './Row'
import { Skipped } from './Skipped'
import { msg, NUMBERS, said } from '../../lib/words'

const nameOf = (c: Channel) => c.name || c.id
/** The folder the server makes for a channel. */
const folder = (c: Channel) => (c.name || '').replace(/[^\p{L}\p{N} \-_]/gu, '').trim()

/** What is special about a channel, in one line. */
function summary(c: Channel, size?: number): string {
  const parts = [
    !c.enabled && msg`paused`,
    !inFeed(c) && msg`not in your feed`,
    c.download_mode === 'latest' ? msg`only the newest video` : c.max_days_old ? msg`not older than ${count(c.max_days_old, msg`day`, msg`days`)}` : msg`all videos`,
    c.quality && (QUALITIES.find(([q]) => q === c.quality)?.[1] ?? c.quality),
    c.rate_limit_kbps > 0 && msg`${c.rate_limit_kbps} KB/s`,
    c.max_video_duration != null && (c.max_video_duration > 0 ? msg`up to ${count(c.max_video_duration, msg`minute`, msg`minutes`)}` : msg`any length`),
    c.keep_last_n > 0 && msg`keeps ${c.keep_last_n}`,
    c.max_storage_gb > 0 && msg`at most ${c.max_storage_gb} GB`,
    c.auto_delete_days != null && (c.auto_delete_days > 0 ? msg`deleted after ${count(c.auto_delete_days, msg`day`, msg`days`)}` : msg`never deleted`),
    size !== undefined && bytes(size),
  ].filter(Boolean).join(', ')
  return parts[0]!.toUpperCase() + parts.slice(1)
}

function One({ c, size, open, flip }: { c: Channel; size: number | undefined; open: boolean; flip: () => void }) {
  const { act } = useAct(), name = nameOf(c)
  const test = () => act('test', msg`Could not test the connection`, async () => {
    const r = await api<{ ok: boolean; error?: string }>(`/api/channels/${encodeURIComponent(c.id)}/health`)
    if (r.ok) toast(msg`${name} can be reached`); else toast(msg`${name} cannot be reached: ${r.error ?? msg`no reason given`}`, { kind: 'error' })
  })
  const items: MenuItem[] = [
    ...(mayCheck() ? [{ label: msg`Check for new videos`, icon: 'refresh' as const, onSelect: () => { void checkNow(c) } }] : []),
    { label: msg`Test the connection`, icon: MORE.monitor_heart, onSelect: () => { void test() } },
    { label: c.enabled ? msg`Pause` : msg`Resume`, icon: c.enabled ? MORE.pause : 'play_arrow', onSelect: () => { void saveChannel(c, { enabled: !c.enabled }) } },
    { ...feedAct(c), onSelect: () => { void turnInFeed(c) } },
    { label: msg`Browse all videos`, icon: 'search', onSelect: () => go({ page: 'browse', channel: c.id }) },
    { label: msg`Remove`, icon: 'delete', danger: true, onSelect: () => { void removeChannel(c) } },
  ]
  return (
    <div class={`chan ${open ? 'open' : ''} ${found.value === c.id ? 'arrived' : ''}`} data-at={c.id} tabIndex={-1}>
      <div class="opt">
        <button type="button" class="chan-head" aria-expanded={open} onClick={flip}>
          <Avatar id={c.id} name={name} src={c.thumbnail} size={44} />
          <span class="opt-text"><strong class="chan-name">{name}</strong><span class="mut">{summary(c, size)}</span>{c.error_count > 0 && <span class="bad">{msg`Failed ${count(c.error_count, msg`time`, msg`times`)}`}{c.last_error && `: ${said(c.last_error)}`}</span>}</span>
          <Icon name="expand_more" />
        </button>
        <Menu label={name} items={items} trigger={t => <IconButton {...t} icon="more_vert" label={msg`Options for ${name}`} />} />
      </div>
      {open && <ChannelFields c={c} />}
    </div>
  )
}

/** Once people sign in, what somebody chooses for their own videos stands around their channels. */
const CONTENTS: SectionName[] = ['get', 'cleaning', 'channel_list', 'skipped', 'elsewhere']

/** What waits for an admin, and what they said. */
const Asked = ({ all }: { all: readonly Question[] }) => (
  <Section name="asked">{all.map(q => <Row key={q.id} lead={<Avatar id={q.subject} name={q.name} src={q.picture} size={40} />} title={q.older ? msg`${q.name}, all videos` : q.name} text={q.answer ? outcome(q) : msg`Waiting for an answer`} />)}</Section>
)

export function Channels() {
  const { asks } = rights(), asked = useGet<Question[]>(asks ? '/api/me/requests' : null)
  useNews(asked, 'asked')
  const mine = asked.data.value ?? []
  const several = !!me.value, sizes = useGet<Record<string, number>>('/api/storage').data.value, [q, setQ] = useState(''), [open, setOpen] = useState('')
  const at = route.value.page === 'settings' ? route.value.at : undefined
  useEffect(() => { if (at && recall('jumped') !== at) { setQ(''); setOpen(at) } }, [at])
  const all = channels.value.filter(c => c.id !== 'uncategorized').sort((a, b) => Number(b.error_count > 0) - Number(a.error_count > 0) || nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }))
  const shown = all.filter(c => plain(nameOf(c)).includes(plain(q.trim())))
  return (
    <div class="two"><div class="two-main">
      {mine.length > 0 && <Asked all={mine} />}
      {several && <><GetVideos /><Cleaning /></>}
      <Section name="channel_list" {...(all.length > 0 && { note: all.length.toLocaleString(NUMBERS) })} acts={<Button icon="add" onClick={() => { adding.value = 'channel' }}>{msg`Add channel`}</Button>}>
        {all.length > 0 && <div class="opt full"><Search label={msg`Find a channel`} value={q} onChange={setQ} wait={60} /></div>}
        {!shown.length && <div class="opt"><p class="opt-text mut">{all.length ? msg`No channel matches` : msg`No channels yet. Add one and its new videos are downloaded by themselves.`}</p></div>}
        {shown.map(c => <One key={c.id} c={c} size={sizes?.[folder(c)]} open={open === c.id} flip={() => setOpen(open === c.id ? '' : c.id)} />)}
      </Section>
      {several && <><Skipped />{!asks && <Section name="elsewhere"><Subscriptions /></Section>}</>}
    </div>{several && <Contents of={[...(mine.length ? ['asked' as const] : []), ...CONTENTS.filter(c => !asks || !LISTS.includes(c))]} />}</div>
  )
}
