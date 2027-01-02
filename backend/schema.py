"""The tables, and one step that happens fully or not at all.

TABLES are those of version 7 and never change any more. What came after that
stands in LATER, and is added to a new library as to one that is there: so all
are made of the same.
"""
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

VERSION = 35
# The last UnTube on GitHub with each form of the library, for who has to go back to it. A new form gets a line here, with the version it comes with.
MADE_BY = {7: '2.3.0', 8: '3.0.0', 9: '3.1.0', 10: '3.1.0', 11: '3.1.0', 12: '3.2.0', 14: '3.3.0', 16: '3.5.0', 19: '3.10.0', 24: '4.0.2', 26: '4.1.2', 27: '4.2.0', 28: '4.3.2', 29: '4.5.1', 31: '4.6.1', 33: '4.8.0', 34: '4.9.0', 35: '4.10.5'}


def made_by(version):
    """The UnTube that opens a library of this form. Some forms were never published."""
    known = MADE_BY.get(version, '' if version > 7 else '2.2.0')
    return f'UnTube {known}' if known else 'the UnTube you had before'


TABLES = '''
CREATE TABLE people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'child')),
    admin_since TEXT NOT NULL DEFAULT '',
    added TEXT NOT NULL DEFAULT '',
    space_gb REAL NOT NULL DEFAULT 0,  -- 0 means no limit
    quality TEXT NOT NULL DEFAULT '',  -- the highest this person may have; '' follows the server
    last_turn TEXT NOT NULL DEFAULT '',
    settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    thumbnail TEXT DEFAULT '',
    subscriber_count INTEGER,
    last_checked TEXT DEFAULT '',
    last_error TEXT DEFAULT '',
    error_count INTEGER NOT NULL DEFAULT 0,
    rate_limit_kbps INTEGER NOT NULL DEFAULT 0,
    paused INTEGER NOT NULL DEFAULT 0  -- it keeps failing, so it is off for everybody
);
CREATE TABLE subscriptions (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    channel TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    download_mode TEXT DEFAULT 'latest',
    max_days_old INTEGER DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    quality TEXT DEFAULT NULL,
    notify INTEGER NOT NULL DEFAULT 0,
    auto_delete_days INTEGER DEFAULT NULL,
    playback_speed REAL DEFAULT 1.0,
    keep_last_n INTEGER NOT NULL DEFAULT 0,
    max_storage_gb REAL NOT NULL DEFAULT 0,
    max_video_duration INTEGER DEFAULT NULL,  -- minutes; NULL follows the general one, 0 means no limit
    UNIQUE (person, channel)
);
CREATE INDEX subscriptions_of_channel ON subscriptions(channel);
CREATE TABLE videos (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    description TEXT DEFAULT '',
    channel_id TEXT DEFAULT '',
    channel_name TEXT DEFAULT '',
    duration INTEGER DEFAULT 0,
    upload_date TEXT DEFAULT '',
    view_count INTEGER DEFAULT 0,
    like_count INTEGER DEFAULT 0,
    thumbnail TEXT DEFAULT '',
    file_path TEXT NOT NULL DEFAULT '',  -- '' when there is no file (any more)
    downloaded_at TEXT DEFAULT '',  -- when the file came; in a list a video has a moment of its own
    is_short INTEGER DEFAULT 0,
    height INTEGER DEFAULT 0,
    subtitle_path TEXT DEFAULT NULL,
    subtitle_checked INTEGER DEFAULT 0,
    metadata_updates INTEGER DEFAULT 0,
    metadata_updated_at TEXT DEFAULT '',
    cover_embedded INTEGER DEFAULT 0,  -- 1 once the file carries its thumbnail as cover art
    size INTEGER NOT NULL DEFAULT 0,  -- bytes, 0 is not measured
    bin_since TEXT NOT NULL DEFAULT ''  -- when the last list let go of the file; '' is not in the bin
);
CREATE INDEX idx_videos_channel ON videos(channel_id);
CREATE TABLE library (  -- the lists: what a video is to someone
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video TEXT NOT NULL,  -- there may be nothing known of it: wanted, gone, skipped
    state TEXT NOT NULL CHECK (state IN ('wanted', 'active', 'rejected', 'waiting', 'removed', 'gone', 'skipped')),
    was TEXT NOT NULL DEFAULT '',  -- of a wanted one: 'removed'; of a removed one: 'rejected'; of one that is there: 'kept' when its channel was removed, 'taken' when it was here before its channel was added
    channel TEXT NOT NULL DEFAULT '',  -- where it stands: its channel, or 'uncategorized'
    reason TEXT NOT NULL DEFAULT '',  -- why it was skipped
    added TEXT NOT NULL DEFAULT '',  -- when it came into this list; cleaning counts from here
    placed TEXT NOT NULL DEFAULT '',  -- its place in the feed
    since TEXT NOT NULL DEFAULT '',  -- when it got this state
    PRIMARY KEY (person, video)
);
CREATE INDEX library_video ON library(video, state, person);
CREATE INDEX library_channel ON library(person, channel, state);
CREATE TABLE leftovers (  -- files that are in nobody's list and still have to go
    video TEXT NOT NULL,
    file_path TEXT NOT NULL,
    subtitle_path TEXT,
    PRIMARY KEY (video, file_path)
);
CREATE TABLE watch_progress (
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL,
    time REAL DEFAULT 0,
    updated_at TEXT DEFAULT '',
    PRIMARY KEY (person, video_id)
);
CREATE INDEX idx_watch_progress_video ON watch_progress(video_id);
CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE skipped_ids (  -- what YouTube gives nobody
    video_id TEXT PRIMARY KEY,
    reason TEXT DEFAULT '',
    channel_id TEXT DEFAULT '',
    created_at TEXT DEFAULT ''
);
CREATE TABLE subtitle_jobs (
    video_id TEXT PRIMARY KEY,
    url TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt TEXT NOT NULL DEFAULT '',
    last_error TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_subtitle_jobs_next ON subtitle_jobs(next_attempt);
CREATE TABLE watch_stats (
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    seconds_watched INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (person, date)
);
CREATE TABLE seen_videos (
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL,
    PRIMARY KEY (person, video_id)
);
CREATE TABLE playlists (
    id TEXT PRIMARY KEY,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
);
CREATE TABLE playlist_videos (
    playlist_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    position INTEGER DEFAULT 0,
    added_at TEXT DEFAULT '',
    PRIMARY KEY (playlist_id, video_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);
CREATE INDEX idx_playlist_videos_playlist ON playlist_videos(playlist_id);
CREATE INDEX idx_playlist_videos_video ON playlist_videos(video_id);

CREATE TABLE tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366f1',
    UNIQUE (person, name)
);
CREATE TABLE video_tags (
    video_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (video_id, tag_id),
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE channel_tags (
    channel_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (channel_id, tag_id),
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',
    pattern TEXT NOT NULL,
    match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
    field TEXT NOT NULL DEFAULT 'title' CHECK (field IN ('title', 'description', 'both')),
    action TEXT NOT NULL DEFAULT 'tag' CHECK (action IN ('tag', 'reject', 'keep')),
    tag_id INTEGER DEFAULT NULL,
    enabled INTEGER DEFAULT 1,
    created_at TEXT DEFAULT '',
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE SET NULL
);
CREATE TABLE watch_later (
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    bucket TEXT NOT NULL DEFAULT 'today' CHECK (bucket IN ('today', 'tonight', 'tomorrow', 'weekend')),
    scheduled_at TEXT DEFAULT '',
    PRIMARY KEY (person, video_id)
);
CREATE TABLE downloads (
    n INTEGER PRIMARY KEY AUTOINCREMENT,  -- the order in which they were asked for
    video_id TEXT NOT NULL UNIQUE,
    channel_id TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    title TEXT DEFAULT '',
    duration INTEGER DEFAULT 0,
    thumbnail TEXT DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt TEXT NOT NULL DEFAULT '',
    last_error TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'queued',
    started_at TEXT DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX downloads_order ON downloads(state, priority DESC, n);
CREATE TABLE activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER REFERENCES people(id) ON DELETE CASCADE,  -- NULL: about the server or a download
    ts TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT 'info',
    category TEXT NOT NULL DEFAULT 'general',
    message TEXT NOT NULL DEFAULT '',
    meta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_activity_ts ON activity_log(ts DESC);
CREATE INDEX idx_activity_category ON activity_log(category, ts DESC);
'''

