/** What a child can watch: for each channel all at once, or only what a grown-up looked at. */
import { useState } from 'preact/hooks'
import { settings } from '../../data/library'
import { rights } from '../../data/me'
import { count } from '../../lib/format'
import { go, href } from '../../shell/router'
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
import { Switch } from '../../ui/Switch'
import { CHANNEL_ITEMS } from '../settings/catalog'
import { Row, Section } from '../settings/Row'
import type { Child, Given } from './Child'
import { Pick, type ToPick } from './Pick'
import { msg, NUMBERS } from '../../lib/words'

export type How = Given['how']
const WAYS = [['no', msg`Not shown`], ['all', msg`All at once`], ['first', msg`I look first`], ['only', msg`Only what I pick`]] as const
const VIDEOS: [string, string] = [msg`video`, msg`videos`], GB: [string, string] = ['GB', 'GB']
/** Saves with the address of a channel; the server answers with the whole child. */
type Send = (c: Given, patch: Partial<Given>, method: string, json?: object, more?: string) => Promise<void>

export function Channels({ child, save, reload }: { child: Child; save: (patch: Partial<Child>, send: () => Promise<Child>) => Promise<void>; reload: () => Promise<unknown> }) {
  const { name, channels, space } = child, at = `/api/children/${child.id}`, { act, busy } = useAct()
  const [picking, setPicking] = useState<{ c: Given; videos: ToPick[] }>(), [options, setOptions] = useState(''), [adding, setAdding] = useState(false)
  const send: Send = (c, patch, method, json, more = '') => save({ channels: channels.map(o => o.id === c.id ? { ...o, ...patch } : o) }, () => api<Child>(`${at}/channels/${encodeURIComponent(c.id)}${more}`, { method, ...(json && { json }) }))
  const pick = (c: Given, none?: () => void) => act(c.id, msg`Not loaded`, async () => {
    const videos = await api<ToPick[]>(`${at}/channels/${encodeURIComponent(c.id)}/videos`)
    if (videos.length || !none) setPicking({ c, videos }); else none()
  })
  const choose = async (c: Given, how: How) => {
    if (how === 'all') return send(c, { how }, 'PUT', { how })
    if (how === 'no') {
      const lost = (c.how === 'first' || c.how === 'only') && c.videos > 0
      if (!lost || await confirm({ title: msg`Not show ${c.name} any more?`, text: msg`${name} loses the ${count(c.videos, ...VIDEOS)} you chose.`, action: msg`Not shown` })) await send(c, { how }, 'DELETE')
      return undefined
    }
    if (how === 'only') { await send(c, { how, ...(c.how === 'no' && { videos: 0 }) }, 'PUT', { how }); if (c.how === 'no') go(pageOf(c)); return undefined }
    // What the child has stays; only for a new channel one picks from what is there.
    if (c.how !== 'no') return send(c, { how }, 'PUT', { how })
    return pick(c, () => { void send(c, { how }, 'PUT', { how, videos: [] }) })
  }
  const picked = ({ c }: { c: Given }, videos: string[]) => {
    setPicking(undefined); setOptions('')
    void (c.how === 'no' ? send(c, { how: 'first' }, 'PUT', { how: 'first', videos }) : send(c, {}, 'PUT', { videos }, '/videos'))
  }
  const open = channels.find(c => c.id === options), pageOf = (c: Pick<Given, 'id'>) => ({ page: 'child' as const, id: String(child.id), channel: c.id })
  return (
    <Section title={msg`What ${name} can watch`} note={channels.length ? msg`${channels.filter(c => c.how !== 'no').length} of ${count(channels.length, msg`channel`, msg`channels`)}` : ''}>
      {space.full && <Row title={msg`${name}’s space is full`} text={msg`${space.most.toLocaleString(NUMBERS)} GB. New videos do not come until there is room. Keep fewer of a channel${rights().admin ? msg`, or give more.` : msg`. An admin can give more.`}`}>{rights().admin && <Button href={href({ page: 'admin', tab: 'people', at: String(child.id) })}>{msg`Give more`}</Button>}</Row>}
      {channels.map(c => (
        <div key={c.id} class="opt channel-way">
          <Avatar id={c.id} name={c.name} src={c.thumbnail} size={44} />
          <div class="opt-text"><strong>{c.name}</strong><p class="mut">{count(c.videos, ...VIDEOS)}{!!c.keep_last_n && msg`, keeps ${c.keep_last_n.toLocaleString(NUMBERS)}`}</p></div>
          <div class="way-acts">
          <Select label={c.name} value={c.how} options={WAYS} disabled={busy(c.id)} onChange={how => { void choose(c, how as How) }} />
          {c.how !== 'no' && <IconButton icon="more_vert" label={msg`Options for ${c.name}`} onClick={() => setOptions(c.id)} />}
          </div>
        </div>
      ))}
      {!channels.length && <Row title={msg`No channels yet`} text={msg`Add channels to your own list first. Then you can choose from them here.`} />}
      {!rights().asks && <Row title={msg`A channel for ${name} alone`} text={msg`One that does not stand in your own list. You pick the videos.`}><Button icon="add" onClick={() => setAdding(true)}>{msg`Add a channel`}</Button></Row>}
      <a class="opt to-singles" href={href({ page: 'child', id: String(child.id), videos: true })}><div class="opt-text"><strong>{msg`Single videos`}</strong><p class="mut">{child.singles ? count(child.singles, ...VIDEOS) : msg`None yet`}</p></div><Icon name={MORE.chevron_right} size={22} /></a>
      {open && !picking && <Options c={open} name={name} send={send} page={open.how === 'only' ? href(pageOf(open)) : undefined} puts={href({ ...pageOf(open), videos: true })} onPick={() => { void pick(open) }} busy={busy(open.id)} onClose={() => setOptions('')} />}
      {picking && <Pick child={child} channel={picking.c.name} videos={picking.videos} onClose={() => setPicking(undefined)} onDone={videos => picked(picking, videos)} />}
      {adding && <Alone child={child} onClose={() => setAdding(false)} onDone={async id => { await reload(); setAdding(false); go(pageOf({ id })) }} />}
    </Section>
  )
}

