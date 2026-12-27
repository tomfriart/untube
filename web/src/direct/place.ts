/** Where one was in videos that are watched directly from YouTube. Only this browser knows it: for the server they are nobody's. */
import { settings } from '../data/library'
import type { VideoDetails } from '../data/types'
import { background } from '../lib/api'
import { read, write } from '../lib/storage'
import { resumeAt } from '../player/logic'

const KEPT = 'untube_direct', MOST = 50
type Places = [id: string, seconds: number][]
const isPlaces = (v: unknown): v is Places => Array.isArray(v) && v.every(p => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'number')
const all = () => read<Places>(KEPT, [], isPlaces)

export const placeOf = (id: string) => all().find(([v]) => v === id)?.[1] ?? 0
/** The last ones it was asked for stay. One that is over begins anew. */
export function setPlace(id: string, time: number, duration: number) {
  const others = all().filter(([v]) => v !== id)
  write(KEPT, resumeAt(time, duration) ? [[id, time], ...others].slice(0, MOST) : others)
}

/** One that is kept by now goes on where one was while it came from YouTube. From then on the server knows. */
export function goesOn(v: VideoDetails): VideoDetails {
  const time = v.ghost || v.time ? 0 : placeOf(v.id)
  if (!time) return v
  if (!settings.peek().incognito) { setPlace(v.id, 0, 0); void background(`/api/progress/${encodeURIComponent(v.id)}`, { method: 'PUT', json: { time } }) }
  return { ...v, time }
}
