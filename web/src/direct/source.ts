/** A video directly from YouTube, for the player. The server gives it in pieces, and converts nothing. */
import { settings } from '../data/library'
import type { VideoDetails } from '../data/types'
import { asVideo } from '../films/source'
import { pictureUrl } from '../lib/images'
import { msg } from '../lib/words'
import { chaptersOf, languageName } from '../player/logic'
import type { Source } from '../player/playback'
import { placeOf, setPlace } from './place'

/** What YouTube says of it. */
export interface Direct extends Pick<VideoDetails, 'id' | 'title' | 'channel_id' | 'channel_name' | 'duration' | 'view_count' | 'like_count' | 'upload_date' | 'description'> {
  thumbnail: string; /** Of the pictures that every browser plays, the best first. */ sizes: number[]
  /** The original first. */ sounds: { lang: string; original: boolean }[]; subtitles: { lang: string; url: string }[]
}
/** One that whoever asks has already. */
export interface Here { there: true; file: string }
export const isHere = (d: Direct | Here): d is Here => 'there' in d
export const directAt = (id: string) => `/api/direct/${encodeURIComponent(id)}`

export function directSource(d: Direct): Source {
  const sizes = d.sizes.map(String), most = Number(settings.peek().playback_quality) || Infinity
  return {
    qualities: () => sizes.map(s => [s, `${s}p`]), first: () => sizes.find(s => Number(s) <= most) ?? sizes.at(-1)!, worse: quality => sizes[sizes.indexOf(quality) + 1] ?? null,
    sounds: d.sounds.map(s => s.original ? msg`${languageName(s.lang)} (original)` : languageName(s.lang)), tracks: d.subtitles.map(s => ({ ...s, later: true })), chapters: chaptersOf(d.description, d.duration),
    at: (quality, sound) => ({ url: `${directAt(d.id)}/${quality}-${sound}/index.m3u8`, stream: true }),
    keep: (time, duration) => setPlace(d.id, time, duration), stop: () => {},
    counts: true, poster: pictureUrl(d.thumbnail), lost: msg`YouTube did not answer. Try again in a moment.`,
  }
}

/** As the player knows a video, from where one was. */
export const asDirect = (d: Direct): VideoDetails => ({
  ...asVideo({ ...d, time: placeOf(d.id) }, directSource(d)),
  channel_id: d.channel_id, channel_name: d.channel_name, view_count: d.view_count, like_count: d.like_count, upload_date: d.upload_date, description: d.description,
})
/** For who only wants to see what it is: from its beginning, and nothing of it is kept or counts. */
export const asLook = (d: Direct): VideoDetails => asVideo({ ...d, time: 0 }, { ...directSource(d), keep: () => {}, counts: false })
