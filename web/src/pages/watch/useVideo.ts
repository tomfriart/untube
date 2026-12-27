import { useEffect, useState } from 'preact/hooks'
import { topics } from '../../data/library'
import { watching } from '../../data/list'
import type { VideoDetails } from '../../data/types'
import { goesOn } from '../../direct/place'
import { api, ApiError } from '../../lib/api'

/** Loads one video with its details, again whenever the library changes. '' asks for nothing. */
export function useVideo(id: string): { video: VideoDetails | null; trouble: '' | 'missing' | 'failed'; again: () => void } {
  const [trouble, setTrouble] = useState<{ id: string; what: 'missing' | 'failed' }>(), [tries, setTries] = useState(0), changed = topics.value.videos
  useEffect(() => {
    if (!id) return undefined
    let wanted = true
    api<VideoDetails>(`/api/watch/${encodeURIComponent(id)}`).then(v => {
      if (!wanted) return
      watching.value = goesOn(v)
      setTrouble(undefined)
    }, (e: ApiError) => {
      if (!wanted) return
      if (e.status === 404) { watching.value = null; setTrouble({ id, what: 'missing' }) }
      else if (watching.peek()?.id !== id) setTrouble({ id, what: 'failed' })
    })
    return () => { wanted = false }
  }, [id, changed, tries])
  useEffect(() => () => { watching.value = null }, [])
  const v = watching.value
  return { video: v?.id === id ? v : null, trouble: trouble?.id === id ? trouble.what : '', again: () => { setTrouble(undefined); setTries(n => n + 1) } }
}
