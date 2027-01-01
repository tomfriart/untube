"""What all tests start from: folders of their own, the server, and an old library."""
import atexit
import json
import logging
import os
import re
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from flask.testing import FlaskClient

BASE = tempfile.mkdtemp(prefix='untube-test-')
atexit.register(shutil.rmtree, BASE, ignore_errors=True)
os.environ.update(DATA_DIR=os.path.join(BASE, 'data'), DOWNLOADS_DIR=os.path.join(BASE, 'downloads'),
                  UNTube_API_KEY='testkey', PUID='0', PGID='0')
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import access  # noqa: E402
import app as backend  # noqa: E402, F401
import downloads  # noqa: E402
import following  # noqa: E402
import library  # noqa: E402
import move7  # noqa: E402
import people  # noqa: E402
import schema  # noqa: E402
import signing  # noqa: E402

KEY = {'X-API-Key': 'testkey'}
backend.workers.stop(0)  # no test starts a download by itself


def instead(where, name, other):
    """The real one. This file can be read twice, as `kit` and as `tests.kit`: the second time the other one is there already."""
    real = where.__dict__.setdefault(f'the real {name}', getattr(where, name))
    setattr(where, name, other)
    return real


REAL_GET_TO_KNOW = instead(backend, '_get_to_know', lambda ch, url: None)  # nor asks YouTube how a channel looks
REAL_METHOD = instead(signing, 'METHOD', 'scrypt:1024:8:1')  # the real one takes 60 ms each time


# People. Robin, the first admin, is always person 1.

def alone(conn):
    """Only the first person is left, and nobody signs in: as the next test expects it, since all of them may run in one process."""
    conn.execute('DELETE FROM people WHERE id != 1')
    conn.commit()
    access.turn(conn, False)


def older(version):
    """A library as version 34, 33, 32, 31, 30, 29, 28, 27, 26, 25 or 24 left it."""
    conn = sqlite3.connect(':memory:', isolation_level=None)
    schema.create(conn)
    conn.executescript('DROP TABLE game_saves; ALTER TABLE kids DROP COLUMN games_more;')
    if version < 34:
        conn.execute('ALTER TABLE films DROP COLUMN named')
    if version < 33:
        conn.execute('ALTER TABLE subscriptions DROP COLUMN skip_shorts')
    if version < 32:
        conn.execute('ALTER TABLE people DROP COLUMN cinema')
    if version < 31:
        conn.execute('ALTER TABLE people DROP COLUMN wears')
    if version < 30:
        conn.executescript('DROP TABLE puzzle_pictures; ALTER TABLE kids DROP COLUMN games_sounds;')
    if version < 29:
        conn.executescript('DROP TABLE game_days; DROP TABLE game_signs;')
    if version < 28:
        conn.execute('DROP TABLE film_parts')
    if version < 27:
        conn.execute('ALTER TABLE videos DROP COLUMN codec')
    if version < 26:
        conn.executescript('DROP TABLE answer_codes; DROP TABLE playlist_films; ALTER TABLE subscriptions DROP COLUMN picked; ALTER TABLE films DROP COLUMN own;')
    if version == 24:
        conn.execute('DROP TABLE film_fits')
    conn.execute(f'PRAGMA user_version = {version}')
    return conn


def family(conn):
    """The made-up family, and signing in is on. Returns their numbers."""
    alone(conn)
    signing.tries.forget()
    people.rename(conn, 1, 'Robin')
    signing.set_password(conn, 1, 'the password of Robin', signing.now())
    who = {'Robin': 1, **{name: people.add(conn, name, 'child' if name == 'Finn' else 'member') for name in ('Noor', 'Sam', 'Finn')}}
    for name in ('Noor', 'Sam'):
        signing.set_password(conn, who[name], f'the password of {name}', signing.now())
    access.turn(conn, True)
    return who


class _LeftOpen(logging.Handler):
    """What access.py says about a write that nobody finished: with one connection for a whole test nothing else would show it."""
    said = []

    def emit(self, record):
        if record.getMessage().startswith(access.LEFT_OPEN):
            self.said.append(record.getMessage())


logging.getLogger('access').addHandler(_LeftOpen())


class _Browser(FlaskClient):
    def open(self, *args, **kwargs):
        _LeftOpen.said.clear()
        answer = super().open(*args, **kwargs)
        if _LeftOpen.said:
            raise AssertionError(_LeftOpen.said[0])
        return answer


backend.app.test_client_class = _Browser


