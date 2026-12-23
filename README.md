# UnTube — Self-Hosted YouTube Channel Downloader & Viewer

Follow YouTube channels, let UnTube download their new videos, and watch them
in a clean, ad-free interface, all on your own hardware.

<p>
  <img src="screenshots/feed.png" alt="The feed in a desktop browser" width="61%">
  <img src="screenshots/feed-mobile.png" alt="The feed on a phone" width="17.5%">
  <img src="screenshots/player-mobile.png" alt="The player on a phone" width="17.5%">
</p>

---

### 🔒 For Local Network Use Only

> **This application is not designed or intended to be run on a public-facing URL.**
> It has optional HTTP Basic Auth and an API key (see [Environment Variables](#environment-variables)),
> but no user management and no security hardening.
> **Run it on your local network or behind a VPN. Do not expose it to the internet.**

---

### ⚠️ Disclaimer

This project was built **entirely through AI prompting** using [Claude](https://claude.ai) — no manual code was written by the author. AI can and does make mistakes, and this application is not perfect. **Bugs should be expected.**

The author does not take any credit for the features and technologies that make UnTube function — all credit goes to the open-source projects this app is built on: [yt-dlp](https://github.com/yt-dlp/yt-dlp), [Flask](https://flask.palletsprojects.com/), [Preact](https://preactjs.com/), and others.

You are free to modify, improve, and adapt this project in any way you like. **Use at your own risk.**

---

## Features

- **Channel subscriptions**: UnTube checks your channels on a schedule and
  downloads new uploads. Per channel you choose the latest uploads or the whole
  channel, a maximum age and video length, quality, speed limit and
  notifications.
- **A new interface since 2.0**: written from scratch in the style of Material 3
  Expressive, for computers and phones alike. It follows the light or dark theme
  of your device and takes any colour you like. The first visit loads less than
  100 KB of code, and large libraries open at once because the server does the
  filtering, sorting and searching.
- **Three themes**: Expressive, Glass (after the apps on an iPhone, with a slider
  for how much shows through) and Dot (black, white and red, with figures and
  progress in dots). Everything stays in its place in each, in light and in dark.
  In Glass, the page takes the colours of the video in view, if you like
- **Feed and dashboard**: Continue Watching, filters (New, Today, This week,
  Unwatched, In progress), grid or list and three thumbnail sizes. The dashboard
  shows what needs attention first, with the way to solve it.
- **Player**: your browser's own player, or UnTube's, with chapters and
  SponsorBlock segments on the seek bar, storyboard previews, subtitles with a
  language menu, playback speed, picture-in-picture, keyboard shortcuts and
  touch controls. For slow connections it can make a smaller version while you
  watch.
- **SponsorBlock and DeArrow**: skip sponsors, self-promotion, intros, outros and
  more, with a notice that lets you undo a skip, and replace clickbait titles and
  thumbnails with what the users of DeArrow suggest. Both are optional.
- **Lock-screen controls**: title, channel, thumbnail, play/pause and seeking on
  the lock screen and in the notification shade, plus next/previous in playlists.
- **Playlists, Watch Later, tags and rules**: rules tag, reject or keep videos
  whose title or description matches text or a regular expression.
- **Command palette**: `Ctrl/Cmd+K` searches videos, channels and settings and
  jumps to any page or action.
- **Download control**: pause, quiet hours, global and per-channel speed limits,
  queue priorities, one-off downloads of any video, playlist or channel URL, and
  an `ffprobe` check of every finished file.
- **Reliability**: a persistent retry queue, channel health with auto-pause, a
  disk guard, subtitle backfill, yt-dlp updates from the web UI, and ntfy,
  Discord or webhook notifications.
- **Library management**: per-channel retention, auto-archiving of watched
  videos, a library check, subtitle upload, thumbnails embedded in the files, and
  daily database backups with restore.
- **Imports**: subscriptions from an OPML file or a Google Takeout export.
- **Private**: the web app talks only to your own UnTube. Fonts, icons and
  thumbnails come from there too, and incognito keeps no history or progress.
- **Mobile friendly**: a layout and touch controls of its own, installable as an
  app when served over HTTPS.

## Screenshots

| Player | Dashboard |
| --- | --- |
| ![UnTube's player with chapters, next to more videos of the channel](screenshots/player.png) | ![The dashboard, with what needs attention first](screenshots/dashboard.png) |
| **Command palette** | **Theme and colour** |
| ![The command palette finds channels, settings and videos](screenshots/command-palette.png) | ![The appearance settings with three themes and a choice of colours](screenshots/settings.png) |
| **Glass** | **Dot** |
| <img src="screenshots/glass-mobile.png" alt="The feed on a phone in the theme Glass, in the colours of the video in view" width="45%"> | <img src="screenshots/dot-mobile.png" alt="The feed on a phone in the theme Dot" width="45%"> |
| **Feed, dark** | **Feed, light** |
| ![The feed in the dark theme](screenshots/feed.png) | ![The feed in the light theme](screenshots/feed-light.png) |

The screenshots show a demo library with made-up channels.

## Quick Start

### Docker Compose

```bash
git clone https://github.com/tomfriart/untube.git
cd untube
docker compose up -d
```

Open `http://<server-ip>:3987`, choose **Add → Channel** and paste a channel URL.

`docker compose up -d` pulls the prebuilt image `ghcr.io/tomfriart/untube:latest`
(linux/amd64 and linux/arm64). To build it from this folder instead, run
`docker compose up -d --build`. Check `TZ`, `PUID` and `PGID` in
`docker-compose.yml` first (see [Environment Variables](#environment-variables)).

### Docker run

```bash
docker run -d --name untube -p 3987:80 \
  -v /path/to/untube/data:/app/data \
  -v /path/to/untube/downloads:/app/downloads \
  -e TZ=America/New_York -e PUID=1000 -e PGID=1000 \
  --restart unless-stopped \
  ghcr.io/tomfriart/untube:latest
```

### Unraid

Save the template to the flash drive:

```bash
wget -O /boot/config/plugins/dockerMan/templates-user/my-UnTube.xml \
  https://raw.githubusercontent.com/tomfriart/untube/main/unraid/untube.xml
```

Then go to **Docker → Add Container**, pick **UnTube** under *Template*, check
the paths and click **Apply**. The template runs UnTube as `99:100`
(nobody:users).

### Updating

```bash
docker compose pull
docker compose up -d
```

Images are published for releases only. Each release has its version tag
(for example `2.0.3`), a tag for its minor version (`2.0`) that moves to the
newest patch release, and `latest` for the newest release.

**Coming from 1.5?** Only the interface is new. Your library, settings,
ports and folders stay the same, and the database keeps its shape, so you can go
back at any time. To stay on the old interface, use
`ghcr.io/tomfriart/untube:1.5` instead of `latest`.

**Coming from 1.3 or earlier?** Take the new `docker-compose.yml` from this
repository: it uses the prebuilt image. The `data` and `downloads` folders and
the port stay the same. On first start the database is upgraded in place, after
a backup is written to `data/backups/`. With `PUID`/`PGID` set, files written
by older versions (which ran as root) are given to that user at start.

## First Time Setup

- Data is stored in `./data/` (database, thumbnails, storyboards, backups)
- Downloads are stored in `./downloads/`, in one folder per channel and month
- Both directories are automatically created on first run
- To use UnTube's own player, set Settings → Playback → **Player** to **UnTube**.
- Import existing subscriptions from OPML or Google Takeout under
  Settings → System.
- Settings → Downloads → **YouTube account** is for age-restricted or
  members-only videos. Upload a Netscape-format `cookies.txt`; it is stored
  privately in the data directory and is never returned by the API.

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `/app/data` | Database, thumbnails, storyboards, cookies, backups |
| `DOWNLOADS_DIR` | `/app/downloads` | Downloaded media |
| `UNTube_API_KEY` | empty | Optional API key for every change, plus the settings export. Without it, notification URLs are hidden in the settings. Reading the library and `/media/` is not covered: use Basic Auth for that. Empty means unauthenticated (LAN use) |
| `UNTube_MAX_UPLOAD_MB` | `50` | Upload limit (database restore, subtitles, imports), applied to both nginx and the API |
| `TZ` | `UTC` | Local timezone for quiet hours, the nightly backup and daily watch stats, e.g. `America/New_York` |
| `UNTube_CORS_ORIGINS` | empty | Comma-separated allowed browser origins; empty disables CORS |
| `UNTube_WEB_USER` | empty | Optional nginx HTTP Basic Auth username |
| `UNTube_WEB_PASSWORD` | empty | Optional nginx HTTP Basic Auth password |
| `UNTube_YTDLP_AUTOUPDATE` | `1` | Try `pip install --user -U yt-dlp[default]` at container start |
| `UNTube_YTDLP_VERSION` | empty | Pin a specific yt-dlp version instead of auto-updating |
| `UNTube_METRICS` | `0` | Set to `1` to expose Prometheus metrics at `/metrics` |
| `PUID` / `PGID` | `0` / `0` | User and group the app runs as; they own new files in data and downloads. Unraid uses `99` / `100` (nobody:users) |
| `UMASK` | `0022` | Umask used for new files/directories |

The optional Basic Auth prompt protects the web UI, API, and media. `/healthz`
is deliberately exempt so container health checks keep working.

## Dashboard and Navigation

- The dashboard starts with what needs attention, followed by the downloads,
  storage, channels, library, yt-dlp and the last check, Continue Watching and
  videos you have not opened yet.
- Press `Ctrl/Cmd+K` anywhere for the command palette.
- Settings has a "Find a setting" search box that opens the result and marks it.
- On a phone, pull the feed down to load it again. The pull is long on purpose,
  so that scrolling never triggers it.
- Theme, colour, layout, spacing, thumbnail size and what the feed shows on a
  phone are under Settings → Appearance.

## Player

- Settings → Playback → Player switches between your browser's own controls and
  UnTube's player.
- UnTube's player shows chapters, SponsorBlock segments and storyboard previews
  on the seek bar, and has menus for subtitles, speed and quality.
- Keyboard: `Space`/`K` play or pause, `←`/`→` seek 5 s, `J`/`L` seek 10 s,
  `0`–`9` jump to a part of the video, `↑`/`↓` volume, `M` mute,
  `F` fullscreen, `C` subtitles, `<`/`>` speed, `Shift`+`→` next in the
  playlist.
- In a playlist, UnTube's player counts down before the next video (Settings →
  Playback → Pause between playlist videos; 0 plays it right away).
- While a video plays, the lock screen and notification shade show its title,
  channel and thumbnail, with play/pause, seeking and, in a playlist,
  next/previous. Nothing in UnTube pauses playback when the app is in the
  background; whether audio keeps playing there is up to the browser.

## Download Control

- Pause or resume new downloads from Settings → Downloads. While they are
  paused, the dashboard says so and offers to resume.
- Set a global speed limit and per-channel overrides; schedule quiet hours.
- Videos longer than the global maximum duration are skipped; a channel can set
  its own limit (or none) in Settings → Channels.
- Queue jobs can be given Normal/High/Urgent priority or run immediately.
- “Check now” is available per channel from Settings → Channels.
- Import a YouTube video, playlist, or channel URL with preview and selection.
- Completed files are checked with `ffprobe`; unplayable files are quarantined
  and retried. Verification can be disabled in Settings.
- Database backups can be restored from Settings → System → Backups,
  with a safety backup created first and an automatic restart.
- SIGTERM/SIGINT cancels active jobs cleanly, preserves `.part` files, and
  returns interrupted downloads to the queue.

## Library and Storage

- Upload `.srt` or `.vtt` subtitles per video from Settings → Downloads →
  Subtitles. SRT files are converted to VTT automatically.
- The library check (Settings → Downloads → Storage) finds videos without a
  file, files without a video, and double files. Mark missing ones as deleted or
  remove the double copies.
- Per-channel retention: keep the last N videos and/or cap channel storage.
  Retention runs daily and can be enforced manually from Settings → Downloads →
  Storage.
- Auto-archive moves videos you finished watching to Rejected after a number of
  days, except (by default) videos in a playlist or Watch Later. Rejected videos can be
  deleted automatically after another delay. Both are set in Settings →
  Downloads.
- Every deletion (by hand, auto-delete, rejected or per-channel retention,
  the library check) removes the video file, all its subtitle languages and its
  storyboard. The video stays listed as deleted, keeps its place in
  playlists, and is never downloaded again.
- Removing a channel deletes its downloaded videos from disk. Tick **Keep the
  video files on disk** in the confirmation to leave them in place.
- Storage status estimates days until the downloads volume is full.
- Settings → System shows the app version, schema version, and yt-dlp version.
- Optional Prometheus metrics at `/metrics` when `UNTube_METRICS=1`.
- The web app includes a manifest with 192 and 512 px icons (maskable ones for
  Android home screens) and a service worker that keeps the interface
  available without a connection, for installable PWA use when served over HTTPS.

## Reliability Features

- Persistent, crash-safe retry queue with exponential backoff. Failed jobs are
  visible in Settings and can be retried or removed.
- Skipped videos record the reason (duration limit, Shorts, members-only,
  unavailable) so you can unskip them later. Members-only and private uploads
  found during a channel check are skipped once instead of being looked up
  again on every check.
- Latest-mode recovery looks back a configurable number of hours (default 72)
  for uploads missed while the container was down.
- Subtitle backfill runs in the background; YouTube rate limits (HTTP 429) are
  retried later and never fail the video download.
- Channel health tracks consecutive failures and can auto-pause broken feeds.
  Legacy watch-video URLs are repaired to real channel URLs automatically.
- Disk guard pauses downloads below `min_free_gb`; stale `.part` files and
  unreferenced media can be reviewed and cleaned up from Settings.
- ntfy/webhook notifications for new videos (per channel), retry exhaustion,
  low disk space, and channel failures. Set **Address of UnTube** under
  Settings → Downloads → Notifications and new-video notifications link to the
  video: the ntfy click action, the Discord embed title, and a `url` field in
  other webhooks' JSON. Use an address your phone can reach.
- yt-dlp update panel shows installed vs loaded vs latest versions and offers a
  restart when a restart is needed. Updates are refused while downloads run.

## Backup

UnTube writes a consistent SQLite backup before schema migrations and daily at
03:30 (local time, see `TZ`). Backups are kept in `data/backups/` (7 by default,
configurable in Settings → System → Backups). You can also download or
delete them from that page.

For a full copy, stop the container and copy the whole `data` folder:

```bash
docker compose stop
cp -a data "untube-data-$(date +%Y%m%d)"
docker compose start
```

## Troubleshooting

- **Videos not downloading?** Check the logs with `docker compose logs -f untube`.
  Settings → Downloads lists failed jobs in the retry queue and skipped videos
  with the reason.
- **yt-dlp errors?** YouTube frequently changes its internals, which breaks
  yt-dlp. This is the most common source of issues and is outside this
  project's control. UnTube updates yt-dlp at every container start, and from
  Settings → System → yt-dlp, so a restart is usually enough. If it is
  not, pull the latest image: `docker compose pull && docker compose up -d`.
- **Age-restricted or members-only videos fail?** Upload cookies (see
  [First Time Setup](#first-time-setup)).
- **Permission denied on a NAS?** Set `PUID` and `PGID` to the owner of your
  download folder (Unraid: `99` and `100`).
- **Running out of disk?** The disk guard pauses downloads below the free-space
  limit in Settings → Downloads. Per-channel retention, auto-archive and
  rejected retention keep the library in check; higher quality means bigger
  files.

## Tech Stack

- **Backend**: Python 3.13 on Debian 13, Flask served by Waitress, yt-dlp (with Deno for
  YouTube's JavaScript challenges), APScheduler, ffmpeg
- **Interface**: Preact, TypeScript, Vite, hls.js, with the Google Sans Flex,
  Inter, Geist and Doto fonts (OFL 1.1) and Material Symbols (Apache 2.0) and
  Lucide (ISC) icons
- **Serving**: nginx serves the web app and media and proxies the API; both run
  under supervisord in one container
- **Database**: SQLite
- **Image**: built by GitHub Actions for linux/amd64 and linux/arm64 and
  published to the GitHub Container Registry

## Development and Tests

Backend tests (from `backend/`):

```bash
python -m unittest discover -s tests -v
```

Interface: type check, tests and build (from `web/`):

```bash
npm ci
npm run check
npm test
npm run build
```

The build fails when a first visit would load more than 100 KB of compressed
code. The folder `frontend/` holds the interface of 1.x, which is no longer part
of the image.

GitHub Actions runs the tests on every push and pull request. When they pass on
a `v*` tag, it builds the image and publishes it to `ghcr.io/tomfriart/untube`.

## Health Check

`GET /healthz` returns JSON such as `{"ok": true, "db": true, "free_gb": 412.37}`.
The Docker image includes a health check that uses this endpoint.
