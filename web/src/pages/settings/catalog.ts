/** Every section and row of the settings, described once. The pages and the search
    both read this, so neither can miss one. Rows that hold a setting carry the name
    the server knows it by. */
import { ADMIN_TABS, TABS, type AdminTab, type Route, type Tab } from '../../shell/router'

type Home = Tab | `admin/${AdminTab}`
export interface Item {
  tab: Tab; title: string; text?: string
  /** Other words people may search for. */ words?: string
  /** Where to go when this row is not shown now. */ under?: string
  /** Only while nobody signs in, or only once people do. */ when?: 'alone' | 'several'
  /** Its page once people sign in; else what stood under Downloads and System is for admins. */ then?: Home
  /** Once people sign in: only for admins, although it is not on a page of theirs. */ admins?: true
  /** What it says once people sign in, when that differs. */ signed?: { title?: string; text?: string }
}
const describe = <T extends Record<string, Item>>(items: T): T => items

export const SECTIONS = describe({
  signing_in: { tab: 'you', title: 'Signing in', words: 'login account' },
  kids_profiles: { tab: 'you', title: 'Kids profiles', words: 'children child junior son daughter look after' },
  your_space: { tab: 'you', title: 'Your space', words: 'storage gb limit full' },
  your_devices: { tab: 'you', title: 'Your devices', words: 'sign out phone tablet computer' },
  my_messages: { tab: 'you', title: 'Messages', words: 'notifications alerts' },
  your_data: { tab: 'you', title: 'Your data' },
  get: { tab: 'downloads', then: 'channels', title: 'Get videos' },
  for_all: { tab: 'downloads', title: 'For everybody', when: 'several' },
  queue: { tab: 'downloads', title: 'Waiting downloads', words: 'queue retry failed priority urgent run now stuck' },
  files: { tab: 'downloads', title: 'Video files' },
  checking: { tab: 'downloads', title: 'Checking channels' },
  speed: { tab: 'downloads', title: 'Speed and times' },
  subtitles: { tab: 'downloads', title: 'Subtitles', words: 'captions' },
  cleaning: { tab: 'downloads', then: 'channels', title: 'Cleaning up', words: 'retention cleanup delete old' },
  storage: { tab: 'downloads', then: 'admin/storage', title: 'Storage', words: 'disk space free full cleanup' },
  several_have: { tab: 'downloads', then: 'admin/storage', title: 'Videos that several people have', words: 'shared saved once twice', when: 'several', under: 'storage' },
  bin_rules: { tab: 'downloads', then: 'admin/storage', title: 'Cleaning up', words: 'trash recycle bin space', when: 'several' },
  disk_files: { tab: 'downloads', then: 'admin/storage', title: 'Files on the disk', words: 'cleanup repair', when: 'several' },
  notifications: { tab: 'downloads', title: 'Notifications', words: 'messages alerts', signed: { title: 'Messages about the server' } },
  skipped: { tab: 'downloads', then: 'channels', title: 'Skipped videos', words: 'unskip too long shorts ignored' },
  refused: { tab: 'downloads', title: 'What YouTube gives nobody', words: 'skipped members only private removed blocked', when: 'several' },
  cookies: { tab: 'downloads', title: 'YouTube account', words: 'cookies login sign in age restricted members only private' },
  player: { tab: 'playback', title: 'Player' },
  captions: { tab: 'playback', title: 'How subtitles look' },
  sponsors: { tab: 'playback', title: 'Sponsored parts' },
  dearrow: { tab: 'playback', title: 'Titles and pictures' },
  below: { tab: 'playback', title: 'Below the video' },
  watch_time: { tab: 'playback', title: 'Watch time', words: 'statistics hours watched today week month' },
  channel_list: { tab: 'channels', title: 'Channels', words: 'subscriptions pause edit remove health error check' },
  elsewhere: { tab: 'channels', title: 'Subscriptions from elsewhere', when: 'several' },
  asked: { tab: 'channels', title: 'You asked for', words: 'requests questions waiting answer admin', when: 'several', under: 'channel_list' },
  answered: { tab: 'channels', then: 'admin/requests', title: 'Answered', words: 'requests questions said yes no', when: 'several' },
  tag_list: { tab: 'tags', title: 'Tags', words: 'labels colours categories' },
  rule_list: { tab: 'rules', title: 'Rules', words: 'filter automatic pattern regex reject keep tag' },
  login_screen: { tab: 'system', title: 'Login screen', words: 'sign in who is watching door', when: 'several' },
  ways_in: { tab: 'system', then: 'admin/sign-in', title: 'Ways to sign in', words: 'login authentik oidc openid sso single password', when: 'several' },
  copy_over: { tab: 'system', then: 'admin/sign-in', title: 'Copy this into authentik', words: 'redirect uri callback address oidc logout back-channel sign out', when: 'several' },
  service: { tab: 'system', then: 'admin/sign-in', title: 'authentik', words: 'oidc openid issuer client secret provider', when: 'several' },
  who_is_what: { tab: 'system', then: 'admin/sign-in', title: 'Who becomes what', words: 'authentik groups roles admin member access', when: 'several' },
  new_people: { tab: 'system', then: 'admin/sign-in', title: 'New people', words: 'authentik account first time', when: 'several' },
  look: { tab: 'appearance', title: 'Theme and colour' },
  cards: { tab: 'appearance', title: 'Video cards' },
  on_phone: { tab: 'appearance', title: 'On a phone' },
  privacy: { tab: 'appearance', title: 'Privacy' },
  several: { tab: 'system', title: 'Several people', words: 'users family accounts profiles login', when: 'alone' },
  about: { tab: 'system', title: 'This UnTube' },
  ytdlp: { tab: 'system', title: 'yt-dlp', words: 'ytdlp downloader update version restart latest' },
  backups: { tab: 'system', title: 'Backups', words: 'database restore download copy safety' },
  transfer: { tab: 'system', title: 'Move data in and out' },
  log: { tab: 'system', title: 'Log', words: 'activity messages errors yt-dlp output' },
})
export type SectionName = keyof typeof SECTIONS

