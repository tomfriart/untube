import { useEffect, useState } from 'preact/hooks'
import { api } from '../lib/api'
import type { Film } from './source'

/** What the server says of a film now: where one was is of no use when it is an old answer. '' asks for nothing. */
export function useFilm(id: string) {
  const [got, setGot] = useState<{ id: string; film?: Film }>(), [tries, setTries] = useState(0)
  useEffect(() => {
    if (!id) return undefined
    let wanted = true
    api<Film>(`/api/films/${encodeURIComponent(id)}`).then(film => { if (wanted) setGot({ id, film }) }, () => { if (wanted) setGot({ id }) })
    return () => { wanted = false }
  }, [id, tries])
  return { film: got?.id === id ? got.film : undefined, failed: got?.id === id && !got.film, again: () => { setGot(undefined); setTries(n => n + 1) } }
}
