import { useContext } from 'preact/hooks'
import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { FileButton } from '../../ui/FileButton'
import { Loaded, Some } from '../../ui/Loaded'
import { Book } from './fields'
import { Setting } from './Row'
import { msg } from '../../lib/words'

interface Missing { id: string; title: string; channel_name: string; subtitle_checked: number | boolean; job: { attempts: number; last_error?: string } | null }
const MOST = 200

const stateOf = (v: Missing) => [v.channel_name, v.subtitle_checked && msg`none found on YouTube`, v.job && v.job.attempts > 0 && msg`tried ${v.job.attempts} of 5 times`, v.job?.last_error?.includes('429') && msg`YouTube asks to slow down`].filter(Boolean).join(', ')

/** Videos without subtitles: look again, or give them a file. */
export function MissingSubtitles() {
  const got = useGet<Missing[]>(`/api/subtitles/missing?limit=${MOST}`), { act, busy } = useAct(got.reload), n = got.data.value?.length, { values } = useContext(Book)
  const upload = (v: Missing, file: File) => {
    const form = new FormData()
    form.append('file', file)
    form.append('lang', String(values.value.subtitle_langs ?? '').split(',')[0]!.trim() || 'en')
    void act(v.id, msg`Subtitles not added`, () => api(`/api/videos/${encodeURIComponent(v.id)}/subtitles`, { method: 'POST', form }), msg`Subtitles added`)
  }
  return <>
    <Setting is="missing_subtitles" text={n === undefined ? '' : n ? n >= MOST ? msg`${MOST} or more` : count(n, msg`video`, msg`videos`) : msg`Every video has subtitles.`} />
    <Loaded got={got} what={msg`The list`}>{all => <Some all={all} first={5}>{v => {
      const title = v.title || v.id
      return (
        <div class="opt" key={v.id}>
          <div class="opt-text"><strong>{title}</strong><p class="mut">{stateOf(v)}</p></div>
          <div class="opt-acts"><FileButton accept=".srt,.vtt" busy={busy(v.id)} onFile={f => upload(v, f)}>{msg`Upload`}<span class="sr">{' '}{msg`for ${title}`}</span></FileButton><Button icon="refresh" busy={busy(v.id)} aria-label={msg`Look again: ${title}`} onClick={() => { void act(v.id, msg`Could not look again`, () => api(`/api/subtitles/${encodeURIComponent(v.id)}/retry`, { method: 'POST' }), msg`Looking again`) }}>{msg`Look again`}</Button></div>
        </div>)
    }}</Some>}</Loaded>
  </>
}
