/** Every section and row of the settings, described once. The pages and the search
    both read this, so neither can miss one. Rows that hold a setting carry the name
    the server knows it by. */
import type { Tab } from '../../shell/router'

export interface Item { tab: Tab; title: string; text?: string; /** Other words people may search for. */ words?: string; /** Where to go when this row is not shown now. */ under?: string }
const describe = <T extends Record<string, Item>>(items: T): T => items

export const SECTIONS = describe({
  get: { tab: 'downloads', title: 'Get videos' },
  queue: { tab: 'downloads', title: 'Waiting downloads', words: 'queue retry failed priority urgent run now stuck' },
  files: { tab: 'downloads', title: 'Video files' },
  checking: { tab: 'downloads', title: 'Checking channels' },
  speed: { tab: 'downloads', title: 'Speed and times' },
  subtitles: { tab: 'downloads', title: 'Subtitles', words: 'captions' },
  cleaning: { tab: 'downloads', title: 'Cleaning up', words: 'retention cleanup delete old' },
  storage: { tab: 'downloads', title: 'Storage', words: 'disk space free full cleanup' },
  notifications: { tab: 'downloads', title: 'Notifications', words: 'messages alerts' },
  skipped: { tab: 'downloads', title: 'Skipped videos', words: 'unskip too long shorts ignored' },
  cookies: { tab: 'downloads', title: 'YouTube account', words: 'cookies login sign in age restricted members only private' },
  player: { tab: 'playback', title: 'Player' },
  captions: { tab: 'playback', title: 'How subtitles look' },
  sponsors: { tab: 'playback', title: 'Sponsored parts' },
  dearrow: { tab: 'playback', title: 'Titles and pictures' },
  below: { tab: 'playback', title: 'Below the video' },
  watch_time: { tab: 'playback', title: 'Watch time', words: 'statistics hours watched today week month' },
  channel_list: { tab: 'channels', title: 'Channels', words: 'subscriptions pause edit remove health error check' },
  tag_list: { tab: 'tags', title: 'Tags', words: 'labels colours categories' },
  rule_list: { tab: 'rules', title: 'Rules', words: 'filter automatic pattern regex reject keep tag' },
  look: { tab: 'appearance', title: 'Theme and colour' },
  cards: { tab: 'appearance', title: 'Video cards' },
  on_phone: { tab: 'appearance', title: 'On a phone' },
  privacy: { tab: 'appearance', title: 'Privacy' },
  about: { tab: 'system', title: 'This UnTube' },
  ytdlp: { tab: 'system', title: 'yt-dlp', words: 'ytdlp downloader update version restart latest' },
  backups: { tab: 'system', title: 'Backups', words: 'database restore download copy safety' },
  transfer: { tab: 'system', title: 'Move data in and out' },
  log: { tab: 'system', title: 'Log', words: 'activity messages errors yt-dlp output' },
})
export type SectionName = keyof typeof SECTIONS

