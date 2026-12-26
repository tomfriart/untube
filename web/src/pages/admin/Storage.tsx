/** What everything takes: a part for each, what several have, and the bin. */
import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import type { Card } from '../../data/me'
import { bytes, count } from '../../lib/format'
import { phone } from '../../lib/screen'
import { Button } from '../../ui/Button'
import { tintOf } from '../../ui/Face'
import { Loaded } from '../../ui/Loaded'
import { Table } from '../../ui/Table'
import { DAYS, GB, Num, Toggle } from '../settings/fields'
import { Marked, Section, Setting } from '../settings/Row'
import { FAR, Free, Storage as Files } from '../settings/Storage'
import { Bin, Picture } from './Bin'
import { msg } from '../../lib/words'

interface Shared { id: string; title: string; channel: string; size: number; people: number }
interface Stored { free: number; total: number; days_until_full: number | null; people: (Card & { bytes: number })[]; bin: { bytes: number; videos: number }; /** What copies would have cost. */ saved: number; several: Shared[] }

const size = (n: number) => n ? bytes(n) : '0 GB', people = (n: number) => count(n, msg`person`, msg`people`)

function Uses({ s }: { s: Stored }) {
  const parts = [...s.people.map(p => ({ key: String(p.id), name: p.name, bytes: p.bytes, part: String(tintOf(p)) })), ...(s.bin.bytes ? [{ key: 'bin', name: msg`Bin`, bytes: s.bin.bytes, part: 'bin' }] : [])], all = parts.reduce((n, p) => n + p.bytes, 0)
  const says = parts.map(p => `${p.key === 'bin' ? 'bin' : p.name} ${size(p.bytes)}`).join(', '), full = s.days_until_full
  return (
    <Marked name="storage" class="panel">
      <div class="uses">
        <h2>{all ? msg`${bytes(all)} of videos` : msg`No videos yet`}</h2>
        {all > 0 && <>
          <div class="shares" role="img" aria-label={says}>{parts.filter(p => p.bytes).map(p => <i key={p.key} data-part={p.part} style={{ flexGrow: +(p.bytes / all).toPrecision(6) }}>{p.key !== 'bin' && <b>{[...p.name][0]?.toUpperCase()}</b>}</i>)}</div>
          <ul class="legend">{parts.map(p => <li key={p.key}><i data-part={p.part} />{p.name}<span class="mut">{size(p.bytes)}</span></li>)}</ul>
        </>}
      </div>
      <div class="saved">
        {s.saved > 0 && <><strong>{bytes(s.saved)}{' '}{msg`saved`}</strong><p class="mut">{msg`because every video is stored once`}</p></>}
        {s.total > 0 && <p class="mut">{bytes(s.free)}{' '}{msg`free of ${bytes(s.total)}.`}{full != null && full < FAR && msg` At this pace it is full in about ${count(full, ...DAYS)}.`}</p>}
      </div>
    </Marked>
  )
}

const PRIVATE = msg`Names stay private`, COLUMNS = [[msg`Video`, 62], [msg`Who has it`, 20], [msg`Size`, 18]] as const
const FIRST = 5
function Several({ videos: found }: { videos: Shared[] }) {
  const [all, setAll] = useState(false), videos = all ? found : found.slice(0, FIRST), more = videos.length < found.length
  return <Section name="several_have" bare={!phone.value} {...(phone.value ? { note: PRIVATE } : { acts: <span class="mut">{PRIVATE}</span> })}>
    {phone.value ? videos.map(v => <div key={v.id} class="opt led"><Picture of={v} /><div class="opt-text"><strong>{v.title}</strong><p class="mut">{v.channel}, {people(v.people)}, {bytes(v.size)}</p></div></div>)
      : <Table label={msg`Videos that several people have`} columns={COLUMNS}>{videos.map(v => <tr key={v.id}><th scope="row"><div class="with"><Picture of={v} /><div><strong>{v.title}</strong><span class="mut">{v.channel}</span></div></div></th><td>{people(v.people)}</td><td>{bytes(v.size)}</td></tr>)}</Table>}
    {more && <Button class="show-all" onClick={() => setAll(true)}>{msg`Show all ${found.length}`}</Button>}
  </Section>
}

export function Storage() {
  const got = useGet<Stored>('/api/admin/storage'), [inside, setInside] = useState(false), s = got.data.value, n = s?.bin.videos ?? 0
  return (
    <div class="two">
      <div class={`two-main ${s?.several.length ? 'with-list' : ''}`}>
        <Loaded got={got} what={msg`Storage`}>{s => <><Uses s={s} />{s.several.length > 0 && <Several videos={s.several} />}</>}</Loaded>
        <Section name="bin_rules">
          <Setting is="the_bin" text={!s ? '' : n ? msg`${count(n, msg`video`, msg`videos`)} nobody has any more` : msg`Empty`}><Button disabled={!n} onClick={() => setInside(true)}>{msg`Look inside`}</Button></Setting>
          <Num is="bin_days" max={3650} unit={DAYS} none={msg`At once`} />
          <Free />
          <Num is="space_new" max={100_000} step={5} unit={GB} none={msg`No limit`} />
          <Toggle is="take_turns" />
        </Section>
        <Files />
      </div>
      {inside && <Bin changed={got.reload} onClose={() => setInside(false)} />}
    </div>
  )
}
