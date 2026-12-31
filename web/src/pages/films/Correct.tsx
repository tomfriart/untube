/** When UnTube has the wrong film, or somebody wants another title or poster: all of it in one window. */
import { useEffect, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import type { Opened } from '../../films/list'
import { changed } from '../../films/seen'
import { api } from '../../lib/api'
import { fitted } from '../../lib/photo'
import { msg } from '../../lib/words'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Dialog } from '../../ui/Dialog'
import { FileButton } from '../../ui/FileButton'
import { Loaded } from '../../ui/Loaded'
import { toast } from '../../ui/Toast'
import { Arranged } from './Cards'
import './correct.css'

interface Own { /** As its files say. */ name: string; year: number | null; /** Whether themoviedb.org can be asked. */ key: boolean; /** Its number there. */ tmdb: number | null; /** Somebody said which one it is. */ chosen: boolean; /** What somebody wrote. */ own: { title?: string; year?: number; text?: string }; /** One's own poster. */ poster: boolean }
interface Hit { id: number; title: string; year: number | null; text: string; poster: string; /** For grown-ups: without its text and poster. */ adult?: boolean }
type Send = (change: object | FormData, said: string) => Promise<void>
type Of = { at: string; o: Own; busy: boolean; send: Send }

const there = (name: string) => `/api/films/posters/${encodeURIComponent(name)}`
const years = (text: string) => text.replace(/\D/g, '').slice(0, 4)
const when = (h: Hit) => [h.year, h.adult && msg`${18} and up`].filter(Boolean).join(', ')

function Which({ at, o, busy, send, kind }: Of & { kind: Opened['kind'] }) {
  const [name, setName] = useState(o.name), [year, setYear] = useState(o.year ? String(o.year) : ''), [asked, setAsked] = useState({ name, year })
  const got = useGet<Hit[]>(o.key ? `${at}/which?${new URLSearchParams({ q: asked.name, ...(asked.year && { year: asked.year }) })}` : null)
  const byNumber = asked.name !== o.name && /^[1-9]\d*$|themoviedb\.org|tmdb/i.test(asked.name)
  if (!o.key) return <p class="mut">{msg`A title and a poster of your own work without it, but to look it up UnTube needs a key of themoviedb.org. That stands under`}{' '}<Arranged />.</p>
  return <>
    <form class="co-find" onSubmit={e => { e.preventDefault(); if (name.trim()) setAsked({ name: name.trim(), year }) }}>
      <label class="stack"><span class="lbl">{msg`Title`}</span><input class="field" autocomplete="off" spellcheck={false} value={name} onInput={e => setName(e.currentTarget.value)} /></label>
      <label class="stack co-year"><span class="lbl">{msg`Year`}</span><input class="field" inputMode="numeric" autocomplete="off" value={year} onInput={e => { e.currentTarget.value = years(e.currentTarget.value); setYear(e.currentTarget.value) }} /></label>
      <Button type="submit" icon="search" disabled={!name.trim()}>{msg`Search`}</Button>
    </form>
    <p class="mut">{msg`The number or the link of its page on themoviedb.org works too.`}</p>
    <Loaded key={`${asked.name} ${asked.year}`} got={got} what={msg`What themoviedb.org has`}>{hits => hits.length ? (
      <ul class="co-hits" aria-label={msg`What themoviedb.org has`}>{hits.map(h => (
        <li key={h.id}><button type="button" disabled={busy} aria-label={[h.title, when(h)].filter(Boolean).join(', ')} onClick={() => { void send({ which: h.id }, msg`${h.title} it is`) }}>
          <span class="co-pic">{h.poster && <img loading="lazy" src={there(h.poster)} alt="" />}</span>
          <span class="co-what"><span class="t2">{h.title}</span>{when(h) && <span class="mut">{when(h)}</span>}{h.text && <span class="co-text">{h.text}</span>}</span>
        </button></li>
      ))}</ul>
    ) : <p class="mut">{!byNumber ? msg`themoviedb.org knows nothing by this name.` : kind === 'film' ? msg`themoviedb.org has no film with this number.` : msg`themoviedb.org has no series with this number.`}</p>}</Loaded>
    <div class="opt-acts">
      <Button disabled={busy} onClick={() => { void send({ which: null }, msg`It keeps the name of its files`) }}>{msg`None of these`}</Button>
      {o.chosen && <Button disabled={busy} onClick={() => { void send({ which: 'auto' }, msg`UnTube looked it up again`) }}>{msg`Let UnTube find it`}</Button>}
    </div>
  </>
}

