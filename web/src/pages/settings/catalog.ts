/** Every section and row of the settings, described once. The pages and the search
    both read this, so neither can miss one. Rows that hold a setting carry the name
    the server knows it by. */
import { ADMIN_TABS, TABS, type AdminTab, type Route, type Tab } from '../../shell/router'
import { fits } from '../../shell/whole'
import { msg } from '../../lib/words'

type Home = Tab | 'dashboard' | `admin/${AdminTab}`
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
  signing_in: { tab: 'you', title: msg`Signing in`, words: msg`login account` },
  kids_profiles: { tab: 'you', title: msg`Kids profiles`, words: msg`children child junior son daughter look after` },
  your_space: { tab: 'you', title: msg`Your space`, words: msg`storage gb limit full` },
  your_devices: { tab: 'you', title: msg`Your devices`, words: msg`sign out phone tablet computer` },
  my_messages: { tab: 'you', title: msg`Messages`, words: msg`notifications alerts` },
  your_data: { tab: 'you', title: msg`Your data` },
  get: { tab: 'downloads', then: 'channels', title: msg`Get videos` },
  for_all: { tab: 'downloads', title: msg`For everybody`, when: 'several' },
  queue: { tab: 'downloads', title: msg`Waiting downloads`, words: msg`queue retry failed priority urgent run now stuck` },
  files: { tab: 'downloads', title: msg`Video files` },
  checking: { tab: 'downloads', title: msg`Checking channels` },
  speed: { tab: 'downloads', title: msg`Speed and times` },
  subtitles: { tab: 'downloads', title: msg`Subtitles`, words: msg`captions` },
  cleaning: { tab: 'downloads', then: 'channels', title: msg`Cleaning up`, words: msg`retention cleanup delete old` },
  storage: { tab: 'downloads', then: 'admin/storage', title: msg`Storage`, words: msg`disk space free full cleanup` },
  several_have: { tab: 'downloads', then: 'admin/storage', title: msg`Videos that several people have`, words: msg`shared saved once twice`, when: 'several', under: 'storage' },
  room: { tab: 'downloads', then: 'admin/storage', title: msg`Space`, words: msg`disk free full limit gb`, when: 'several' },
  bin_rules: { tab: 'downloads', then: 'admin/storage', title: msg`The bin`, words: msg`trash recycle bin space`, when: 'several' },
  disk_files: { tab: 'downloads', then: 'admin/storage', title: msg`Files on the disk`, words: msg`cleanup repair`, when: 'several' },
  film_folders: { tab: 'downloads', then: 'admin/films', title: msg`Folders with films and series`, words: msg`movies shows library local media tv` },
  film_intros: { tab: 'downloads', then: 'admin/films', title: msg`Intros and endings`, words: msg`series episodes skip credits` },
  film_details: { tab: 'downloads', then: 'admin/films', title: msg`Posters and descriptions`, words: msg`tmdb movies shows metadata covers` },
  converting: { tab: 'system', title: msg`Converting`, words: msg`graphics card gpu nvidia intel amd processor transcode` },
  together: { tab: 'system', title: msg`Watch together`, words: msg`party share guests link` },
  notifications: { tab: 'downloads', then: 'admin/system', title: msg`Notifications`, words: msg`messages alerts`, signed: { title: msg`Messages about the server` } },
  skipped: { tab: 'downloads', then: 'channels', title: msg`Skipped videos`, words: msg`unskip too long shorts ignored` },
  refused: { tab: 'downloads', title: msg`What YouTube gives nobody`, words: msg`skipped members only private removed blocked`, when: 'several' },
  cookies: { tab: 'downloads', title: msg`YouTube account`, words: msg`cookies login sign in age restricted members only private` },
  player: { tab: 'playback', title: msg`Player` },
  captions: { tab: 'playback', title: msg`How subtitles look` },
  sponsors: { tab: 'playback', title: msg`Sponsored parts` },
  intros: { tab: 'playback', title: msg`Intros and endings`, words: msg`series episodes cinema skip credits opening` },
  dearrow: { tab: 'playback', title: msg`Titles and pictures` },
  below: { tab: 'playback', title: msg`Below the video` },
  watch_time: { tab: 'playback', then: 'dashboard', title: msg`Watch time`, words: msg`statistics hours watched today week month` },
  channel_list: { tab: 'channels', title: msg`Channels`, words: msg`subscriptions pause edit remove health error check` },
  elsewhere: { tab: 'channels', title: msg`Subscriptions from elsewhere`, when: 'several' },
  asked: { tab: 'channels', title: msg`You asked for`, words: msg`requests questions waiting answer admin`, when: 'several', under: 'channel_list' },
  answered: { tab: 'channels', then: 'admin/requests', title: msg`Answered`, words: msg`requests questions said yes no`, when: 'several' },
  tag_list: { tab: 'tags', title: msg`Tags`, words: msg`labels colours categories` },
  rule_list: { tab: 'rules', title: msg`Rules`, words: msg`filter automatic pattern regex reject keep tag` },
  login_screen: { tab: 'system', then: 'admin/sign-in', title: msg`Login screen`, words: msg`sign in who is watching door`, when: 'several' },
  without_use: { tab: 'system', then: 'admin/sign-in', title: msg`When nobody uses it`, words: msg`idle inactive timeout minutes hours`, when: 'several' },
  ways_in: { tab: 'system', then: 'admin/sign-in', title: msg`Ways to sign in`, words: msg`login authentik oidc openid sso single password`, when: 'several' },
  copy_over: { tab: 'system', then: 'admin/sign-in', title: msg`Copy this into authentik`, words: msg`redirect uri callback address oidc logout back-channel sign out`, when: 'several' },
  service: { tab: 'system', then: 'admin/sign-in', title: 'authentik', words: msg`oidc openid issuer client secret provider`, when: 'several' },
  who_is_what: { tab: 'system', then: 'admin/sign-in', title: msg`Who becomes what`, words: msg`authentik groups roles admin member access`, when: 'several' },
  new_people: { tab: 'system', then: 'admin/sign-in', title: msg`New people`, words: msg`authentik account first time`, when: 'several' },
  speech: { tab: 'appearance', title: msg`Language`, words: msg`taal` },
  look: { tab: 'appearance', title: msg`Theme and colour` },
  cards: { tab: 'appearance', title: msg`Video cards` },
  on_phone: { tab: 'appearance', title: msg`On a phone` },
  privacy: { tab: 'appearance', then: 'you', title: msg`Privacy` },
  several: { tab: 'system', title: msg`Several people`, words: msg`users family accounts profiles login`, when: 'alone' },
  about: { tab: 'system', title: msg`This UnTube` },
  ytdlp: { tab: 'system', title: 'yt-dlp', words: msg`ytdlp downloader update version restart latest` },
  backups: { tab: 'system', title: msg`Backups`, words: msg`database restore download copy safety` },
  transfer: { tab: 'system', title: msg`Move data in and out` },
  log: { tab: 'system', title: msg`Log`, words: msg`activity messages errors yt-dlp output` },
})
export type SectionName = keyof typeof SECTIONS

