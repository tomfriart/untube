"""Where the intro and the ending of the episodes are. In the background, one file at a time: a file has to be read for it, and there are thousands. What somebody watches goes first, the rest has the night."""
import logging
import re
import threading
import time
from datetime import timedelta, timezone

import filmcare
import filmfile
import filmsame
import filmstream
import schema

logger = logging.getLogger('app')
HEAD, TAIL = 600, 420  # seconds at the beginning and the end that are listened to, at most half of it
LONGEST = 180  # an intro
HOURS = range(1, 6)  # of the night, on the clock of the server
WATCHED = timedelta(days=30)
MOST, NEAR = 24, 3  # episodes of a season in one go; and of those that were done, to compare a new one with
LAST = 8  # seconds: less than this after an ending is nothing
SHARE = 3  # one in so many has to have it: a tune that comes back once or twice is none
GONE = 20  # files in a row that are not there: the folder is away

OPENS = re.compile(r'(the )?(intro(duction)?|opening( (credits|titles?|theme|song))?|op|main titles?|title sequence|theme( song)?)', re.I)
CLOSES = re.compile(r'(the )?(end(ing)?( (credits|titles?|theme|song))?|closing( (credits|titles?|theme|song))?|credits|outro|ed)', re.I)
MISSING = """FROM film_videos v JOIN films f ON f.id = v.film AND f.kind = 'series' LEFT JOIN film_parts p ON p.video = v.id AND p.size = v.size AND p.changed = v.changed
    WHERE v.gone = '' AND v.season IS NOT 0"""
_busy = threading.Lock()


def named(chapters, duration):
    """The intro and the ending as the chapters of a file say, each (from, to) or None."""
    out = [None, None]
    for c, after in zip(chapters, [*[c['time'] for c in chapters[1:]], duration]):
        name, begin = c['label'].strip(), c['time']
        if out[0] is None and OPENS.fullmatch(name) and begin < duration / 2 and 5 <= after - begin <= LONGEST:
            out[0] = begin, after
        if CLOSES.fullmatch(name) and begin > duration / 2 and after - begin >= 5:
            out[1] = begin, after
    return tuple(out)


def of(conn, video):
    """What was found in an episode, as long as its file is the same."""
    r = conn.execute('SELECT p.* FROM film_parts p JOIN film_videos v ON v.id = p.video AND v.size = p.size AND v.changed = p.changed WHERE v.id = ?', (video,)).fetchone()
    return [{'kind': kind, 'from': r[a], 'to': r[b]} for kind, a, b in (('intro', 'intro_from', 'intro_to'), ('ending', 'end_from', 'end_to')) if r[b]] if r else []


def skips(conn, video, info):
    """What the player can skip in a film or episode, the first one first. What its chapters say goes before what was heard."""
    out = {s['kind']: s for s in of(conn, video)}
    for kind, said in zip(('intro', 'ending'), named(info['chapters'], info['duration'])):
        if said:
            out[kind] = {'kind': kind, 'from': said[0], 'to': said[1]}
    return sorted(out.values(), key=lambda s: s['from'])


def unknown(conn, video):
    """Whether this episode still has to be looked at."""
    return _wanted(conn) and conn.execute(f'SELECT 1 {MISSING} AND p.video IS NULL AND v.id = ?', (video,)).fetchone() is not None


def count(conn):
    """(done, all of them)"""
    r = conn.execute(f'SELECT count(p.video) AS done, count(*) AS n {MISSING}').fetchone()
    return r['done'], r['n']


def _next(conn, now, gone, every=False):
    """(new ones, some of the same season that were done before, whether only `every` makes it go now), or None when there is nothing to do at this hour. `every`: whatever the hour."""
    marks = ','.join('?' * len(gone))
    group = conn.execute(f"""SELECT v.film, v.season, v.part, max(w.at) AS watched, max(v.added) AS added {MISSING.replace('WHERE', 'LEFT JOIN (SELECT o.film, o.season, o.part, max(s.at) AS at FROM film_progress s JOIN film_videos o ON o.id = s.video WHERE s.at > ? GROUP BY 1, 2, 3) w ON w.film = v.film AND w.season IS v.season AND w.part = v.part WHERE')}
        AND p.video IS NULL AND v.id NOT IN ({marks}) GROUP BY v.film, v.season, v.part ORDER BY watched IS NULL, watched DESC, added DESC, v.film, v.season LIMIT 1""",
                         ((now - WATCHED).astimezone(timezone.utc).isoformat(), *gone)).fetchone()
    waits = group is not None and not group['watched'] and now.hour not in HOURS
    if group is None or waits and not every:
        return None
    all_ = conn.execute(f'SELECT v.*, p.video AS done {MISSING} AND v.film = ? AND v.season IS ? AND v.part = ? ORDER BY v.episode, v.name', (group['film'], group['season'], group['part'])).fetchall()
    new = [v for v in all_ if not v['done'] and v['id'] not in gone][:MOST]
    at = all_.index(new[0])
    return new, sorted((v for v in all_ if v['done']), key=lambda v: abs(all_.index(v) - at))[:NEAR], waits


