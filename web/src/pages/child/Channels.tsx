/** What a child can watch: for each channel all at once, or only what a grown-up looked at. */
import { useState } from 'preact/hooks'
import { rights } from '../../data/me'
import { count } from '../../lib/format'
import { href } from '../../shell/router'
import { useAct } from '../../ui/act'
import { api } from '../../lib/api'
import { Amount } from '../../ui/Amount'
import { Avatar } from '../../ui/Avatar'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Row, Section } from '../settings/Row'
import type { Child, Given } from './Child'
import { Pick, type ToPick } from './Pick'

export type How = Given['how']
const WAYS = [['no', 'Not shown'], ['all', 'All at once'], ['first', 'I look first']] as const
const VIDEOS: [string, string] = ['video', 'videos'], GB: [string, string] = ['GB', 'GB']
/** Saves with the address of a channel; the server answers with the whole child. */
type Send = (c: Given, patch: Partial<Given>, method: string, json?: object, more?: string) => Promise<void>

export function Channels({ child, save }: { child: Child; save: (patch: Partial<Child>, send: () => Promise<Child>) => Promise<void> }) {
  const { name, channels, space } = child, at = `/api/children/${child.id}`, { act, busy } = useAct()
  const [picking, setPicking] = useState<{ c: Given; videos: ToPick[] }>(), [options, setOptions] = useState('')
  const send: Send = (c, patch, method, json, more = '') => save({ channels: channels.map(o => o.id === c.id ? { ...o, ...patch } : o) }, () => api<Child>(`${at}/channels/${encodeURIComponent(c.id)}${more}`, { method, ...(json && { json }) }))
  const pick = (c: Given, none?: () => void) => act(c.id, 'Not loaded', async () => {
    const videos = await api<ToPick[]>(`${at}/channels/${encodeURIComponent(c.id)}/videos`)
    if (videos.length || !none) setPicking({ c, videos }); else none()
  })
  const choose = async (c: Given, how: How) => {
    if (how === 'all') return send(c, { how }, 'PUT', { how })
    if (how === 'no') {
      const lost = c.how === 'first' && c.videos > 0
      if (!lost || await confirm({ title: `Not show ${c.name} any more?`, text: `${name} loses the ${count(c.videos, ...VIDEOS)} you chose.`, action: 'Not shown' })) await send(c, { how }, 'DELETE')
      return undefined
    }
    // What the child has stays; only for a new channel one picks from what is there.
    if (c.how === 'all') return send(c, { how }, 'PUT', { how })
    return pick(c, () => { void send(c, { how }, 'PUT', { how, videos: [] }) })
  }
  const picked = ({ c }: { c: Given }, videos: string[]) => {
    setPicking(undefined); setOptions('')
    void (c.how === 'no' ? send(c, { how: 'first' }, 'PUT', { how: 'first', videos }) : send(c, {}, 'PUT', { videos }, '/videos'))
  }
  const open = channels.find(c => c.id === options)
  return (
    <Section title={`What ${name} can watch`} note={channels.length ? `${channels.filter(c => c.how !== 'no').length} of ${count(channels.length, 'channel', 'channels')}` : ''}>
      {space.full && <Row title={`${name}’s space is full`} text={`${space.most.toLocaleString('en')} GB. New videos do not come until there is room. Keep fewer of a channel${rights().admin ? ', or give more.' : '. An admin can give more.'}`}>{rights().admin && <Button href={href({ page: 'admin', tab: 'people', at: String(child.id) })}>Give more</Button>}</Row>}
      {channels.map(c => (
        <div key={c.id} class="opt channel-way">
          <Avatar id={c.id} name={c.name} src={c.thumbnail} size={44} />
          <div class="opt-text"><strong>{c.name}</strong><p class="mut">{count(c.videos, ...VIDEOS)}{!!c.keep_last_n && `, keeps ${c.keep_last_n.toLocaleString('en')}`}</p></div>
          <Select label={c.name} value={c.how} options={WAYS} disabled={busy(c.id)} onChange={how => { void choose(c, how as How) }} />
          {c.how !== 'no' && <IconButton icon="more_vert" label={`Options for ${c.name}`} onClick={() => setOptions(c.id)} />}
        </div>
      ))}
      {!channels.length && <Row title="No channels yet" text="Add channels to your own list first. Then you can choose from them here." />}
      <a class="opt to-singles" href={href({ page: 'child', id: String(child.id), videos: true })}><div class="opt-text"><strong>Single videos</strong><p class="mut">{child.singles ? count(child.singles, ...VIDEOS) : 'None yet'}</p></div><Icon name={MORE.chevron_right} size={22} /></a>
      {open && !picking && <Options c={open} name={name} send={send} onPick={() => { void pick(open) }} busy={busy(open.id)} onClose={() => setOptions('')} />}
      {picking && <Pick child={child} channel={picking.c.name} videos={picking.videos} onClose={() => setPicking(undefined)} onDone={videos => picked(picking, videos)} />}
    </Section>
  )
}

function Options({ c, name, send, onPick, busy, onClose }: { c: Given; name: string; send: Send; onPick: () => void; busy: boolean; onClose: () => void }) {
  const save = (patch: Partial<Given>) => { void send(c, patch, 'PUT', patch, '/options') }
  return (
    <Dialog open title={c.name} onClose={onClose}>
      <div class="opts">
        <Row title="Videos" text={`Which ones ${name} has.`}><Button busy={busy} onClick={onPick}>Choose videos</Button></Row>
        <Row title="Keep the newest" text="Older ones go, once a day."><Amount label="Keep the newest" value={c.keep_last_n ?? 0} max={100_000} step={5} unit={VIDEOS} none="All" onChange={keep_last_n => save({ keep_last_n })} /></Row>
        <Row title="Most space" text="The oldest go when it takes more."><Amount label="Most space" value={c.max_storage_gb ?? 0} max={100_000} step={1} unit={GB} none="No limit" onChange={max_storage_gb => save({ max_storage_gb })} /></Row>
      </div>
      <div class="dlg-acts"><Button kind="fill" onClick={onClose}>Done</Button></div>
    </Dialog>
  )
}