export const ITEMS = describe({
  picture: { tab: 'you', title: msg`Name and picture`, words: msg`photo avatar face shape colour` },
  pin: { tab: 'you', title: msg`PIN`, text: msg`For “Who’s watching?” on shared devices.`, words: msg`code digits` },
  my_outside: { tab: 'you', title: 'authentik', words: msg`connect disconnect oidc openid sso login`, under: 'password', when: 'several' },
  password: { tab: 'you', title: msg`Password`, words: msg`login change` },
  biggest: { tab: 'you', title: msg`What takes most`, text: msg`Your 50 biggest videos.`, words: msg`space size big large` },
  always_me: { tab: 'you', title: msg`Always sign in with this profile`, text: msg`On this device. When it is off, UnTube opens with “Who’s watching?”. “Switch person” turns it off.`, words: msg`shared family tablet login account others who is watching` },
  my_phone: { tab: 'you', title: msg`On my phone`, text: msg`New videos of the channels where you turn that on.`, words: msg`notification push ntfy topic message` },
  seen_now: { tab: 'you', title: msg`Admins see what you watch while it plays`, text: msg`Only at that moment: nothing of it is kept. In Incognito they see nothing.`, words: msg`privacy now playing incognito watching`, when: 'several' },
  my_data: { tab: 'you', title: msg`Take it along`, text: msg`Channels, history and playlists in one file.`, words: msg`export download backup json` },

  check_now: { tab: 'downloads', then: 'channels', admins: true, title: msg`Check for new videos`, text: msg`Looks at every channel that is not paused.`, words: msg`refresh now update` },
  add_video: { tab: 'downloads', then: 'channels', title: msg`Download one video`, text: msg`By its link, without adding the channel.`, words: msg`url single one-off` },
  import_list: { tab: 'downloads', then: 'channels', title: msg`Import a playlist or channel`, text: msg`See what is in it first, then choose what to download.`, words: msg`url preview list` },
  downloads_paused: { tab: 'downloads', title: msg`Pause downloads`, text: msg`What is downloading now is finished first.`, words: msg`stop resume hold` },

  check_all: { tab: 'downloads', title: msg`Check all channels`, text: msg`Looks for new videos for everybody.`, words: msg`refresh now update`, when: 'several' },

  quality: { tab: 'downloads', then: 'channels', title: msg`Quality`, text: msg`The highest one to download. A channel can have its own.`, words: msg`resolution 720 1080 4k best hd` },
  highest_quality: { tab: 'downloads', title: msg`Highest quality`, text: msg`The best that anybody can choose.`, words: msg`resolution 720 1080 4k best limit`, when: 'several' },
  codec_preference: { tab: 'downloads', title: msg`File type`, text: msg`Compatible files play everywhere. Small ones save space, but older devices may not play them.`, words: msg`codec h264 aac av1 hevc efficiency compatibility` },
  skip_shorts: { tab: 'downloads', title: msg`Skip Shorts`, text: msg`Leaves out short vertical videos. When this is off, the Shorts of your channels come too.`, signed: { text: msg`Leaves out short vertical videos, for everybody. When this is off, the Shorts of channels come too.` } },
  max_video_duration: { tab: 'downloads', title: msg`Longest video`, text: msg`Longer ones are skipped. A channel can have its own limit.`, words: msg`maximum duration length limit minutes`, signed: { text: msg`Longer ones are skipped, for everybody. You can give a channel of your own its own limit.` } },
  verify_downloads: { tab: 'downloads', title: msg`Check finished files`, text: msg`Downloads a video again when its file cannot be played.`, words: msg`verify ffprobe corrupt integrity` },

  check_interval: { tab: 'downloads', title: msg`Check every`, text: msg`How often UnTube looks for new videos.`, words: msg`interval schedule frequency minutes` },
  check_fetch_count: { tab: 'downloads', title: msg`Videos per check`, text: msg`How many of the newest videos of each channel are looked at. More takes longer.`, words: msg`fetch count recent` },
  latest_recover_hours: { tab: 'downloads', title: msg`Look back for missed videos`, text: msg`For channels that download only the latest video: also takes earlier ones from this time.`, words: msg`recovery window latest hours missed` },
  auto_pause_failed_channels: { tab: 'downloads', title: msg`Pause failing channels`, text: msg`Stops checking a channel that keeps failing.`, words: msg`automatic errors` },
  auto_pause_after: { tab: 'downloads', title: msg`Pause after`, text: msg`Failed checks in a row.`, words: msg`failures channels`, under: 'auto_pause_failed_channels' },

  max_concurrent: { tab: 'downloads', title: msg`Downloads at once`, text: msg`More is faster, but YouTube may see it as a robot.`, words: msg`concurrent parallel simultaneous` },
  download_rate_limit_kbps: { tab: 'downloads', title: msg`Speed limit`, text: msg`For all downloads. A channel can have its own.`, words: msg`bandwidth rate kb slow` },
  quiet_hours_enabled: { tab: 'downloads', title: msg`Quiet hours`, text: msg`New downloads wait until these hours are over.`, words: msg`schedule night time` },
  quiet_hours_start: { tab: 'downloads', title: msg`Quiet from`, under: 'quiet_hours_enabled' },
  quiet_hours_end: { tab: 'downloads', title: msg`Quiet until`, under: 'quiet_hours_enabled' },

  subtitle_langs: { tab: 'downloads', title: msg`Languages`, text: msg`Codes separated by commas, the preferred one first, such as en, nl.`, words: msg`subtitle captions language` },
  subtitle_backfill: { tab: 'downloads', title: msg`Keep looking for missing ones`, text: msg`Tries again later when a video has no subtitles yet.`, words: msg`subtitle backfill retry background` },
  missing_subtitles: { tab: 'downloads', title: msg`Videos without subtitles`, words: msg`missing captions fetch upload srt vtt` },

  auto_delete_days: { tab: 'downloads', then: 'channels', title: msg`Delete videos after`, text: msg`Counted from the day of the download. A channel can have its own.`, words: msg`automatic remove old days` },
  smart_retention_days: { tab: 'downloads', then: 'channels', title: msg`Reject watched videos after`, text: msg`Moves videos you finished to Rejected. Videos that a rule keeps stay.`, words: msg`smart retention archive watched` },
  smart_retention_protect_liked: { tab: 'downloads', then: 'channels', title: msg`Protect saved videos`, text: msg`Never rejects what is in a playlist or in Watch Later.`, words: msg`retention playlist later`, under: 'smart_retention_days' },
  rejected_retention_days: { tab: 'downloads', then: 'channels', title: msg`Delete rejected videos after`, text: msg`Counted from the day a video was rejected.`, words: msg`retention archive remove` },

  the_bin: { tab: 'downloads', then: 'admin/storage', title: msg`In the bin`, words: msg`trash recycle deleted look inside empty`, when: 'several' },
  bin_days: { tab: 'downloads', then: 'admin/storage', title: msg`Empty after`, text: msg`A file nobody has any more stays this long.`, words: msg`bin trash recycle days`, when: 'several' },
  min_free_gb: { tab: 'downloads', then: 'admin/storage', title: msg`Keep free`, text: msg`New downloads wait while less space than this is left.`, words: msg`disk guard space gb full minimum`, signed: { title: msg`Always keep free`, text: msg`Below this the bin is emptied first, then new downloads wait.` } },
  space_new: { tab: 'downloads', then: 'admin/storage', title: msg`For a new person`, text: msg`The most space somebody new gets.`, words: msg`gb limit quota person`, when: 'several' },
  take_turns: { tab: 'downloads', title: msg`Take turns`, text: msg`One long list does not hold up the others.`, words: msg`fair queue downloads order`, when: 'several' },
  pieces_folder: { tab: 'downloads', then: 'admin/storage', title: msg`Folder for converting`, text: msg`What is converted while it plays is kept here for minutes.`, words: msg`transcode transcoding temporary temp cache films pieces hls folder path` },
  stale_part_days: { tab: 'downloads', then: 'admin/storage', title: msg`Unfinished files are old after`, text: msg`Pieces of downloads that never finished.`, words: msg`part stale days` },
  auto_cleanup_parts: { tab: 'downloads', then: 'admin/storage', title: msg`Delete old unfinished files`, text: msg`UnTube does this by itself.`, words: msg`part stale automatic clean` },
  unfinished_files: { tab: 'downloads', then: 'admin/storage', title: msg`Old unfinished files`, words: msg`part stale clean delete` },
  unknown_files: { tab: 'downloads', then: 'admin/storage', title: msg`Files UnTube does not know`, words: msg`orphans unknown clean delete` },
  file_permissions: { tab: 'downloads', then: 'admin/storage', title: msg`File permissions`, text: msg`Gives all files to the user and group set for this container.`, words: msg`puid pgid owner fix rights` },
  channel_limits: { tab: 'downloads', then: 'admin/storage', title: msg`Limits of channels`, text: msg`Applies "Keep the newest" and "Most space" of each channel right away. Otherwise once a day.`, words: msg`enforce retention keep last storage` },
  library_check: { tab: 'downloads', then: 'admin/storage', title: msg`Library check`, text: msg`Finds videos without a file, files without a video, and double files.`, words: msg`health missing untracked duplicate reconcile scan` },

  ntfy_url: { tab: 'downloads', title: msg`ntfy address`, text: msg`Sends messages to your phone. For new videos, also turn it on for the channel.`, words: msg`notification push topic`, then: 'you', admins: true, signed: { title: msg`My own ntfy address`, text: msg`Goes before the topic that UnTube makes.` } },
  ntfy_server: { tab: 'downloads', then: 'admin/system', title: msg`ntfy server`, text: msg`Everybody’s messages go through this one. It has to be there for their phones too.`, words: msg`notification push address`, when: 'several' },
  ntfy_token: { tab: 'downloads', then: 'admin/system', title: msg`Access token for ntfy`, text: msg`Only when the server asks for one. You make it in ntfy, under Account.`, words: msg`notification login password lock` },
  webhook_url: { tab: 'downloads', then: 'admin/system', title: msg`Webhook address`, text: msg`Sends the same messages to another program, such as Discord.`, words: msg`notification json post slack` },
  app_url: { tab: 'downloads', then: 'admin/system', title: msg`Address in messages`, text: msg`Tapping a message opens this address.`, words: msg`notification link url` },
  notify_failures: { tab: 'downloads', then: 'admin/system', title: msg`When a download gives up`, text: msg`After the last try.`, words: msg`notification failed` },
  notify_disk: { tab: 'downloads', then: 'admin/system', title: msg`When space runs out`, text: msg`At most once every 6 hours.`, words: msg`notification disk low` },
  notify_channel_errors: { tab: 'downloads', then: 'admin/system', title: msg`When a channel fails`, words: msg`notification error` },
  notify_test: { tab: 'downloads', then: 'admin/system', title: msg`Try it`, text: msg`Sends a test message to the addresses above.`, words: msg`notification test`, signed: { text: msg`Sends a test message to your phone and the webhook.` } },
  cookies_file: { tab: 'downloads', title: 'cookies.txt', words: msg`cookies login netscape browser` },

  language: { tab: 'appearance', title: msg`Language of UnTube`, text: msg`Names of videos stay as they are.`, words: msg`taal dutch english nederlands engels translate` },
  player_mode: { tab: 'playback', title: msg`Player`, text: msg`UnTube's player shows chapters and sponsored parts. The other one is your browser's.`, words: msg`custom default native controls` },
  auto_quality: { tab: 'playback', title: msg`Automatic quality`, text: msg`Videos begin in the quality you set below. What you choose in the player goes first, until you close UnTube. Without this only what you choose counts.`, words: msg`playback quality original 720 1080 manual` },
  playback_quality: { tab: 'playback', title: msg`Quality on Wi-Fi`, text: msg`At most, also on a cable. A smaller one is made while you watch.`, words: msg`playback hls original 720 1080 stream slow connection`, under: 'auto_quality' },
  playback_quality_mobile: { tab: 'playback', title: msg`Quality on mobile data`, text: msg`At most. An iPhone or iPad does not say which network it is on, so there it can be wrong.`, words: msg`playback 4g 5g cellular roaming data original 720 480`, under: 'auto_quality' },
  player_rounded: { tab: 'playback', title: msg`Round corners`, text: msg`Of the player on a computer or tablet. Off makes them square, as on a phone.`, words: msg`rounded square corners edges player border` },
  autoplay: { tab: 'playback', title: msg`Start by itself`, text: msg`Plays a video as soon as you open it.`, words: msg`autoplay automatic` },
  loop_video: { tab: 'playback', title: msg`Repeat`, text: msg`Starts the video again when it ends.`, words: msg`loop` },
  playlist_countdown: { tab: 'playback', title: msg`Pause between playlist videos`, text: msg`Time to stop the next one from starting.`, words: msg`countdown next queue seconds` },
  subtitle_size: { tab: 'playback', title: msg`Size`, words: msg`subtitles captions text` },
  subtitle_bg: { tab: 'playback', title: msg`Background`, words: msg`subtitles captions box` },
  sponsorblock_enabled: { tab: 'playback', title: msg`Skip sponsored parts`, text: msg`As marked by the users of SponsorBlock.`, words: msg`sponsorblock ads` },
  sponsorblock_categories: { tab: 'playback', title: msg`What to skip`, words: msg`sponsorblock categories intro outro interaction music self promotion`, under: 'sponsorblock_enabled' },
  intro_skip: { tab: 'playback', title: msg`Skip intros`, text: msg`Of episodes in Cinema, as far as UnTube found them. A tap keeps it.`, words: msg`series opening countdown seconds automatic` },
  ending_skip: { tab: 'playback', title: msg`Skip endings`, text: msg`Then the next episode follows. A scene after the names is played.`, words: msg`series credits outro countdown seconds automatic` },
  dearrow_enabled: { tab: 'playback', title: msg`Honest titles and pictures`, text: msg`Replaces clickbait with what the users of DeArrow suggest.`, words: msg`dearrow clickbait` },
  dearrow_titles: { tab: 'playback', title: msg`Replace titles`, words: msg`dearrow`, under: 'dearrow_enabled' },
  dearrow_thumbnails: { tab: 'playback', title: msg`Replace pictures`, words: msg`dearrow thumbnails`, under: 'dearrow_enabled' },
  comments_enabled: { tab: 'playback', title: msg`Figures and comments`, text: msg`Views, likes and what people wrote on YouTube.`, words: msg`comments stats` },

  skin: { tab: 'appearance', title: msg`Theme`, text: msg`How everything looks. Nothing changes its place.`, words: msg`skin style design expressive glass dot ios iphone apple nothing google material` },
  glass_tint: { tab: 'appearance', title: msg`Glass`, text: msg`How much shows through.`, words: msg`transparent clear tinted blur`, under: 'skin' },
  glass_colours: { tab: 'appearance', title: msg`Colours of your videos`, text: msg`The page takes the colours of the video in view.`, words: msg`background blur ambient glow picture`, under: 'skin' },
  expressive_colours: { tab: 'appearance', title: msg`Colours of your videos`, text: msg`The page takes the colours of the video in view.`, words: msg`background blur ambient glow picture`, under: 'skin' },
  dot_colours: { tab: 'appearance', title: msg`Colours of your videos`, text: msg`The page takes the colours of the video in view, seen through dots.`, words: msg`background blur ambient glow picture`, under: 'skin' },
  glass_strength: { tab: 'appearance', title: msg`Strength of the colours`, words: msg`background intensity faint strong`, under: 'skin' },
  dot_mono: { tab: 'appearance', title: msg`Pictures`, text: msg`Videos keep their colours.`, words: msg`black white grey thumbnails`, under: 'skin' },
  door_skin: { tab: 'system', then: 'admin/sign-in', title: msg`Theme of the login screen`, text: msg`The same on every device, or the one that was used there last.`, words: msg`sign in fixed style design expressive glass dot`, when: 'several' },
  door_theme: { tab: 'system', then: 'admin/sign-in', title: msg`Login screen in light or dark`, text: msg`Auto follows the device.`, words: msg`sign in mode night`, when: 'several', under: 'door_skin' },
  door_accent: { tab: 'system', then: 'admin/sign-in', title: msg`Colour of the login screen`, words: msg`sign in accent color violet blue teal green`, when: 'several', under: 'door_skin' },
  theme: { tab: 'appearance', title: msg`Light or dark`, text: msg`Auto follows your device.`, words: msg`theme mode night` },
  door_calm: { tab: 'appearance', title: msg`Reduce login screen motion`, text: msg`Only on this device, for a browser in which the shapes stutter.`, words: msg`sign in animation background slow firefox`, when: 'several' },
  accent: { tab: 'appearance', title: msg`Colour`, text: msg`Used for buttons, progress and highlights.`, words: msg`accent color blue red custom` },
  view_mode: { tab: 'appearance', title: msg`Layout`, text: msg`How videos are arranged in the feed.`, words: msg`grid list view` },
  card_density: { tab: 'appearance', title: msg`Spacing`, text: msg`Room around each card.`, words: msg`density compact comfortable spacious` },
  thumbnail_size: { tab: 'appearance', title: msg`Thumbnail size`, text: msg`Smaller thumbnails fit more videos.`, words: msg`pictures large small` },
  watched_style: { tab: 'appearance', title: msg`Watched videos`, text: msg`How they look in the feed.`, words: msg`dim strike` },
  new_badge_days: { tab: 'appearance', title: msg`New badge`, text: msg`How long after its download a video is marked as new.`, words: msg`days recent` },
  whole_screen: { tab: 'appearance', title: msg`Fullscreen`, text: msg`Hides the bars of the browser from your first tap on. Only on this device.`, words: msg`android whole screen address bar mobile tablet kids` },
  feed_add_button: { tab: 'appearance', title: msg`Add button in the feed`, text: msg`Without it you can still add from the dashboard and these settings.`, words: msg`mobile plus hide show channel video header` },
  incognito: { tab: 'appearance', then: 'you', title: msg`Incognito`, text: msg`Watching leaves no history or progress.`, words: msg`private history` },

  idle_who: { tab: 'system', then: 'admin/sign-in', title: msg`Ask who’s watching after`, text: msg`On a shared device, and on one that always opens for a child. A playing video counts as use.`, words: msg`idle inactive timeout minutes hours switch person lock`, when: 'several' },
  idle_password: { tab: 'system', then: 'admin/sign-in', title: msg`Ask admins for their password after`, text: msg`For what only admins can do. A PIN is not enough there, unless you choose “Never”.`, words: msg`idle inactive timeout minutes hours again re-enter settings pin`, when: 'several' },
  passwords_on: { tab: 'system', then: 'admin/sign-in', title: msg`Name and password`, words: msg`login authentik only disable`, when: 'several' },
  outside_try: { tab: 'system', then: 'admin/sign-in', title: msg`Try it`, words: msg`authentik oidc test check`, when: 'several' },
  films_intros: { tab: 'downloads', then: 'admin/films', title: msg`Look for intros and endings`, text: msg`UnTube listens to what sounds the same in the episodes of a season. What somebody watches goes first, the rest at night between one and six, or now with the button.`, words: msg`series skip credits background` },
  convert_with: { tab: 'system', title: msg`Convert with`, text: msg`What converts a video or a film that a screen can not show as it is.`, words: msg`graphics card gpu nvidia nvenc intel quick sync amd vaapi processor cpu transcode transcoding hardware acceleration` },
  together_links: { tab: 'system', title: msg`Links for people without UnTube`, text: msg`Whoever shares what they watch can send a link. It shows that video and nothing else, and stops when they do.`, words: msg`watch together party guest share password` },
  films_key: { tab: 'downloads', then: 'admin/films', title: msg`Key of themoviedb.org`, text: msg`Titles, posters, descriptions and ages come from there. It hears the name and the year of a film, and nothing else. The key is free: make an account there and ask for an API key in its settings.`, words: msg`tmdb api token movies posters` },
  outside_on: { tab: 'system', then: 'admin/sign-in', title: 'authentik', text: msg`Or another service with OpenID Connect.`, words: msg`login oidc openid sso single`, when: 'several' },
  outside_address: { tab: 'system', then: 'admin/sign-in', title: msg`Address for signing in`, text: msg`Empty: the one you opened UnTube with. Fill it in when authentik knows only one; then everybody signs in there.`, words: msg`authentik oidc redirect uri hostname https domain`, when: 'several' },
  outside_issuer: { tab: 'system', then: 'admin/sign-in', title: msg`Address of authentik`, text: msg`In authentik it is called OpenID Configuration Issuer. It has to open from your phone and from the server.`, words: msg`authentik oidc issuer url`, when: 'several' },
  outside_client: { tab: 'system', then: 'admin/sign-in', title: msg`Client ID`, words: msg`authentik oidc`, when: 'several' },
  outside_secret: { tab: 'system', then: 'admin/sign-in', title: msg`Client secret`, words: msg`authentik oidc`, when: 'several' },
  outside_name: { tab: 'system', then: 'admin/sign-in', title: msg`Name on the button`, words: msg`authentik login screen`, when: 'several' },
  outside_new: { tab: 'system', then: 'admin/sign-in', title: msg`Make an account by itself`, text: msg`For whoever signs in for the first time and is in one of these groups.`, words: msg`authentik new person automatic`, when: 'several' },

  set_up: { tab: 'system', title: msg`Set it up`, text: msg`You choose a name and a password first.`, words: msg`several people users family accounts profiles sign in login password`, when: 'alone' },
  version: { tab: 'system', title: msg`Version`, words: msg`app schema database number` },
  metadata_refresh: { tab: 'system', title: msg`Update details of videos`, text: msg`Asks YouTube again for views, likes and descriptions. Also happens by itself every week. Takes a while.`, words: msg`metadata refresh` },
  api_key: { tab: 'system', title: msg`API key`, words: msg`password secret security`, signed: { text: msg`For programs that cannot sign in. Set UNTube_API_KEY on the container. Whoever sends the key counts as the first admin.` } },
  backup_enabled: { tab: 'system', title: msg`Back up every night`, text: msg`At 03:30. One is also made before each update of the database.`, words: msg`daily automatic database` },
  backup_keep: { tab: 'system', title: msg`Keep`, text: msg`Older backups are deleted.`, words: msg`backup number how many` },
  backup_now: { tab: 'system', title: msg`Back up now`, text: msg`The database: channels, settings, history and playlists. Not the videos.`, words: msg`create` },
  backup_restore: { tab: 'system', title: msg`Restore from a file`, text: msg`Puts back a database you downloaded earlier.`, words: msg`backup upload sqlite` },
  export: { tab: 'system', title: msg`Export`, text: msg`Channels, settings and watch progress in one file.`, words: msg`json download` },
  import: { tab: 'system', title: msg`Import`, text: msg`From a file made with Export.`, words: msg`json upload` },
  import_opml: { tab: 'system', then: 'channels', title: msg`Subscriptions from another program`, text: msg`An OPML file.`, words: msg`import opml xml rss` },
  import_takeout: { tab: 'system', then: 'channels', title: msg`Subscriptions from Google Takeout`, text: msg`The file subscriptions.csv, with the names of your channels.`, words: msg`import youtube csv html` },
})
export type ItemName = keyof typeof ITEMS

