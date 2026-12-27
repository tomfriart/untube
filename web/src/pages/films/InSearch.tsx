/** What Cinema has with the words that somebody looks for in the feed. */
import { useGet } from '../../data/get'
import type { Found } from '../../films/list'
import { useLast } from '../../lib/last'
import { msg } from '../../lib/words'
import { Plays, Poster, Shelf } from './Cards'
import './films.css'

export function InSearch({ q }: { q: string }) {
  // What was found for the former words stays until the next is there, so that the videos do not jump.
  const found = useLast(useGet<Found>(`/api/films/find?q=${encodeURIComponent(q)}`).data.value)
  if (!found?.titles.length && !found?.videos.length) return null
  return (
    <div class="ci">
      {found.titles.length > 0 && <Shelf title={msg`In Cinema`} items={found.titles} id={t => t.id}>{t => <Poster t={t} />}</Shelf>}
      {found.videos.length > 0 && <Shelf title={msg`Videos in Cinema`} wide items={found.videos} id={v => v.id}>{v => <Plays v={v} />}</Shelf>}
    </div>
  )
}
