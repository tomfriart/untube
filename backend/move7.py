"""Moves a library of any older version to the newest: completely, or not at all.

One of version 7 only gets what came later. In one from before that, nothing has
a person yet: everything belongs to person 1 afterwards. The old tables are
set aside in memory, all tables are made as in a new library, and
each group fills its own. If any number is not what it was, nothing happened.
"""
import filecmp
import json
import shutil
import sqlite3
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable

import following
import people
import schema

# ── Version 6, as 2.2.0 made it. These lines never change any more. ──
_TABLES_6 = '''
CREATE TABLE IF NOT EXISTS channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    thumbnail TEXT DEFAULT '',
    subscriber_count INTEGER,
    download_mode TEXT DEFAULT 'latest',
    max_days_old INTEGER DEFAULT 0,
    enabled INTEGER DEFAULT 1,
    quality TEXT DEFAULT NULL,
    notify INTEGER DEFAULT 0,
    auto_delete_days INTEGER DEFAULT NULL,
    playback_speed REAL DEFAULT 1.0,
    last_checked TEXT DEFAULT '',
    last_error TEXT DEFAULT '',
    error_count INTEGER NOT NULL DEFAULT 0,
    rate_limit_kbps INTEGER NOT NULL DEFAULT 0,
    keep_last_n INTEGER NOT NULL DEFAULT 0,
    max_storage_gb REAL NOT NULL DEFAULT 0,
    max_video_duration INTEGER DEFAULT NULL
);
CREATE TABLE IF NOT EXISTS videos (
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
    file_path TEXT DEFAULT '',
    downloaded_at TEXT DEFAULT '',
    is_short INTEGER DEFAULT 0,
    height INTEGER DEFAULT 0,
    ghost INTEGER DEFAULT 0,
    ghost_at TEXT DEFAULT '',
    subtitle_path TEXT DEFAULT NULL,
    subtitle_checked INTEGER DEFAULT 0,
    metadata_updates INTEGER DEFAULT 0,
    metadata_updated_at TEXT DEFAULT '',
    sort_date TEXT GENERATED ALWAYS AS (CASE WHEN upload_date != '' THEN upload_date ELSE downloaded_at END) VIRTUAL
);
CREATE INDEX IF NOT EXISTS idx_videos_channel ON videos(channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_sort ON videos(upload_date, downloaded_at);
CREATE INDEX IF NOT EXISTS idx_videos_ghost ON videos(ghost, channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_channel_ghost ON videos(channel_id, ghost);
CREATE TABLE IF NOT EXISTS watch_progress (
    video_id TEXT PRIMARY KEY,
    time REAL DEFAULT 0,
    updated_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS deleted_ids (
    video_id TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS skipped_ids (
    video_id TEXT PRIMARY KEY,
    reason TEXT DEFAULT '',
    channel_id TEXT DEFAULT '',
    created_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS subtitle_jobs (
    video_id TEXT PRIMARY KEY,
    url TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt TEXT NOT NULL DEFAULT '',
    last_error TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_subtitle_jobs_next ON subtitle_jobs(next_attempt);
CREATE TABLE IF NOT EXISTS watch_stats (
    date TEXT NOT NULL,
    seconds_watched INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date)
);
CREATE TABLE IF NOT EXISTS seen_videos (
    video_id TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS playlist_videos (
    playlist_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    position INTEGER DEFAULT 0,
    added_at TEXT DEFAULT '',
    PRIMARY KEY (playlist_id, video_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_playlist_videos_playlist ON playlist_videos(playlist_id);
CREATE INDEX IF NOT EXISTS idx_playlist_videos_video ON playlist_videos(video_id);

CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#6366f1'
);
CREATE TABLE IF NOT EXISTS video_tags (
    video_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (video_id, tag_id),
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS channel_tags (
    channel_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (channel_id, tag_id),
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
CREATE TABLE IF NOT EXISTS watch_later (
    video_id TEXT PRIMARY KEY,
    bucket TEXT NOT NULL DEFAULT 'today' CHECK (bucket IN ('today', 'tonight', 'tomorrow', 'weekend')),
    scheduled_at TEXT DEFAULT '',
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS download_retries (
    video_id TEXT PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS idx_download_retries_next ON download_retries(next_attempt);
CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT 'info',
    category TEXT NOT NULL DEFAULT 'general',
    message TEXT NOT NULL DEFAULT '',
    meta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activity_ts ON activity_log(ts DESC);
CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_log(category, ts DESC);
'''

