# Changelog

## [2.2.0] - 2026-12-23
### Added
- Glass: the page takes the colours of the video in view, dark in the dark and a soft tint in the light, and fades over while you scroll. A switch turns it off and a slider sets how strong it is (Settings, Appearance)

## [2.1.0] - 2026-12-23
### Added
- Two more themes besides the first look, now called Expressive (Settings, Appearance). Everything stays in its place, in light and in dark
  - Glass: after the apps on an iPhone, with a floating bar and a slider for how much shows through
  - Dot: black, white and red, with figures and progress in dots, and pictures in black and white if you like

### Changed
- The setting for light, dark or auto is now called "Light or dark"

## [2.0.4] - 2026-12-23

### Changed
- On phones, the buttons on the video are in the middle of the space above the time bar, instead of right on top of it

## [2.0.3] - 2026-12-23

A new interface, written from scratch. This is the first public release of 2.0; 2.0.0 to 2.0.2 were not published. The database stays the same, so 1.5.8 can be put back on the same data (`ghcr.io/tomfriart/untube:1.5`).

### Added
- A new interface in the style of Material 3 Expressive, for computers and phones alike: faster to open, and light or dark like your device
- A colour for the whole app: seven to choose from, one of your own, or none (Settings, Appearance)
- The dashboard shows first what needs attention, with the way to solve it
- Settings are found by searching, also from the command palette, and the result is opened and marked
- The app's own lists, clock and colour picker instead of the browser's windows
- On phones, Add is in the header of the feed and can be hidden (Settings, Appearance), and turning the phone covers the screen with the video
- All pages open without a connection once the app was opened over HTTPS

### Changed
- The feed is filtered, sorted and searched by the server, so large libraries open at once
- Nothing is asked from the server while the app is not on screen
- The progress of a download glides instead of jumping and counts video and audio as one; the speed is an average over a few seconds
- Pulling down loads the feed again only after a long, deliberate pull that can be taken back
- "New since last visit" on the dashboard is now "Not opened yet"
- The old interface is no longer part of the image; its code stays in `frontend/`

## [1.5.8] - 2026-12-13

### Added
- Thumbnails no longer depend on YouTube. UnTube keeps its own copy of every video's thumbnail and embeds it in the mp4 as cover art, so Plex, Jellyfin and file browsers show it too. When YouTube no longer has a thumbnail (removed or private videos), UnTube takes a frame from the video at 10% of its length. New downloads get this while their card says "Finishing up"; a failure here never fails the download
- Existing videos get the same treatment from a background job that starts two minutes after the upgrade and runs one file at a time at the lowest CPU and disk priority. Each file is copied with the cover into a hidden temp file next to it, and the original is replaced only after the copy is checked (same streams, same length, same tags). Files being watched, streamed or downloaded wait for the next run, and so does a file when less than 1 GB would be left free. The activity log shows when it starts and finishes; it resumes after a restart and runs daily for anything left over
- Grey "Deleted" cards keep their thumbnail, and have a "Remove" button that removes the video for good: it disappears from the feed, playlists and Watch Later, and channel checks won't download it again. Download URL can still bring it back

### Fixed
- Videos added with Download URL could not be re-downloaded after being deleted ("Its channel was removed")

## [1.5.7] - 2026-12-13

### Changed
- Card animations run twice as long: a new video unblurs over 1 second, a rejected card fades over 0.7 s, a deleted card turns grey over 0.8 s, and the other cards slide into place over 0.5 s
- "Finishing up" shows only in the download card's badge, no longer under the progress bar

### Fixed
- Re-downloading a deleted video showed its grey "Deleted" card next to the download card, and when the download ended the download card vanished and the video only came back up to 15 seconds later. The grey card is now hidden during the re-download, and the download card turns into the video in place
- Re-download reloaded the feed from the top, dropping every video loaded past the first 100

## [1.5.6] - 2026-12-13

### Added
- A finished download turns into its video card in place: the card says "Finishing up…" while the video is merged and its subtitles fetched, then the thumbnail unblurs and the video is ready to watch. The feed refreshes as soon as the download is done instead of up to 15 seconds later
- Rejecting a video asks for confirmation first
- Reject and delete are animated. A rejected card greys out and sinks away; a deleted card drains into the grey "Deleted" card, or shrinks away when deleted videos are hidden. The cards after it slide into place. With "reduce motion" turned on, cards only fade

### Fixed
- Deleting a video reloaded the feed from the top, dropping every video loaded past the first 100
- A download's card no longer switches between "Downloading" and "Processing" while its video and audio are downloaded separately
- A failed reject now shows an error instead of silently removing the card

## [1.5.5] - 2026-12-13

### Security
- The image now uses Debian 13 ("trixie") and Python 3.13 instead of Debian 12 and Python 3.11, and installs Debian's security updates at build time. Base images are pinned to a minor version instead of a patch release, so every build gets the latest base fixes
- Flask 3.1.3, Flask-CORS 6.0.5 and pip updated to fixed versions. Neither Flask issue affected UnTube in its default setup: it doesn't use Flask sessions, and CORS is off unless `UNTube_CORS_ORIGINS` is set
- Frontend build and test tools updated (Vite 8, Vitest 5, @vitejs/plugin-react 6), clearing the npm audit findings. They only run at build time; the app bundle itself had none

### Changed
- yt-dlp 2026.12.12, Deno 2.9.9, APScheduler 3.11.3
- ffmpeg 7.1 (from 5.1) and nginx 1.26 (from 1.22), from Debian 13
- Docker images are published for releases only, built once per release and tagged with the version, its minor version and `latest`. Pushes to `main` no longer publish `latest` or `sha-<commit>` images