export const ITEMS = describe({
  check_now: { tab: 'downloads', title: 'Check for new videos', text: 'Looks at every channel that is not paused.', words: 'refresh now update' },
  add_video: { tab: 'downloads', title: 'Download one video', text: 'By its link, without adding the channel.', words: 'url single one-off' },
  import_list: { tab: 'downloads', title: 'Import a playlist or channel', text: 'See what is in it first, then choose what to download.', words: 'url preview list' },
  downloads_paused: { tab: 'downloads', title: 'Pause downloads', text: 'What is downloading now is finished first.', words: 'stop resume hold' },

  quality: { tab: 'downloads', title: 'Quality', text: 'The highest one to download. A channel can have its own.', words: 'resolution 720 1080 4k best hd' },
  codec_preference: { tab: 'downloads', title: 'File type', text: 'Compatible files play everywhere. Small ones save space, but older devices may not play them.', words: 'codec h264 aac av1 hevc efficiency compatibility' },
  skip_shorts: { tab: 'downloads', title: 'Skip Shorts', text: 'Leaves out short vertical videos.' },
  max_video_duration: { tab: 'downloads', title: 'Longest video', text: 'Longer ones are skipped. A channel can have its own limit.', words: 'maximum duration length limit minutes' },
  verify_downloads: { tab: 'downloads', title: 'Check finished files', text: 'Downloads a video again when its file cannot be played.', words: 'verify ffprobe corrupt integrity' },

  check_interval: { tab: 'downloads', title: 'Check every', text: 'How often UnTube looks for new videos.', words: 'interval schedule frequency minutes' },
  check_fetch_count: { tab: 'downloads', title: 'Videos per check', text: 'How many of the newest videos of each channel are looked at. More takes longer.', words: 'fetch count recent' },
  latest_recover_hours: { tab: 'downloads', title: 'Look back for missed videos', text: 'For channels that download only the latest video: also takes earlier ones from this time.', words: 'recovery window latest hours missed' },
  auto_pause_failed_channels: { tab: 'downloads', title: 'Pause failing channels', text: 'Stops checking a channel that keeps failing.', words: 'automatic errors' },
  auto_pause_after: { tab: 'downloads', title: 'Pause after', text: 'Failed checks in a row.', words: 'failures channels', under: 'auto_pause_failed_channels' },

  max_concurrent: { tab: 'downloads', title: 'Downloads at once', text: 'More is faster, but YouTube may see it as a robot.', words: 'concurrent parallel simultaneous' },
  download_rate_limit_kbps: { tab: 'downloads', title: 'Speed limit', text: 'For all downloads. A channel can have its own.', words: 'bandwidth rate kb slow' },
  quiet_hours_enabled: { tab: 'downloads', title: 'Quiet hours', text: 'New downloads wait until these hours are over.', words: 'schedule night time' },
  quiet_hours_start: { tab: 'downloads', title: 'Quiet from', under: 'quiet_hours_enabled' },
  quiet_hours_end: { tab: 'downloads', title: 'Quiet until', under: 'quiet_hours_enabled' },

  subtitle_langs: { tab: 'downloads', title: 'Languages', text: 'Codes separated by commas, the preferred one first, such as en, nl.', words: 'subtitle captions language' },
  subtitle_backfill: { tab: 'downloads', title: 'Keep looking for missing ones', text: 'Tries again later when a video has no subtitles yet.', words: 'subtitle backfill retry background' },
  missing_subtitles: { tab: 'downloads', title: 'Videos without subtitles', words: 'missing captions fetch upload srt vtt' },

  auto_delete_days: { tab: 'downloads', title: 'Delete videos after', text: 'Counted from the day of the download. A channel can have its own.', words: 'automatic remove old days' },
  smart_retention_days: { tab: 'downloads', title: 'Reject watched videos after', text: 'Moves videos you finished to Rejected. Videos that a rule keeps stay.', words: 'smart retention archive watched' },
  smart_retention_protect_liked: { tab: 'downloads', title: 'Protect saved videos', text: 'Never rejects what is in a playlist or in Watch Later.', words: 'retention playlist later', under: 'smart_retention_days' },
  rejected_retention_days: { tab: 'downloads', title: 'Delete rejected videos after', text: 'Counted from the day a video was rejected.', words: 'retention archive remove' },

  min_free_gb: { tab: 'downloads', title: 'Keep free', text: 'New downloads wait while less space than this is left.', words: 'disk guard space gb full minimum' },
  stale_part_days: { tab: 'downloads', title: 'Unfinished files are old after', text: 'Pieces of downloads that never finished.', words: 'part stale days' },
  auto_cleanup_parts: { tab: 'downloads', title: 'Delete old unfinished files', text: 'UnTube does this by itself.', words: 'part stale automatic clean' },
  unfinished_files: { tab: 'downloads', title: 'Old unfinished files', words: 'part stale clean delete' },
  unknown_files: { tab: 'downloads', title: 'Files UnTube does not know', words: 'orphans unknown clean delete' },
  file_permissions: { tab: 'downloads', title: 'File permissions', text: 'Gives all files to the user and group set for this container.', words: 'puid pgid owner fix rights' },
  channel_limits: { tab: 'downloads', title: 'Limits of channels', text: 'Applies "Keep the newest" and "Most space" of each channel right away. Otherwise once a day.', words: 'enforce retention keep last storage' },
  library_check: { tab: 'downloads', title: 'Library check', text: 'Finds videos without a file, files without a video, and double files.', words: 'health missing untracked duplicate reconcile scan' },

  ntfy_url: { tab: 'downloads', title: 'ntfy address', text: 'Sends messages to your phone. For new videos, also turn it on for the channel.', words: 'notification push topic' },
  webhook_url: { tab: 'downloads', title: 'Webhook address', text: 'Sends the same messages to another program, such as Discord.', words: 'notification json post slack' },
  app_url: { tab: 'downloads', title: 'Address of UnTube', text: 'Tapping a message opens this address.', words: 'notification link url' },
  notify_failures: { tab: 'downloads', title: 'When a download gives up', text: 'After the last try.', words: 'notification failed' },
  notify_disk: { tab: 'downloads', title: 'When space runs out', text: 'At most once every 6 hours.', words: 'notification disk low' },
  notify_channel_errors: { tab: 'downloads', title: 'When a channel fails', words: 'notification error' },
  notify_test: { tab: 'downloads', title: 'Try it', text: 'Sends a test message to the addresses above.', words: 'notification test' },
  cookies_file: { tab: 'downloads', title: 'cookies.txt', words: 'cookies login netscape browser' },

  player_mode: { tab: 'playback', title: 'Player', text: "UnTube's player shows chapters and sponsored parts. The other one is your browser's.", words: 'custom default native controls' },
  playback_quality: { tab: 'playback', title: 'Playback quality', text: 'A smaller one is made while you watch, for slow connections.', words: 'hls original 720 1080 stream' },
  autoplay: { tab: 'playback', title: 'Start by itself', text: 'Plays a video as soon as you open it.', words: 'autoplay automatic' },
  loop_video: { tab: 'playback', title: 'Repeat', text: 'Starts the video again when it ends.', words: 'loop' },
  playlist_countdown: { tab: 'playback', title: 'Pause between playlist videos', text: 'Time to stop the next one from starting.', words: 'countdown next queue seconds' },
  subtitle_size: { tab: 'playback', title: 'Size', words: 'subtitles captions text' },
  subtitle_bg: { tab: 'playback', title: 'Background', words: 'subtitles captions box' },
  sponsorblock_enabled: { tab: 'playback', title: 'Skip sponsored parts', text: 'As marked by the users of SponsorBlock.', words: 'sponsorblock ads' },
  sponsorblock_categories: { tab: 'playback', title: 'What to skip', words: 'sponsorblock categories intro outro interaction music self promotion', under: 'sponsorblock_enabled' },
  dearrow_enabled: { tab: 'playback', title: 'Honest titles and pictures', text: 'Replaces clickbait with what the users of DeArrow suggest.', words: 'dearrow clickbait' },
  dearrow_titles: { tab: 'playback', title: 'Replace titles', words: 'dearrow', under: 'dearrow_enabled' },
  dearrow_thumbnails: { tab: 'playback', title: 'Replace pictures', words: 'dearrow thumbnails', under: 'dearrow_enabled' },
  comments_enabled: { tab: 'playback', title: 'Figures and comments', text: 'Views, likes and what people wrote on YouTube.', words: 'comments stats' },

  skin: { tab: 'appearance', title: 'Theme', text: 'How everything looks. Nothing changes its place.', words: 'skin style design expressive glass dot ios iphone apple nothing google material' },
  glass_tint: { tab: 'appearance', title: 'Glass', text: 'How much shows through.', words: 'transparent clear tinted blur', under: 'skin' },
  glass_colours: { tab: 'appearance', title: 'Colours of your videos', text: 'The page takes the colours of the video in view.', words: 'background blur ambient glow picture', under: 'skin' },
  glass_strength: { tab: 'appearance', title: 'Strength of the colours', words: 'background intensity faint strong', under: 'skin' },
  dot_mono: { tab: 'appearance', title: 'Pictures', text: 'Videos keep their colours.', words: 'black white grey thumbnails', under: 'skin' },
  theme: { tab: 'appearance', title: 'Light or dark', text: 'Auto follows your device.', words: 'theme mode night' },
  accent: { tab: 'appearance', title: 'Colour', text: 'Used for buttons, progress and highlights.', words: 'accent color blue red custom' },
  view_mode: { tab: 'appearance', title: 'Layout', text: 'How videos are arranged in the feed.', words: 'grid list view' },
  card_density: { tab: 'appearance', title: 'Spacing', text: 'Room around each card.', words: 'density compact comfortable spacious' },
  thumbnail_size: { tab: 'appearance', title: 'Thumbnail size', text: 'Smaller thumbnails fit more videos.', words: 'pictures large small' },
  watched_style: { tab: 'appearance', title: 'Watched videos', text: 'How they look in the feed.', words: 'dim strike' },
  new_badge_days: { tab: 'appearance', title: 'New badge', text: 'How long after its download a video is marked as new.', words: 'days recent' },
  feed_add_button: { tab: 'appearance', title: 'Add button in the feed', text: 'Without it you can still add from the dashboard and these settings.', words: 'mobile plus hide show channel video header' },
  incognito: { tab: 'appearance', title: 'Incognito', text: 'Watching leaves no history or progress.', words: 'private history' },

  version: { tab: 'system', title: 'Version', words: 'app schema database number' },
  metadata_refresh: { tab: 'system', title: 'Update details of videos', text: 'Asks YouTube again for views, likes and descriptions. Also happens by itself every week. Takes a while.', words: 'metadata refresh' },
  api_key: { tab: 'system', title: 'API key', words: 'password secret security' },
  backup_enabled: { tab: 'system', title: 'Back up every night', text: 'At 03:30. One is also made before each update of the database.', words: 'daily automatic database' },
  backup_keep: { tab: 'system', title: 'Keep', text: 'Older backups are deleted.', words: 'backup number how many' },
  backup_now: { tab: 'system', title: 'Back up now', text: 'The database: channels, settings, history and playlists. Not the videos.', words: 'create' },
  backup_restore: { tab: 'system', title: 'Restore from a file', text: 'Puts back a database you downloaded earlier.', words: 'backup upload sqlite' },
  export: { tab: 'system', title: 'Export', text: 'Channels, settings and watch progress in one file.', words: 'json download' },
  import: { tab: 'system', title: 'Import', text: 'From a file made with Export.', words: 'json upload' },
  import_opml: { tab: 'system', title: 'Subscriptions from another program', text: 'An OPML file.', words: 'import opml xml rss' },
  import_takeout: { tab: 'system', title: 'Subscriptions from Google Takeout', text: 'The file subscriptions.html.', words: 'import youtube html' },
})
export type ItemName = keyof typeof ITEMS