export const ITEMS = describe({
  picture: { tab: 'you', title: 'Name and picture', words: 'photo avatar face shape colour' },
  pin: { tab: 'you', title: 'PIN', text: 'For “Who’s watching?” on shared devices.', words: 'code digits' },
  my_outside: { tab: 'you', title: 'authentik', words: 'connect disconnect oidc openid sso login', under: 'password', when: 'several' },
  password: { tab: 'you', title: 'Password', words: 'login change' },
  biggest: { tab: 'you', title: 'What takes most', text: 'Your 50 biggest videos.', words: 'space size big large' },
  always_me: { tab: 'you', title: 'Always sign in with this profile', text: 'On this device. When it is off, UnTube opens with “Who’s watching?”, also after 30 minutes. “Switch person” turns it off.', words: 'shared family tablet login account others who is watching' },
  my_phone: { tab: 'you', title: 'On my phone', text: 'New videos of the channels where you turn that on.', words: 'notification push ntfy topic message' },
  my_data: { tab: 'you', title: 'Take it along', text: 'Channels, history and playlists in one file.', words: 'export download backup json' },

  check_now: { tab: 'downloads', then: 'channels', admins: true, title: 'Check for new videos', text: 'Looks at every channel that is not paused.', words: 'refresh now update' },
  add_video: { tab: 'downloads', then: 'channels', title: 'Download one video', text: 'By its link, without adding the channel.', words: 'url single one-off' },
  import_list: { tab: 'downloads', then: 'channels', title: 'Import a playlist or channel', text: 'See what is in it first, then choose what to download.', words: 'url preview list' },
  downloads_paused: { tab: 'downloads', title: 'Pause downloads', text: 'What is downloading now is finished first.', words: 'stop resume hold' },

  check_all: { tab: 'downloads', title: 'Check all channels', text: 'Looks for new videos for everybody.', words: 'refresh now update', when: 'several' },

  quality: { tab: 'downloads', then: 'channels', title: 'Quality', text: 'The highest one to download. A channel can have its own.', words: 'resolution 720 1080 4k best hd' },
  highest_quality: { tab: 'downloads', title: 'Highest quality', text: 'The best that anybody can choose.', words: 'resolution 720 1080 4k best limit', when: 'several' },
  codec_preference: { tab: 'downloads', title: 'File type', text: 'Compatible files play everywhere. Small ones save space, but older devices may not play them.', words: 'codec h264 aac av1 hevc efficiency compatibility' },
  skip_shorts: { tab: 'downloads', title: 'Skip Shorts', text: 'Leaves out short vertical videos.', signed: { text: 'Leaves out short vertical videos, for everybody.' } },
  max_video_duration: { tab: 'downloads', title: 'Longest video', text: 'Longer ones are skipped. A channel can have its own limit.', words: 'maximum duration length limit minutes', signed: { text: 'Longer ones are skipped, for everybody. You can give a channel of your own its own limit.' } },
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

  auto_delete_days: { tab: 'downloads', then: 'channels', title: 'Delete videos after', text: 'Counted from the day of the download. A channel can have its own.', words: 'automatic remove old days' },
  smart_retention_days: { tab: 'downloads', then: 'channels', title: 'Reject watched videos after', text: 'Moves videos you finished to Rejected. Videos that a rule keeps stay.', words: 'smart retention archive watched' },
  smart_retention_protect_liked: { tab: 'downloads', then: 'channels', title: 'Protect saved videos', text: 'Never rejects what is in a playlist or in Watch Later.', words: 'retention playlist later', under: 'smart_retention_days' },
  rejected_retention_days: { tab: 'downloads', then: 'channels', title: 'Delete rejected videos after', text: 'Counted from the day a video was rejected.', words: 'retention archive remove' },

  the_bin: { tab: 'downloads', then: 'admin/storage', title: 'The bin', words: 'trash recycle deleted look inside empty', when: 'several' },
  bin_days: { tab: 'downloads', then: 'admin/storage', title: 'Empty after', text: 'A file nobody has any more stays this long.', words: 'bin trash recycle days', when: 'several' },
  min_free_gb: { tab: 'downloads', then: 'admin/storage', title: 'Keep free', text: 'New downloads wait while less space than this is left.', words: 'disk guard space gb full minimum', signed: { title: 'Always keep free', text: 'Below this the bin is emptied first, then new downloads wait.' } },
  space_new: { tab: 'downloads', then: 'admin/storage', title: 'For a new person', text: 'The most space somebody new gets.', words: 'gb limit quota person', when: 'several' },
  take_turns: { tab: 'downloads', then: 'admin/storage', title: 'Take turns', text: 'One long list does not hold up the others.', words: 'fair queue downloads order', when: 'several' },
  stale_part_days: { tab: 'downloads', then: 'admin/storage', title: 'Unfinished files are old after', text: 'Pieces of downloads that never finished.', words: 'part stale days' },
  auto_cleanup_parts: { tab: 'downloads', then: 'admin/storage', title: 'Delete old unfinished files', text: 'UnTube does this by itself.', words: 'part stale automatic clean' },
  unfinished_files: { tab: 'downloads', then: 'admin/storage', title: 'Old unfinished files', words: 'part stale clean delete' },
  unknown_files: { tab: 'downloads', then: 'admin/storage', title: 'Files UnTube does not know', words: 'orphans unknown clean delete' },
  file_permissions: { tab: 'downloads', then: 'admin/storage', title: 'File permissions', text: 'Gives all files to the user and group set for this container.', words: 'puid pgid owner fix rights' },
  channel_limits: { tab: 'downloads', then: 'admin/storage', title: 'Limits of channels', text: 'Applies "Keep the newest" and "Most space" of each channel right away. Otherwise once a day.', words: 'enforce retention keep last storage' },
  library_check: { tab: 'downloads', then: 'admin/storage', title: 'Library check', text: 'Finds videos without a file, files without a video, and double files.', words: 'health missing untracked duplicate reconcile scan' },

  ntfy_url: { tab: 'downloads', title: 'ntfy address', text: 'Sends messages to your phone. For new videos, also turn it on for the channel.', words: 'notification push topic', then: 'you', admins: true, signed: { title: 'My own ntfy address', text: 'Goes before the topic that UnTube makes.' } },
  ntfy_server: { tab: 'downloads', title: 'ntfy server', text: 'Everybody’s messages go through this one. It has to be there for their phones too.', words: 'notification push address', when: 'several' },
  webhook_url: { tab: 'downloads', title: 'Webhook address', text: 'Sends the same messages to another program, such as Discord.', words: 'notification json post slack' },
  app_url: { tab: 'downloads', title: 'Address of UnTube', text: 'Tapping a message opens this address.', words: 'notification link url' },
  notify_failures: { tab: 'downloads', title: 'When a download gives up', text: 'After the last try.', words: 'notification failed' },
  notify_disk: { tab: 'downloads', title: 'When space runs out', text: 'At most once every 6 hours.', words: 'notification disk low' },
  notify_channel_errors: { tab: 'downloads', title: 'When a channel fails', words: 'notification error' },
  notify_test: { tab: 'downloads', title: 'Try it', text: 'Sends a test message to the addresses above.', words: 'notification test', signed: { text: 'Sends a test message to your phone and the webhook.' } },
  cookies_file: { tab: 'downloads', title: 'cookies.txt', words: 'cookies login netscape browser' },

  player_mode: { tab: 'playback', title: 'Player', text: "UnTube's player shows chapters and sponsored parts. The other one is your browser's.", words: 'custom default native controls' },
  playback_quality: { tab: 'playback', title: 'Playback quality', text: 'A smaller one is made while you watch, for slow connections.', words: 'hls original 720 1080 stream' },
  player_rounded: { tab: 'playback', title: 'Round corners', text: 'Of the player on a computer or tablet. Off makes them square, as on a phone.', words: 'rounded square corners edges player border' },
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
  expressive_colours: { tab: 'appearance', title: 'Colours of your videos', text: 'The page takes the colours of the video in view.', words: 'background blur ambient glow picture', under: 'skin' },
  dot_colours: { tab: 'appearance', title: 'Colours of your videos', text: 'The page takes the colours of the video in view, seen through dots.', words: 'background blur ambient glow picture', under: 'skin' },
  glass_strength: { tab: 'appearance', title: 'Strength of the colours', words: 'background intensity faint strong', under: 'skin' },
  dot_mono: { tab: 'appearance', title: 'Pictures', text: 'Videos keep their colours.', words: 'black white grey thumbnails', under: 'skin' },
  door_skin: { tab: 'system', title: 'Theme of the login screen', text: 'The same on every device, or the one that was used there last.', words: 'sign in fixed style design expressive glass dot', when: 'several' },
  door_theme: { tab: 'system', title: 'Login screen in light or dark', text: 'Auto follows the device.', words: 'sign in mode night', when: 'several', under: 'door_skin' },
  door_accent: { tab: 'system', title: 'Colour of the login screen', words: 'sign in accent color violet blue teal green', when: 'several', under: 'door_skin' },
  theme: { tab: 'appearance', title: 'Light or dark', text: 'Auto follows your device.', words: 'theme mode night' },
  door_calm: { tab: 'appearance', title: 'Reduce login screen motion', text: 'Only on this device, for a browser in which the shapes stutter.', words: 'sign in animation background slow firefox', when: 'several' },
  accent: { tab: 'appearance', title: 'Colour', text: 'Used for buttons, progress and highlights.', words: 'accent color blue red custom' },
  view_mode: { tab: 'appearance', title: 'Layout', text: 'How videos are arranged in the feed.', words: 'grid list view' },
  card_density: { tab: 'appearance', title: 'Spacing', text: 'Room around each card.', words: 'density compact comfortable spacious' },
  thumbnail_size: { tab: 'appearance', title: 'Thumbnail size', text: 'Smaller thumbnails fit more videos.', words: 'pictures large small' },
  watched_style: { tab: 'appearance', title: 'Watched videos', text: 'How they look in the feed.', words: 'dim strike' },
  new_badge_days: { tab: 'appearance', title: 'New badge', text: 'How long after its download a video is marked as new.', words: 'days recent' },
  feed_add_button: { tab: 'appearance', title: 'Add button in the feed', text: 'Without it you can still add from the dashboard and these settings.', words: 'mobile plus hide show channel video header' },
  incognito: { tab: 'appearance', title: 'Incognito', text: 'Watching leaves no history or progress.', words: 'private history' },

  passwords_on: { tab: 'system', then: 'admin/sign-in', title: 'Name and password', words: 'login authentik only disable', when: 'several' },
  outside_try: { tab: 'system', then: 'admin/sign-in', title: 'Try it', words: 'authentik oidc test check', when: 'several' },
  outside_on: { tab: 'system', then: 'admin/sign-in', title: 'authentik', text: 'Or another service with OpenID Connect.', words: 'login oidc openid sso single', when: 'several' },
  outside_address: { tab: 'system', then: 'admin/sign-in', title: 'Address of UnTube', text: 'Empty: the one you opened UnTube with. Fill it in when authentik knows only one; then everybody signs in there.', words: 'authentik oidc redirect uri hostname https domain', when: 'several' },
  outside_issuer: { tab: 'system', then: 'admin/sign-in', title: 'Address of authentik', text: 'In authentik it is called OpenID Configuration Issuer. It has to open from your phone and from the server.', words: 'authentik oidc issuer url', when: 'several' },
  outside_client: { tab: 'system', then: 'admin/sign-in', title: 'Client ID', words: 'authentik oidc', when: 'several' },
  outside_secret: { tab: 'system', then: 'admin/sign-in', title: 'Client secret', words: 'authentik oidc', when: 'several' },
  outside_name: { tab: 'system', then: 'admin/sign-in', title: 'Name on the button', words: 'authentik login screen', when: 'several' },
  outside_new: { tab: 'system', then: 'admin/sign-in', title: 'Make an account by itself', text: 'For whoever signs in for the first time and is in one of these groups.', words: 'authentik new person automatic', when: 'several' },

  set_up: { tab: 'system', title: 'Set it up', text: 'You choose a name and a password first.', words: 'several people users family accounts profiles sign in login password', when: 'alone' },
  version: { tab: 'system', title: 'Version', words: 'app schema database number' },
  metadata_refresh: { tab: 'system', title: 'Update details of videos', text: 'Asks YouTube again for views, likes and descriptions. Also happens by itself every week. Takes a while.', words: 'metadata refresh' },
  api_key: { tab: 'system', title: 'API key', words: 'password secret security', signed: { text: 'For programs that cannot sign in. Set UNTube_API_KEY on the container. Whoever sends the key counts as the first admin.' } },
  backup_enabled: { tab: 'system', title: 'Back up every night', text: 'At 03:30. One is also made before each update of the database.', words: 'daily automatic database' },
  backup_keep: { tab: 'system', title: 'Keep', text: 'Older backups are deleted.', words: 'backup number how many' },
  backup_now: { tab: 'system', title: 'Back up now', text: 'The database: channels, settings, history and playlists. Not the videos.', words: 'create' },
  backup_restore: { tab: 'system', title: 'Restore from a file', text: 'Puts back a database you downloaded earlier.', words: 'backup upload sqlite' },
  export: { tab: 'system', title: 'Export', text: 'Channels, settings and watch progress in one file.', words: 'json download' },
  import: { tab: 'system', title: 'Import', text: 'From a file made with Export.', words: 'json upload' },
  import_opml: { tab: 'system', then: 'channels', title: 'Subscriptions from another program', text: 'An OPML file.', words: 'import opml xml rss' },
  import_takeout: { tab: 'system', then: 'channels', title: 'Subscriptions from Google Takeout', text: 'The file subscriptions.html.', words: 'import youtube html' },
})
export type ItemName = keyof typeof ITEMS