# Until 3.3.0 a child with all of a channel did not get what a grown-up fetched of it by hand.
MISSED = """
    INSERT INTO library (person, video, state, channel, added, placed, since)
    SELECT s.person, l.video, CASE WHEN v.adult THEN 'waiting' ELSE 'active' END, l.channel, l.added, l.placed, l.since
    FROM subscriptions s JOIN guardians g ON g.child = s.person JOIN library l ON l.person = g.person AND l.channel = s.channel AND l.state = 'active' JOIN videos v ON v.id = l.video
    WHERE NOT s.look_first AND s.channel != 'uncategorized' AND v.file_path != '' AND NOT EXISTS (SELECT 1 FROM library WHERE person = s.person AND video = l.video)
    GROUP BY s.person, l.video;
"""

LATER = {8: '''
-- people: how they sign in (scrypt; '' is none), their picture, and whether they have to ask first
ALTER TABLE people ADD COLUMN password TEXT NOT NULL DEFAULT '';
ALTER TABLE people ADD COLUMN password_at TEXT NOT NULL DEFAULT '';
ALTER TABLE people ADD COLUMN pin TEXT NOT NULL DEFAULT '';
ALTER TABLE people ADD COLUMN pin_digits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE people ADD COLUMN shape TEXT NOT NULL DEFAULT '';
ALTER TABLE people ADD COLUMN tint INTEGER NOT NULL DEFAULT 0;
ALTER TABLE people ADD COLUMN photo INTEGER NOT NULL DEFAULT 0;  -- its number, 0 is none
ALTER TABLE people ADD COLUMN asks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE people ADD COLUMN last_here TEXT NOT NULL DEFAULT '';
CREATE TABLE devices (  -- browsers someone signed in on
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hash TEXT NOT NULL UNIQUE,  -- of the cookie, which is kept nowhere
    hash_before TEXT NOT NULL DEFAULT '',  -- of the one before, until the new one was seen here
    key TEXT NOT NULL,  -- signs the passes for a TV
    name TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT '',
    shared INTEGER NOT NULL DEFAULT 0,
    stays INTEGER NOT NULL DEFAULT 1,  -- signed in for 90 days, or else until the browser closes
    person INTEGER REFERENCES people(id) ON DELETE SET NULL,  -- whose UnTube is open; NULL: "Who's watching?"
    made TEXT NOT NULL,
    used TEXT NOT NULL,
    proved TEXT NOT NULL DEFAULT ''  -- when a password was typed on it last, by who has it open
);
CREATE TABLE signins (  -- who signed in on a device
    device INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    since TEXT NOT NULL,
    PRIMARY KEY (device, person)
);
CREATE INDEX signins_of ON signins(person);
-- library: who sent a video, until it is opened
ALTER TABLE library ADD COLUMN sent_by INTEGER REFERENCES people(id) ON DELETE SET NULL;
ALTER TABLE library ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE library ADD COLUMN sent_at TEXT NOT NULL DEFAULT '';
CREATE TABLE requests (  -- questions, and what was answered
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    subject TEXT NOT NULL,
    facts TEXT NOT NULL DEFAULT '{}',
    made TEXT NOT NULL,
    answer TEXT NOT NULL DEFAULT '',  -- '' is open
    answered TEXT NOT NULL DEFAULT '',
    answered_by INTEGER REFERENCES people(id) ON DELETE SET NULL
);
CREATE INDEX requests_open ON requests(answer, made);
-- every piece of a video file is asked for by its path
CREATE INDEX videos_file ON videos(file_path);
''', 9: '''
ALTER TABLE videos ADD COLUMN adult INTEGER NOT NULL DEFAULT 0;  -- YouTube says 18 and over
CREATE TABLE guardians (  -- who looks after which child
    child INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    PRIMARY KEY (child, person)
);
CREATE INDEX guardians_of ON guardians(person);
CREATE TABLE kids (  -- how a child has it; every moment is by the clock of the server
    person INTEGER PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
    look TEXT NOT NULL DEFAULT 'younger',
    language TEXT NOT NULL DEFAULT 'en',
    aloud INTEGER NOT NULL DEFAULT 1,
    school INTEGER NOT NULL DEFAULT 60,  -- minutes on Monday to Friday
    weekend INTEGER NOT NULL DEFAULT 90,
    opens TEXT NOT NULL DEFAULT '07:00',  -- '' with closes: at any time
    closes TEXT NOT NULL DEFAULT '19:00',
    finish INTEGER NOT NULL DEFAULT 1,  -- whether the last video may end
    leave_pin TEXT NOT NULL DEFAULT '',
    leave_digits INTEGER NOT NULL DEFAULT 0,
    day TEXT NOT NULL DEFAULT '',  -- for which day the next three count
    extra INTEGER NOT NULL DEFAULT 0,  -- seconds more, or less after a stop
    until TEXT NOT NULL DEFAULT '',  -- open until then, whatever the hour
    stopped INTEGER NOT NULL DEFAULT 0,
    last_video TEXT NOT NULL DEFAULT '',  -- what played last while there was time left
    last_at TEXT NOT NULL DEFAULT ''
);
''', 10: '''
ALTER TABLE kids ADD COLUMN may_ask INTEGER NOT NULL DEFAULT 1;  -- for more time
-- the colour a child had by its number, until it picks another one
UPDATE people SET tint = (id * 3 + 2) % 8 WHERE role = 'child';
''', 11: '''
ALTER TABLE subscriptions ADD COLUMN look_first INTEGER NOT NULL DEFAULT 0;  -- of a child: a grown-up looks at what comes before it gets that
ALTER TABLE kids ADD COLUMN told TEXT NOT NULL DEFAULT '';  -- when who looks after it last heard that something waits
ALTER TABLE people ADD COLUMN may_look INTEGER NOT NULL DEFAULT 0;  -- may look after children; an admin may in any case
UPDATE people SET may_look = 1 WHERE id IN (SELECT person FROM guardians);
ALTER TABLE devices ADD COLUMN always INTEGER REFERENCES people(id) ON DELETE SET NULL;  -- the child for whom it opens by itself
-- an admin says for everybody whether Shorts come and how long a video may be: what the first one had
INSERT INTO settings (key, value) SELECT 'settings', '{}' WHERE EXISTS (SELECT 1 FROM people) ON CONFLICT DO NOTHING;
UPDATE settings SET value = '{}' WHERE key = 'settings' AND CASE WHEN json_valid(value) THEN json_type(value) != 'object' ELSE 1 END;
UPDATE settings SET value = json_set(value, '$.skip_shorts', json(had.shorts)) FROM (SELECT settings -> '$.skip_shorts' AS shorts FROM people WHERE role = 'admin' AND json_valid(settings) ORDER BY admin_since, id LIMIT 1) AS had
    WHERE key = 'settings' AND had.shorts IS NOT NULL;
UPDATE settings SET value = json_set(value, '$.max_video_duration', json(had.longest)) FROM (SELECT settings -> '$.max_video_duration' AS longest FROM people WHERE role = 'admin' AND json_valid(settings) ORDER BY admin_since, id LIMIT 1) AS had
    WHERE key = 'settings' AND had.longest IS NOT NULL;
UPDATE people SET settings = json_remove(settings, '$.skip_shorts', '$.max_video_duration') WHERE CASE WHEN json_valid(settings) THEN coalesce(settings -> '$.skip_shorts', settings -> '$.max_video_duration') IS NOT NULL END;
''', 12: '''
CREATE TABLE shelves (  -- channels that a grown-up made for a child
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    drawing TEXT NOT NULL DEFAULT '',  -- '' is a face
    tint INTEGER NOT NULL DEFAULT 0,
    photo INTEGER NOT NULL DEFAULT 0,  -- its number, 0 is none
    made TEXT NOT NULL
);
CREATE INDEX shelves_of ON shelves(person);
CREATE TABLE shelf_videos (  -- what is in one, also when it is still on its way
    shelf INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
    video TEXT NOT NULL,
    added TEXT NOT NULL,
    PRIMARY KEY (shelf, video)
);
CREATE INDEX shelf_videos_of ON shelf_videos(video);
''', 13: '''
ALTER TABLE kids ADD COLUMN games INTEGER NOT NULL DEFAULT 1;
ALTER TABLE kids ADD COLUMN games_time TEXT NOT NULL DEFAULT 'together' CHECK (games_time IN ('together', 'own', 'free'));  -- with the minutes of watching, minutes of their own, or no limit
ALTER TABLE kids ADD COLUMN games_minutes INTEGER NOT NULL DEFAULT 30;  -- a day, with 'own'
ALTER TABLE kids ADD COLUMN games_grow INTEGER NOT NULL DEFAULT 1;  -- a finished level opens the next
CREATE TABLE games (  -- how far a child is; without a line at the first level
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    game TEXT NOT NULL,
    open INTEGER NOT NULL DEFAULT 1,  -- the highest level that is there for it; one past the last once that is finished
    off INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (person, game)
);
CREATE TABLE play_stats (
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (person, date)
);
CREATE TABLE drawings (  -- that a child hung up; the pictures lie with the photos of people
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    made TEXT NOT NULL
);
CREATE INDEX drawings_of ON drawings(person);
''', 14: '''
-- seconds of this "day" that do not count any more, since the day began anew for the child
ALTER TABLE kids ADD COLUMN watched_before INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kids ADD COLUMN played_before INTEGER NOT NULL DEFAULT 0;
''', 15: '''
-- A voice in the games names the letters.
ALTER TABLE kids ADD COLUMN games_aloud INTEGER NOT NULL DEFAULT 1;
ALTER TABLE subscriptions ADD COLUMN in_feed INTEGER NOT NULL DEFAULT 1;  -- its videos are in the feed, not only on its own page
''' + MISSED, 16: '''
-- dad, mom, brother, sister, grandpa, grandma, uncle, aunt, or a word of their own; '' is by name
ALTER TABLE guardians ADD COLUMN called TEXT NOT NULL DEFAULT '';
''', 17: '''
CREATE TABLE accounts (  -- who somebody is in authentik, or in another service with OpenID Connect
    issuer TEXT NOT NULL,  -- without its last slash
    subject TEXT NOT NULL,  -- its own fixed id of them
    person INTEGER NOT NULL UNIQUE REFERENCES people(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',  -- how they are called there
    since TEXT NOT NULL,
    PRIMARY KEY (issuer, subject)
);
ALTER TABLE devices ADD COLUMN came_at TEXT NOT NULL DEFAULT '';  -- not used any more
''', 18: '''
ALTER TABLE signins ADD COLUMN session TEXT;  -- what the service calls the session they came in with; '' when it has no name, NULL: with a password of here
''', 19: '''
ALTER TABLE accounts ADD COLUMN via TEXT;  -- the group that gave them their role; '' when it was none of them, NULL: not known yet
''', 20: '''
CREATE TABLE film_folders (  -- the folders in /media that the container was given
    name TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('films', 'series', 'each')),  -- each: every folder in it is a series, in the order of the names
    chosen INTEGER NOT NULL DEFAULT 0,  -- by an admin; otherwise it follows what is in it
    away INTEGER NOT NULL DEFAULT 0  -- it was empty or could not be read, so nothing was changed
);
CREATE TABLE films (  -- a film or a series
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE,  -- how it is known again, also when its files are replaced
    folder TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('film', 'series')),
    name TEXT NOT NULL,  -- as the files say
    year INTEGER,
    added TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',  -- as themoviedb.org writes it; '' is not known
    tmdb INTEGER,  -- its number there
    chosen INTEGER NOT NULL DEFAULT 0,  -- an admin said which one it is
    asked TEXT NOT NULL DEFAULT '',  -- when themoviedb.org was asked last
    says TEXT NOT NULL DEFAULT '{}',  -- what it answered
    age INTEGER,  -- from which age; NULL is not known
    poster TEXT NOT NULL DEFAULT '',  -- files in the folder with pictures
    backdrop TEXT NOT NULL DEFAULT ''
);
CREATE TABLE film_videos (  -- a film or a part of it, or an episode
    id TEXT PRIMARY KEY,
    film INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
    season INTEGER,  -- NULL: not in a season
    part TEXT NOT NULL DEFAULT '',  -- the folder it is in, when that is no season
    episode INTEGER NOT NULL DEFAULT 0,
    until INTEGER NOT NULL DEFAULT 0,  -- the last one, for a file with several
    name TEXT NOT NULL DEFAULT '',
    path BLOB NOT NULL,  -- from /media; a name does not have to be UTF-8
    size INTEGER NOT NULL,
    changed INTEGER NOT NULL,
    added TEXT NOT NULL,
    gone TEXT NOT NULL DEFAULT '',  -- since when its file is not there
    says TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX film_videos_of ON film_videos(film);
''', 21: '''
ALTER TABLE film_folders ADD COLUMN shown TEXT;  -- the name of a place of its own in the menu; '' stands among the films and series, NULL: nobody said, so a folder without seasons has one
''', 22: '''
CREATE TABLE film_progress (  -- how far somebody is in a film or an episode
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video TEXT NOT NULL REFERENCES film_videos(id) ON DELETE CASCADE,
    time REAL NOT NULL DEFAULT 0,  -- seconds; 0: not in the middle of it
    duration REAL NOT NULL DEFAULT 0,  -- of all of it; 0 is not known
    seen TEXT NOT NULL DEFAULT '',  -- when it was seen to the end last
    at TEXT NOT NULL,
    quiet INTEGER NOT NULL DEFAULT 0,  -- not among what waits to be continued
    PRIMARY KEY (person, video)
);
CREATE INDEX film_progress_of ON film_progress(video);
ALTER TABLE film_videos ADD COLUMN quality INTEGER NOT NULL DEFAULT 0;  -- 2160, 1080, 720 or 480; 0: not looked at yet, -1: can not be told
''', 23: '''
CREATE TABLE kid_films (  -- the films and series that a grown-up picked for a child
    child INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    film INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
    star INTEGER NOT NULL DEFAULT 0,
    at TEXT NOT NULL,
    PRIMARY KEY (child, film)
);
CREATE INDEX kid_films_of ON kid_films(film);
ALTER TABLE film_videos ADD COLUMN seconds INTEGER NOT NULL DEFAULT 0;  -- how long it is, once a child has it; 0: not looked at yet, -1: can not be told
ALTER TABLE kids ADD COLUMN films_over TEXT NOT NULL DEFAULT 'tomorrow';  -- a film that takes longer than the day has goes on tomorrow, may finish, or asks a grown-up
ALTER TABLE kids ADD COLUMN last_rest REAL NOT NULL DEFAULT 0;  -- how many seconds the film that played last had to go
''', 24: '''
ALTER TABLE library ADD COLUMN wrapped INTEGER NOT NULL DEFAULT 0;  -- of a child: 1 sent, 2 asked for, and still in the present
ALTER TABLE kids ADD COLUMN wraps INTEGER NOT NULL DEFAULT 1;  -- what is sent waits in a present until the child opens it
''', 25: '''
CREATE TABLE film_fits (  -- subtitles that somebody moved by hand, on top of what UnTube found out itself
    video TEXT NOT NULL REFERENCES film_videos(id) ON DELETE CASCADE,
    key TEXT NOT NULL,  -- which of its subtitles
    by REAL NOT NULL,  -- seconds later; below 0 earlier
    speed TEXT NOT NULL,  -- '', or 'slower' or 'faster': by 4%, as television runs that much faster than a cinema
    PRIMARY KEY (video, key)
);
''', 26: '''
CREATE TABLE answer_codes (  -- what stands behind the buttons of a message: whoever has the code answers that question as that person
    code TEXT PRIMARY KEY,  -- only what comes out of it, never the code itself
    request INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE
);
ALTER TABLE subscriptions ADD COLUMN picked INTEGER NOT NULL DEFAULT 0;  -- of a child: it only has what somebody picked, and nothing comes by itself
ALTER TABLE films ADD COLUMN own TEXT NOT NULL DEFAULT '{}';  -- what an admin wrote: its title, year, text and poster
UPDATE films SET asked = '' WHERE kind = 'series' AND tmdb IS NOT NULL;  -- what the episodes are about in Dutch was not asked yet
CREATE TABLE playlist_films (  -- the films and episodes in a playlist: the positions count on with those in playlist_videos
    playlist TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    film TEXT NOT NULL REFERENCES film_videos(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (playlist, film)
);
CREATE INDEX playlist_films_of ON playlist_films(film);
''', 27: '''
ALTER TABLE videos ADD COLUMN codec TEXT NOT NULL DEFAULT '';  -- of its picture, as ffmpeg calls it: not every device plays all of them; '' is not known (yet)
''', 28: '''
CREATE TABLE film_parts (  -- where the intro and the ending of an episode are, in seconds; a line without them: it was looked at, and has none
    video TEXT PRIMARY KEY REFERENCES film_videos(id) ON DELETE CASCADE,
    size INTEGER NOT NULL,  -- of the file that was looked at, as in film_videos
    changed INTEGER NOT NULL,
    intro_from REAL NOT NULL DEFAULT 0,
    intro_to REAL NOT NULL DEFAULT 0,
    end_from REAL NOT NULL DEFAULT 0,
    end_to REAL NOT NULL DEFAULT 0,
    at TEXT NOT NULL
);
''', 29: '''
CREATE TABLE game_days (  -- which games a child played; play_stats has the whole day, also of what no game was said for
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    game TEXT NOT NULL,
    date TEXT NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0,
    levels INTEGER NOT NULL DEFAULT 0,  -- finished, again too
    PRIMARY KEY (person, game, date)
);
CREATE TABLE game_signs (  -- how it goes with each letter and number
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    sign TEXT NOT NULL,  -- a small letter, or 0 to 100
    skill TEXT NOT NULL,  -- know: found or counted; write: written by oneself
    recent TEXT NOT NULL,  -- the last eight times, the newest at the end: 1 was right at once
    times INTEGER NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (person, sign, skill)
);
''', 30: '''
-- Tools, animals and the end of a level can be heard in the games.
ALTER TABLE kids ADD COLUMN games_sounds INTEGER NOT NULL DEFAULT 1;
CREATE TABLE puzzle_pictures (  -- of these videos of a child a grown-up wants the pictures in the puzzle, in the order in which they were written; without any it takes turns with drawings
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    video TEXT NOT NULL,
    UNIQUE (person, video)
);
''', 31: '''
ALTER TABLE people ADD COLUMN wears TEXT NOT NULL DEFAULT '';  -- the hat, mouth and toy of a child's figure, as in crown/grin/ball
''', 32: '''
ALTER TABLE people ADD COLUMN cinema INTEGER NOT NULL DEFAULT 0;  -- an admin let this member into Cinema; an admin may in any case
''', 33: '''
ALTER TABLE subscriptions ADD COLUMN skip_shorts INTEGER NOT NULL DEFAULT 0;  -- without the Shorts of this channel, also when they are not skipped for everybody
''', 34: '''
ALTER TABLE films ADD COLUMN named INTEGER;  -- the number of themoviedb.org that the names of its files or folder say, as in {tmdb-12}
''', 35: '''
ALTER TABLE kids ADD COLUMN games_more INTEGER NOT NULL DEFAULT 0;  -- seconds for games alone that somebody gave, and that are left of them on `day`
CREATE TABLE game_saves (  -- where a child left a game, so that it goes on there
    person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    game TEXT NOT NULL,
    level INTEGER NOT NULL,
    state TEXT NOT NULL,  -- JSON, for the device alone
    at TEXT NOT NULL,
    PRIMARY KEY (person, game)
);
'''}