/** What each channel can have for itself, shown when it is opened. */
export const CHANNEL_ITEMS = describe({
  enabled: { tab: 'channels', title: 'Look for new videos', text: 'Off pauses this channel. Its videos stay.', words: 'pause resume enable' },
  download_mode: { tab: 'channels', title: 'Download', text: 'Everything, or only the newest video from now on.', words: 'mode latest all' },
  max_days_old: { tab: 'channels', title: 'Not older than', text: 'Older videos are left alone.', words: 'age days maximum' },
  max_video_duration: { tab: 'channels', title: 'Longest video', text: 'Longer ones are skipped.', words: 'duration length limit minutes' },
  quality: { tab: 'channels', title: 'Quality', words: 'resolution override' },
  rate_limit_kbps: { tab: 'channels', title: 'Speed limit', words: 'bandwidth rate' },
  keep_last_n: { tab: 'channels', title: 'Keep the newest', text: 'Older downloads of this channel are deleted, once a day.', words: 'retention number last' },
  max_storage_gb: { tab: 'channels', title: 'Most space', text: 'The oldest downloads are deleted when it takes more.', words: 'storage quota gb disk' },
  auto_delete_days: { tab: 'channels', title: 'Delete videos after', text: 'Counted from the day of the download.', words: 'retention days' },
  playback_speed: { tab: 'channels', title: 'Playback speed', text: 'How its videos start playing.', words: 'rate faster' },
  notify: { tab: 'channels', title: 'Message for new videos', text: 'Through the addresses under Downloads, Notifications.', words: 'notification' },
  tags: { tab: 'channels', title: 'Tags', words: 'labels' },
  url: { tab: 'channels', title: 'Address', text: 'The page of the channel on YouTube.', words: 'url link handle' },
})
export type ChannelItem = keyof typeof CHANNEL_ITEMS

