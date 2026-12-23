/** Calmer titles and thumbnails from DeArrow, known for videos opened this visit. */
import { signal } from '@preact/signals'
import { api } from '../lib/api'
import { pictureUrl } from '../lib/images'
import { settings } from './library'
import type { Video } from './types'

const better = signal<Record<string, { title?: string; thumbnail?: string }>>({})
export function lookUp(id: string) {
  if (!settings.peek().dearrow_enabled || better.peek()[id]) return
  api<{ title: string | null; thumbnail: string | null }>(`/api/dearrow/${id}`)
    .then(d => { if (d.title || d.thumbnail) better.value = { ...better.peek(), [id]: { ...(d.title && { title: d.title }), ...(d.thumbnail && { thumbnail: d.thumbnail }) } } }, () => {})
}
const on = (what: 'dearrow_titles' | 'dearrow_thumbnails', usual: boolean) => !!settings.value.dearrow_enabled && (settings.value[what] ?? usual)
export const titleFor = (v: Pick<Video, 'id' | 'title'>) => (on('dearrow_titles', true) && better.value[v.id]?.title) || v.title || v.id
export const thumbFor = (v: Pick<Video, 'id'>) => (on('dearrow_thumbnails', false) && pictureUrl(better.value[v.id]?.thumbnail)) || `/api/videos/${encodeURIComponent(v.id)}/thumb`
