import { useState } from 'preact/hooks'
import { createPlaylist } from '../data/actions'
import { refreshNow } from '../data/sync'
import type { Channel } from '../data/types'
import { api } from '../lib/api'
import { go } from '../shell/router'
import { Amount } from '../ui/Amount'
import { Button } from '../ui/Button'
import { ButtonGroup } from '../ui/ButtonGroup'
import { Dialog } from '../ui/Dialog'
import { toast } from '../ui/Toast'
import { adding } from './AddButton'
import { readLink } from './link'

const close = () => { adding.value = '' }
export const AddDialog = () => adding.value === 'playlist' ? <NewPlaylist /> : <AddLink />

const HINTS = {
  channel: { none: 'Paste the link of a channel, or a name such as @slowrails.', other: 'This is not a YouTube link to a channel.', playlist: 'This is a link to a playlist, not to a channel.', video: 'This is a link to a single video.', channel: 'Its new videos are downloaded by themselves from now on.' },
  video: { none: 'Paste the link of a video on YouTube.', other: 'This is not a YouTube link to a video.', playlist: 'This is a link to a playlist, not to a video.', video: 'It is downloaded right away.', channel: 'This is a link to a channel.' },
}
function AddLink() {
  const what = adding.value === 'video' ? 'video' : 'channel', other = what === 'video' ? 'channel' : 'video'
  const [text, setText] = useState(''), [mode, setMode] = useState<'all' | 'latest'>('all'), [days, setDays] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const link = readLink(text), right = link.kind === what
  const add = async (e: Event) => {
    e.preventDefault()
    if (busy || !right || !('url' in link)) return
    setBusy(true); setError('')
    try {
      if (what === 'video') {
        const d = await api<{ title?: string }>('/api/downloads/oneoff', { method: 'POST', json: { url: link.url } })
        toast(`Download started${d.title ? `: ${d.title}` : ''}`)
      } else {
        const c = await api<Channel>('/api/channels', { method: 'POST', json: { url: link.url, download_mode: mode, max_days_old: mode === 'all' ? days : 0 } })
        toast(`${c.name || 'Channel'} added`, { action: ['Open', () => go({ page: 'feed', channel: c.id })] })
      }
      refreshNow()
      close()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Dialog open title={what === 'video' ? 'Download a video' : 'Add a channel'} onClose={close}>
      <form class="stack" onSubmit={add} style={{ gap: '16px' }}>
        <label class="stack"><span class="lbl">Link to the {what}</span><input class="field" data-first inputMode="url" autocomplete="off" spellcheck={false} value={text} placeholder={what === 'video' ? 'https://www.youtube.com/watch?v=' : 'https://www.youtube.com/@slowrails'} aria-describedby="add-hint" onInput={e => { setText(e.currentTarget.value); setError('') }} /></label>
        <p id="add-hint" class={error ? 'bad' : 'mut'} role={error ? 'alert' : undefined}>{error || HINTS[what][link.kind]}</p>
        {link.kind === other && <Button kind="tonal" class="start" onClick={() => { adding.value = other }}>{other === 'video' ? 'Download this video instead' : 'Add this channel instead'}</Button>}
        {what === 'channel' && <>
          <div class="stack"><span class="lbl">Download</span><ButtonGroup label="Download" value={mode} options={[['all', 'All videos'], ['latest', 'Only the latest']]} onChange={setMode} /></div>
          {mode === 'all' && <div class="stack"><span class="lbl">Not older than</span><Amount label="Not older than" value={days} max={9999} step={10} unit={['day', 'days']} none="No limit" onChange={setDays} /></div>}
        </>}
        <div class="dlg-acts"><Button kind="text" onClick={close}>Cancel</Button><Button kind="fill" type="submit" busy={busy} disabled={!right}>{busy ? 'One moment' : what === 'video' ? 'Download' : 'Add'}</Button></div>
      </form>
    </Dialog>
  )
}

function NewPlaylist() {
  const [name, setName] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const create = async (e: Event) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const p = await createPlaylist(name.trim(), text.trim())
    setBusy(false)
    if (p) { close(); go({ page: 'playlist', id: p.id }) }
  }
  return (
    <Dialog open title="New playlist" onClose={close}>
      <form class="stack" onSubmit={create}>
        <label class="stack"><span class="lbl">Name</span><input class="field" data-first value={name} maxLength={200} onInput={e => setName(e.currentTarget.value)} /></label>
        <label class="stack"><span class="lbl">Description (optional)</span><input class="field" value={text} onInput={e => setText(e.currentTarget.value)} /></label>
        <div class="dlg-acts"><Button kind="text" onClick={close}>Cancel</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>Create</Button></div>
      </form>
    </Dialog>
  )
}
