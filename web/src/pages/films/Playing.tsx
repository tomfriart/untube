/** One film or episode that plays, from where one was. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { settings } from '../../data/library'
import { back } from '../../films/back'
import { partName, small, stillOf, whichOne, within, type Place, type Which } from '../../films/list'
import { asVideo, filmSource, sizeName, type Film, type Way } from '../../films/source'
import { api } from '../../lib/api'
import { Player } from '../../player/Player'
import { Playback } from '../../player/playback'
import { PageHead } from '../../shell/PageHead'
import { go } from '../../shell/router'
import { titleOf } from '../../shell/titles'
import { Button, IconButton } from '../../ui/Button'
import { Pic } from './Cards'
import '../watch/watch.css'
import { msg } from '../../lib/words'

const CODECS: Record<string, string> = { h264: 'H.264', hevc: 'H.265', av1: 'AV1', vp9: 'VP9', mpeg4: 'MPEG-4', mpeg2video: 'MPEG-2', vc1: 'VC-1', ac3: msg`Dolby Digital`, eac3: msg`Dolby Digital Plus`, truehd: msg`Dolby TrueHD`, dts: 'DTS', aac: 'AAC', mp3: 'MP3', opus: msg`Opus`, flac: 'FLAC' }
const nameOf = (codec: string) => CODECS[codec] ?? codec.toUpperCase()
const CHANNELS: Record<number, string> = { 1: ' mono', 2: ' stereo', 6: ' 5.1', 8: ' 7.1' }
function inWords({ box, picture: p, sounds }: Film, sound: number) {
  const s = sounds[sound]
  return [box.toUpperCase(), `${nameOf(p.codec)}${p.depth > 8 ? msg` in ${p.depth} bit` : ''}`, sizeName(p), p.dolby ? msg`Dolby Vision` : p.hdr && 'HDR', s ? msg`sound in ${nameOf(s.codec)}${CHANNELS[s.channels] ?? ''}` : msg`no sound`].filter(Boolean).join(', ')
}
/** `chosen`: the picture could come as it is, and somebody wants it smaller. */
const HOW: Record<Way, (f: Film, chosen: boolean) => string> = {
  file: () => msg`This browser plays the file as it is.`,
  copy: () => msg`The picture comes as it is, in pieces. Only the sound is converted when it has to be.`,
  convert: (f, chosen) => msg`${f.chip ? msg`The graphics chip` : msg`The processor`} of the server ${chosen ? msg`makes the picture smaller` : msg`converts the picture, as this browser or screen can not show it`}.${f.chip ? '' : msg` That is a lot of work.`}`,
}

/** What the server says of it now: where one was is of no use when it is an old answer. */
function useFilm(id: string) {
  const [got, setGot] = useState<{ id: string; film?: Film }>(), [tries, setTries] = useState(0)
  useEffect(() => {
    let wanted = true
    api<Film>(`/api/films/${encodeURIComponent(id)}`).then(film => { if (wanted) setGot({ id, film }) }, () => { if (wanted) setGot({ id }) })
    return () => { wanted = false }
  }, [id, tries])
  return { film: got?.id === id ? got.film : undefined, failed: got?.id === id && !got.film, again: () => { setGot(undefined); setTries(n => n + 1) } }
}

const Head = ({ title, at, of }: { title: string; at: Place; of?: number | undefined }) => <PageHead title={title} lead={<IconButton icon="arrow_back" label={msg`Back`} onClick={() => back({ ...at, ...(of && { id: String(of) }) })} />} />

export function One({ id, at, start }: { id: string; at: Place; start: boolean }) {
  const { film, failed, again } = useFilm(id), last = useRef<Film | undefined>(undefined)
  // The player keeps the last one until the next is known: it stays in place, also when it fills the screen.
  if (film) last.current = film
  const f = last.current
  if (failed) return <div class="films"><Head title={titleOf(at)} at={at} of={f?.of} /><p>{msg`This film is not there, or can not be read.`}</p><p class="after"><Button onClick={again}>{msg`Try again`}</Button></p></div>
  return f ? <Playing f={f} at={at} start={start} coming={f.id !== id} /> : <p class="wait mut" role="status">{msg`Loading`}</p>
}

function Playing({ f, at, start, coming }: { f: Film; at: Place; start: boolean; coming: boolean }) {
  const p = useMemo(() => new Playback(), []), { source, video } = useMemo(() => { const source = filmSource(f); return { source, video: asVideo(f, source, start) } }, [f]), page = useRef<HTMLDivElement>(null), first = useRef(true)
  const way = source.way(p.quality.value, p.sound.value), next = f.next, onNext = useMemo(() => next ? () => go({ ...at, id: next.id }, { replace: true }) : undefined, [next?.id])
  const after = useMemo(() => next ? asVideo({ id: next.id, title: next.season === null ? partName(next) : [whichOne(next), next.title].filter(Boolean).join(': '), duration: 0, time: 0 }) : undefined, [next?.id])
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return }
    page.current!.closest('.page')!.scrollTop = 0
    if (!document.fullscreenElement) page.current!.querySelector('h1')?.focus({ preventScroll: true })
  }, [f.id])
  const about = [f.series, f.season === null ? '' : whichOne(f).replace(/^S/, 's')].filter(Boolean).join(', ')
  return (
    <div class="film-page" ref={page}>
      <div class="stage" style={{ backgroundImage: `url("${f.backdrop ? small(f.backdrop) : stillOf(f)}")`, ...(settings.value.player_rounded === false && { borderRadius: 0 }) }}><Player p={p} video={video} leaving={coming} next={after} onNext={onNext} /></div>
      <Head title={f.title} at={at} of={f.of} />
      {about && <p><a class="ci-of" href={within(at, f.of)}>{about}</a></p>}
      {f.text && <p class="title-text">{f.text}</p>}
      {next && <Next v={next} at={at} />}
      <details class="ci-how"><summary>{msg`How it plays`}</summary><p class="mut">{inWords(f, p.sound.value)}</p><p class="mut">{HOW[way](f, source.first() === 'original')}</p></details>
    </div>
  )
}

const Next = ({ v, at }: { v: Which; at: Place }) => (
  <section class="ci-next" aria-label={msg`Next`}><h2>{msg`Next`}</h2>
    <a href={within(at, v.id)} onClick={e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go({ ...at, id: v.id }, { replace: true }) }}><span class="th"><Pic of={[stillOf(v)]} name={String(v.episode || '')} /></span><span><strong class="t1">{v.title || partName(v)}</strong> <span class="mut">{whichOne(v)}</span></span></a>
  </section>
)