/** A channel that nobody but the child has. */
function Alone({ child, onDone, onClose }: { child: Child; onDone: (id: string) => Promise<void>; onClose: () => void }) {
  const [url, setUrl] = useState(''), [why, setWhy] = useState(''), [busy, setBusy] = useState(false)
  const add = async (e: SubmitEvent) => {
    e.preventDefault(); if (!url.trim() || busy) return
    setBusy(true); setWhy('')
    try { await onDone((await api<{ channel: string }>(`/api/children/${child.id}/channels`, { method: 'POST', json: { url: url.trim() } })).channel) } catch (e) { setWhy((e as Error).message); setBusy(false) }
  }
  return (
    <Dialog open title={msg`A channel for ${child.name}`} onClose={onClose}>
      <form onSubmit={add}>
        <label class="stack"><span class="lbl">{msg`Link to the channel`}</span><input class="field" data-first inputMode="url" autocapitalize="none" autocomplete="off" spellcheck={false} placeholder="https://www.youtube.com/@" value={url} onInput={e => setUrl(e.currentTarget.value)} /></label>
        <p class="mut after">{msg`${child.name} only gets the videos you pick. They take room of ${child.name}.`}</p>
        {why && <p class="bad" role="alert">{why}</p>}
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!url.trim()}>{msg`Add`}</Button></div>
      </form>
    </Dialog>
  )
}

function Options({ c, name, send, page, puts, onPick, busy, onClose }: { c: Given; name: string; send: Send; /** Where one picks from everything on YouTube. */ page: string | undefined; /** Where one puts other videos in it. */ puts: string; onPick: () => void; busy: boolean; onClose: () => void }) {
  const save = (patch: Partial<Given>) => { void send(c, patch, 'PUT', patch, '/options') }
  return (
    <Dialog open title={c.name} onClose={onClose}>
      <div class="opts">
        <Row title={msg`Videos`} text={msg`Which ones ${name} has.`}>{page ? <Button href={page}>{msg`Choose videos`}</Button> : <Button busy={busy} onClick={onPick}>{msg`Choose videos`}</Button>}</Row>
        <Row title={msg`Single videos`} text={msg`Videos from elsewhere that you put in this channel.`}><Button href={puts}>{msg`Add videos`}</Button></Row>
        <Row title={msg`Keep the newest`} text={msg`Older ones go, once a day.`}><Amount label={msg`Keep the newest`} value={c.keep_last_n ?? 0} max={100_000} step={5} unit={VIDEOS} none={msg`All`} onChange={keep_last_n => save({ keep_last_n })} /></Row>
        <Row title={msg`Most space`} text={msg`The oldest go when it takes more.`}><Amount label={msg`Most space`} value={c.max_storage_gb ?? 0} max={100_000} step={1} unit={GB} none={msg`No limit`} onChange={max_storage_gb => save({ max_storage_gb })} /></Row>
        {c.how !== 'only' && settings.value.skip_shorts === false && <Row title={CHANNEL_ITEMS.skip_shorts.title} text={msg`Its short vertical videos do not come by themselves.`}><Switch label={CHANNEL_ITEMS.skip_shorts.title} checked={!!c.skip_shorts} onChange={skip_shorts => save({ skip_shorts })} /></Row>}
      </div>
      <div class="dlg-acts"><Button kind="fill" onClick={onClose}>{msg`Done`}</Button></div>
    </Dialog>
  )
}
