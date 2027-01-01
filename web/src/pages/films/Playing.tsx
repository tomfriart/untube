/** One film or episode that plays, from where one was. */
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import { addTo } from '../../data/actions'
import { settings } from '../../data/library'
import { useGet } from '../../data/get'
import { back } from '../../films/back'
import { onLock, partName, small, stillOf, whichOne, type Opened, type Place, type Which } from '../../films/list'
import { mixed } from '../../films/mix'
import { asVideo, filmSource, type Film } from '../../films/source'
import { useFilm } from '../../films/useFilm'
import { Player } from '../../player/Player'
import { Playback } from '../../player/playback'
import { PageHead } from '../../shell/PageHead'
import { go, href } from '../../shell/router'
import { titleOf } from '../../shell/titles'
import { Later } from '../../shell/Later'
import { loadNotice, loadStrip } from '../../shell/rest'
import { mayShare } from '../../together/may'
import { party, planning } from '../../together/now'
import { Button, IconButton } from '../../ui/Button'
import { MORE } from '../../ui/more'
import { Pic } from './Cards'
import { OfFilm } from './OfFilm'
import '../watch/watch.css'
import { current } from '../../player/fullscreen'
import { msg } from '../../lib/words'

const Head = ({ title, at, of, children }: { title: string; at: Place; of?: number | undefined; children?: ComponentChildren }) => <PageHead title={title} lead={<IconButton icon="arrow_back" label={msg`Back`} onClick={() => back({ ...at, ...(of && { id: String(of) }) })} />}>{children}</PageHead>

interface How { at: Place; /** From its beginning. */ start: boolean; /** One of a series in this random order. */ mix: number | undefined }
export function One({ id, at, start, mix }: How & { id: string }) {
  const { film, failed, again } = useFilm(id), last = useRef<Film | undefined>(undefined)
  // The player keeps the last one until the next is known: it stays in place, also when it fills the screen.
  if (film) last.current = film
  const f = last.current
  if (failed) return <div class="films"><Head title={titleOf(at)} at={at} of={f?.of} /><p>{msg`This film is not there, or can not be read.`}</p><p class="after"><Button onClick={again}>{msg`Try again`}</Button></p></div>
  return f ? <Playing f={f} at={at} start={start} mix={mix} coming={f.id !== id} /> : <p class="wait mut" role="status">{msg`Loading`}</p>
}

/** Of a random order nothing is kept: where one is in the series stays as it was. */
const NOTHING = () => {}
const None = () => null
function Playing({ f, at, start, mix, coming }: How & { f: Film; coming: boolean }) {
  const p = useMemo(() => new Playback(true), []), { source, video } = useMemo(() => { const source = { ...filmSource(f), ...onLock(f) }; return { source, video: asVideo(f, mix ? { ...source, keep: NOTHING } : source, start || !!mix) } }, [f]), page = useRef<HTMLDivElement>(null), first = useRef(true)
  const all = useGet<Opened>(mix ? `/api/films/title/${f.of}` : null).data.value?.videos, order = useMemo(() => mix && all ? mixed(all, mix) : [], [all, mix])
  const next = mix ? order[order.findIndex(v => v.id === f.id) + 1] : f.next, to = next && { ...at, id: next.id, ...(mix && { mix }) }, onNext = useMemo(() => to ? () => go(to, { replace: true }) : undefined, [next?.id, mix])
  const after = useMemo(() => next ? asVideo({ id: next.id, title: next.season === null ? partName(next) : [whichOne(next), next.title].filter(Boolean).join(': '), duration: 0, time: 0 }) : undefined, [next?.id])
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return }
    page.current!.closest('.page')!.scrollTop = 0
    if (!current()) page.current!.querySelector('h1')?.focus({ preventScroll: true })
  }, [f.id])
  const picture = f.backdrop ? small(f.backdrop) : stillOf(f), name = [f.series, f.title].filter(Boolean).join(': '), now = party.value
  return (
    <div class="film-page" ref={page}>
      <div class="stage" style={{ backgroundImage: `url("${picture}")`, ...(settings.value.player_rounded === false && { borderRadius: 0 }) }}><Player p={p} video={video} leaving={coming} next={after} onNext={onNext} over={now && <Later key={now.at.code} from={loadNotice} or={None} s={now} p={p} />} /></div>
      <Head title={f.title} at={at} of={f.of}>{mayShare() && <IconButton kind="soft" icon={MORE.group} label={msg`Watch together`} onClick={() => { planning.value = { id: f.id, title: name, picture, duration: f.duration, rest: p.pause } }} />}<IconButton kind="soft" icon="playlist_add" label={msg`Add to playlist`} onClick={() => addTo({ id: f.id, title: name })} /></Head>
      {now && <Later key={now.at.code} from={loadStrip} or={None} s={now} p={p} at={href({ ...at, id: f.id, ...(mix && { mix }) })} />}
      <OfFilm f={f} p={p} source={source} at={at}>{next && <Next v={next} to={href(to!)} go={onNext!} name={mix ? msg`Next, shuffled` : msg`Next`} />}</OfFilm>
    </div>
  )
}

const Next = ({ v, to, go, name }: { v: Which; to: string; go: () => void; name: string }) => (
  <section class="ci-next" aria-label={name}><h2>{name}</h2>
    <a href={to} onClick={e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go() }}><span class="th"><Pic of={[stillOf(v)]} name={String(v.episode || '')} /></span><span><strong class="t1">{v.title || partName(v)}</strong> <span class="mut">{whichOne(v)}</span></span></a>
  </section>
)