def client(name=None, proved=False):
    """A browser, signed in as one of them. `proved`: just now, with the password."""
    browser, conn = backend.app.test_client(), backend._get_conn()
    if name:
        token = signing.enter(conn, None, people.by_name(conn, name), stays=True, name='A browser', kind='computer', now=signing.now())
        if not proved:
            conn.execute("UPDATE devices SET proved = '' WHERE hash = ?", (signing._hashed(token),)); conn.commit()
        browser.set_cookie('untube', token)
    return browser


# What the server does for who asks, for tests that ask nothing.

def settings(person=1):
    return people.settings(backend._get_conn(), person)


def save_settings(s, person=1):
    people.save_settings(backend._get_conn(), person, s)
    backend._wake()


def get_video(vid, person=1):
    return library.video(backend._get_conn(), person, vid)


def remove_channel(cid, person=1, **how):
    backend.remove_channel(person, cid, **how)


def ago(**time):
    return (datetime.now(timezone.utc) - timedelta(**time)).isoformat()


def age(moment):
    """How many seconds ago."""
    return (datetime.now(timezone.utc) - datetime.fromisoformat(moment)).total_seconds()


# Channels as person 1 has them, in the library the server uses now.

def follow(ch):
    return following.follow(backend._get_conn(), 1, ch)


def channel(cid):
    return following.channel(backend._get_conn(), 1, cid)


def change_channel(cid, updates):
    following.change(backend._get_conn(), 1, cid, updates)


# Downloads

def want(stub, cid, priority=0, person=1):
    """Someone wants a video that is not here yet."""
    return downloads.want(backend._get_conn(), person, stub, cid, priority)


def job(stub, cid):
    """The row of a video as a worker gets it."""
    conn = backend._get_conn()
    want(stub, cid, 1000)
    row = downloads.take(conn)
    assert row['video_id'] == stub['id']
    return row


def waiting(vid):
    """Its row on the waiting list, or None."""
    return next((r for r in downloads.rows(backend._get_conn()) if r['video_id'] == vid), None)


def youtube(test, details=None, during=lambda vid: None):
    """yt-dlp for one test: a download makes a small file. Returns a list that grows with (video, the resolution asked for).

    `details` is what YouTube says of a video, by id. `during(vid)` is called while it is being downloaded.
    """
    made = []

    class YoutubeDL:
        def __init__(self, opts):
            self.opts, self.steps = opts, []

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def add_post_processor(self, step, when=None):
            self.steps.append(step)

        def download(self, urls):
            vid = re.search(r'[\w-]+$', urls[0])[0]
            info = {'id': vid, 'title': f'Video {vid}', 'duration': 300, 'upload_date': '20261201', **(details or {}).get(vid, {})}
            if self.opts['match_filter'](info, incomplete=True) or self.opts['match_filter'](info, incomplete=False):
                return
            for step in self.steps:
                step.run(info)
            made.append((vid, self.opts['format_sort'][0]))
            during(vid)
            Path(self.opts['outtmpl'].replace('%(ext)s', 'mp4')).write_bytes(b'0' * 1000)

    for patch in (mock.patch.object(backend.yt_dlp, 'YoutubeDL', YoutubeDL), mock.patch.object(backend, '_rate_limit'),
                  mock.patch.object(backend, '_thumbnail_and_cover', return_value='failed:nothumb'), mock.patch.object(backend, '_fetch_auto_subtitles', return_value=None)):
        patch.start()
        test.addCleanup(patch.stop)
    save_settings({**settings(), 'verify_downloads': False, 'min_free_gb': 0})
    return made


# Videos

def video(conn, vid, person=1, state='active', *, file=True, **facts):
    """Puts a video in the library and in someone's list. `person` None: in nobody's list. Without `file` there is nothing on the disk; it may still have a `file_path`."""
    line = {k: facts.pop(k) for k in ('was', 'reason', 'added', 'placed', 'since') if k in facts}
    row = {'title': f'Video {vid}', 'channel_id': 'UCa', 'channel_name': 'Channel A', 'duration': 300, 'upload_date': '', 'downloaded_at': ago(days=1),
           'file_path': f'Channel A/{vid}.mp4' if file else '', **facts}
    if not conn.execute('SELECT 1 FROM videos WHERE id = ?', (vid,)).fetchone():
        fill(conn, 'videos', {'id': vid, **row})
        if file and row['file_path']:
            path = backend.DOWNLOADS_DIR / row['file_path']
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b'video')
    if person:
        fill(conn, 'library', {'person': person, 'video': vid, 'state': state, 'channel': row['channel_id'],
                               'added': row['downloaded_at'], 'placed': row['downloaded_at'], 'since': row['downloaded_at'], **line})
    conn.commit()


