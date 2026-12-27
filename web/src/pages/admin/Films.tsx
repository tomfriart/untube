/** The folders with films and series, and what themoviedb.org says of them. */
import { useEffect, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { loadSettings } from '../../data/library'
import { known, me, type Me } from '../../data/me'
import { Credits } from '../../films/Credits'
import { api } from '../../lib/api'
import { count, since } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { Loaded } from '../../ui/Loaded'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { ITEMS } from '../settings/catalog'
import { Row, Section, Setting } from '../settings/Row'
import { msg, NUMBERS, said } from '../../lib/words'

type Kind = 'films' | 'series' | 'each'
interface Folder { name: string; kind: Kind; /** By an admin, not by UnTube itself. */ chosen: boolean; /** What its own place in the menu is called; '' when it has none. */ shown: string; /** It could not be read, or was suddenly empty. */ away: boolean; films: number; series: number; episodes: number }
interface Overview { folders: Folder[]; /** The container was given a folder. */ given: boolean; looked: string; /** There is one; which one the server keeps to itself. */ key: boolean; wrong: string; unknown: number; /** Whether it looks for those, and how many episodes it did. */ intros?: { on: boolean; busy: boolean; /** Somebody asked for all of them now. */ all: boolean; done: number; of: number }; now: { step: '' | 'folders' | 'details' | 'pictures'; done: number; of: number; /** Of all of it together. */ percent: number } }
const PATH = '/api/admin/films', KINDS: Record<Kind, string> = { films: msg`Films`, series: msg`Series`, each: msg`A series in each folder` }

/** The menu follows. */
const menu = async () => { if (me.value) known(await api<Me>('/api/me')); else await loadSettings(new AbortController().signal, () => true) }
const inIt = (f: Folder) => [f.films > 0 && count(f.films, msg`film`, msg`films`), f.series > 0 && msg`${f.series.toLocaleString(NUMBERS)} series`, f.episodes > 0 && count(f.episodes, msg`episode`, msg`episodes`)].filter(Boolean).join(', ') || msg`nothing yet`
const doing = ({ step, done, of }: Overview['now']) => step === 'folders' ? msg`Looking through the folders` : `${step === 'pictures' ? msg`Making the pictures smaller` : msg`Getting titles and posters`}${of ? msg`, ${(done).toLocaleString(NUMBERS)} of ${of.toLocaleString(NUMBERS)}` : ''}`

export function Films() {
  const got = useGet<Overview>(PATH), { act } = useAct(), [why, setWhy] = useState(''), o = got.data.value, busy = !!o?.now.step
  useEffect(() => { if (!busy) return; const again = setInterval(() => { void got.reload() }, 1500); return () => clearInterval(again) }, [busy, got])
  const scans = !!o?.intros && (o.intros.busy || o.intros.all)
  useEffect(() => { if (!scans) return; const again = setInterval(() => { void got.reload() }, 4000); return () => clearInterval(again) }, [scans, got])
  const put = async (what: object) => { got.data.value = await api<Overview>(PATH, { method: 'PUT', json: what }); return true }
  const look = () => act('look', msg`UnTube could not look`, async () => { got.data.value = await api<Overview>(`${PATH}/look`, { method: 'POST' }) })
  const key = async (text: string) => { setWhy(''); try { await put({ key: text }) } catch (e) { setWhy((e as Error).message) } }
  return (
    <Loaded got={got} what={msg`The folders`}>{o => <>
      <Section name="film_folders" {...(o.given && { acts: <Button icon="refresh" busy={busy} onClick={() => { void look() }}>{busy ? msg`Looking, ${o.now.percent}%` : msg`Look now`}</Button> })}>
        {o.folders.map(f => (
          <Row key={f.name} title={f.name} text={msg`/media/${f.name}, ${inIt(f)}`} warn={f.away ? msg`This folder was empty or could not be read completely. What UnTube knows of it stays.` : undefined}>
            <div class="opt-acts">
            <Select label={msg`What is in ${f.name}`} value={f.kind} options={[...Object.entries(KINDS) as [Kind, string][], ...(f.chosen ? [['', msg`Let UnTube decide`] as const] : [])]} onChange={(kind: Kind | '') => { void act(`kind ${f.name}`, msg`Not saved`, () => put({ folder: f.name, kind })).then(menu) }} />
            <TextField label={msg`Name of ${f.name} in the menu`} placeholder={msg`Name in the menu`} value={f.shown} onChange={shown => { void act(`shown ${f.name}`, msg`Not saved`, () => put({ folder: f.name, shown })).then(menu) }} />
            </div>
          </Row>
        ))}
        {!o.given && <Row title={msg`No folders yet`} text={msg`Give the container of UnTube a folder of the server as /media/films, read-only. In Unraid: edit the container, and add a path. Another one, such as /media/series, works the same way. Then start it again.`} />}
        {o.given && <Row title="" text={<span role="status">{busy ? doing(o.now) : msg`${o.looked ? msg`Last looked ${since(o.looked)}. ` : ''}UnTube looks every night at ten past four, and when you press the button.`}</span>} />}
        {o.folders.length > 0 && <Row title="" text={msg`A folder with a name in the menu gets a place of its own there, for example Kids videos. Without one, what is in it stands under Films and Series.`} />}
        <Row title="" text={msg`UnTube only reads these folders. It never changes, moves or deletes a file.`} />
      </Section>
      {o.intros && <Section name="film_intros" acts={o.intros.on && (o.intros.all || o.intros.done < o.intros.of) && <Button icon={o.intros.all ? 'close' : 'refresh'} onClick={() => { const all = !o.intros!.all; void act('intros', msg`Not saved`, () => put({ intros_all: all })) }}>{o.intros.all ? msg`Stop` : msg`Scan now`}</Button>}>
        <Setting is="films_intros"><Switch label={ITEMS.films_intros.title} checked={o.intros.on} onChange={intros => { void act('intros', msg`Not saved`, () => put({ intros })) }} /></Setting>
        {o.intros.on && o.intros.of > 0 && <Row title="" text={<span role="status">{msg`${o.intros.done.toLocaleString(NUMBERS)} of ${o.intros.of.toLocaleString(NUMBERS)} episodes are done, ${Math.floor(o.intros.done * 100 / o.intros.of)}%.`}{o.intros.busy && ` ${msg`UnTube is busy with it now.`}`}</span>} />}
      </Section>}
      <Section name="film_details">
        <Setting is="films_key" wide warn={why || o.wrong && said(o.wrong) || undefined}>
          <TextField type="password" label={ITEMS.films_key.title} placeholder={o.key ? msg`Saved. Type a new one to change it` : undefined} value="" onChange={text => { if (text) void key(text) }} />
        </Setting>
        {o.key && <Row title={msg`There is a key`} text={msg`UnTube asks for what is new after it has looked through the folders, and again before six months are over.`}><Button onClick={() => { void key('') }}>{msg`Remove`}</Button></Row>}
        {!o.key && <Row title="" text={msg`Without a key you see the picture that lies beside a film, or one out of the film itself.`} />}
        {o.key && o.unknown > 0 && <Row title="" text={msg`It does not know ${o.unknown.toLocaleString(NUMBERS)} of them. Those keep the name of their file, and get a picture out of the film.`} />}
        <Row title="" text={<Credits />} />
      </Section>
    </>}</Loaded>
  )
}