/** What each channel can have for itself, shown when it is opened. */
export const CHANNEL_ITEMS = describe({
  enabled: { tab: 'channels', title: msg`Look for new videos`, text: msg`Off pauses this channel. Its videos stay.`, words: msg`pause resume enable` },
  in_feed: { tab: 'channels', title: msg`In my feed`, text: msg`Off keeps its videos on its own page. Search still finds them.`, words: msg`hide hidden show child` },
  download_mode: { tab: 'channels', title: msg`Download`, text: msg`Everything, or only the newest video from now on.`, words: msg`mode latest all` },
  max_days_old: { tab: 'channels', title: msg`Not older than`, text: msg`Older videos are left alone.`, words: msg`age days maximum` },
  max_video_duration: { tab: 'channels', title: msg`Longest video`, text: msg`Longer ones are skipped.`, words: msg`duration length limit minutes` },
  skip_shorts: { tab: 'channels', title: msg`Skip Shorts`, text: msg`Its short vertical videos do not come by themselves. You can still pick them under Browse.`, words: msg`vertical` },
  quality: { tab: 'channels', title: msg`Quality`, words: msg`resolution override` },
  rate_limit_kbps: { tab: 'channels', title: msg`Speed limit`, words: msg`bandwidth rate` },
  keep_last_n: { tab: 'channels', title: msg`Keep the newest`, text: msg`Older downloads of this channel are deleted, once a day.`, words: msg`retention number last` },
  max_storage_gb: { tab: 'channels', title: msg`Most space`, text: msg`The oldest downloads are deleted when it takes more.`, words: msg`storage quota gb disk` },
  auto_delete_days: { tab: 'channels', title: msg`Delete videos after`, text: msg`Counted from the day of the download.`, words: msg`retention days` },
  playback_speed: { tab: 'channels', title: msg`Playback speed`, text: msg`How its videos start playing.`, words: msg`rate faster` },
  notify: { tab: 'channels', title: msg`Message for new videos`, text: msg`Through the addresses under Downloads, Notifications.`, words: msg`notification`, signed: { text: msg`On your phone, when that is on under You.` } },
  tags: { tab: 'channels', title: msg`Tags`, words: msg`labels` },
  url: { tab: 'channels', title: msg`Address`, text: msg`The page of the channel on YouTube.`, words: msg`url link handle` },
})
export type ChannelItem = keyof typeof CHANNEL_ITEMS

