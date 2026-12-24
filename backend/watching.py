"""What someone watched: their place in a video, what they saw, Watch Later, and time spent."""
from datetime import date, datetime, timedelta, timezone

import library
import schema


# ── The place in a video ──

def times(conn, person):
    return {r[0]: r[1] for r in conn.execute('SELECT video_id, time FROM watch_progress WHERE person = ?', (person,))}


def set_time(conn, person, vid, seconds):
    """Remembers the place in a video; 0 or less forgets it."""
    if seconds <= 0:
        return forget_time(conn, person, [vid])
    with schema.step(conn):
        conn.execute('INSERT OR REPLACE INTO watch_progress (person, video_id, time, updated_at) VALUES (?,?,?,?)',
                     (person, vid, seconds, schema.now()))


def forget_time(conn, person, vids):
    with schema.step(conn):
        conn.executemany('DELETE FROM watch_progress WHERE person = ? AND video_id = ?', [(person, v) for v in vids])


def import_times(conn, person, found):
    """Takes over places from an export, where there is none yet. Returns how many it was given."""
    with schema.step(conn):
        conn.executemany('INSERT OR IGNORE INTO watch_progress (person, video_id, time) VALUES (?,?,?)',
                         [(person, vid, seconds) for vid, seconds in found.items()])
    return len(found)


def open_now(conn, person, minutes=10):
    """What someone watched in the last minutes."""
    before = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()
    return [r[0] for r in conn.execute('SELECT video_id FROM watch_progress WHERE person = ? AND updated_at > ? ORDER BY video_id', (person, before))]


def recently(conn, vid, minutes=10):
    """Whether anybody watched this in the last minutes."""
    row = conn.execute('SELECT MAX(updated_at) FROM watch_progress WHERE video_id = ?', (vid,)).fetchone()
    try:
        when = datetime.fromisoformat(row[0] or '')
    except ValueError:
        return False
    when = when if when.tzinfo else when.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - when < timedelta(minutes=minutes)


# ── Seen, and Watch Later ──

def saw(conn, person, *vids):
    with schema.step(conn):
        conn.executemany('INSERT OR IGNORE INTO seen_videos (person, video_id) VALUES (?,?)', [(person, v) for v in vids])


def clean(conn):
    """Forgets "seen" of videos that are no longer there; returns how many."""
    with schema.step(conn):
        return conn.execute('DELETE FROM seen_videos WHERE video_id NOT IN (SELECT id FROM videos)').rowcount


def later(conn, person, vid, bucket):
    """Puts a video in Watch Later; False when it is not in this person's list."""
    with schema.step(conn):
        if not library.video(conn, person, vid):
            return False
        conn.execute('INSERT OR REPLACE INTO watch_later (person, video_id, bucket, scheduled_at) VALUES (?,?,?,?)',
                     (person, vid, bucket, schema.now()))
    return True


def not_later(conn, person, vid):
    with schema.step(conn):
        conn.execute('DELETE FROM watch_later WHERE person = ? AND video_id = ?', (person, vid))


# ── Time spent ──

def add_seconds(conn, person, n, day=None):
    with schema.step(conn):
        conn.execute('INSERT INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?) '
                     'ON CONFLICT(person, date) DO UPDATE SET seconds_watched = seconds_watched + excluded.seconds_watched',
                     (person, (day or date.today()).isoformat(), int(n)))


def stats(conn, person):
    today = date.today()
    week, month = today - timedelta(days=today.weekday()), today.replace(day=1)
    row = conn.execute(
        'SELECT COALESCE(SUM(CASE WHEN date = ? THEN seconds_watched END), 0), COALESCE(SUM(CASE WHEN date >= ? THEN seconds_watched END), 0),'
        ' COALESCE(SUM(CASE WHEN date >= ? THEN seconds_watched END), 0), COALESCE(SUM(seconds_watched), 0) FROM watch_stats WHERE person = ?',
        (today.isoformat(), week.isoformat(), month.isoformat(), person)).fetchone()
    return dict(zip(('today', 'this_week', 'this_month', 'all_time'), row))
