/** What plays in the player of UnTube in the window of LookFirst, from its beginning: one of Cinema, or one of YouTube. */
import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { VideoDetails } from '../../data/types'
import { asLook, directAt, isHere, type Direct, type Here } from '../../direct/source'
import { onLock } from '../../films/list'
import { asVideo, filmSource, type Film } from '../../films/source'
import { api } from '../../lib/api'
import { Player } from '../../player/Player'
import { Playback } from '../../player/playback'
import '../watch/watch.css'
import './child.css'

interface Props {
  film: string | undefined; tube: string | undefined; wait: ComponentChildren
  /** With why, when YouTube said so. */ onBroken: (why: string) => void
  /** Whoever looks has it: this is its file. */ onFile: (file: string) => void
}
export function LookFilm({ film, tube, wait, onBroken, onFile }: Props) {
  const [video, setVideo] = useState<VideoDetails>(), p = useMemo(() => new Playback(), [])
  useEffect(() => {
    let wanted = true
    const when = <T,>(does: (got: T) => void) => (got: T) => { if (wanted) does(got) }
    if (film) api<Film>(`/api/films/${encodeURIComponent(film)}`).then(when(f => setVideo(asVideo(f, { ...filmSource(f), ...onLock(f), keep: () => {} }, true))), when(() => onBroken('')))
    else api<Direct | Here>(directAt(tube!)).then(when(d => { if (isHere(d)) onFile(d.file); else if (d.sizes.length) setVideo(asLook(d)); else onBroken('') }), when((e: Error) => onBroken(e.message)))
    return () => { wanted = false }
  }, [film, tube])
  return video ? <div class="stage" data-in="window"><Player p={p} video={video} /></div> : <>{wait}</>
}