def line(vid, person=1):
    """What a video is to someone, or None."""
    return library.line(backend._get_conn(), person, vid)


def state(vid, person=1):
    return (line(vid, person) or {}).get('state')


def skipped(person=1):
    return {r['video_id']: r for r in library.skipped(backend._get_conn(), person)}


def forget(*vids):
    """Nothing is known of these videos any more."""
    conn = backend._get_conn()
    for vid in vids:
        for table, column in (('library', 'video'), ('downloads', 'video_id'), ('skipped_ids', 'video_id'), ('watch_progress', 'video_id'), ('leftovers', 'video'), ('videos', 'id')):
            conn.execute(f'DELETE FROM {table} WHERE {column} = ?', (vid,))
        backend.active_downloads.pop(vid, None); backend._age_cache.pop(vid, None)
    conn.commit()


def contents(db):
    """Everything in a library: its tables with all rows, and its version."""
    conn = sqlite3.connect(str(db))
    try:
        names = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
        return {'version': conn.execute('PRAGMA user_version').fetchone()[0],
                'made of': sorted((r[0], r[1] or '') for r in conn.execute('SELECT name, sql FROM sqlite_master')),
                **{t: sorted(map(repr, conn.execute(f'SELECT * FROM "{t}"'))) for t in names}}
    finally:
        conn.close()


def empty_library(test):
    """An empty library for one test, with person 1; the server uses it until the test ends."""
    def close():
        conn = getattr(backend._local, 'conn', None)
        if conn:
            conn.close()
        backend._local.conn = None
    folder = Path(tempfile.mkdtemp(prefix='untube-one-'))
    for name, value in (('DATA_DIR', folder), ('DB_PATH', folder / 'db.sqlite'), ('DOWNLOADS_DIR', folder / 'videos'),
                        ('THUMB_CACHE_DIR', folder / 'thumbcache'), ('THUMBS_DIR', folder / 'thumbs'), ('STORYBOARD_DIR', folder / 'storyboards')):
        patch = mock.patch.object(backend, name, value)
        patch.start()
        test.addCleanup(patch.stop)
    backend.DOWNLOADS_DIR.mkdir()
    test.addCleanup(shutil.rmtree, folder, ignore_errors=True)
    close()
    test.addCleanup(close)
    backend.init_db()
    backend._hold_downloads.clear()  # a backup that was put back in an earlier test
    return backend._get_conn()


def fill(conn, table, *rows):
    for row in rows:
        conn.execute(f"INSERT INTO {table} ({', '.join(row)}) VALUES ({', '.join('?' * len(row))})", list(row.values()))


def film(conn, n, video, **more):
    """A film from a folder of the server, of which no file is there."""
    fill(conn, 'films', {'id': n, 'key': f'films/{n}', 'folder': 'films', 'kind': 'film', 'name': f'Film {n}', 'added': ago(days=1), **more})
    fill(conn, 'film_videos', {'id': video, 'film': n, 'path': f'films/{n}.mkv'.encode(), 'size': 1, 'changed': 1, 'added': ago(days=1)})