# Columns that were added over time: an older library lacks some of them.
LATER_COLUMNS = {
    'videos': {
        'metadata_updates': 'INTEGER DEFAULT 0', 'metadata_updated_at': "TEXT DEFAULT ''",
        'sort_date': "TEXT GENERATED ALWAYS AS (CASE WHEN upload_date != '' THEN upload_date ELSE downloaded_at END) VIRTUAL",
        'subtitle_path': 'TEXT DEFAULT NULL', 'subtitle_checked': 'INTEGER DEFAULT 0', 'status': "TEXT DEFAULT 'active'",
        'rejected_at': "TEXT DEFAULT ''", 'cover_embedded': 'INTEGER DEFAULT 0'},
    'channels': {
        'quality': 'TEXT DEFAULT NULL', 'notify': 'INTEGER DEFAULT 0', 'auto_delete_days': 'INTEGER DEFAULT NULL', 'playback_speed': 'REAL DEFAULT 1.0',
        'last_checked': "TEXT DEFAULT ''", 'last_error': "TEXT DEFAULT ''", 'error_count': 'INTEGER NOT NULL DEFAULT 0',
        'rate_limit_kbps': 'INTEGER NOT NULL DEFAULT 0', 'keep_last_n': 'INTEGER NOT NULL DEFAULT 0', 'max_storage_gb': 'REAL NOT NULL DEFAULT 0',
        'max_video_duration': 'INTEGER DEFAULT NULL'},
    'skipped_ids': {'reason': "TEXT DEFAULT ''", 'channel_id': "TEXT DEFAULT ''", 'created_at': "TEXT DEFAULT ''"},
    'download_retries': {'state': "TEXT NOT NULL DEFAULT 'queued'", 'started_at': "TEXT DEFAULT ''", 'priority': 'INTEGER NOT NULL DEFAULT 0'},
    'watch_progress': {'updated_at': "TEXT DEFAULT ''"},
}


def old(conn):
    """Makes any older library one of version 6, and an empty file as well."""
    for sql in schema.statements(_TABLES_6):
        conn.execute(sql)
    for table, columns in LATER_COLUMNS.items():
        there = {r[1] for r in conn.execute(f'PRAGMA table_xinfo({table})')}
        for name, kind in columns.items():
            if name not in there:
                conn.execute(f'ALTER TABLE {table} ADD COLUMN {name} {kind}')
    # Rejected before the moment was kept: their days start now.
    conn.execute("UPDATE videos SET rejected_at = ? WHERE status = 'rejected' AND (rejected_at IS NULL OR rejected_at = '')", (schema.now(),))


def _from_json(conn, data):
    """The library of the very first versions, which was one text file."""
    for c in data.get('channels', []):
        conn.execute('INSERT OR IGNORE INTO channels (id, name, url, thumbnail, subscriber_count, download_mode, max_days_old, enabled) VALUES (?,?,?,?,?,?,?,?)',
                     (c.get('id', str(uuid.uuid4())), c.get('name', ''), c.get('url', ''), c.get('thumbnail', ''), c.get('subscriber_count'),
                      c.get('download_mode', 'all'), int(c.get('max_days_old', 0) or 0), 1 if c.get('enabled', True) else 0))
    for v in data.get('videos', []):
        conn.execute('INSERT OR IGNORE INTO videos (id, title, description, channel_id, channel_name, duration, upload_date, view_count, like_count, thumbnail, '
                     'file_path, downloaded_at, is_short, height, ghost, ghost_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                     (v.get('id', ''), v.get('title', ''), v.get('description', ''), v.get('channel_id', ''), v.get('channel_name', ''), int(v.get('duration', 0) or 0),
                      v.get('upload_date', ''), int(v.get('view_count', 0) or 0), int(v.get('like_count', 0) or 0), v.get('thumbnail', ''), v.get('file_path', ''),
                      v.get('downloaded_at', ''), 1 if v.get('is_short') else 0, int(v.get('height', 0) or 0), 1 if v.get('ghost') else 0, v.get('ghost_at', '')))
    for vid, t in data.get('watch_progress', {}).items():
        conn.execute('INSERT OR IGNORE INTO watch_progress (video_id, time) VALUES (?,?)', (vid, float(t or 0)))
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('settings', ?)", (json.dumps(data.get('settings', {})),))
    for table in ('deleted_ids', 'skipped_ids'):
        conn.executemany(f'INSERT OR IGNORE INTO {table} (video_id) VALUES (?)', [(vid,) for vid in data.get(table, [])])


