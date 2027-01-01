import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import type { Tag } from '../../data/types'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import { ColourDialog } from './Colour'
import { Section } from './Row'
import { msg } from '../../lib/words'

const FIRST = '#6366f1'

function Edit({ tag, others, onClose, act }: { tag: Tag | null; others: Tag[]; onClose: () => void; act: ReturnType<typeof useAct>['act'] }) {
  const [name, setName] = useState(tag?.name ?? ''), [color, setColor] = useState(tag?.color || FIRST), [busy, setBusy] = useState(false), [picking, setPicking] = useState(false)
  const twice = others.some(t => t.id !== tag?.id && t.name.toLowerCase() === name.trim().toLowerCase()), ready = !!name.trim() && !twice
  const save = async (e: Event) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    if (await act('edit', msg`Not saved`, () => api(tag ? `/api/tags/${tag.id}` : '/api/tags', { method: tag ? 'PUT' : 'POST', json: { name: name.trim(), color } }))) onClose()
    else setBusy(false)
  }
  return (
    <Dialog open title={tag ? msg`Edit tag` : msg`New tag`} onClose={onClose}>
      <form class="stack" onSubmit={save}>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" data-first value={name} maxLength={60} autocomplete="off" onInput={e => setName(e.currentTarget.value)} /></label>
        {twice && <p class="bad">{msg`There is already a tag with this name.`}</p>}
        <div class="pair"><span class="lbl">{msg`Colour`}</span><button type="button" class="sel" aria-haspopup="dialog" aria-label={msg`Colour: ${color}`} onClick={() => setPicking(true)}><i class="spot" style={{ background: color }} />{color}</button></div>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!ready}>{tag ? msg`Save` : msg`Create`}</Button></div>
      </form>
      {picking && <ColourDialog title={msg`Colour of the tag`} value={color} onClose={() => setPicking(false)} onPick={c => { setColor(c); setPicking(false) }} />}
    </Dialog>
  )
}

export function Tags() {
  const got = useGet<Tag[]>('/api/tags'), { act } = useAct(got.reload), [editing, setEditing] = useState<Tag | 'new' | null>(null)
  const use = (t: Tag) => [t.video_count && count(t.video_count, msg`video`, msg`videos`), t.channel_count && count(t.channel_count, msg`channel`, msg`channels`)].filter(Boolean).join(', ') || msg`Not used yet`
  const remove = async (t: Tag) => { if (await confirm({ title: msg`Delete the tag ${t.name}?`, text: msg`It is taken off all videos and channels. The videos stay.`, action: msg`Delete`, danger: true })) void act(`delete ${t.id}`, msg`Not deleted`, () => api(`/api/tags/${t.id}`, { method: 'DELETE' }), msg`Tag deleted`) }
  return (
    <div class="two"><div class="two-main">
      <Section name="tag_list" acts={<Button icon="add" onClick={() => setEditing('new')}>{msg`New tag`}</Button>}>
        <Loaded got={got} what={msg`Your tags`}>{tags => !tags.length ? <div class="opt"><p class="opt-text mut">{msg`No tags yet. Give them to channels, or let a rule give them to videos.`}</p></div> : tags.map(t => (
          <div class="opt led" key={t.id}><i class="spot" style={{ background: t.color }} /><div class="opt-text"><strong>{t.name}</strong><p class="mut">{use(t)}</p></div>
            <div class="opt-acts"><IconButton icon="edit" label={msg`Edit ${t.name}`} onClick={() => setEditing(t)} /><IconButton icon="delete" label={msg`Delete ${t.name}`} onClick={() => { void remove(t) }} /></div></div>))}</Loaded>
      </Section>
      {editing && <Edit tag={editing === 'new' ? null : editing} others={got.data.value ?? []} act={act} onClose={() => setEditing(null)} />}
    </div></div>
  )
}