def _wanted(conn):
    return filmcare.conf(conn)['intros']


def _hear(media, v):
    """(length, pattern of the beginning, where the last part begins, pattern of that), or None when it can not be read."""
    path = media / v['path'].decode('utf-8', 'surrogateescape')
    info = filmfile.probe(path)
    if not info or not info['duration']:
        return None
    long = info['duration']
    last = max(long / 2, long - TAIL)
    try:
        return long, filmsame.prints(path, 0, min(HEAD, long / 2)), last, filmsame.prints(path, last, long - last)
    except OSError:
        return None


def _enough(found):
    """What only a few of them have is no intro."""
    return found if sum(map(bool, found)) * SHARE >= len(found) else [None] * len(found)


def _look(conn, media, new, near, asked, now, gone):
    """One season, or a part of it. False when it was turned off meanwhile, or stopped while it only goes because somebody asked."""
    heard, rows = [], []
    for v in [*new, *near]:
        while filmstream.converts():
            time.sleep(10)
        c = filmcare.conf(conn)
        if not c['intros'] or asked and not c['intros_all']:
            return False
        if not (media / v['path'].decode('utf-8', 'surrogateescape')).exists():
            gone.add(v['id'])
            if len(gone) >= GONE:
                break
            continue
        rows.append(v)
        heard.append(_hear(media, v))
    known = [h for h in heard if h]
    heads, tails = iter(_enough(filmsame.parts([h[1] for h in known], LONGEST))), iter(_enough(filmsame.parts([h[3] for h in known], TAIL - LAST)))
    with schema.step(conn):
        for v, h in zip(rows, heard):
            intro, end = (next(heads), next(tails)) if h else (None, None)
            if end:
                begin, stop = h[2] + end[0], h[2] + end[1]
                end = begin, h[0] if h[0] - stop < LAST else stop
            if intro and intro[0] < 2:
                intro = 0, intro[1]
            if not conn.execute('SELECT 1 FROM film_videos WHERE id = ? AND size = ? AND changed = ?', (v['id'], v['size'], v['changed'])).fetchone():
                continue  # replaced or gone while it was read
            if v in near:  # what it had stays; what the new ones made clear comes with it
                conn.execute('UPDATE film_parts SET intro_from = ?, intro_to = ? WHERE video = ? AND intro_to = 0', (*(intro or (0, 0)), v['id']))
                conn.execute('UPDATE film_parts SET end_from = ?, end_to = ? WHERE video = ? AND end_to = 0', (*(end or (0, 0)), v['id']))
            else:
                conn.execute('INSERT OR REPLACE INTO film_parts (video, size, changed, intro_from, intro_to, end_from, end_to, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                             (v['id'], v['size'], v['changed'], *(intro or (0, 0)), *(end or (0, 0)), now.astimezone(timezone.utc).isoformat()))
    return True


def work(conn, media, clock):
    """All there is to do at this hour. `clock`: gives the time here, with its zone."""
    gone = set()
    while (c := filmcare.conf(conn))['intros'] and len(gone) < GONE:
        what = _next(conn, clock(), gone, c['intros_all'])
        if not what and c['intros_all']:
            filmcare.save(conn, intros_all=False)  # ready
        if not what or not _look(conn, media, *what, clock(), gone):
            break


def busy():
    return _busy.locked()


def start(connect, media):
    """In the background. False when it is busy already."""
    if not _busy.acquire(blocking=False):
        return False

    def run():
        try:
            work(connect(), media, filmcare.here)
        except Exception as e:
            logger.error(f'Looking for intros stopped: {type(e).__name__}')
        finally:
            _busy.release()
    threading.Thread(target=run, daemon=True, name='intros').start()
    return True