export interface Hit { key: string; tab: Tab; at?: string; title: string; text: string }
const TAB_WORDS: Partial<Record<Tab, string>> = { appearance: 'look theme', system: 'maintenance' }

/** What matches all words, titles first. */
export function search(query: string, tabs: readonly Tab[], channels: readonly { id: string; name: string }[]): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found: { hit: Hit; rank: number }[] = []
  const add = (hit: Hit, more = '') => {
    const title = hit.title.toLowerCase(), all = `${title} ${hit.text} ${more} ${hit.tab}`.toLowerCase()
    if (words.every(w => all.includes(w))) found.push({ hit, rank: title.startsWith(words[0]!) ? 0 : words.every(w => title.includes(w)) ? 1 : 2 })
  }
  for (const tab of tabs) add({ key: tab, tab, title: tab[0]!.toUpperCase() + tab.slice(1), text: 'Settings page' }, TAB_WORDS[tab])
  for (const [name, s] of Object.entries(SECTIONS) as [string, Item][]) if (s.title !== s.tab[0]!.toUpperCase() + s.tab.slice(1)) add({ key: name, tab: s.tab, at: name, title: s.title, text: s.text ?? '' }, s.words)
  for (const [name, i] of Object.entries(ITEMS) as [string, Item][]) add({ key: name, tab: i.tab, at: name, title: i.title, text: i.text ?? '' }, i.words)
  for (const [name, i] of Object.entries(CHANNEL_ITEMS) as [string, Item][]) add({ key: `of ${name}`, tab: 'channels', title: `${i.title}, for one channel`, text: 'Open a channel to change it.' }, `${i.text ?? ''} ${i.words ?? ''}`)
  for (const c of channels) add({ key: c.id, tab: 'channels', at: c.id, title: c.name || c.id, text: 'Channel' })
  return found.sort((a, b) => a.rank - b.rank).map(f => f.hit)
}