def now():
    return datetime.now(timezone.utc).isoformat()


def statements(sql):
    found, part = [], ''
    for piece in sql.split(';'):
        part += piece + ';'
        if sqlite3.complete_statement(part):  # not a ; in a comment
            found.append(part)
            part = ''
    return [s for s in found if s.strip(' \n;')]


def version(path):
    """The version of a library, without changing anything; 0 when there is none."""
    if not Path(path).exists():
        return 0
    conn = sqlite3.connect(str(path), timeout=30)
    try:
        return conn.execute('PRAGMA user_version').fetchone()[0]
    finally:
        conn.close()


@contextmanager
def step(conn):
    """Everything inside happens, or nothing does. Joins a step that is open."""
    if conn.in_transaction:
        yield conn
        return
    conn.execute('BEGIN IMMEDIATE')
    try:
        yield conn
    except BaseException:
        if conn.in_transaction:  # a full disk has ended it already
            conn.execute('ROLLBACK')
        raise
    conn.execute('COMMIT')


def add(conn, version):
    """What came after `version`."""
    for v in sorted(LATER):
        for sql in statements(LATER[v]) if v > version else ():
            conn.execute(sql)
    conn.execute(f'PRAGMA user_version = {VERSION}')


def tables(conn):
    for sql in statements(TABLES):
        conn.execute(sql)
    add(conn, 7)


def create(conn):
    """An empty library. It has one person: an admin without a name."""
    with step(conn):
        tables(conn)
        conn.execute("INSERT INTO people (role, admin_since, added) VALUES ('admin', ?, ?)", (now(), now()))