# ── The move ──

class MoveFailed(Exception):
    """Says why. The library is as it was."""


@dataclass(frozen=True)
class Group:
    """Fills some tables. Its counts are asked before (version 6) and after (version 7) and have to be equal."""
    name: str
    move: Callable
    counts: dict = field(default_factory=dict)


def _columns(conn, table):
    """What a table has in both versions, without the columns that are worked out."""
    was, now = ([r[1] for r in conn.execute(f'PRAGMA table_info({t})')] for t in (f'old_{table}', table))
    return ', '.join(c for c in now if c in was)


def _same(table, where='1'):
    """A table that did not change. {old} in `where` stands for a table as it was."""
    def move(conn):
        names = _columns(conn, table)
        conn.execute(f"INSERT INTO {table} ({names}) SELECT {names} FROM old_{table} WHERE {where.replace('{old}', 'old_')}")
    return Group(table, move, {table: (f"SELECT COUNT(*) FROM {table} WHERE {where.replace('{old}', '')}", f'SELECT COUNT(*) FROM {table}')})


def _own(table, where='1', **more):
    """A table that got a person: all of it goes to person 1. `more` are other numbers to compare."""
    def move(conn):
        names = _columns(conn, table)
        conn.execute(f"INSERT INTO {table} (person, {names}) SELECT 1, {names} FROM old_{table} WHERE {where.replace('{old}', 'old_')}")
    count = f"SELECT COUNT(*) FROM {table} WHERE {where.replace('{old}', '')}", f'SELECT COUNT(*) FROM {table} WHERE person = 1'
    return Group(table, move, {table: count, **{label: (sql, sql) for label, sql in more.items()}})


_THERE = 'video_id IN (SELECT id FROM {old}videos)'  # rows about nothing are left behind
_TAG = 'tag_id IN (SELECT id FROM {old}tags)'


def _rules(conn):
    names = _columns(conn, 'rules')
    conn.execute(f'INSERT INTO rules (person, {names}) SELECT 1, {names} FROM old_rules')
    conn.execute('UPDATE rules SET tag_id = NULL WHERE tag_id NOT IN (SELECT id FROM tags)')


def _channels(conn):
    """The facts, and person 1 who follows all of them. A channel that was paused becomes a pause of person 1."""
    names = _columns(conn, 'channels')
    conn.execute(f'INSERT INTO channels ({names}) SELECT {names} FROM old_channels ORDER BY rowid')
    wishes = ', '.join(k for k in following.WISHES if k not in ('in_feed', 'skip_shorts'))  # which came later
    values = wishes.replace('enabled', 'COALESCE(enabled, 0)').replace('notify', 'COALESCE(notify, 0)')
    conn.execute(f'INSERT INTO subscriptions (person, channel, {wishes}) SELECT 1, id, {values} FROM old_channels ORDER BY rowid')


# 2.2.0 takes the others off its list before it tries them again.
_WAITS = ('video_id NOT IN (SELECT id FROM {old}videos WHERE NOT ghost) AND video_id NOT IN (SELECT video_id FROM {old}deleted_ids)'
          ' AND video_id NOT IN (SELECT video_id FROM {old}skipped_ids) AND channel_id IN (SELECT id FROM {old}channels)')