def old_library(path):
    """A library of version 6 with at least one of everything, and rows that should not exist but do."""
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), isolation_level=None)
    conn.execute('PRAGMA journal_mode=WAL')
    conn.execute('PRAGMA foreign_keys=OFF')
    conn.execute('BEGIN')
    move7.old(conn)
    channel = lambda cid, name, **kw: {'id': cid, 'name': name, 'url': f'https://www.youtube.com/channel/{cid}', **kw}  # noqa: E731
    fill(conn, 'channels',
         channel('UCall', 'Everything', download_mode='all', quality='1080', notify=1, keep_last_n=5, subscriber_count=12, last_checked=ago(hours=1)),
         channel('UCnew', 'Only the latest', auto_delete_days=30, playback_speed=1.5, max_storage_gb=2.5, max_video_duration=0),
         channel('UCoff', 'Paused by hand', enabled=0),
         channel('UCbad', 'Paused by itself', enabled=0, error_count=5, last_error='HTTP Error 404: Not Found', rate_limit_kbps=500),
         channel('uncategorized', 'Single videos', url='', enabled=0))
    video = lambda vid, n, **kw: {'id': vid, 'title': f'Video {vid}', 'channel_id': 'UCall', 'channel_name': 'Everything', 'duration': 600,  # noqa: E731
                                  'upload_date': f'202511{n:02d}', 'downloaded_at': ago(days=n), 'file_path': f'Everything/{vid}.mp4', 'height': 720, **kw}
    gone = dict(ghost=1, ghost_at=ago(days=2), file_path='')
    fill(conn, 'videos',
         video('there', 1, subtitle_path='Everything/there.en.vtt', cover_embedded=1, description='long text'),
         video('there2', 2), video('there3', 3, channel_id='UCnew', channel_name='Only the latest'),
         video('single', 4, channel_id='uncategorized', channel_name='Somebody'),
         video('deleted', 5, **gone),
         video('rejected', 6, status='rejected', rejected_at=ago(days=3)),
         # The odd ones
         video('rejected-deleted', 7, status='rejected', rejected_at=ago(days=9), **gone),
         video('deleted-unlisted', 8, **gone),
         video('listed-but-there', 9),
         video('skipped-but-there', 10),
         video('no-file', 11, file_path=''),
         video('no-channel', 12, channel_id='', channel_name=''),
         video('lost-channel', 13, channel_id='UCgone', channel_name='Not followed any more'),
         video('no-dates', 14, upload_date='', downloaded_at=''),
         {'id': 'nothing', 'title': None, 'description': None, 'channel_name': None, 'duration': None, 'upload_date': None, 'thumbnail': None})
    fill(conn, 'deleted_ids', *[{'video_id': v} for v in ('deleted', 'rejected-deleted', 'listed-but-there', 'removed-for-good')])
    fill(conn, 'skipped_ids', {'video_id': 'too-long', 'reason': 'longer than 60 min (75 min)', 'channel_id': 'UCall', 'created_at': ago(days=1)},
         {'video_id': 'private', 'reason': 'Private video', 'channel_id': 'UCnew', 'created_at': ago(days=2)}, {'video_id': 'skipped-but-there', 'reason': ''})
    fill(conn, 'watch_progress', {'video_id': 'there', 'time': 61.5, 'updated_at': ago(minutes=5)}, {'video_id': 'there2', 'time': 599.0, 'updated_at': ago(days=1)},
         {'video_id': 'removed-for-good', 'time': 10.0, 'updated_at': ''})
    fill(conn, 'seen_videos', {'video_id': 'there3'}, {'video_id': 'removed-for-good'})
    fill(conn, 'watch_later', {'video_id': 'there3', 'bucket': 'tonight', 'scheduled_at': ago(hours=2)}, {'video_id': 'removed-for-good', 'bucket': 'today', 'scheduled_at': ''})
    fill(conn, 'watch_stats', {'date': '2026-12-01', 'seconds_watched': 1200}, {'date': '2026-12-02', 'seconds_watched': 60})
    fill(conn, 'playlists', *[{'id': f'p{n}', 'name': f'List {n}', 'created_at': ago(days=n), 'updated_at': ago(days=n)} for n in (1, 2, 3)])
    fill(conn, 'playlist_videos', *[{'playlist_id': p, 'video_id': v, 'position': n, 'added_at': ago(days=1)} for p, v, n in
                                    (('p1', 'there', 0), ('p1', 'deleted', 1), ('p2', 'there', 0), ('p1', 'removed-for-good', 2), ('p-gone', 'there', 0))])
    fill(conn, 'tags', {'id': 1, 'name': 'Trains'}, {'id': 4, 'name': 'Sea', 'color': '#00bcd4'}, {'id': 9, 'name': 'Taken away'})
    conn.execute('DELETE FROM tags WHERE id = 9')
    fill(conn, 'channel_tags', {'channel_id': 'UCall', 'tag_id': 1}, {'channel_id': 'UCgone', 'tag_id': 4}, {'channel_id': 'UCall', 'tag_id': 9})
    fill(conn, 'video_tags', {'video_id': 'there', 'tag_id': 1}, {'video_id': 'there2', 'tag_id': 4}, {'video_id': 'removed-for-good', 'tag_id': 1})
    fill(conn, 'rules', {'id': 2, 'name': 'Trains', 'pattern': 'train', 'tag_id': 1}, {'id': 3, 'name': 'No teasers', 'pattern': 'teaser', 'action': 'reject', 'enabled': 0},
         {'id': 5, 'name': 'Without its tag', 'pattern': 'x', 'tag_id': 9})
    wait = lambda vid, cid='UCall', **kw: {'video_id': vid, 'channel_id': cid, 'url': f'https://www.youtube.com/watch?v={vid}', 'title': vid, 'next_attempt': ago(minutes=1), 'created_at': ago(hours=1), **kw}  # noqa: E731
    fill(conn, 'download_retries', wait('waits', attempts=2, last_error='HTTP Error 429', priority=50), wait('was-running', state='downloading', started_at=ago(minutes=3)),
         wait('there'), wait('deleted'), wait('removed-for-good'), wait('too-long'), wait('unknown-channel', cid='UCgone'))
    fill(conn, 'subtitle_jobs', {'video_id': 'there2', 'url': 'x', 'attempts': 1, 'next_attempt': ago(minutes=1), 'created_at': ago(hours=1)})
    fill(conn, 'activity_log', {'id': 7, 'ts': ago(hours=3), 'level': 'success', 'category': 'download', 'message': "Downloaded 'Video there'", 'meta': '{"video_id": "there"}'})
    fill(conn, 'settings', {'key': 'settings', 'value': json.dumps({'quality': '1080', 'accent': 'violet', 'volume': 0.4, 'check_interval': 60, 'player_mode': 'custom',
                                                                 'ntfy_url': 'https://ntfy.invalid/me', 'webhook_url': 'https://hook.invalid/all'})})
    conn.execute('PRAGMA user_version = 6')
    conn.execute('COMMIT')
    conn.close()
    return path


