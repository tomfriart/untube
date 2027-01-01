<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset=".github/header/header-phone-dark.svg">
    <source media="(max-width: 600px)" srcset=".github/header/header-phone-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset=".github/header/header-dark.svg">
    <img src=".github/header/header-light.svg" alt="UnTube. Your channels, your films, your own server." width="100%">
  </picture>
</p>

<h3 align="center">Self-hosted YouTube channel downloader and viewer</h3>

<p align="center">
  <a href="https://tomfriart.github.io/untube/"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/header/demo-dark.svg"><img src=".github/header/demo-light.svg" alt="Try the demo" height="46"></picture></a>
  <a href="#quick-start"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/header/install-dark.svg"><img src=".github/header/install-light.svg" alt="Install it" height="46"></picture></a>
  <a href="CHANGELOG.md"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/header/new-dark.svg"><img src=".github/header/new-light.svg" alt="What is new" height="46"></picture></a>
</p>

Follow YouTube channels, let UnTube download their new videos, and watch them
in a clean, calm interface, next to your own films and series, all on your own hardware. For you alone, or for
everybody at home with a feed of their own, children included.

[The demo](https://tomfriart.github.io/untube/) is the real interface with a made-up library, in your browser: nothing to install, and
what you change stays with you. Downloading and adding channels need a server, so those are not in it.

<p align="center">
  <img src="screenshots/feed.webp" alt="The feed in a desktop browser" width="61%">
  <img src="screenshots/feed-mobile.webp" alt="The feed on a phone" width="17.5%">
  <img src="screenshots/player-mobile.webp" alt="The player on a phone" width="17.5%">
</p>

---

### 🔒 For Local Network Use Only

> **This application is not designed or intended to be run on a public-facing URL.**
> People can sign in with a password since 3.0 and with authentik since 3.6, and there are optional HTTP Basic Auth and an API key
> (see [Environment Variables](#environment-variables)). That keeps the people in one home apart. It is
> not security hardening for the open internet.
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
  notifications. Older videos you pick from its list, with a search through the titles
  of the whole channel.
- **Cinema**: films and series from folders of your own server, with posters and
  descriptions, what you were watching first, and the next episode after this one. UnTube finds
  the intro and the ending of an episode by itself, and skips them. They go into your
  playlists and searches too. What a browser can not play is converted while you watch. See [Cinema](#cinema).
- **Several people**: everybody signs in with a feed, channels, playlists and
  settings of their own, while each video is stored only once. Admins look after
  people and the server. They can sign in with [authentik](https://goauthentik.io) or
  another service with OpenID Connect. Optional: until you turn it on, nobody signs in. See
  [Several People](#several-people).
- **Kids**: a profile for a child with large pictures and hardly any words, in
  English or Dutch. You choose the channels, films and series, and the minutes a day, make channels of
  your own for it, and a sun shows how much time is left. Twenty-nine games with
  sixty levels each, from puzzles and cooking to writing one's own name. See [Kids](#kids).
- **Three themes**: Expressive (after Material 3), Glass (after the apps on an
  iPhone, with a slider for how much shows through) and Dot (black, white and red,
  with figures and progress in dots). Each in light and dark and in any colour you
  like, and the page can take the colours of the video in view.
- **English and Dutch**: everybody chooses a language, or keeps that of the device.
- **Fast**: the first visit loads less than 100 KB of code, and large libraries open
  at once because the server does the filtering, sorting and searching.
- **Feed and dashboard**: Continue Watching, filters (New, Today, This week,
  Unwatched, In progress), grid or list and three thumbnail sizes. The dashboard
  shows what needs attention first, with the way to solve it, and shows admins what is
  playing at this moment.
- **Player**: UnTube's own, or that of your browser. UnTube's has chapters and
  SponsorBlock segments on the seek bar, small pictures while you look for a moment, subtitles with a
  language menu, playback speed, picture-in-picture, keyboard shortcuts and
  touch controls. For slow connections it can make a smaller version while you
  watch.
- **Watching without downloading**: play a video directly from YouTube, and keep it if
  you like it. See [Watching Without Downloading](#watching-without-downloading).
- **Watching together**: ask people of your UnTube, or send a link to somebody without it,
  and everybody sees the same moment. See [Watching Together](#watching-together).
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

### Watching

| Dashboard | Player |
| --- | --- |
| ![The dashboard, with what needs attention first](screenshots/dashboard.webp) | ![UnTube's player with chapters, next to more videos of the channel](screenshots/player.webp) |
| **Films** | **A series** |
| ![All films with their posters, filters, and the alphabet at the side](screenshots/cinema.webp) | ![The page of a series, with its seasons and episodes, and buttons to play, shuffle and correct it](screenshots/series.webp) |
| **Finding anything** | **Light** |
| ![The command palette finds channels, settings and videos](screenshots/command-palette.webp) | ![The feed in the light theme](screenshots/feed-light.webp) |

### Setting up

| 1. Add a channel or a video | 2. Let others in |
| --- | --- |
| ![A window that asks what to add, with an example of a channel and one of a single video](screenshots/add-channel.webp) | ![A window that asks for a name and a password, to become the first admin](screenshots/several.webp) |
| **3. Add people** | **4. Who's watching?** |
| ![The admin page with everybody's role and space](screenshots/people.webp) | ![The sign-in page, with a face for everybody at home](screenshots/sign-in.webp) |
| **Folders with films and series** | **Versions and backups** |
| ![The admin page with the folders for Cinema, and how far it is with intros and endings](screenshots/folders.webp) | ![The admin page with the version of UnTube and the messages about the server](screenshots/system.webp) |

### Settings

| Theme and colour | Playback |
| --- | --- |
| ![The appearance settings with three themes and a choice of colours](screenshots/settings.webp) | ![The settings of the player and of how subtitles look](screenshots/playback.webp) |
| **Channels** | **Downloads** |
| ![The settings with all channels, each with settings of its own](screenshots/channels.webp) | ![The admin page for downloads: quality, file type, Shorts and the longest video](screenshots/server.webp) |
| **Your own page** | **Storage** |
| ![The page of somebody, with a PIN, a password, Kids profiles and space](screenshots/you.webp) | ![The admin page with who uses how much space, and what is cleaned up](screenshots/storage.webp) |

### Kids

| What a child sees | Looking after a child |
| --- | --- |
| ![What a child sees on a tablet: videos on a hill, and a sun for the time that is left](screenshots/kids.webp) | ![The page of a child, with its watching time and channels](screenshots/child.webp) |
| **A child's player** | **A present to open** |
| ![A child's player: a figure walks along the time bar, with a star for favourites](screenshots/kids-player.webp) | ![A present on the screen of a child, with new videos in it](screenshots/present.webp) |
| **Games** | **Cooking** |
| ![Large cards to choose a game from](screenshots/games.webp) | ![A pizza, and a cutting board with an olive that is being cut](screenshots/game-cooking.webp) |

### Themes

| Glass | Dot |
| --- | --- |
| ![The feed in the theme Glass, in the colours of the videos](screenshots/glass.webp) | ![The feed in the theme Dot](screenshots/dot.webp) |

### On a phone

<p>
  <img src="screenshots/glass-mobile.webp" alt="The feed on a phone in the theme Glass, in the colours of the video in view" width="24%">
  <img src="screenshots/dot-mobile.webp" alt="The feed on a phone in the theme Dot" width="24%">
  <img src="screenshots/settings-mobile.webp" alt="The settings on a phone" width="24%">
  <img src="screenshots/kids-mobile.webp" alt="What a child sees on a phone, in Dutch" width="24%">
</p>

The screenshots show a demo library with made-up channels and people.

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

UnTube is in Community Applications: open **Apps**, search for **UnTube** and click
**Install**. Choose a folder for **Downloads**, check the other paths and click **Apply**.
The template runs UnTube as `99:100` (nobody:users), in the time zone of the server.

<details>
<summary>Without the Apps tab</summary>

Save the template to the flash drive:

```bash
wget -O /boot/config/plugins/dockerMan/templates-user/my-UnTube.xml \
  https://raw.githubusercontent.com/tomfriart/untube/main/unraid/untube.xml
```

Then go to **Docker → Add Container** and pick **UnTube** under *Template*.

</details>

A graphics card can help with converting films. What to fill in for one of Intel, AMD or
NVIDIA is under [Graphics Cards](#graphics-cards).

### Updating

```bash
docker compose pull
docker compose up -d
```

Images are published for releases only. Each release has its version tag
(for example `4.1.0`), a tag for its minor version (`4.1`) that moves to the
newest patch release, and `latest` for the newest release.

**Coming from 1.5, 2.x, 3.x or 4.x?** Your videos, settings, ports and folders stay the
same, and nobody has to sign in who did not before. The first
start moves the library to a new form, which takes a few
seconds. Before that it writes a backup,
`data/backups/db-…-before-v33.sqlite`, which stays until you delete it. When the
move is not possible (no room for the backup, for example), nothing is changed and
the log says what to do.

<details>
<summary>Going back to the version you had</summary>

1. Stop UnTube.
2. Copy `data/backups/db-…-before-v33.sqlite` over `data/db.sqlite`, and delete
   `data/db.sqlite-wal` and `data/db.sqlite-shm` if they are there.
3. Start the image of that version, for example `ghcr.io/tomfriart/untube:4.0.2`
   or `ghcr.io/tomfriart/untube:1.5`.

The library is then as it was before the move, without what you changed since.
Files of videos downloaded since are found again at the start.

</details>

**Coming from 1.3 or earlier?** Take the new `docker-compose.yml` from this
repository: it uses the prebuilt image. The `data` and `downloads` folders and
the port stay the same. On first start the database is upgraded in place, after
a backup is written to `data/backups/`. With `PUID`/`PGID` set, files written
by older versions (which ran as root) are given to that user at start.

## First Time Setup

- Data is stored in `./data/` (database, thumbnails, storyboards, backups)
- Downloads are stored in `./downloads/`, in one folder per channel and month
- Both directories are automatically created on first run
- To let others in, open Settings → System → **Several people** (see
  [Several People](#several-people)).
- Import existing subscriptions from OPML or Google Takeout under
  Settings → System.
- Settings → Downloads → **YouTube account** is for age-restricted or
  members-only videos. Upload a Netscape-format `cookies.txt`; it is stored
  privately in the data directory and is never returned by the API.

## Several People

UnTube starts without signing in: whoever can open it can do everything. To give
everybody a feed and channels of their own, open Settings → System → **Several
people** and choose a name and a password. You are the first admin and add the
others under Admin → People. While you are the only one, you can turn it off again.

- **Signing in**: with a name and a password, and if you like a PIN of 4 to 6 digits
  on devices that you share. A shared device asks who is watching.
- **Admins and members**: admins look after people and the server, members change only
  their own things. What concerns the server (backups, cookies, downloads, versions)
  moves from Settings to Admin once people sign in.
- **Each video once**: a video that several people want is downloaded and stored once,
  and what the server already has comes into a new list without a download. A file
  stays as long as somebody has the video. Then it is in the bin for 7 days (Admin →
  Storage), and whoever wants it back has it at once.
- **Out of your feed**: a channel you only have for a child can stay out of your own
  feed. "Hide from my feed" stands on its page and in its menu. Its videos stay on its
  own page, and search still finds them.
- **Limits**: an admin sets the most space and the highest quality of each person, and
  whether they ask before the server gets a channel or video it does not have yet. The
  questions stand under Admin → Requests.
- **Sending**: send a video to somebody else from its options, with a note. It stands on
  top of their feed until they open it.
- **Messages**: everybody turns on messages for their own phone under Settings → You.
  Those about the server go to the admins.
- **Scripts**: an `UNTube_API_KEY` goes on working, as the first admin. Browsers no
  longer need it.

Use https when UnTube can be reached from outside your home, through a VPN or a proxy
of your own: over plain http a password travels readable.

If that proxy asks for a sign-in of its own, let the paths `/apple-touch-icon.png`,
`/manifest.json` and `/icon*` through. A phone fetches those without that sign-in, and
otherwise the home screen shows no icon. They hold only the name and the picture of the
app.

Let everything under `/api/answer/` through as well, if you want to answer a child from a
message on your phone (see [Kids](#kids)). In Pangolin that is the path `/api/answer/*`, with the
star: without it the answers still end at the sign-in. Such an answer carries a code that is worth something once, and only
for that question.

The same goes for `/together/`, if people without UnTube may watch along with a link: in Pangolin
that is the path `/together/*` (see [Watching Together](#watching-together)).

### Signing in with authentik

Grown-ups can sign in with [authentik](https://goauthentik.io), or another service with
OpenID Connect. Kids profiles never do: they open with a tap, as before.

1. In authentik, make an application with an **OAuth2/OpenID** provider: a confidential
   client, with a Signing Key.
2. In UnTube, open Admin → Sign-in. Copy the Redirect URI into the provider and, if
   signing out there should sign out here too, the Logout URI, with the Logout Method on
   Back-channel.
3. Fill in the address of authentik, the client ID and the client secret. Say which
   groups become admin or member, and what happens to everyone else.
4. **Try it** goes there and back and shows what came back. Nothing changes. Then
   switch authentik on.

| Copy this into authentik | Fill in what authentik gives you, and try it |
| --- | --- |
| ![The address for signing in, and the Redirect URI and the Logout URI with a button to copy them](screenshots/authentik-copy.webp) | ![The address of authentik, the client ID and the client secret, and a try that worked](screenshots/authentik-service.webp) |
| **Who becomes what** | **The sign-in page afterwards** |
| ![Two groups of authentik, one for members and one for admins, and no access for everyone else](screenshots/authentik-groups.webp) | ![The sign-in page with the button Continue with authentik](screenshots/authentik-door.webp) |

- **Who has an account here** connects the two: at the first sign-in with authentik, or
  under Settings → You. Whoever is new gets an account of their own, if you allow that,
  and begins with choosing a PIN.
- **The address of UnTube** is the one you have open. If authentik should know only one,
  fill it in on the same page; then everybody signs in there.
- **Roles**: a role that comes from a group follows that group at every sign-in. Admin →
  People shows who somebody is in authentik, and disconnects them.
- **Name and password** can be switched off. Only the admin who does that keeps theirs,
  for when authentik does not answer. A new password from the console (below) switches
  them on again for everybody.
- **A proxy with a sign-in of its own** has to let the path `/signed-out` through:
  authentik itself sends a message there.

### An admin forgot the password

Another admin can give a new one under Admin → People. Without one, the server
can, and UnTube goes on running meanwhile:

- On Unraid: click UnTube, then **Console**, and type
  `python console.py password "Robin"`, with your own name.
- Anywhere else: `docker exec untube python console.py password "Robin"`.

It shows a new password. Sign in with it and choose your own under Settings →
You. Without a name the command says who the admins are. Only the password
changes: videos, channels and settings stay, and every device of that person has
to sign in again.

## Kids

A Kids profile is for a child: large pictures, the channels as little figures, and a
sun that sinks while the watching time runs out. An admin adds it under Admin →
People and finds it in their own menu. It has no password and opens with a tap
where they signed in. Leaving it asks for a grown-up's PIN or password.

- **What**: choose the channels from your own, for each one all at once, "I look
  first" or "Only what I pick": then a page shows everything the channel has on YouTube, and
  you tick what the child may have. Whatever is for 18 and over always waits for a yes. You can send single
  videos too, from your library or from YouTube. The child itself never searches
  YouTube and gets no advice for more.
- **Seeing it first**: a tap on a video on the child's page plays it in a window, also one
  you are still choosing. It counts as watched for nobody.
- **Films and series**: choose them on the child's page or on the page of a film. They stand
  under Films and TV on its screen and count for its time. When the time is up in the middle
  of a film, it goes on tomorrow, or to the end when you say so.
- **Presents**: what a child asked for and what you send waits in a present that it opens
  with three taps. A switch on the child's page turns that off.
- **Channels you make**: give one a name, a drawing or a photo and a colour, and put
  videos in it from your library or from YouTube. They come before the real channels,
  so what you chose is not lost among many other videos.
- **Single videos in a real channel**: a video can also stand in a YouTube channel that the
  child has, whatever channel it comes from. Choose **Add videos** in the options of that
  channel. It stays there when older videos are cleaned up.
- **On its way**: what you send shows on the child's page and on your dashboard while
  it is downloaded, with how far it is. For the child it is a parcel that fills up.
- **How long**: minutes for school days and weekends, the hours in which there is
  anything to watch, and whether the last video may play to its end. Give 15 minutes
  more, give the whole day again or stop for today from your own phone.
- **Asking**: a child can ask for something to see, such as trains or the sea, and for
  more time when the day is over. You get a message and answer with a tap.
  A question for more time has buttons in the message itself: 15 minutes, 30 minutes or No. For
  that, fill in **Address in messages** under Admin → System → Messages about the server.
- **Games**: twenty-nine for ages three and up, with sixty levels each: puzzles, finding differences, drawing,
  getting dressed for the weather, a hairdresser, an animal doctor, a baby to care for, a dentist, racing,
  building with blocks (also whatever one likes), cooking with a cutting board, from
  soup and pizza to ice cream and pancakes, a shop where one pays with coins, washing toys, sorting waste,
  the planets, dinosaurs, shapes, sorting, pairs,
  counting, adding up, tracing, writing letters, the numbers up to 100
  and one's own name, first letters, patterns, music, and hide and seek. The child does it with
  its own hands, and something happens in the end: the rocket flies to the moon, the soup gets
  eaten, the letters come to life. For a puzzle the child picks one of four pictures, drawn ones and
  some of its own videos, or you choose which videos. A game that is left in the middle goes on
  there later, also on another device. A level with the dinosaurs or the planets ends with a short film about
  one of them, with real pictures, read aloud.
  On the child's page you choose which ones there are, whether playing counts as watching time, and from
  which level each game goes on. When the watching time is over you can give minutes for games alone.
  It also shows how it goes: how long each game was played in the last four weeks, and
  which letters and numbers go well, are being practised or are still hard. A human voice names the letters and numbers, and the planet or dinosaur a child got right, in English or Dutch; you and the child
  can both turn it off. It is recorded beforehand and comes with the app, made with
  [Piper](https://github.com/OHF-Voice/piper1-gpl) from the voices "rdh" (CC0) and "cori"
  (public domain). The games have sounds too, with a switch of their own.
- **Its own figure**: a child gives it a colour, a hat, a mouth and a toy, and taps it to make it jump, dance or laugh.
- **Older children** get a look with more videos at once and a search in what they have.
- **Who looks after it**: several grown-ups can. An admin lets a member do so under
  Admin → People; that member then adds Kids profiles under Settings → You. Say who is
  dad, mom, brother or sister, and the child reads that instead of the name.
- **A tablet of its own**: "Always open as" on the child's page makes a device open with
  the child by itself.
- **Growing up**: a Kids profile becomes a member under Admin → People, with everything
  it has and a password.

## Cinema

Films and series that already stand on your server, next to your channels. UnTube only
reads those folders: it never changes, moves or deletes a file in them.

1. Give the container a folder as `/media/films` or `/media/series`, read-only, and start
   it again. Another name works the same way, such as `/media/children` for videos of your
   own: each folder in it becomes a series. `docker-compose.yml` has the lines ready.
2. UnTube looks through the folders by itself, and every night after that. Admin → Cinema
   (Settings → Downloads while nobody signs in) shows what it found, looks again when you
   ask, and gives a folder a place of its own in the menu.
3. For titles, posters, descriptions and ages, fill in a key of
   [themoviedb.org](https://www.themoviedb.org/) there. It is free. That service hears the
   name and the year of a film, or its number there, and nothing else. Without a key a film
   keeps the name of its file, and gets the picture beside it or one out of the film.

- **Names**: `The night train (2019).mkv`, and `Tidewatch/Season 01/Tidewatch - S01E02.mkv`,
  as most programs name them. Folders that only collect series are fine, such as
  `Crime/Tidewatch (2021)/Season 01`, and so are series with the same name: `Harbour (1963)`
  and `Harbour (2005)`.
- **The wrong film**: open it and choose **Correct**. Search by another title, or give the number
  or the link of its page on themoviedb.org. A number in the name of its folder works too:
  `Tidewatch (2021) {tmdb-12}` or `[tmdbid-12]`.
- **Playing**: a file the browser can play comes as it is. Otherwise its picture, its sound or
  both are converted while you watch, and HDR is made fit for an ordinary screen. A
  [graphics card](#graphics-cards) does that with little effort. Without one the processor
  does, which is a lot of work for a film in 4K. At most three are converted at once.
- **Looking for a moment**: small pictures above the line show where you are. UnTube makes them
  when somebody opens a film for the first time, and keeps them for everybody.
- **Folder for converting**: the pieces are kept for minutes, in `data` or in the folder you
  give the container as `/transcode`. Admin → Storage can choose another one.
- **Subtitles**: those beside the film and the written ones in the file. UnTube moves
  loose ones that run early or late until they fit. When they still do not, move them while the
  film plays: Subtitles, **Timing**, or the keys `[` and `]`. UnTube remembers it for that film.
  Subtitles that are pictures, as on a
  disc, do not show.
- **Intros and endings**: UnTube listens to what sounds the same in the episodes of a season,
  and skips it after a count of five, with a button to watch it anyway. Everybody chooses
  under Settings → Playback: five seconds, three, at once, only a button, or not at all. A
  season that somebody watches goes first, the rest at night; **Scan now** under Admin →
  Cinema does all of them right away. That takes 5 to 10 seconds for each episode. It does not
  find every one, and needs a few episodes of a season to compare.
- **The wrong film?** **Correct** on its page lets you choose which one it is, pick another
  poster, or write a title, year and description of your own.
- **Something new**: a button on Films, on Series and on each folder with a place of its own
  looks there at once, and shows how far it is.
- **Shuffle** plays every episode of a series once, in a random order.
- **Playlists and search**: films and episodes stand in your playlists among the videos, and
  the search of the feed finds them.
- **For whom**: admins, the members to whom an admin gives it under Admin → People, each with
  what they watched themselves, and the children for whom you choose a film or series. A member
  with Cinema who looks after a child sees what that child was given; choosing stays with admins.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Graphics Cards

A video or a film that a screen can not show as it is, or that somebody watches in a smaller
size, is converted while it plays. The
processor can do that, but a graphics card (GPU) does it with much less effort. One image of
UnTube works with all three makers.

| Card | On the server | For the container |
| --- | --- | --- |
| Intel, in the processor or as a card | Its driver, which most systems start by themselves | The device `/dev/dri` |
| AMD, in the processor or as a card | Its driver, which most systems start by themselves | The device `/dev/dri` |
| NVIDIA | Its driver, 530.41 or newer, and the NVIDIA Container Toolkit | `--runtime=nvidia` |

### Intel and AMD

- **Docker Compose**: take the `#` away before the two lines with `devices` and `/dev/dri` in
  `docker-compose.yml`, and run `docker compose up -d`.
- **Docker run**: add `--device /dev/dri`.
- **Unraid**: edit the container, choose **Add another Path, Port, Variable, Label or
  Device**, then **Device**, and fill in `/dev/dri`. When the server has no `/dev/dri`, the
  plugin **Intel GPU TOP** or **Radeon TOP** starts the driver.

Leave the device out on a server that has no `/dev/dri`, or the container does not start. That
is also why it is not in the template for Unraid.

### NVIDIA

- **Docker Compose** and **Docker run**: install the driver and the
  [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html),
  and tell Docker about it:

  ```bash
  sudo nvidia-ctk runtime configure --runtime=docker
  sudo systemctl restart docker
  ```

  Then take the `#` away before `runtime: nvidia` in `docker-compose.yml`, or add
  `--runtime=nvidia` to `docker run`.
- **Unraid**: install the plugin **Nvidia Driver** from Apps and restart the server. Edit the
  container, turn on **Advanced View**, and add `--runtime=nvidia` to **Extra Parameters**,
  behind what is there. Without the plugin the container does not start with it.

Two variables decide what UnTube gets. They are right already, also in the template for Unraid:

| Variable | Default | Purpose |
| --- | --- | --- |
| `NVIDIA_VISIBLE_DEVICES` | `all` | Which cards. With more than one, fill in the UUID of the one for UnTube, as `nvidia-smi -L` shows it |
| `NVIDIA_DRIVER_CAPABILITIES` | `video,compute,utility` | What UnTube may do with it. Without `video` it can not convert |

### Does it work?

Admin → System → **Converting** (Settings → System while nobody signs in) lists every
graphics card of the server, says whether UnTube supports it, and what is missing when it can
not be used yet. **Convert with** chooses one, or the processor. By itself UnTube takes NVIDIA,
Intel or AMD, in that order, and the processor when none of them works. A card that can not
convert one video leaves that one to the processor, and is tried again after a while.

**How busy it is** draws the last two minutes, live. With Intel and AMD there is one line for the
card, with what other apps ask of it, and one for UnTube. With NVIDIA there is one for the
encoder and one for the decoder. The dashboard shows the same while something is converted.
Going back to a quality that was watched a moment ago needs no card: those pieces are still
there.

**Log of converting** tells for each video whether the card or the processor converts it, how
fast that goes, and in red what went wrong. Look there first when a card does not seem to be used.

With a card of NVIDIA the processor still does the colours of HDR, so that takes more of it.

UnTube was tried with a chip of Intel. What it does with AMD and NVIDIA follows their
documentation, without a card here to try it on. Please
[tell how it went](https://github.com/tomfriart/untube/issues) when you have one.

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `/app/data` | Database, thumbnails, storyboards, cookies, backups |
| `DOWNLOADS_DIR` | `/app/downloads` | Downloaded media |
| `UNTube_API_KEY` | empty | Optional API key for every change, plus the settings export. Without it, notification URLs are hidden in the settings. Reading the library and `/media/` is not covered: let people sign in, or use Basic Auth, for that. Empty means unauthenticated (LAN use) |
| `UNTube_MAX_UPLOAD_MB` | `50` | Upload limit (database restore, subtitles, imports), applied to both nginx and the API |
| `TZ` | `UTC` | Local timezone for quiet hours, the nightly backup and daily watch stats, e.g. `America/New_York` |
| `UNTube_CORS_ORIGINS` | empty | Comma-separated allowed browser origins; empty disables CORS |
| `UNTube_WEB_USER` | empty | Optional nginx HTTP Basic Auth username |
| `UNTube_WEB_PASSWORD` | empty | Optional nginx HTTP Basic Auth password |
| `UNTube_YTDLP_AUTOUPDATE` | `1` | Try `pip install --user -U yt-dlp[default]` at container start |
| `UNTube_YTDLP_VERSION` | empty | Pin a specific yt-dlp version instead of auto-updating |
| `UNTube_METRICS` | `0` | Set to `1` to expose Prometheus metrics at `/metrics` |
| `NVIDIA_VISIBLE_DEVICES` / `NVIDIA_DRIVER_CAPABILITIES` | `all` / `video,compute,utility` | Only for a graphics card of NVIDIA, see [Graphics Cards](#graphics-cards) |
| `PUID` / `PGID` | `0` / `0` | User and group the app runs as; they own new files in data and downloads. Unraid uses `99` / `100` (nobody:users) |
| `UMASK` | `0022` | Umask used for new files/directories |

The optional Basic Auth prompt protects the web UI, API, and media. `/healthz`
is deliberately exempt so container health checks keep working, and `/together/` for
whoever got a link to [watch along](#watching-together).

## Dashboard and Navigation

- The dashboard starts with what needs attention, followed by the downloads,
  storage, channels, library, yt-dlp and the last check, Continue Watching,
  videos you have not opened yet, and how long you watched.
- Admins see there what is playing at this moment, for whom and on which device. It is not
  written down, and in Incognito nothing is shown. Incognito is under Settings → You.
- Press `Ctrl/Cmd+K` anywhere for the command palette.
- Settings has a "Find a setting" search box that opens the result and marks it.
- On a phone, pull the feed down to load it again. The pull is long on purpose,
  so that scrolling never triggers it.
- Theme, colour, layout, spacing, thumbnail size and what the feed shows on a
  phone are under Settings → Appearance. The look of the login screen, for everybody, is
  under Admin → Sign-in.

## Player

- UnTube's own player is used at first. Settings → Playback → Player switches to the
  controls of your browser.
- UnTube's player shows chapters, SponsorBlock segments and storyboard previews
  on the seek bar, and has menus for subtitles, speed and quality.
- What you choose under Quality goes along to the next video, film or episode until you
  close UnTube; "Automatic" in that menu goes back to your settings. Settings → Playback
  has the best quality on Wi-Fi and the best one on mobile data, and a switch to turn
  both off. Android says which of the two it is on. An iPhone or iPad does not, so there
  UnTube goes by the address: the network UnTube itself is on counts as Wi-Fi, and any
  other one as mobile data until you say on that page that it is Wi-Fi. That holds for
  your own Wi-Fi too when you open UnTube by a public address. Behind a reverse proxy
  this needs the `X-Forwarded-For` header; without it everything counts as Wi-Fi.
- Keyboard: `Space`/`K` play or pause, `←`/`→` seek 5 s, `J`/`L` seek 10 s,
  `0`–`9` jump to a part of the video, `↑`/`↓` volume, `M` mute,
  `F` fullscreen, `C` subtitles, `<`/`>` speed, `Shift`+`→` next in the
  playlist.
- YouTube's automatic subtitles repeat every line. UnTube shows them as two lines at a
  time; the files on the disk stay as YouTube made them.
- Settings → Playback → Round corners gives the player square corners when it is off.
- In a playlist, UnTube's player counts down before the next video (Settings →
  Playback → Pause between playlist videos; 0 plays it right away).
- While something plays, a video, a film, an episode or what a child watches, the
  lock screen and notification shade show its title and picture, with play/pause,
  seeking and, in a playlist,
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

## Watching Without Downloading

- **Watch now** plays a video directly from YouTube, in the player of UnTube. It stands
  at Video by URL, beside every video in the list of a channel, and on the page of a
  video that is not here any more. It starts after about five seconds.
- Nothing is stored or converted: the server asks YouTube for picture and sound and
  joins them while they play, in up to 1080p. Live videos can not be watched this way.
- **Keep it** downloads the video, also while it plays.
- Where you were stays in that browser. In Incognito it is not kept.
- Who looks after a child can see a video this way before the child gets it. A Kids
  profile never can, and neither can somebody who asks an admin before downloading.
- YouTube may refuse a server that asks for a lot. UnTube asks one thing at a time and
  remembers the answer for up to six hours.

## Watching Together

Watch a video, a film or an episode at the same moment as somebody else. Press **Together**
below a video, or the button with the people below a film. On a phone it stands in the menu
of the video.

- **Ask people of your UnTube.** They get a message and a card on top of their feed, and are
  in with one tap.
- **Or send a link** to somebody without UnTube. They fill in a name and see what you play,
  and nothing else of your server. You can set a password.
- Everybody can pause and jump, unless you switch that off; you always can. Volume,
  subtitles, quality and full screen are up to each person.
- Open another video and everybody comes along. While you look for one, a bar takes you back.
- It is over when you stop it or close the page, and the link no longer works. Nothing of it is
  kept. When your connection drops, the others wait half a minute for you.

At most eight people watch together. Kids profiles can not, nor can a video that you watch
directly from YouTube. An admin can switch the links off under Admin → System.

A link only works outside your home when UnTube can be reached there, through https: fill in
that address at **Address in messages**. If a proxy before UnTube asks for a sign-in of its own,
let everything under `/together/` through, in Pangolin the path `/together/*`. Nothing opens
there without a link. UnTube tells you when such a sign-in stops your link.
`UNTube_WEB_USER` and `UNTube_WEB_PASSWORD` do not: a link works without them.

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
- Automatic cleaning leaves a video alone that was watched in the last 10 minutes.
  Deleting by hand works at once.
- Removing a channel deletes its downloaded videos from disk. Tick **Keep its
  videos, under Uncategorized** in the confirmation to keep them in the library.
  "Delete videos after" and "Reject watched videos after" leave those alone.
- With several people, each has these rules for their own list, and a file goes when
  nobody has the video any more.
- Storage status estimates days until the downloads volume is full.
- Settings → System shows the app version, schema version, and yt-dlp version.
- Optional Prometheus metrics at `/metrics` when `UNTube_METRICS=1`.
- The web app includes a manifest with 192 and 512 px icons (maskable ones for
  Android home screens) and a service worker that keeps the interface
  available without a connection, for installable PWA use when served over HTTPS.
- On Android UnTube hides the bars of the browser from the first tap on, and as an app on the home
  screen from the start. A switch under Settings → Appearance turns that off for one device. Over plain
  HTTP a phone only opens it in the browser.
- On an iPad a video in full screen hides the clock too, in Safari. Apple does not give that to an app on the home
  screen, nor to an iPhone held upright. On an iPad that app turns the bar with the clock black instead.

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
  low disk space, and channel failures. Set **Address in messages** under
  Settings → Downloads → Notifications and new-video notifications link to the
  video: the ntfy click action, the Discord embed title, and a `url` field in
  other webhooks' JSON. Use an address your phone can reach. Once people sign in,
  these are under Admin → System.
- An ntfy server of your own with a lock works too: make an access token in ntfy
  and fill it in as **Access token for ntfy**, below the address of the server.
  The user of that token needs the right to write to `untube-*`
  (`ntfy access <user> "untube-*" write-only`), and everybody who gets messages
  the right to read their own topic. UnTube sends the token to that server only.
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
- **The top of the page is blurred on an iPhone or iPad?** An icon that was put on
  the home screen before version 2 keeps the old look of the bar with the clock.
  Remove UnTube from the home screen and add it again.
- **A video plays everywhere but on an older iPad or iPhone?** Its picture is AV1, which
  not every device shows. Since 4.1.3 UnTube sees that and converts it while it plays.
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
code.

GitHub Actions runs the tests on every push and pull request. When they pass on
a `v*` tag, it builds the image and publishes it to `ghcr.io/tomfriart/untube`.

## Health Check

`GET /healthz` returns JSON such as `{"ok": true, "db": true, "free_gb": 412.37}`.
The Docker image includes a health check that uses this endpoint.

## Licence

UnTube is under the [MIT licence](LICENSE). What it is built with, and the licences of that,
stands in [THIRD-PARTY.md](THIRD-PARTY.md). UnTube has no connection with YouTube or Google.
