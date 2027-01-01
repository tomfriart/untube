import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Me } from '../data/me'
import { LARGE, sized } from '../lib/images'
import { bare, blurs, fits, keeps, night, stays } from '../lib/roof'
import { upright } from '../lib/screen'
import { unread } from '../lib/unclosed'
import { tells } from '../player/session'
import { Roof } from '../shell/Roof'
import { Figure } from './Figure'
import { ofChild } from './looks'
import { Path } from './Path'
import { Pic } from './Pic'
import { Land } from './Sky'
import { Reel } from './reel'
import { home, skyNow, star, words, type Film } from './state'

/** On a phone on its side the buttons lie over the picture, for so long. */
const SHOWN = 3000

export function Watch({ film, who }: { film: Film; who: Me }) {
  const el = useRef<HTMLVideoElement>(null), [reel, setReel] = useState<Reel>(), [touched, touch] = useState(0), [quiet, setQuiet] = useState(false), w = words.value
  useEffect(() => { const r = new Reel(film, el.current!); setReel(r); return r.start() }, [film.id])
  useEffect(() => reel && tells(() => ({ title: film.title, by: '', pictures: [film.picture] }), () => reel.playing.value), [reel])
  const playing = !!reel?.playing.value, lies = !upright.value, [above, setAbove] = useState(false), dark = lies || !fits(skyNow())
  // What an iPad has black along the top stays so until the video is left, also when it is turned.
  useLayoutEffect(() => { if (dark) setAbove(bare()) }, [dark, stays.value])
  useLayoutEffect(() => above || (lies && keeps) ? night() : undefined, [above, lies])
  useEffect(() => {
    setQuiet(false)
    if (!playing) return undefined
    const t = setTimeout(() => setQuiet(true), SHOWN)
    return () => clearTimeout(t)
  }, [playing, touched])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as Element).closest?.('button')) { e.preventDefault(); reel?.toggle() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [reel])
  const own = useMemo(() => <Figure look={ofChild(who)} glad />, [who.id])

  return (
    // A tap on the picture never pauses: little hands touch it all the time.
    <div class={`viewing ${quiet ? 'quiet' : ''} ${above ? 'bare' : ''}`} data-under={above && blurs() || undefined} onPointerDownCapture={() => { if (!quiet) touch(n => n + 1) }}>
      {(lies || above) && !unread() && !keeps && <Roof behind of="#000" />}<Land />
      <h1 class="sr">{film.title}</h1>
      <div class="screen">
        <video ref={el} playsInline disableRemotePlayback preload="auto" poster={sized(film.picture, LARGE)} onClick={() => touch(n => n + 1)} onContextMenu={e => e.preventDefault()} />
        {reel?.broken.value && <div class="broken" role="alert"><p>{w.broken}</p><button type="button" class="big" onClick={reel.retry}>{w.again}</button></div>}
      </div>
      <div class="knobs">
        <button type="button" class="round home" aria-label={w.home} onClick={home}><Pic name="home" size={48} /></button>
        {reel ? <Path reel={reel}>{own}</Path> : <span class="path" />}
        <button type="button" class="round fond" aria-label={w.star} aria-pressed={film.star} onClick={() => star(film, !film.star)}><Pic name="star" size={48} /></button>
        <button type="button" class="round play-pause" aria-label={playing ? w.pause : w.resume} onClick={reel?.toggle}><Pic name={playing ? 'pause' : 'play'} size={52} /></button>
      </div>
    </div>
  )
}