def _library(path, version):
    old_library(path)
    with tempfile.TemporaryDirectory() as folder, mock.patch.multiple(schema, VERSION=version, LATER={v: sql for v, sql in schema.LATER.items() if v <= version}):
        assert move7.run(path, Path(folder), Path(folder) / 'db.json', logging.getLogger('test'))
    return path


def library_7(path):
    """The same library as 2.3.0 made it: version 7."""
    return _library(path, 7)


def library_8(path):
    """The same as 3.0.0 made it, with people in it."""
    conn = sqlite3.connect(str(_library(path, 8)), isolation_level=None)
    fill(conn, 'people', {'id': 2, 'name': 'Noor', 'role': 'member', 'password': 'x', 'last_here': ago(hours=1)})
    fill(conn, 'devices', {'id': 1, 'hash': 'a', 'key': 'b', 'person': 2, 'made': ago(days=1), 'used': ago(hours=1)})
    fill(conn, 'signins', {'device': 1, 'person': 2, 'since': ago(days=1)})
    fill(conn, 'requests', {'person': 2, 'kind': 'channel', 'subject': 'UCx', 'made': ago(days=2)})
    conn.close()
    return path


def library_9(path):
    """The same as the first trial of Kids made it: Noor looks after Finn."""
    library_8(path)
    with mock.patch.multiple(schema, VERSION=9, LATER={v: sql for v, sql in schema.LATER.items() if v <= 9}):
        conn = sqlite3.connect(str(path), isolation_level=None)
        with schema.step(conn):
            schema.add(conn, 8)
    fill(conn, 'people', {'id': 5, 'name': 'Finn', 'role': 'child'})
    fill(conn, 'kids', {'person': 5, 'language': 'nl', 'school': 45})
    fill(conn, 'guardians', {'child': 5, 'person': 2})
    conn.close()
    return path


def library_10(path):
    """The same as the second trial of Kids made it: Finn asked for something."""
    library_9(path)
    with mock.patch.multiple(schema, VERSION=10, LATER={v: sql for v, sql in schema.LATER.items() if v <= 10}):
        conn = sqlite3.connect(str(path), isolation_level=None)
        with schema.step(conn):
            schema.add(conn, 9)
    fill(conn, 'requests', {'person': 5, 'kind': 'subject', 'subject': 'sea', 'made': ago(days=1)})
    fill(conn, 'subscriptions', {'person': 5, 'channel': 'UCall'})
    conn.close()
    return path


def library_11(path):
    """The same as 3.1.0 made it: Noor looks first at what comes for Finn."""
    library_10(path)
    with mock.patch.multiple(schema, VERSION=11, LATER={v: sql for v, sql in schema.LATER.items() if v <= 11}):
        conn = sqlite3.connect(str(path), isolation_level=None)
        with schema.step(conn):
            schema.add(conn, 10)
    conn.execute('UPDATE subscriptions SET look_first = 1 WHERE person = 5')
    conn.close()
    return path


def library_12(path):
    """The same as 3.2.0 made it: Finn has a channel of its own."""
    library_11(path)
    with mock.patch.multiple(schema, VERSION=12, LATER={v: sql for v, sql in schema.LATER.items() if v <= 12}):
        conn = sqlite3.connect(str(path), isolation_level=None)
        with schema.step(conn):
            schema.add(conn, 11)
    fill(conn, 'shelves', {'person': 5, 'name': 'Trains', 'made': ago(days=1)})
    conn.close()
    return path
