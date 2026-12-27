/** Opening a video that is watched directly from YouTube. */
import { signal } from '@preact/signals'
import { go } from '../shell/router'

/** What is known of it before YouTube answers. */
export interface Told { id: string; title: string; thumbnail?: string }
export const direct = signal<Told | null>(null)
/** Whether this can be the name of a video there. */
export const isOfYouTube = (id: string) => /^[\w-]{11}$/.test(id)
export function watchNow(v: Told) { direct.value = v; go({ page: 'youtube', id: v.id }) }
