/** Channels that a grown-up makes for a child: a name, a picture, and videos of one's own choice. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from '../../kids/Figure'
import { ofTint } from '../../kids/looks'
import { Drawing, SUBJECTS, type Subject } from '../../kids/subjects'
import { WORDS } from '../../kids/words'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { square } from '../../lib/photo'
import { go, href } from '../../shell/router'
import { useTries, Note } from '../../door/tries'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { FileButton } from '../../ui/FileButton'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { radioKeys } from '../../ui/radio'
import { Row, Section } from '../settings/Row'
import type { Child } from './Child'
import { language, msg } from '../../lib/words'

type OnIt = Exclude<Subject, 'surprise'> | ''
export interface OwnChannel { id: number; name: string; /** '' is a face. */ drawing: OnIt; tint: number; /** 0: none. */ photo: number; /** Also what is still on its way. */ videos: number }
const DRAWINGS = ['', ...SUBJECTS.filter(s => s !== 'surprise')] as OnIt[], { subjects, colours } = WORDS[language]
const TINTS = colours.map((_, i) => i)

/** As it stands on the hill. */
export const OwnFigure = ({ of: { drawing, tint }, src, size }: { of: Pick<OwnChannel, 'drawing' | 'tint'>; src: string | undefined; size: number }) => (
  <span class="as-face" style={{ width: `${size}px`, '--figure': `${Math.round(size * .9)}px` }}><Figure key={src} look={ofTint(tint)} {...(src && { picture: src })} on={!src && drawing && <Drawing of={drawing} />} /></span>
)
export const photoOfOwn = (child: number, o: OwnChannel) => o.photo ? `/api/children/${child}/own/${o.id}/picture?${o.photo}` : undefined

export function OwnChannels({ child, reload }: { child: Child; reload: () => Promise<unknown> }) {
  const [making, setMaking] = useState(false), { id, name, own } = child
  return (
    <Section title={msg`Channels you made for ${name}`} acts={own.length > 0 && <Button icon="add" onClick={() => setMaking(true)}>{msg`New channel`}</Button>}>
      {own.map(o => (
        <a key={o.id} class="opt to-singles" href={href({ page: 'child', id: String(id), own: o.id })}>
          <OwnFigure of={o} src={photoOfOwn(id, o)} size={48} /><div class="opt-text"><strong>{o.name}</strong><p class="mut">{o.videos ? count(o.videos, msg`video`, msg`videos`) : msg`No videos yet`}</p></div><Icon name={MORE.chevron_right} size={22} />
        </a>
      ))}
      {!own.length && <Row title={msg`A channel with videos you choose yourself`} text={msg`You give it a name and a picture. It stands before the other channels.`}><Button icon="add" onClick={() => setMaking(true)}>{msg`New channel`}</Button></Row>}
      {making && <OwnDialog child={child} onClose={() => setMaking(false)} onDone={async n => { await reload(); setMaking(false); go({ page: 'child', id: String(id), own: n }) }} />}
    </Section>
  )
}

/** Its name and picture, of a new one or of one that is there. */
export function OwnDialog({ child, was, onDone, onClose }: { child: Child; was?: OwnChannel; onDone: (n: number) => unknown; onClose: () => void }) {
  const at = `/api/children/${child.id}/own`, tries = useTries(), [busy, setBusy] = useState(false)
  // A new one begins with a colour that none has yet.
  const [name, setName] = useState(was?.name ?? ''), [drawing, setDrawing] = useState<OnIt>(() => was?.drawing ?? DRAWINGS.find(d => d && !child.own.some(o => o.drawing === d)) ?? ''), [tint, setTint] = useState(() => was?.tint ?? TINTS.find(t => !child.own.some(o => o.tint === t)) ?? 0)
  /** One that was chosen just now, `none` when the kept one goes. */
  const [photo, setPhoto] = useState<{ file: Blob; url: string } | 'none' | null>(null), src = photo === 'none' ? undefined : photo?.url ?? (was && photoOfOwn(child.id, was))
  /** As the server has it: when only the photo does not work, the channel is not made twice. */
  const has = useRef<Pick<OwnChannel, 'id' | 'name' | 'drawing' | 'tint'> | undefined>(was)
  useEffect(() => () => { if (photo && photo !== 'none') URL.revokeObjectURL(photo.url) }, [photo])
  const choose = (file: File) => { tries.clear(); square(file).then(cut => setPhoto({ file: cut, url: URL.createObjectURL(cut) }), tries.failed) }
  const save = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    const next = { name: name.trim(), drawing, tint }, there = has.current
    setBusy(true)
    try {
      if (!there) has.current = { ...next, id: (await api<{ made: number }>(at, { method: 'POST', json: next })).made }
      else {
        const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => there[k as keyof typeof next] !== v))
        if (Object.keys(changed).length) { await api(`${at}/${there.id}`, { method: 'PUT', json: changed }); has.current = { ...there, ...next } }
      }
      const n = has.current!.id
      if (photo) {
        const form = new FormData()
        if (photo !== 'none') form.append('file', photo.file, 'photo.jpg')
        await api(`${at}/${n}/picture`, photo === 'none' ? { method: 'DELETE' } : { method: 'PUT', form })
      }
      await onDone(n)
    } catch (e) { setBusy(false); tries.failed(e) }
  }
  const drawings = radioKeys(DRAWINGS, drawing, setDrawing), tints = radioKeys(TINTS, tint, setTint)
  return (
    <Dialog open title={was ? msg`Name and picture` : msg`New channel`} onClose={onClose}>
      <form class="stack own-edit" noValidate onSubmit={e => { void save(e) }}>
        <OwnFigure of={{ drawing, tint }} src={src} size={112} />
        <div class="opt-acts"><FileButton accept="image/*" busy={busy} onFile={choose}>{src ? msg`Use another photo` : msg`Use a photo`}</FileButton>{src && <Button icon="delete" onClick={() => setPhoto(was?.photo ? 'none' : null)}>{msg`Remove the photo`}</Button>}</div>
        <label class="stack"><span class="lbl">{msg`Name`}</span><input class="field" data-first maxLength={40} autocomplete="off" value={name} aria-describedby={tries.bad ? tries.id : undefined} onInput={e => { setName(e.currentTarget.value); tries.clear() }} /></label>
        {!src && <div class="stack"><span class="lbl">{msg`Drawing`}</span><div class="own-picks" role="radiogroup" aria-label={msg`Drawing`}>{DRAWINGS.map((d, i) => <button key={d} {...drawings(d, i)} aria-label={d ? subjects[d] : msg`A face`}><OwnFigure of={{ drawing: d, tint }} src={undefined} size={48} /></button>)}</div></div>}
        <div class="stack"><span class="lbl">{msg`Colour`}</span><div class="own-picks" role="radiogroup" aria-label={msg`Colour`}>{TINTS.map(t => <button key={t} {...tints(t, t)} aria-label={colours[t]}><i style={{ background: ofTint(t).colour }} /></button>)}</div></div>
        {tries.said && <Note tries={tries} />}
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!name.trim()}>{was ? msg`Save` : msg`Make it`}</Button></div>
      </form>
    </Dialog>
  )
}