/** Of the options of a channel, what the server takes from admins only. */
const FOR_ADMINS: readonly string[] = ['rate_limit_kbps', 'url', 'max_video_duration'] satisfies ChannelItem[]
export const channelItem = (is: ChannelItem, { several, admin, shorts }: Who) => (!several || admin || !FOR_ADMINS.includes(is)) && (is !== 'skip_shorts' || shorts) && said(CHANNEL_ITEMS[is], several)
/** A section or row with the words for now. */
export const said = (i: Item, several: boolean): Item => several && i.signed ? { ...i, ...i.signed } : i

/** Who has the page open. While nobody signs in everybody may do everything. */
export interface Who { several: boolean; admin: boolean; /** What is not here yet comes when an admin says yes. */ asks?: boolean; /** May look after children. */ kids?: boolean; /** Has Cinema. */ cinema?: boolean; /** Shorts are not skipped for everybody. */ shorts?: boolean }
/** Only there for who has Cinema. */
const CINEMA: readonly string[] = ['intros', 'intro_skip', 'ending_skip'] satisfies (SectionName | ItemName)[]
/** Not for who asks first: many at once cannot be looked at. */
export const LISTS: readonly string[] = ['elsewhere', 'import_list', 'import_opml', 'import_takeout'] satisfies (SectionName | ItemName)[]
const known = (name: string): Item | undefined => Object.hasOwn(SECTIONS, name) ? SECTIONS[name as SectionName] : Object.hasOwn(ITEMS, name) ? ITEMS[name as ItemName] : undefined
/** What a member has of their own instead of something of the server. */
const INSTEAD: Record<string, string> = { files: 'quality', storage: 'your_space', transfer: 'elsewhere', export: 'my_data' }