## [1.5.4] - 2026-12-10

### Fixed
- Sidebar menu items line up again: the icons came in two sizes, so half the labels started 4px further right. Every sidebar menu icon is now 18px

## [1.5.3] - 2026-12-10

### Fixed
- iOS 26 Home Screen app: the top of the page is no longer blurred. The mobile header is now sticky, which WebKit needs to colour the top edge instead of blurring it

### Changed
- The Home Screen app on iOS starts below a solid status bar (status bar style `default`), and the browser theme colour matches the dark header instead of the red accent. Re-add the app to the Home Screen to pick up the new status bar style

## [1.5.2] - 2026-12-10

### Fixed
- Continue watching now updates when you return to the feed: it was fetched before the player had saved your last position, so the video you just watched could be missing or show old progress

## [1.5.1] - 2026-12-09

### Added
- Per-channel maximum video duration in Settings → Channels. Empty follows the global limit, 0 means no limit for that channel. Raising or removing a channel's limit re-allows the videos it skipped as too long.

### Fixed
- Setting the global maximum duration to 0 (no limit) now re-allows videos skipped as too long; changing the global limit leaves channels with their own limit alone
- An invalid value in a channel setting returns a 400 error instead of a server error

## [1.5.0] - 2026-12-09

Everything since 1.3.0.

### Added
- Prebuilt image for linux/amd64 and linux/arm64 at `ghcr.io/tomfriart/untube`, published by GitHub Actions once the tests pass; `docker-compose.yml` and the Unraid template use it
- Dashboard with queue, disk and channel health, recent activity, Continue Watching and new downloads
- Command palette (Ctrl/Cmd+K) and a search box in Settings
- Download control: pause and resume, quiet hours, queue priorities, per-channel speed limits, video/playlist/channel URL import with preview, and an `ffprobe` check of finished files
- Reliability: persistent retry queue with backoff, skip reasons, latest-mode recovery window, subtitle backfill, channel health with auto-pause, disk guard, yt-dlp update panel, Prometheus metrics
- Library: per-channel retention, Library health scan, subtitle upload (SRT or VTT), daily database backups with restore
- Optional HTTP Basic Auth, cookies for age-restricted and members-only videos, `PUID`/`PGID`/`UMASK` runtime user, `TZ`, Unraid template
- Lock-screen and notification-shade controls while a video plays: title, channel, thumbnail, play/pause, seeking, and next/previous in playlists
- 192 and 512 px app icons, including maskable icons for Android home screens
- "UnTube address" setting: new-video notifications link to the video (ntfy click action, Discord embed link, `url` in generic webhook JSON); the test notification links to UnTube
- Removing a channel can keep the video files on disk

### Changed
- Custom player rebuilt: pointer-based seek bar with keyboard seeking and touch preview, subtitle language menu, an undo notice for SponsorBlock skips, fullscreen on iOS
- Discord notifications use the video or event title as the embed title, with the channel or message below it

### Fixed
- Downloading a video that was already in the library removed it from its playlists, tags and Watch Later
- ntfy notifications failed for channel names with non-ASCII characters
- A caught-up "all"-mode channel with an age limit crashed the channel check, so later channels went unchecked
- Members-only and private uploads were looked up again on every check and could hide a public upload from latest-mode recovery; they are now recorded as skipped
- Removing a channel left its downloaded files on disk and its retries in the queue
- Auto-delete left extra subtitle languages and storyboards behind; per-channel retention erased videos from their playlists. Every deletion now works the same way
- Discord failure notifications left out the error message
- Every restart ran ffprobe on every downloaded file; files already in the library are now skipped
- The "New" feed filter was not remembered

### Removed
- Unused code: the `sidebar_order` setting, the hidden "hide video" action, and unused backend helpers

## [1.3.0] - 2026-08-04
### Added
- Playlists, Continue Watching, tags and auto-rules
- SponsorBlock, DeArrow, video comments and storyboard previews on the seek bar
- Subscription import from OPML and Google Takeout
- Per-channel playback speed

### Fixed
- Transcoding

## [1.2.0] - 2026-05-10
### Added
- One-off download — download any YouTube URL without adding a channel, pinned as "Uncategorized" in the sidebar
- Export / import backup from System settings (downloads the SQLite database as a `.db` file)
- Real uploader name and avatar fetched for Uncategorized / one-off downloads
- Video recommendations panel ("Videos you may like") shown in the player sidebar
- "More from [channel]" section in the player sidebar when more videos are available

### Changed
- Sidebar always shows "Uncategorized" pinned at the bottom when one-off downloads exist
- Player sidebar hides "More from" when the channel has no other videos and falls back to recommendations

## [1.1.0] - 2026-05-07
### Added
- Per-channel quality overrides
- Per-channel auto-delete overrides
- Subtitle / CC toggle in the video player
- Push notifications via Apprise
- HLS transcode stream support
- Pull-to-refresh on mobile
- New badge for unread/unwatched videos
- Mobile-friendly settings navigation

### Changed
- Default check interval increased to 180 minutes

## [1.0.0] - Initial release
### Added
- Channel management (add/remove by URL or @handle)
- Automatic video downloads via yt-dlp
- Quality selection (360p to 4K or best)
- Skip Shorts option
- Auto-delete videos after X days
- Built-in HTML5 video player
- Feed view filterable by channel
- Settings panel
- Docker Compose setup