/** What each channel can have for itself, shown when it is opened. */
export const CHANNEL_ITEMS = describe({
  enabled: { tab: 'channels', title: 'Look for new videos', text: 'Off pauses this channel. Its videos stay.', words: 'pause resume enable' },
  in_feed: { tab: 'channels', title: 'In my feed', text: 'Off keeps its videos on its own page. Search still finds them.', words: 'hide hidden show child' },
  download_mode: { tab: 'channels', title: 'Download', text: 'Everything, or only the newest video from now on.', words: 'mode latest all' },
  max_days_old: { tab: 'channels', title: 'Not older than', text: 'Older videos are left alone.', words: 'age days maximum' },
  max_video_duration: { tab: 'channels', title: 'Longest video', text: 'Longer ones are skipped.', words: 'duration length limit minutes' },
  quality: { tab: 'channels', title: 'Quality', words: 'resolution override' },
  rate_limit_kbps: { tab: 'channels', title: 'Speed limit', words: 'bandwidth rate' },
  keep_last_n: { tab: 'channels', title: 'Keep the newest', text: 'Older downloads of this channel are deleted, once a day.', words: 'retention number last' },
  max_storage_gb: { tab: 'channels', title: 'Most space', text: 'The oldest downloads are deleted when it takes more.', words: 'storage quota gb disk' },
  auto_delete_days: { tab: 'channels', title: 'Delete videos after', text: 'Counted from the day of the download.', words: 'retention days' },
  playback_speed: { tab: 'channels', title: 'Playback speed', text: 'How its videos start playing.', words: 'rate faster' },
  notify: { tab: 'channels', title: 'Message for new videos', text: 'Through the addresses under Downloads, Notifications.', words: 'notification', signed: { text: 'On your phone, when that is on under You.' } },
  tags: { tab: 'channels', title: 'Tags', words: 'labels' },
  url: { tab: 'channels', title: 'Address', text: 'The page of the channel on YouTube.', words: 'url link handle' },
})
export type ChannelItem = keyof typeof CHANNEL_ITEMS