function Texts({ t, o, busy, send }: Of & { t: Opened }) {
  const was = { title: o.own.title ?? '', year: o.own.year ? String(o.own.year) : '', text: o.own.text ?? '' }, [now, setNow] = useState(was), set = (more: Partial<typeof was>) => setNow({ ...now, ...more })
  const own = { ...(now.title.trim() !== was.title && { title: now.title.trim() }), ...(now.year !== was.year && { year: now.year ? Number(now.year) : null }), ...(now.text.trim() !== was.text && { text: now.text.trim() }) }
  const right = Object.keys(own).length > 0 && (!now.year || now.year.length === 4)
  return (
    <form class="stack" onSubmit={e => { e.preventDefault(); if (right) void send({ own }, msg`Saved`) }}>
      <div class="co-find">
        <label class="stack"><span class="lbl">{msg`Title`}</span><input class="field" maxLength={200} autocomplete="off" placeholder={was.title ? '' : t.title} value={now.title} onInput={e => set({ title: e.currentTarget.value })} /></label>
        <label class="stack co-year"><span class="lbl">{msg`Year`}</span><input class="field" inputMode="numeric" autocomplete="off" placeholder={was.year || !t.year ? '' : String(t.year)} value={now.year} onInput={e => { e.currentTarget.value = years(e.currentTarget.value); set({ year: e.currentTarget.value }) }} /></label>
      </div>
      <label class="stack"><span class="lbl">{msg`Description`}</span><textarea class="field" rows={4} maxLength={4000} placeholder={was.text ? '' : t.text} value={now.text} onInput={e => set({ text: e.currentTarget.value })} /></label>
      <p class="mut">{msg`What you leave empty stays as it was found. What you write here stays, also when UnTube looks everything up again.`}</p>
      <div class="opt-acts"><Button kind="fill" type="submit" busy={busy} disabled={!right}>{msg`Save`}</Button></div>
    </form>
  )
}

function Poster({ at, o, busy, send }: Of) {
  const got = useGet<string[]>(o.key && o.tmdb !== null ? `${at}/posters` : null), done = msg`The poster is changed`
  const own = async (file: File) => { const form = new FormData(); form.append('file', await fitted(file, 500), 'poster.jpg'); return form }
  return <>
    <div class="opt-acts">
      <FileButton accept="image/*" busy={busy} onFile={file => { own(file).then(form => send(form, done), (e: unknown) => { toast((e as Error).message, { kind: 'error' }) }) }}>{msg`Use a picture of your own`}</FileButton>
      {o.poster && <Button disabled={busy} onClick={() => { void send({ poster: '' }, done) }}>{msg`The usual poster`}</Button>}
    </div>
    {got.path !== null && <Loaded got={got} what={msg`The posters of themoviedb.org`}>{all => all.length > 0 && (
      <ul class="co-posters" aria-label={msg`The posters of themoviedb.org`}>{all.map((name, i) => <li key={name}><button type="button" class="co-pic" disabled={busy} aria-label={msg`Poster ${i + 1}`} onClick={() => { void send({ poster: name }, done) }}><img loading="lazy" src={there(name)} alt="" /></button></li>)}</ul>
    )}</Loaded>}
  </>
}

export function Correct({ t, onClose }: { t: Opened; onClose: () => void }) {
  const at = `/api/films/title/${t.id}`, got = useGet<Own>(`${at}/own`), [show, setShow] = useState<'which' | 'texts' | 'poster'>(), [busy, setBusy] = useState(false), [why, setWhy] = useState('')
  useEffect(() => setWhy(''), [show])
  const send: Send = async (change, said) => {
    setBusy(true); setWhy('')
    try {
      await (change instanceof FormData ? api(`${at}/poster`, { method: 'PUT', form: change }) : api(at, { method: 'PUT', json: change }))
      changed(); toast(said); onClose()
    } catch (e) { setWhy((e as Error).message); setBusy(false) }
  }
  return (
    <Dialog open broad title={msg`Correct ${t.title}`} onClose={onClose}>
      <Loaded got={got} what={msg`What is known of it`}>{o => {
        const of = { at, o, busy, send }, on = show ?? (o.key ? 'which' : 'texts')
        return <div class="correct">
          <ButtonGroup label={msg`What to correct`} value={on} options={[['which', msg`Which one`], ['texts', msg`Title and text`], ['poster', msg`Poster`]]} onChange={setShow} />
          {on === 'which' ? <Which {...of} kind={t.kind} /> : on === 'texts' ? <Texts {...of} t={t} /> : <Poster {...of} />}
          {why && <p class="bad" role="alert">{why}</p>}
        </div>
      }}</Loaded>
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Close`}</Button></div>
    </Dialog>
  )
}