def _downloads(conn):
    names = ', '.join(r[1] for r in conn.execute('PRAGMA table_info(old_download_retries)'))
    conn.execute(f"INSERT INTO downloads ({names}) SELECT {names} FROM old_download_retries WHERE {_WAITS.replace('{old}', 'old_')} ORDER BY created_at, rowid")
    # A deleted video that is on its way back keeps its grey card.
    conn.execute("UPDATE library SET state = 'wanted', was = 'removed' WHERE video IN (SELECT video_id FROM downloads)")
    conn.execute("INSERT OR IGNORE INTO library (person, video, state, channel, added, placed, since) SELECT 1, video_id, 'wanted', channel_id, created_at, created_at, created_at FROM downloads")


# What 2.2.0 kept as marks on a video and in lists of ids becomes one line per video, in the list of person 1.
_GONE = "(COALESCE(ghost, 0) OR COALESCE(file_path, '') = '')"  # one that is there without a file is a deleted one
_REJECTED = "COALESCE(status, 'active') = 'rejected'"
_OWN_SKIP = "(reason LIKE 'longer than%' OR reason LIKE 'no file was produced%')"  # the limits of a person; other reasons are for everybody
_NO_VIDEO = 'video_id NOT IN (SELECT id FROM {old}videos)'
_NO_LINE = _NO_VIDEO + ' AND video_id NOT IN (SELECT video_id FROM {old}deleted_ids)'


def _videos(conn):
    names = _columns(conn, 'videos').split(', ')
    values = [f"CASE WHEN {_GONE} THEN '' ELSE file_path END" if n == 'file_path' else n for n in names]
    conn.execute(f"INSERT INTO videos ({', '.join(names)}) SELECT {', '.join(values)} FROM old_videos")
    line = 'INSERT INTO library (person, video, state, was, channel, reason, added, placed, since) SELECT 1, '
    conn.execute(line + f"""id, CASE WHEN {_GONE} THEN 'removed' WHEN {_REJECTED} THEN 'rejected' ELSE 'active' END, CASE WHEN {_GONE} AND {_REJECTED} THEN 'rejected' ELSE '' END,
        COALESCE(channel_id, ''), '', COALESCE(downloaded_at, ''), COALESCE(downloaded_at, ''),
        COALESCE(CASE WHEN ghost THEN ghost_at WHEN {_REJECTED} THEN rejected_at ELSE downloaded_at END, '') FROM old_videos""")
    conn.execute(line + f"video_id, 'gone', '', '', '', '', '', '' FROM old_deleted_ids WHERE {_NO_VIDEO.replace('{old}', 'old_')}")
    conn.execute(line + f"video_id, 'skipped', '', COALESCE(channel_id, ''), reason, '', '', COALESCE(created_at, '') FROM old_skipped_ids"
                        f" WHERE {_OWN_SKIP} AND {_NO_LINE.replace('{old}', 'old_')}")
    names = _columns(conn, 'skipped_ids')
    conn.execute(f'INSERT INTO skipped_ids ({names}) SELECT {names} FROM old_skipped_ids WHERE NOT COALESCE({_OWN_SKIP}, 0)')


def _settings(conn):
    server, own = {}, {}
    row = conn.execute("SELECT value FROM old_settings WHERE key = 'settings'").fetchone()
    try:
        server, own = people.split(json.loads(row[0]))
    except (TypeError, ValueError, AttributeError):
        pass  # none, or not to be read: 2.2.0 used the defaults then
    conn.execute("INSERT INTO settings (key, value) VALUES ('settings', ?)", (json.dumps(server),))
    conn.execute('UPDATE people SET settings = ? WHERE id = 1', (json.dumps(own),))


def _names_in(column):
    """How many settings a text holds; 0 when it is none."""
    return (f"(SELECT COUNT(*) FROM json_each(CASE WHEN json_valid({column}) THEN CASE json_type({column}) WHEN 'object' THEN {column} ELSE '{{}}' END"
            f" ELSE '{{}}' END))")


