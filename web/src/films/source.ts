/** A film from a folder of the server, for the player: which way it gets to this browser, and what there is to choose. */
import type { Part } from '../player/intro'
import type { Source } from '../player/playback'
import type { Fit } from '../player/shift'
import type { Which } from './list'
import { keepPlace } from './seen'
import { atMost, languageName, type Chapter, type Track } from '../player/logic'
import { begins } from '../player/size'
import type { VideoDetails } from '../data/types'
import { api, background } from '../lib/api'
import { msg } from '../lib/words'

export interface Sound { n: number; codec: string; channels: number; lang: string; title: string; /** As a browser wants to hear it; '' when none can play it. */ says: string }
interface Subtitles { key: string; lang: string; title: string; kind: string; /** How far somebody moved them by hand. */ by?: number; speed?: Fit['speed'] }
export interface Film {
  id: string; /** The number of its film or series. */ of: number; title: string; text: string; season: number | null; part: string; episode: number; until: number; still: string; backdrop: string
  /** Where one was, in seconds. */ time: number; next: Which | null; /** Of an episode. */ series: string; number: string; duration: number; /** What kind of file, such as mkv. */ box: string
  picture: { codec: string; width: number; height: number; depth: number; hdr: boolean; /** The profile of Dolby Vision, 0 without. */ dolby: number; says: string }
  sounds: Sound[]; subtitles: Subtitles[]; chapters: Chapter[]; /** Its intro and its ending, as far as UnTube found them. */ skips?: Part[] | undefined; /** Worth converting to. */ sizes: number[]
  /** The picture can be sent as it is, in pieces. */ copies: boolean; /** A graphics chip does the converting. */ chip: boolean
}
/** What the player has to know of it. */
export type Plays = Pick<Film, 'id' | 'duration' | 'box' | 'picture' | 'sounds' | 'subtitles' | 'chapters' | 'skips' | 'sizes' | 'copies' | 'chip'>
export type Way = 'file' | 'copy' | 'convert'
/** What this browser plays, on this screen. */
export interface Can { file: (type: string) => boolean; stream: (type: string) => boolean; hdr: boolean }

export function thisBrowser(): Can {
  const of = globalThis as { ManagedMediaSource?: typeof MediaSource; MediaSource?: typeof MediaSource }, pieces = of.ManagedMediaSource ?? of.MediaSource, el = document.createElement('video')
  return { file: t => el.canPlayType(t) === 'probably', stream: t => pieces ? pieces.isTypeSupported(t) : el.canPlayType(t) !== '', hdr: matchMedia('(dynamic-range: high)').matches }
}

const AAC = 'mp4a.40.2', FILES: Record<string, string> = { mp4: 'mp4', m4v: 'mp4', webm: 'webm' }
export function wayFor({ box, picture: p, sounds, copies }: Pick<Film, 'box' | 'picture' | 'sounds' | 'copies'>, sound: number, can: Can): Way {
  // HDR looks grey where the screen has none, and Dolby Vision 5 green without a player of its own.
  if (!p.says || p.dolby === 5 || (p.hdr && !can.hdr)) return 'convert'
  const kind = FILES[box], first = sounds[0]
  if (kind && !sound && (!first || first.says) && can.file(`video/${kind}; codecs="${[p.says, first?.says].filter(Boolean).join(', ')}"`)) return 'file'
  return copies && can.stream(`video/mp4; codecs="${p.says}, ${AAC}"`) ? 'copy' : 'convert'
}

/** A film is often wider than a screen, so its height alone says too little. */
const sizeOf = ({ width: w, height: h }: Film['picture']) => w > 2600 || h > 1600 ? 2160 : w > 1280 || h > 720 ? 1080 : w > 854 || h > 480 ? 720 : h
export const sizeName = (p: Film['picture']) => sizeOf(p) === 2160 ? '4K' : `${sizeOf(p)}p`
const CHANNELS: Record<number, string> = { 1: 'mono', 6: '5.1', 7: '6.1', 8: '7.1' }
const soundName = (s: Sound) => [languageName(s.lang), s.title || CHANNELS[s.channels]].filter(Boolean).join(', ')

/** One for each language: what is said, not only the signs, and what stands beside the film before what has to be taken out of it. */
function tracksOf(f: Plays, path: string): Track[] {
  const best = new Map<string, Subtitles>(), rank = (s: Subtitles) => (s.key[0] === 'i' ? 2 : 0) + (s.kind ? 1 : 0)
  for (const s of f.subtitles) { const had = best.get(s.lang); if (s.kind !== 'forced' && (!had || rank(s) < rank(had))) best.set(s.lang, s) }
  return [...best.values()].map(s => ({ lang: s.lang || 'und', url: `${path}/subtitles/${s.key}.vtt`, key: s.key, fit: { by: s.by ?? 0, speed: s.speed ?? '' }, ...(s.key[0] === 'i' && { later: true }) }))
}

/** `tab`: tells the server which screen it is, as each watches at its own place. `path`: where it comes from. */
export function filmSource(f: Plays, tab = Math.random().toString(36).slice(2, 12).padEnd(8, '0'), can = thisBrowser(), path = `/api/films/${f.id}`): Source & { way: (quality: string, sound: number) => Way } {
  const failed = new Set<Way>(), sizes = f.sizes.map(String)
  const way = (quality: string, sound: number): Way => {
    const best = quality === 'original' ? wayFor(f, sound, can) : 'convert'
    return best === 'file' && failed.has('file') ? (f.copies ? 'copy' : 'convert') : best
  }
  const original = () => !failed.has('copy') && way('original', 0) !== 'convert'
  const qualities = (): [string, string][] => [...(original() ? [['original', msg`${sizeName(f.picture)}, original`] as [string, string]] : []), ...sizes.map(s => [s, `${s}p`] as [string, string])]
  return {
    way, qualities, first: () => atMost(qualities(), begins(), sizeOf(f.picture)), sounds: f.sounds.map(soundName), tracks: tracksOf(f, path), chapters: f.chapters, skips: f.skips, board: `${path}/board`,
    moved: (key, fit) => background(`${path}/subtitles/${key}`, { method: 'PUT', json: fit }),
    at(quality, sound, from) {
      const w = way(quality, sound)
      if (w === 'file') return { url: `${path}/file`, stream: false }
      return { url: `${path}/${tab}/${quality === 'original' && w === 'copy' ? 0 : quality === 'original' ? sizes[0] : quality}-${sound}/index.m3u8?from=${Math.floor(from)}`, stream: true }
    },
    made: (quality, sound) => way(quality, sound) === 'convert' ? Number(quality === 'original' ? sizes[0] : quality) : 0,
    worse(quality) {
      if (quality === 'original') { failed.add(way('original', 0)); return qualities()[0]![0] }
      return sizes[sizes.indexOf(quality) + 1] ?? null
    },
    keep: (time, duration) => keepPlace(f.id, time, f.duration || duration),
    stop: () => { void api(`/api/films/stop/${tab}`, { method: 'POST', quiet: true, keepalive: true }).catch(() => {}) },
  }
}

/** As the player knows a video. `start`: from its beginning, wherever one was. */
export const asVideo = (f: Pick<Film, 'id' | 'title' | 'duration' | 'time'>, source?: Source, start = false): VideoDetails => ({
  id: f.id, title: f.title, channel_id: '', channel_name: '', duration: f.duration, view_count: 0, upload_date: '', downloaded_at: '', height: 0, ghost: false, time: start ? 0 : f.time, watched: false, fresh: false, later: false,
  description: '', like_count: 0, file_path: '', status: 'active', playlists: [], ...(source && { source }),
})