/** Of the options of a channel, what the server takes from admins only. */
const FOR_ADMINS: readonly string[] = ['rate_limit_kbps', 'url', 'max_video_duration'] satisfies ChannelItem[]
export const channelItem = (is: ChannelItem, { several, admin }: Who) => (!several || admin || !FOR_ADMINS.includes(is)) && said(CHANNEL_ITEMS[is], several)
/** A section or row with the words for now. */
export const said = (i: Item, several: boolean): Item => several && i.signed ? { ...i, ...i.signed } : i

/** Who has the page open. While nobody signs in everybody may do everything. */
export interface Who { several: boolean; admin: boolean; /** What is not here yet comes when an admin says yes. */ asks?: boolean; /** May look after children. */ kids?: boolean }
/** Not for who asks first: many at once cannot be looked at. */
export const LISTS: readonly string[] = ['elsewhere', 'import_list', 'import_opml', 'import_takeout'] satisfies (SectionName | ItemName)[]
const known = (name: string): Item | undefined => Object.hasOwn(SECTIONS, name) ? SECTIONS[name as SectionName] : Object.hasOwn(ITEMS, name) ? ITEMS[name as ItemName] : undefined
/** What a member has of their own instead of something of the server. */
const INSTEAD: Record<string, string> = { files: 'quality', storage: 'your_space', transfer: 'elsewhere', export: 'my_data' }

