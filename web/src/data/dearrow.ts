/** Calmer titles and thumbnails from DeArrow, known for videos opened this visit. */
import { signal } from '@preact/signals'
import { linesOf, pictureOf } from '../films/list'
import { api } from '../lib/api'
import { pictureUrl, sized } from '../lib/images'
import { settings } from './library'
import type { Video } from './types'

const better = signal<Record<string, { title?: string; thumbnail?: string }>>({})
export function lookUp(id: string) {
  if (!settings.peek().dearrow_enabled || better.peek()[id]) return
  api<{ title: string | null; thumbnail: string | null }>(`/api/dearrow/${id}`)
    .then(d => { if (d.title || d.thumbnail) better.value = { ...better.peek(), [id]: { ...(d.title && { title: d.title }), ...(d.thumbnail && { thumbnail: d.thumbnail }) } } }, () => {})
}
const on = (what: 'dearrow_titles' | 'dearrow_thumbnails', usual: boolean) => !!settings.value.dearrow_enabled && (settings.value[what] ?? usual)
export const titleFor = (v: Pick<Video, 'id' | 'title' | 'film'>) => v.film ? linesOf(v.film)[0] : (on('dearrow_titles', true) && better.value[v.id]?.title) || v.title || v.id
/** `w`: how wide; without it as it is, for the player and what lies behind it. */
export function thumbFor(v: { id: string; film?: Parameters<typeof pictureOf>[0] | undefined }, w?: Parameters<typeof sized>[1]) {
  if (v.film) return pictureOf(v.film)
  const at = (on('dearrow_thumbnails', false) && pictureUrl(better.value[v.id]?.thumbnail)) || `/api/videos/${encodeURIComponent(v.id)}/thumb`
  return w ? sized(at, w) : at
}
