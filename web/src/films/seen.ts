/** How far one is, and what one saw. The server keeps it for each person. */
import { signal, useSignalEffect } from '@preact/signals'
import { useRef } from 'preact/hooks'
import type { Got } from '../data/get'
import { api, background } from '../lib/api'
import { toast } from '../ui/Toast'
import { msg } from '../lib/words'

/** Goes up with everything the server heard, so that what is on screen can ask again. */
const heard = signal(0)
/** Something else about a film is not as it was: its title, or its poster. */
export const changed = () => { heard.value++ }
/** Asks again after something was seen, here or in the player that one just left. */
export function useSeen(got: Got<unknown>) {
  const was = useRef(heard.peek())
  useSignalEffect(() => { const now = heard.value; if (now === was.current) return; was.current = now; void got.reload() })
}
const at = encodeURIComponent
export const keepPlace = (id: string, time: number, duration: number) => { void background(`/api/films/${at(id)}/progress`, { method: 'PUT', json: { time: Math.min(time, duration), duration }, keepalive: true }).then(ok => { if (ok) heard.value++ }) }
async function tell(path: string, how: object) {
  try { await api(path, how); heard.value++ } catch (e) { toast(msg`Not saved. ${(e as Error).message}`, { kind: 'error' }) }
}
export const mark = (videos: string[], on: boolean) => tell('/api/films/seen', { method: 'PUT', json: { videos, on } })
/** Not among what waits to be continued, until it is played again. */
export const leaveOut = (title: number) => tell(`/api/films/going/${title}`, { method: 'DELETE' })
