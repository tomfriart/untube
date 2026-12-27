import { useMemo } from 'preact/hooks'
import type { VideoDetails } from '../../data/types'
import { isFilm } from '../../films/list'
import { asVideo, filmSource, type Film } from '../../films/source'
import { useFilm } from '../../films/useFilm'
import { useVideo } from './useVideo'

/** What plays: a video, or in a playlist also a film or an episode of Cinema, with the way it gets here. */
export function usePlayed(id: string): { video: VideoDetails | null; film?: Film & { source: ReturnType<typeof filmSource> }; trouble: '' | 'missing' | 'failed'; again: () => void } {
  const cinema = isFilm(id), v = useVideo(cinema ? '' : id), f = useFilm(cinema ? id : ''), film = useMemo(() => f.film && { ...f.film, source: filmSource(f.film) }, [f.film]), video = useMemo(() => film ? asVideo(film, film.source) : null, [film])
  return cinema ? { video, ...(film && { film }), trouble: f.failed ? 'failed' : '', again: f.again } : v
}
