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

The author does not take any credit for the features and technologies that make UnTube function — all credit goes to the open-source projects this app is built on: [yt-dlp](https://github.com/yt-dlp/yt-dlp), [Flask](https://flask.palletsprojects.com/), [React](https://react.dev/), and others.

You are free to modify, improve, and adapt this project in any way you like. **Use at your own risk.**

---

## Features

- **Channel subscriptions**: UnTube checks your channels on a schedule and
  downloads new uploads. Per channel you choose latest uploads or the whole
  channel, a maximum age and video length, quality, speed limit and
  notifications.
- **Feed and dashboard**: Continue Watching, new since your last visit, filters
  (New, Today, This week, Unwatched, In progress), grid or list layout and
  three thumbnail sizes. The dashboard shows the queue, disk and channel health
  and recent activity.
- **Player**: the browser's own player, or UnTube's custom player with chapters
  and SponsorBlock segments on the seek bar, storyboard previews, subtitles with
  a language menu, playback speed, keyboard shortcuts and touch controls.
- **SponsorBlock**: skip sponsors, self-promotion, intros, outros and more,
  with a notice that lets you undo a skip.
- **Lock-screen controls**: title, channel, thumbnail, play/pause and seeking on
  the lock screen and in the notification shade, plus next/previous in playlists.
- **Playlists, Watch Later, tags and rules**: rules tag, reject or keep videos
  whose title or description matches text or a regular expression.
- **Command palette**: `Ctrl/Cmd+K` searches videos and channels and jumps to
  any page or action.
- **Download control**: pause, quiet hours, global and per-channel speed limits,
  queue priorities, one-off downloads of any video, playlist or channel URL, and
  an `ffprobe` check of every finished file.
- **Reliability**: a persistent retry queue, channel health with auto-pause, a
  disk guard, subtitle backfill, yt-dlp updates from the web UI, and ntfy,
  Discord or webhook notifications.
- **Library management**: per-channel retention, auto-archiving of watched
  videos, a library health scan, subtitle upload and daily database backups
  with restore.
- **Imports**: subscriptions from an OPML file or a Google Takeout export.
- **Mobile friendly**: a responsive layout with touch controls, installable as
  an app when served over HTTPS.

## Screenshots

| Player | Dashboard |
| --- | --- |
| ![The custom player with chapters, a storyboard preview and subtitles](screenshots/player.png) | ![The dashboard](screenshots/dashboard.png) |
| **Command palette** | **Settings** |
| ![The command palette](screenshots/command-palette.png) | ![Playback settings and watch time](screenshots/settings.png) |

The screenshots show a demo library with made-up channels.

## Quick Start

### Docker Compose

```bash
git clone https://github.com/tomfriart/untube.git
cd untube
docker compose up -d
```

Open `http://<server-ip>:3987`, choose **Add Channel** in the sidebar and paste
a channel URL.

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
(for example `1.5.4`), a tag for its minor version (`1.5`) that moves to the
newest patch release, and `latest` for the newest release.

**Coming from 1.3 or earlier?** Take the new `docker-compose.yml` from this
repository: it uses the prebuilt image. The `data` and `downloads` folders and
the port stay the same. On first start the database is upgraded in place, after
a backup is written to `data/backups/`. With `PUID`/`PGID` set, files written
by older versions (which ran as root) are given to that user at start.

## First Time Setup

- Data is stored in `./data/` (database, thumbnails, storyboards, backups)
- Downloads are stored in `./downloads/`, in one folder per channel and month
- Both directories are automatically created on first run
- To use the custom player, choose **Custom (integrated controls)** under
  Settings → Playback → Video Player.
- Import existing subscriptions from OPML or Google Takeout under
  Settings → System.
- Settings → Downloads has a **Cookies** card for age-restricted or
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

- The Dashboard shows queue/disk/channel health, recent activity, Continue
  Watching, and unseen downloads.
- Press `Ctrl/Cmd+K` anywhere for the command palette (search videos/channels or
  jump to a page/action).
- Settings has a "Find a setting…" search box.
- The feed supports grid/list layouts and three thumbnail sizes; both are
  remembered in Settings.

## Player

- Settings → Playback → Video Player switches between the browser's own
  controls and the custom player.
- The custom player shows chapters, SponsorBlock segments and storyboard
  previews on the seek bar, and has menus for subtitle language and speed.
- Keyboard: `Space`/`K` play or pause, `←`/`→` seek 5 s, `J`/`L` seek 10 s,
  `M` mute, `F` fullscreen, `C` subtitles, `<`/`>` speed.
- In a playlist, the custom player counts down before the next video (Settings
  → Playback → Playlist Countdown; 0 plays it right away).
- While a video plays, the lock screen and notification shade show its title,
  channel and thumbnail, with play/pause, seeking and, in a playlist,
  next/previous. Nothing in UnTube pauses playback when the app is in the
  background; whether audio keeps playing there is up to the browser.

## Download Control

- Pause or resume new downloads from Settings → Downloads or the queue panel.
- Set a global speed limit and per-channel overrides; schedule quiet hours.
- Videos longer than the global maximum duration are skipped; a channel can set
  its own limit (or none) in Settings → Channels.
- Queue jobs can be given Normal/High/Urgent priority or run immediately.
- “Check now” is available per channel from Settings → Channels.
- Import a YouTube video, playlist, or channel URL with preview and selection.
- Completed files are checked with `ffprobe`; unplayable files are quarantined
  and retried. Verification can be disabled in Settings.
- Database backups can be restored from Settings → System → Database Backups,
  with a safety backup created first and an automatic restart.
- SIGTERM/SIGINT cancels active jobs cleanly, preserves `.part` files, and
  returns interrupted downloads to the queue.

## Library and Storage

- Upload `.srt` or `.vtt` subtitles per video from Settings → Downloads →
  Missing Subtitles. SRT files are converted to VTT automatically.
- Scan Library health for missing database files, untracked media, and
  duplicate video IDs. Mark missing entries as ghost or remove duplicate copies.
- Per-channel retention: keep the last N videos and/or cap channel storage.
  Retention runs daily and can be enforced manually from Settings → Downloads →
  Storage.
- Auto-archive moves videos you finished watching to Rejected after a number of
  days, except (by default) videos in a playlist or Watch Later. Rejected videos can be
  deleted automatically after another delay. Both are set in Settings →
  Downloads.
- Every deletion (by hand, auto-delete, rejected or per-channel retention,
  Library health) removes the video file, all its subtitle languages and its
  storyboard. The video stays listed as deleted, keeps its place in
  playlists, and is never downloaded again.
- Removing a channel deletes its downloaded videos from disk. Tick **Keep the
  video files on disk** in the confirmation to leave them in place.
- Storage status estimates days until the downloads volume is full.
- Settings → System shows the app version, schema version, and yt-dlp version.
- Optional Prometheus metrics at `/metrics` when `UNTube_METRICS=1`.
- The web app includes a manifest with 192 and 512 px icons (maskable ones for
  Android home screens) and an app-shell service worker for installable PWA
  use when served over HTTPS.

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
  low disk space, and channel failures. Set **UnTube address** under
  Settings → Downloads → Notifications and new-video notifications link to the
  video: the ntfy click action, the Discord embed title, and a `url` field in
  other webhooks' JSON. Use an address your phone can reach.
- yt-dlp update panel shows installed vs loaded vs latest versions and offers a
  restart when a restart is needed. Updates are refused while downloads run.

## Backup

UnTube writes a consistent SQLite backup before schema migrations and daily at
03:30 (local time, see `TZ`). Backups are kept in `data/backups/` (7 by default,
configurable in Settings → System → Database Backups). You can also download or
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
  Settings → System → yt-dlp updates, so a restart is usually enough. If it is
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
- **Frontend**: React 18, Vite, hls.js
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

Frontend tests and build:

```bash
cd frontend
npm ci
npm test
npm run build
```

GitHub Actions runs both on every push and pull request. When they pass on
`main` or on a `v*` tag, it builds the image and publishes it to
`ghcr.io/tomfriart/untube`.

## Health Check

`GET /healthz` returns JSON such as `{"ok": true, "db": true, "free_gb": 412.37}`.
The Docker image includes a health check that uses this endpoint.
