/** What the server sends. Only fields the interface reads are listed. */
export interface Channel {
  id: string; name: string; url: string; thumbnail: string; enabled: boolean | number
  latest_upload: string; subscriber_count: number | null; error_count: number; last_error: string; last_checked: string; playback_speed: number
  download_mode: 'all' | 'latest'; quality: string | null; notify: boolean; rate_limit_kbps: number; keep_last_n: number; max_storage_gb: number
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
  time: number; watched: boolean; fresh: boolean; later: boolean
}
export interface VideoDetails extends Video { description: string; like_count: number; file_path: string; status: string; playlists: string[] }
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
  skin: 'expressive' | 'glass' | 'dot'; glass_tint: number; glass_colours: boolean; glass_strength: number; dot_accent: string; dot_mono: boolean
  quality: string; loop_video: boolean; incognito: boolean; new_badge_days: number; feed_add_button: boolean
  view_mode: 'grid' | 'list'; card_density: 'compact' | 'comfortable' | 'spacious'; thumbnail_size: 'small' | 'medium' | 'large'
  feed_filter: Filter; feed_sort: Sort
  player_mode: string; autoplay: boolean; volume: number; playback_rate: number; playback_quality: string; playlist_countdown: number
  show_subtitles: boolean; subtitle_lang: string; subtitle_size: 'small' | 'medium' | 'large'; subtitle_bg: 'none' | 'semi' | 'solid'
  sponsorblock_enabled: boolean; sponsorblock_categories: string | string[]
  dearrow_enabled: boolean; dearrow_titles: boolean; dearrow_thumbnails: boolean; comments_enabled: boolean
  watched_style: 'dim' | 'strikethrough' | 'normal' | 'hidden'
  [other: string]: unknown
}
export type Topic = 'videos' | 'channels' | 'progress' | 'playlists' | 'later' | 'seen' | 'settings'
export interface Changes {
  topics: Record<Topic, string>
  counts: { new: Record<string, number>; later: number; rejected: number }
  downloads: Download[]
}
