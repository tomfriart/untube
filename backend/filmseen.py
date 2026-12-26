"""How far everybody is in the films and episodes, and which ones they saw. Each keeps only their own."""
from datetime import timedelta

import schema

SEEN = .9  # so much of it, and the rest is the names at the end
STARTED, SHORT = 30, .05  # seconds, or so much of something short, before it counts as begun
STAYS = timedelta(days=120)  # that something waits to be continued
ORDER = 'v.season IS NULL, v.season = 0, v.season, v.part, v.episode'
HERE = "v.gone = ''"


def _number(n):
    return isinstance(n, (int, float)) and not isinstance(n, bool)


def save(conn, person, video, time, duration, now):
    """Remembers where somebody is, in seconds."""
    if not (_number(time) and _number(duration) and 0 < duration < 1e6 and 0 <= time <= duration + 5):
        raise ValueError('This is no place in a film.')
    done = time >= duration * SEEN
    with schema.step(conn):
        if not conn.execute('SELECT 1 FROM film_videos WHERE id = ?', (video,)).fetchone():
            raise LookupError(video)
        begun = conn.execute('SELECT time FROM film_progress WHERE person = ? AND video = ?', (person, video)).fetchone()
        if not done and time < min(STARTED, duration * SHORT) and not (begun and begun['time']):
            return
        conn.execute("""INSERT INTO film_progress (person, video, time, duration, seen, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (person, video)
            DO UPDATE SET time = excluded.time, duration = excluded.duration, seen = coalesce(nullif(excluded.seen, ''), seen), at = excluded.at, quiet = 0""",
                     (person, video, 0 if done else round(time, 1), round(duration, 1), now.isoformat() if done else '', now.isoformat()))


def mark(conn, person, videos, on, now):
    """Seen, or not seen at all, by hand."""
    if not (isinstance(videos, list) and 0 < len(videos) <= 5000 and all(isinstance(v, str) for v in videos) and isinstance(on, bool)):
        raise ValueError('Say which ones, and whether they are seen.')
    with schema.step(conn):
        if on:
            conn.executemany("""INSERT INTO film_progress (person, video, seen, at) SELECT ?, id, ?, ? FROM film_videos WHERE id = ?
                ON CONFLICT (person, video) DO UPDATE SET time = 0, seen = excluded.seen, at = excluded.at, quiet = 0""", [(person, now.isoformat(), now.isoformat(), v) for v in videos])
        else:
            conn.executemany('DELETE FROM film_progress WHERE person = ? AND video = ?', [(person, v) for v in videos])


def leave_out(conn, person, film):
    """Not among what waits to be continued, until it is played again. False when it was not there."""
    with schema.step(conn):
        return conn.execute('UPDATE film_progress SET quiet = 1 WHERE person = ? AND video IN (SELECT id FROM film_videos WHERE film = ?)', (person, film)).rowcount > 0


def following(conn, video):
    """The next episode, part or song after this one, or None. After the last season come no specials."""
    all_, now = conn.execute(f'SELECT v.* FROM film_videos v WHERE v.film = ? AND ({HERE} OR v.id = ?) ORDER BY {ORDER}', (video['film'], video['id'])).fetchall(), None
    for v in all_:
        if now and (v['season'] and now['season'] or (v['season'], v['part']) == (now['season'], now['part'])):
            return v
        if v['id'] == video['id']:
            now = v
    return None


def going(conn, person, now, where='1', args=(), most=24):
    """[(video, time, duration)] to continue with, the last one first. Of a film or series only one."""
    found, had = [], set()
    for r in conn.execute(f"""SELECT v.*, p.time, p.duration, p.quiet FROM film_progress p JOIN film_videos v ON v.id = p.video AND {HERE} JOIN films f ON f.id = v.film
            WHERE p.person = ? AND p.at > ? AND {where} ORDER BY p.at DESC, v.season IS NULL DESC, v.season = 0 DESC, v.season DESC, v.part DESC, v.episode DESC""", (person, (now - STAYS).isoformat(), *args)).fetchall():
        if r['film'] in had:
            continue
        had.add(r['film'])
        if r['quiet']:
            continue
        if r['time']:
            found.append((r, r['time'], r['duration']))
        elif after := following(conn, r):
            place = of(conn, person, after['id'])
            found.append((after, place['time'], place['duration']))
        if len(found) == most:
            break
    return found


def of(conn, person, video):
    r = conn.execute('SELECT time, duration FROM film_progress WHERE person = ? AND video = ?', (person, video)).fetchone()
    return {'time': r['time'], 'duration': r['duration']} if r else {'time': 0, 'duration': 0}