/** Where a section or row is; null when it is nowhere for this person. */
export function placeOf(name: string, several: boolean, admin: boolean): Route | null {
  const i = known(name)
  if (i?.then === 'dashboard') return { page: 'dashboard', at: name }
  if (name === 'whole_screen' && !fits) return null
  if (!i || i.when === (several ? 'alone' : 'several') || (!several && i.tab === 'you') || (several && !admin && i.admins)) return null
  const home = !several ? i.tab : i.then ?? (i.tab === 'downloads' ? 'admin/downloads' : i.tab === 'system' ? 'admin/system' : i.tab)
  if (!home.startsWith('admin/')) return { page: 'settings', tab: home as Tab, at: name }
  if (admin) return { page: 'admin', tab: home.slice(6) as AdminTab, at: name }
  return name === 'queue' ? { page: 'dashboard' } : name in INSTEAD ? placeOf(INSTEAD[name]!, true, false) : null
}

const NAMES: Record<Tab | AdminTab, string> = { you: msg`You`, downloads: msg`Downloads`, playback: msg`Playback`, channels: msg`Channels`, tags: msg`Tags`, rules: msg`Rules`, appearance: msg`Appearance`, system: msg`System`, people: msg`People`, requests: msg`Requests`, storage: msg`Storage`, films: msg`Cinema`, 'sign-in': msg`Sign-in` }
/** What the page of settings is called. */
export const cap = (t: Tab | AdminTab) => NAMES[t]
export const settingsTabs = (several: boolean): readonly Tab[] => TABS.filter(t => several ? t !== 'downloads' && t !== 'system' : t !== 'you')

