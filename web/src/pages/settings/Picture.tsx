/** One's own name and picture. */
import { useEffect, useState } from 'preact/hooks'
import { known, me, type Me } from '../../data/me'
import { refreshNow } from '../../data/sync'
import { Note, useTries } from '../../door/tries'
import { api } from '../../lib/api'
import { square } from '../../lib/photo'
import { shapeOf, type ShapeName } from '../../lib/shapes'
import { ROLE } from '../../shell/Own'
import { skin } from '../../theme/skin'
import { Cut } from '../../ui/Avatar'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Face, photoOf, tintOf } from '../../ui/Face'
import { FileButton } from '../../ui/FileButton'
import { radioKeys } from '../../ui/radio'
import { found } from './Row'
import { msg } from '../../lib/words'

const SHAPES: [ShapeName, string][] = [['circle', msg`Circle`], ['c4', msg`Four waves`], ['c6', msg`Six waves`], ['c9', msg`Nine waves`], ['c12', msg`Twelve waves`], ['sun', msg`Sun`], ['clover', msg`Clover`], ['sq', msg`Square`]]
const TINTS = [msg`Orange`, msg`Blue`, msg`Coral`, msg`Violet`, msg`Green`, msg`Yellow`, msg`Teal`, msg`Pink`]

/** Only what can be seen in the theme in use: in Glass everybody is round, in Dot also without a colour. */
function Edit({ onClose }: { onClose: () => void }) {
  const who = me.value!, was = { shape: shapeOf(who.shape, who.id * 3), tint: tintOf(who) }, tries = useTries(), [busy, setBusy] = useState(false)
  const [name, setName] = useState(who.name), [shape, setShape] = useState(was.shape), [tint, setTint] = useState(was.tint)
  /** One that was chosen just now, `none` when the kept one goes. */
  const [photo, setPhoto] = useState<{ file: Blob; url: string } | 'none' | null>(null), src = photo === 'none' ? undefined : photo?.url ?? photoOf(who)
  useEffect(() => () => { if (photo && photo !== 'none') URL.revokeObjectURL(photo.url) }, [photo])
  const choose = (file: File) => { tries.clear(); square(file).then(cut => setPhoto({ file: cut, url: URL.createObjectURL(cut) }), tries.failed) }
  const save = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    const next = { ...(name.trim() !== who.name && { name: name.trim() }), ...((shape !== was.shape || tint !== was.tint) && { shape, tint }) }
    setBusy(true)
    try {
      if (Object.keys(next).length) known(await api<Me>('/api/me', { method: 'PUT', json: next }))
      if (photo) {
        const form = new FormData()
        if (photo !== 'none') form.append('file', photo.file, 'photo.jpg')
        known(await api<Me>('/api/me/photo', photo === 'none' ? { method: 'DELETE' } : { method: 'PUT', form }))
      }
      refreshNow(); onClose()
    } catch (e) { setBusy(false); tries.failed(e) }
  }
  const shapes = radioKeys(SHAPES.map(s => s[0]), shape, setShape), tints = radioKeys(TINTS.map((_, i) => i), tint, setTint)
  return (
    <Dialog open title={msg`Name and picture`} onClose={onClose}>
      <form class="stack me-edit" noValidate onSubmit={e => { void save(e) }}>
        <Cut key={src} shape={shape} tint={tint} name={name} src={src} size={80} />
        <div class="opt-acts"><FileButton accept="image/*" busy={busy} onFile={choose}>{src ? msg`Use another photo` : msg`Use a photo`}</FileButton>{src && <Button icon="delete" onClick={() => setPhoto(who.photo ? 'none' : null)}>{msg`Remove the photo`}</Button>}</div>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" data-first maxLength={40} autocomplete="off" value={name} aria-describedby={tries.bad ? tries.id : undefined} onInput={e => { setName(e.currentTarget.value); tries.clear() }} /></label>
        {skin.value === 'expressive' && <div class="stack"><span class="lbl">{msg`Shape`}</span><div class="looks" role="radiogroup" aria-label={msg`Shape`}>{SHAPES.map(([s, label], i) => <button key={s} {...shapes(s, i)} aria-label={label}><i style={{ clipPath: `var(--x-${s})` }} /></button>)}</div></div>}
        {!src && skin.value !== 'dot' && <div class="stack"><span class="lbl">{msg`Colour`}</span><div class="looks" role="radiogroup" aria-label={msg`Colour`}>{TINTS.map((label, i) => <button key={label} {...tints(i, i)} aria-label={label}><i data-tint={i} style={{ clipPath: `var(--x-${shape})` }} /></button>)}</div></div>}
        {tries.said && <Note tries={tries} />}
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>{msg`Save`}</Button></div>
      </form>
    </Dialog>
  )
}

/** On top of the page: who one is here. */
export function Picture() {
  const who = me.value!, [open, setOpen] = useState(false)
  return (
    <div class={`me-head ${found.value === 'picture' ? 'arrived' : ''}`} data-at="picture" tabIndex={-1}>
      <Face who={who} size={76} />
      <span class="grow"><strong>{who.name}</strong><span class="mut">{ROLE[who.role]}</span></span>
      <Button icon="edit" onClick={() => setOpen(true)}>{msg`Edit`}</Button>
      {open && <Edit onClose={() => setOpen(false)} />}
    </div>
  )
}
