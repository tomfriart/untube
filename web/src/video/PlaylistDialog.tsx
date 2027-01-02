/** Puts a video in playlists, takes it out, or starts a new playlist with it. */
import { useEffect, useState } from 'preact/hooks'
import { choosing, createPlaylist, putInPlaylist, takeFromPlaylist, type ToList } from '../data/actions'
import { playlists } from '../data/library'
import type { Playlist } from '../data/types'
import { api } from '../lib/api'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { msg } from '../lib/words'

export function PlaylistDialog() {
  const v = choosing.value
  return v && <Choose key={v.id} v={v} />
}
function Choose({ v }: { v: ToList }) {
  const [within, setWithin] = useState<string[]>([]), [known, setKnown] = useState(false), [name, setName] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const close = () => { choosing.value = null }
  useEffect(() => { api<Playlist[]>(`/api/playlists/for-video/${encodeURIComponent(v.id)}`).then(p => setWithin(w => [...w, ...p.map(x => x.id)]), () => {}).then(() => setKnown(true)) }, [])
  const put = async (p: { id: string }, on: boolean) => {
    const mark = (yes: boolean) => setWithin(w => yes ? [...w, p.id] : w.filter(id => id !== p.id))
    mark(on)
    if (!await (on ? putInPlaylist : takeFromPlaylist)(p, ...v.parts ?? [v.id])) mark(!on)
  }
  const create = async (e: Event) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const p = await createPlaylist(name.trim(), text.trim())
    if (p) { setName(''); setText(''); await put(p, true) }
    setBusy(false)
  }
  return (
    <Dialog open title={msg`Add to playlist`} onClose={close}>
      <p class="mut">{v.title}</p>
      {playlists.value.length > 0 && <ul class="picks">{playlists.value.map(p => (
        <li key={p.id}><label class="pick"><input type="checkbox" disabled={!known} checked={within.includes(p.id)} onChange={() => { void put(p, !within.includes(p.id)) }} /><Icon name="queue_music" size={20} /><span class="t1">{p.name || p.id}</span></label></li>
      ))}</ul>}
      <form class="stack" onSubmit={create}>
        <label class="stack"><span class="lbl">{msg`New playlist`}</span><input class="field" value={name} placeholder={msg`Name`} maxLength={200} onInput={e => setName(e.currentTarget.value)} /></label>
        {name.trim() && <input class="field" value={text} placeholder={msg`Description (optional)`} aria-label={msg`Description`} onInput={e => setText(e.currentTarget.value)} />}
        <div class="dlg-acts"><Button type="submit" icon="add" busy={busy} disabled={!name.trim()}>{msg`Create and add`}</Button><Button kind="fill" data-first onClick={close}>{msg`Done`}</Button></div>
      </form>
    </Dialog>
  )
}