export interface Hit { key: string; to: Route; title: string; text: string; /** The page it is on. */ where: string }
const TAB_WORDS: Record<string, string> = { appearance: msg`look theme`, system: msg`maintenance`, 'admin/people': msg`users family members accounts add remove role`, 'admin/requests': msg`questions ask answer approve allow`, 'admin/films': msg`films series movies shows`, 'admin/system': msg`maintenance` }

/** What matches all words, titles first. */
export function search(query: string, { several, admin, asks = false, kids = false, cinema = !several || admin, shorts = false }: Who, channels: readonly { id: string; name: string }[]): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found: { hit: Hit; rank: number }[] = []
  const add = (hit: Omit<Hit, 'where'>, more = '') => {
    const { to } = hit, where = to.page === 'admin' ? msg`Admin, ${cap(to.tab)}` : 'tab' in to ? cap(to.tab) : to.page === 'dashboard' ? msg`Dashboard` : '', title = hit.title.toLowerCase(), all = `${title} ${hit.text} ${more} ${where}`.toLowerCase()
    if (words.every(w => all.includes(w))) found.push({ hit: { ...hit, where }, rank: title.startsWith(words[0]!) ? 0 : words.every(w => title.includes(w)) ? 1 : 2 })
  }
  for (const tab of settingsTabs(several)) add({ key: tab, to: { page: 'settings', tab }, title: cap(tab), text: msg`Settings page` }, TAB_WORDS[tab])
  if (several && admin) for (const tab of ADMIN_TABS) add({ key: `admin/${tab}`, to: { page: 'admin', tab }, title: cap(tab), text: msg`Admin page` }, TAB_WORDS[`admin/${tab}`])
  for (const all of [SECTIONS, ITEMS]) for (const [name, item] of Object.entries(all) as [string, Item][]) {
    const to = (asks ? LISTS.includes(name) : name === 'asked') || (name === 'kids_profiles' && !kids) || (!cinema && CINEMA.includes(name)) ? null : placeOf(name, several, admin), i = said(item, several)
    // Something else stands there for a member, or its page has the same name.
    if (!to || !('at' in to) || to.at !== name || (all === SECTIONS && 'tab' in to && i.title === cap(to.tab))) continue
    add({ key: name, to, title: i.title, text: i.text ?? '' }, i.words)
  }
  for (const name of Object.keys(CHANNEL_ITEMS) as ChannelItem[]) { const i = channelItem(name, { several, admin, shorts }); if (i) add({ key: `of ${name}`, to: { page: 'settings', tab: 'channels' }, title: msg`${i.title}, for one channel`, text: msg`Open a channel to change it.` }, `${i.text ?? ''} ${i.words ?? ''}`) }
  for (const c of channels) add({ key: c.id, to: { page: 'settings', tab: 'channels', at: c.id }, title: c.name || c.id, text: msg`Channel` })
  return found.sort((a, b) => a.rank - b.rank).map(f => f.hit)
}