/** Where a section or row is; null when it is nowhere for this person. */
export function placeOf(name: string, several: boolean, admin: boolean): Route | null {
  const i = known(name)
  if (!i || i.when === (several ? 'alone' : 'several') || (!several && i.tab === 'you') || (several && !admin && i.admins)) return null
  const home = !several ? i.tab : i.then ?? (i.tab === 'downloads' ? 'admin/downloads' : i.tab === 'system' ? 'admin/system' : i.tab)
  if (!home.startsWith('admin/')) return { page: 'settings', tab: home as Tab, at: name }
  if (admin) return { page: 'admin', tab: home.slice(6) as AdminTab, at: name }
  return name === 'queue' ? { page: 'dashboard' } : name in INSTEAD ? placeOf(INSTEAD[name]!, true, false) : null
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1)
export const settingsTabs = (several: boolean): readonly Tab[] => TABS.filter(t => several ? t !== 'downloads' && t !== 'system' : t !== 'you')

export interface Hit { key: string; to: Route; title: string; text: string; /** The page it is on. */ where: string }
const TAB_WORDS: Record<string, string> = { appearance: 'look theme', system: 'maintenance', 'admin/people': 'users family members accounts add remove role', 'admin/requests': 'questions ask answer approve allow', 'admin/system': 'maintenance' }