GROUPS = (
    Group('settings', _settings, {'settings': (f"SELECT TOTAL({_names_in('settings.value')}) FROM settings WHERE key = 'settings'",
                                               f"SELECT (SELECT TOTAL({_names_in('settings.value')}) FROM settings) + (SELECT TOTAL({_names_in('people.settings')}) FROM people)")}),
    Group('channels', _channels, {'channels': ('SELECT COUNT(*) FROM channels', 'SELECT COUNT(*) FROM subscriptions WHERE person = 1'),
                                  'facts of channels': ('SELECT COUNT(*) FROM channels',) * 2,
                                  'channels that are on': ('SELECT TOTAL(enabled) FROM channels', 'SELECT TOTAL(enabled) FROM subscriptions')}),
    Group('videos', _videos, {
        'videos': ('SELECT COUNT(*) FROM videos',) * 2,
        'videos that are there': (f'SELECT COUNT(*) FROM videos WHERE NOT {_GONE} AND NOT {_REJECTED}', "SELECT COUNT(*) FROM library WHERE state = 'active'"),
        'files': (f'SELECT COUNT(*) FROM videos WHERE NOT {_GONE}', "SELECT COUNT(*) FROM videos WHERE file_path != ''"),
        'rejected videos': (f'SELECT COUNT(*) FROM videos WHERE NOT {_GONE} AND {_REJECTED}', "SELECT COUNT(*) FROM library WHERE state = 'rejected'"),
        'deleted videos': (f'SELECT COUNT(*) FROM videos WHERE {_GONE}', "SELECT COUNT(*) FROM library WHERE state = 'removed' OR was = 'removed'"),
        'videos removed for good': (f"SELECT COUNT(*) FROM deleted_ids WHERE {_NO_VIDEO.replace('{old}', '')}", "SELECT COUNT(*) FROM library WHERE state = 'gone'"),
        'skipped videos': (f"SELECT COUNT(*) FROM skipped_ids WHERE NOT COALESCE({_OWN_SKIP}, 0) OR ({_NO_LINE.replace('{old}', '')})",
                           "SELECT (SELECT COUNT(*) FROM library WHERE state = 'skipped') + (SELECT COUNT(*) FROM skipped_ids)")}),
    *[_same(t) for t in ('subtitle_jobs', 'activity_log')],
    Group('downloads', _downloads, {'downloads that wait': (f"SELECT COUNT(*) FROM download_retries WHERE {_WAITS.replace('{old}', '')}", 'SELECT COUNT(*) FROM downloads'),
                                    'wanted videos': (f"SELECT COUNT(*) FROM download_retries WHERE {_WAITS.replace('{old}', '')}", "SELECT COUNT(*) FROM library WHERE state = 'wanted'")}),
    _own('watch_progress', seconds_in_videos='SELECT TOTAL(time) FROM watch_progress'), _own('seen_videos'), _own('watch_later', _THERE),
    _own('watch_stats', seconds_watched='SELECT TOTAL(seconds_watched) FROM watch_stats'),
    _own('tags'), _same('video_tags', f'{_THERE} AND {_TAG}'), _same('channel_tags', _TAG),
    Group('rules', _rules, {'rules': ('SELECT COUNT(*) FROM rules', 'SELECT COUNT(*) FROM rules')}),
    _same('playlist_videos', f'{_THERE} AND playlist_id IN (SELECT id FROM {{old}}playlists)'), _own('playlists'),
)


def _tables(conn):
    return [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")]


def _state(conn):
    """The version and how many rows every table has."""
    return {'': conn.execute('PRAGMA user_version').fetchone()[0], **{t: conn.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] for t in _tables(conn)}}


def _numbers(conn, after):
    return {label: conn.execute(ask[after]).fetchone()[0] for g in GROUPS for label, ask in g.counts.items()}


