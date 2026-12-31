/** What plays at the host, for the player of who watches along. All of it comes from their seat. */
import { settings } from '../data/library'
import type { VideoDetails } from '../data/types'
import { keepPlace } from '../films/seen'
import { asVideo, filmSource, thisBrowser, type Plays } from '../films/source'
import { background } from '../lib/api'
import { qualitiesFor, qualityFor, shows } from '../player/logic'
import type { Source } from '../player/playback'
import { talk } from './talk'

interface What { title: string; duration: number; /** Whoever watches along has it too. */ mine: boolean }
export interface OfFilm extends What, Omit<Plays, 'skips'> { kind: 'film' }
export interface OfVideo extends What { id: string; kind: 'video'; /** Its channel. */ of: string; height: number; codec: string; subtitles: { key: string; lang: string; default: boolean }[] }

/** The file itself where the browser shows it, or a size that is made for all who watch in it. */
function videoSource(v: OfVideo, here: string): Omit<Source, 'keep' | 'stop'> {
  const made = !shows(v.codec), wanted = (converted: boolean) => qualityFor(settings.peek().playback_quality, v.height, converted)
  let fails = made
  return {
    qualities: () => qualitiesFor(v.height, fails), first: () => wanted(made), worse: quality => quality === 'original' ? (fails = true, wanted(true)) : null, made: quality => Number(quality) || 0,
    sounds: [], tracks: v.subtitles.map(t => ({ lang: t.lang, url: `${here}/subtitles/${encodeURIComponent(t.key)}.vtt` })), chapters: [],
    at: quality => quality === 'original' ? { url: `${here}/file`, stream: false } : { url: `${here}/${quality}/index.m3u8`, stream: true },
  }
}

/** As the player knows it. `path`: the address of the seat. `at`: where the others are. */
export function shown(got: OfFilm | OfVideo, path: string, guest: boolean, at: number): VideoDetails {
  const here = `${path}/${encodeURIComponent(got.id)}`, own = got.mine && !guest, film = got.kind === 'film'
  const { moved: _, board: __, ...source } = film ? filmSource(got, undefined, thisBrowser(), here) : { ...videoSource(got, here), moved: undefined, board: undefined }
  const all: Source = {
    ...source, poster: `${here}/picture`, stop: () => { void talk(`${here}/stop`, {}, true) },
    keep: !own ? () => {} : film ? (time, duration) => keepPlace(got.id, time, got.duration || duration) : time => { void background(`/api/progress/${encodeURIComponent(got.id)}`, { method: 'PUT', json: { time }, keepalive: true }) },
    ...(guest ? { counts: false } : !film && { counts: true }),
  }
  return { ...asVideo({ id: got.id, title: got.title, duration: got.duration, time: at }, all), ...(!film && { channel_name: got.of, codec: got.codec, height: got.height }) }
}
