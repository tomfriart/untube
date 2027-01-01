/** What the server sends. Only fields the interface reads are listed. */
import type { Source } from '../player/playback'
import type { Card as OfCinema } from '../films/list'
import type { Card } from './me'

export interface Channel {
  id: string; name: string; url: string; thumbnail: string; enabled: boolean | number
  latest_upload: string; subscriber_count: number | null; error_count: number; last_error: string; last_checked: string; playback_speed: number
  download_mode: 'all' | 'latest'; quality: string | null; notify: boolean; /** Off: its videos are only on its own page. */ in_feed: boolean; /** Without its Shorts, also when they are not skipped for everybody. */ skip_shorts?: boolean; rate_limit_kbps: number; keep_last_n: number; max_storage_gb: number
  /** In days; 0 is any age. */ max_days_old: number
  /** `null` follows the settings under Downloads. */ max_video_duration: number | null; auto_delete_days: number | null
}
export interface Tag { id: number; name: string; color: string; video_count: number; channel_count: number }
/** A video as lists show it. */
export interface Video {
  id: string; title: string; channel_id: string; channel_name: string; duration: number; view_count: number
  upload_date: string; downloaded_at: string; height: number
  /** Deleted from disk, still listed so it can be downloaded again. */
  ghost: boolean
  /** Of a grey card: its file still is there, because of somebody else or in the bin. */
  there?: boolean
  time: number; watched: boolean; fresh: boolean; later: boolean
  /** Only in the list of what others sent; nobody when they are gone. */
  from?: Card | null; note?: string
  /** It is a film or an episode of Cinema, in a playlist. */
  film?: OfCinema
}
export interface VideoDetails extends Video { description: string; like_count: number; file_path: string; /** What kind of picture the file has; '' is not known. */ codec?: string; status: string; playlists: string[]
  /** Somebody sent it, and this is the first time it is opened. */
  sent?: boolean
  /** Opens this one video for a TV, once people sign in. */
  pass?: string
  /** It comes from somewhere else than what UnTube downloaded, with choices of its own. */
  source?: Source }
export interface VideoPage { videos: Video[]; total: number; ghosts: number; unwatched: number; page: number; pages: number }
export type Filter = 'All' | 'New' | 'Unseen' | 'Today' | 'This week' | 'Unwatched' | 'In progress'
export type Sort = 'date' | 'views' | 'channel'
export interface Playlist { id: string; name: string; description: string; video_count: number; created_at: string; updated_at: string }
export interface Download {
  id: string; title: string; channel_id: string; channel_name: string; thumbnail: string; duration: number
  status: 'queued' | 'starting' | 'checking' | 'downloading' | 'processing' | 'cancelling'
  progress: number; speed: number; eta: number
}
export interface Settings {
  theme: 'auto' | 'light' | 'dark'; accent: string; accent_custom: string
  skin: 'expressive' | 'glass' | 'dot'; glass_tint: number; glass_colours: boolean; glass_strength: number; expressive_colours: boolean; dot_colours: boolean; dot_accent: string; dot_mono: boolean
  door_skin: '' | 'expressive' | 'glass' | 'dot'; door_theme: 'auto' | 'light' | 'dark'; door_accent: string
  quality: string; loop_video: boolean; player_rounded: boolean; language: 'auto' | 'en' | 'nl'; incognito: boolean; new_badge_days: number; feed_add_button: boolean
  view_mode: 'grid' | 'list'; card_density: 'compact' | 'comfortable' | 'spacious'; thumbnail_size: 'small' | 'medium' | 'large'
  feed_filter: Filter; feed_sort: Sort
  player_mode: string; autoplay: boolean; volume: number; playback_rate: number; /** Whether the two after it say in which quality a video begins. */ auto_quality: boolean; /** On Wi-Fi. */ playback_quality: string; /** Empty: as on Wi-Fi. */ playback_quality_mobile: string; playlist_countdown: number; intro_skip: string; ending_skip: string
  show_subtitles: boolean; subtitle_lang: string; subtitle_size: 'small' | 'medium' | 'large'; subtitle_bg: 'none' | 'semi' | 'solid'
  sponsorblock_enabled: boolean; sponsorblock_categories: string | string[]
  dearrow_enabled: boolean; dearrow_titles: boolean; dearrow_thumbnails: boolean; comments_enabled: boolean
  watched_style: 'dim' | 'strikethrough' | 'normal' | 'hidden'
  /** Only while nobody signs in: what Me says otherwise. */ films?: boolean; shelves?: { folder: string; name: string }[]
  [other: string]: unknown
}
export type Topic = 'videos' | 'channels' | 'progress' | 'playlists' | 'later' | 'seen' | 'sent' | 'settings' | /** Only when people sign in. */ 'me' | 'asked'
export interface Changes {
  topics: Record<Topic, string>
  counts: { new: Record<string, number>; later: number; rejected: number; sent?: number; /** For admins. */ requests?: number; /** For who looks after children. */ wishes?: Record<string, number> }
  downloads: Download[]
  /** For who looks after children. */
  coming?: Coming[]
  /** Who asks to watch along with them now. */
  together?: Invite[]
}
/** `since`: how many seconds ago it began. */
export interface Invite { code: string; from: Card; video: { id: string; kind: 'video' | 'film'; title: string; duration: number }; since: number }
/** A video on its way to a child. `waiting`: it does not start by itself soon, and `why` says why. */
export interface Coming { child: number; id: string; title: string; thumbnail: string; duration: number; status: Download['status'] | 'waiting'; progress: number; why: string; tries: number; error: string }