def _move(conn, data):
    old(conn)
    if data:
        _from_json(conn, data)
    before = _numbers(conn, 0)
    conn.execute('CREATE TEMP TABLE old_sequence AS SELECT name, seq FROM sqlite_sequence')
    for sql in schema.statements(_TABLES_6):
        if 'CREATE TABLE' in sql:
            table = sql.split('EXISTS', 1)[1].split('(', 1)[0].strip()
            conn.execute(f'CREATE TEMP TABLE old_{table} AS SELECT * FROM main.{table}')
            conn.execute(f'DROP TABLE main.{table}')
    schema.create(conn)
    for group in GROUPS:
        group.move(conn)
    # Numbers of rows that were removed are never given out again.
    for name, seq in conn.execute('SELECT name, seq FROM old_sequence').fetchall():
        if not conn.execute('UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?', (seq, name)).rowcount:
            conn.execute('INSERT INTO sqlite_sequence (name, seq) VALUES (?,?)', (name, seq))
    after = _numbers(conn, 1)
    wrong = [f'{label}: {after[label]}, was {n}' for label, n in before.items() if after[label] != n]
    wrong += [f'{r[0]} points to a row of {r[2]} that is not there' for r in conn.execute('PRAGMA foreign_key_check').fetchall()[:3]]
    if wrong:
        raise MoveFailed('; '.join(wrong))


def _backup(conn, db, folder):
    """A copy of the library as it is. Returns its place, and whether it is a new one."""
    stamp = datetime.now(timezone.utc).strftime(f'db-%Y%m%d-%H%M%S-before-v{schema.VERSION}')
    name, n = f'{stamp}.sqlite', 1
    try:
        folder.mkdir(parents=True, exist_ok=True)
        for left in folder.glob('.db-*-before-v*'):  # a start that was cut off
            left.unlink()
        while (folder / name).exists():
            n += 1
            name = f'{stamp}-{n}.sqlite'
        need, free = db.stat().st_size * 3 + 10_000_000, shutil.disk_usage(str(folder)).free
        if free < need:
            raise OSError(f'{need / 1e6:.0f} MB needed, {free / 1e6:.0f} MB free')
        part = folder / f'.{name}'
        to = sqlite3.connect(str(part))
        try:
            conn.backup(to)
            ok = to.execute('PRAGMA quick_check').fetchone()[0]
        finally:
            to.close()
        if ok != 'ok':
            raise OSError(ok)
        for there in sorted(folder.glob('db-*-before-v*.sqlite')):
            if filecmp.cmp(there, part, shallow=False):  # the same library, from a start that was cut off
                part.unlink()
                return there, False
        part.rename(folder / name)
        return folder / name, True
    except (OSError, sqlite3.Error) as e:
        for left in folder.glob('.db-*-before-v*') if folder.is_dir() else ():
            left.unlink()
        raise MoveFailed(f'the backup {name} could not be made ({e})') from e


def run(db, backups, json_file, log):
    """Creates or moves the library when needed; True when it moved."""
    conn = sqlite3.connect(str(db), timeout=30, isolation_level=None)
    try:
        version = conn.execute('PRAGMA user_version').fetchone()[0]
        if version >= schema.VERSION:
            return False
        data = None
        if version < 7 and json_file.exists():
            try:
                data = json.loads(json_file.read_text())
            except ValueError as e:
                log.error(f'{json_file.name} can not be read and was left alone: {e}')
        there = bool(_tables(conn))
        if not there and not data:
            schema.create(conn)
            return False
        conn.execute('PRAGMA journal_mode=WAL')
        conn.execute('PRAGMA temp_store=MEMORY')
        conn.execute('PRAGMA foreign_keys=OFF')
        before = _state(conn)
        backup, new = _backup(conn, db, backups) if there else (None, False)
        try:
            with schema.step(conn):
                _move(conn, data) if version < 7 else schema.add(conn, version)
        except Exception as e:
            if new and _state(conn) == before:
                backup.unlink()
            raise e if isinstance(e, MoveFailed) else MoveFailed(f'{type(e).__name__}: {e}') from e
        if data:
            json_file.rename(json_file.with_name(json_file.name + '.imported'))
        log.info(f'The library moved to version {schema.VERSION}.' + (f' The old one is kept as {backup.name}.' if backup else ''))
        return True
    finally:
        conn.close()