/** What matches all words, titles first. */
export function search(query: string, { several, admin, asks = false, kids = false }: Who, channels: readonly { id: string; name: string }[]): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found: { hit: Hit; rank: number }[] = []
  const add = (hit: Omit<Hit, 'where'>, more = '') => {
    const { to } = hit, where = to.page === 'admin' ? `Admin, ${cap(to.tab)}` : 'tab' in to ? cap(to.tab) : '', title = hit.title.toLowerCase(), all = `${title} ${hit.text} ${more} ${where}`.toLowerCase()
    if (words.every(w => all.includes(w))) found.push({ hit: { ...hit, where }, rank: title.startsWith(words[0]!) ? 0 : words.every(w => title.includes(w)) ? 1 : 2 })
  }
  for (const tab of settingsTabs(several)) add({ key: tab, to: { page: 'settings', tab }, title: cap(tab), text: 'Settings page' }, TAB_WORDS[tab])
  if (several && admin) for (const tab of ADMIN_TABS) add({ key: `admin/${tab}`, to: { page: 'admin', tab }, title: cap(tab), text: 'Admin page' }, TAB_WORDS[`admin/${tab}`])
  for (const all of [SECTIONS, ITEMS]) for (const [name, item] of Object.entries(all) as [string, Item][]) {
    const to = (asks ? LISTS.includes(name) : name === 'asked') || (name === 'kids_profiles' && !kids) ? null : placeOf(name, several, admin), i = said(item, several)
    // Something else stands there for a member, or its page has the same name.
    if (!to || !('at' in to) || to.at !== name || (all === SECTIONS && i.title === cap(to.tab))) continue
    add({ key: name, to, title: i.title, text: i.text ?? '' }, i.words)
  }
  for (const name of Object.keys(CHANNEL_ITEMS) as ChannelItem[]) { const i = channelItem(name, { several, admin }); if (i) add({ key: `of ${name}`, to: { page: 'settings', tab: 'channels' }, title: `${i.title}, for one channel`, text: 'Open a channel to change it.' }, `${i.text ?? ''} ${i.words ?? ''}`) }
  for (const c of channels) add({ key: c.id, to: { page: 'settings', tab: 'channels', at: c.id }, title: c.name || c.id, text: 'Channel' })
  return found.sort((a, b) => a.rank - b.rank).map(f => f.hit)
}
