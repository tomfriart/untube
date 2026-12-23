/** Opens a video page with a pretend library and a pretend <video>. */
import { waitFor } from '@testing-library/preact'
import { expect } from 'vitest'
import { video, type Answer } from './library'
import { fakeMedia } from './media'
import { openApp } from './open'
import type { Playlist, Settings, Video, VideoDetails } from '../src/data/types'

export const details = (v: Video, more: Partial<VideoDetails> = {}): VideoDetails => ({ ...v, description: '', like_count: 0, file_path: `Slow Rails/${v.id} #1.mp4`, status: 'active', playlists: [], ...more })
interface Setup { videos?: Video[]; more?: Partial<VideoDetails>; settings?: Partial<Settings>; answers?: Record<string, Answer>; hash?: string; phone?: boolean; playlists?: Playlist[] }
export async function watch({ videos = [video('x'), video('y'), video('z')], more = {}, settings = {}, answers = {}, hash = '#watch/x', phone = false, playlists = [] }: Setup = {}) {
  const media = fakeMedia()
  const s = await openApp(videos, hash, { phone, playlists, settings: { player_mode: 'custom', autoplay: true, volume: 1, playback_rate: 1, playlist_countdown: 5, ...settings }, answers: {
    ...Object.fromEntries(videos.map(v => [`GET /api/watch/${v.id}`, () => details(s.videos.find(x => x.id === v.id)!, v.id === 'x' ? more : {})])), ...answers,
  } })
  if (!more.ghost && !videos[0]?.ghost) await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toBeTruthy())
  const list = await import('../src/data/list')
  return Object.assign(s, { media, list, saved: (id = 'x') => s.sent('PUT', `/api/progress/${id}`).map(c => (c.body as { time: number }).time) })
}
export const settle = (ms = 10) => new Promise(r => setTimeout(r, ms))
