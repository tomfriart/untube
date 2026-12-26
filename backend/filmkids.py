"""Which films and series a child was given, and how they stand on its screen: under Films and under TV.

Nothing is there until a grown-up picked it. How long the child may watch is in kids.py, as for every video.
"""
import json
import os
from datetime import timezone
from pathlib import Path
from urllib.parse import quote

import filmfile
import filmseen
import schema

FILMS, TV = 'cinema-films', 'cinema-tv'  # stand where the id of a channel stands; one series is cinema-tv-<number>
GOING = 3  # so many that it was watching stand among all videos
HERE = filmseen.HERE
EPISODE = {'en': 'Episode {}', 'nl': 'Aflevering {}'}
_THEIRS = 'v.film IN (SELECT film FROM kid_films WHERE child = ?)'


# ── What it was given ──

def give(conn, child, film, on):
    """One film, or a whole series. LookupError: there is no such one."""
    with schema.step(conn):
        if not conn.execute('SELECT 1 FROM films WHERE id = ?', (film,)).fetchone():
            raise LookupError(film)
        if on:
            conn.execute('INSERT OR IGNORE INTO kid_films (child, film, at) VALUES (?,?,?)', (child, film, schema.now()))
        else:
            conn.execute('DELETE FROM kid_films WHERE child = ? AND film = ?', (child, film))


def given(conn, child):
    return {r[0] for r in conn.execute('SELECT film FROM kid_films WHERE child = ?', (child,))}


def theirs(conn, child, video):
    """This film or episode, when the child has it."""
    return conn.execute(f'SELECT v.* FROM film_videos v WHERE v.id = ? AND {HERE} AND {_THEIRS}', (video, child)).fetchone()


def star(conn, child, video, on):
    """A favourite is the film, or the series as a whole. LookupError: the child does not have it."""
    with schema.step(conn):
        v = theirs(conn, child, video)
        if not v:
            raise LookupError(video)
        conn.execute('UPDATE kid_films SET star = ? WHERE child = ? AND film = ?', (int(on), child, v['film']))


def grown(conn, child):
    conn.execute('DELETE FROM kid_films WHERE child = ?', (child,))


def lengths(conn, media):
    """How long everything is that a child was given: in the evening only what is short stands there."""
    for v in conn.execute(f'SELECT v.id, v.path FROM film_videos v WHERE v.seconds = 0 AND {HERE} AND v.film IN (SELECT film FROM kid_films)').fetchall():
        info = filmfile.probe(Path(media) / os.fsdecode(v['path']))
        with schema.step(conn):
            conn.execute('UPDATE film_videos SET seconds = ? WHERE id = ?', (round(info['duration']) if info and info['duration'] else -1, v['id']))


def mark(conn, child):
    """Is another one when what the child sees of it is."""
    return [*conn.execute('SELECT COUNT(*), MAX(at), SUM(star) FROM kid_films WHERE child = ?', (child,)).fetchone(), conn.execute(f'SELECT COUNT(*) FROM film_videos v WHERE {HERE} AND {_THEIRS}', (child,)).fetchone()[0]]


# ── On its screen ──

def _name(f, language):
    return json.loads(f['says']).get('title', {}).get(language) or f['title'] or f['name']


def _episode(v, language):
    return json.loads(v['says']).get('title') or v['name'] or EPISODE[language].format(f"{v['episode']} & {v['until']}" if v['until'] > v['episode'] else v['episode'])


def _where(videos):
    """At which one the child is: what it is in the middle of, or else the one after the last it saw."""
    touched = [v for v in videos if v['at']]
    if not touched:
        return 0
    last = max(touched, key=lambda v: (v['at'], videos.index(v)))
    at = videos.index(last)
    if last['time']:
        return at
    fresh = [i for i, v in enumerate(videos) if not v['seen']]
    return next((i for i in fresh if i > at), fresh[0] if fresh else 0)


def _all(conn, child, more='', args=()):
    """{film: its videos, in order, with how far the child is}"""
    found = {}
    for v in conn.execute(f"""SELECT v.*, coalesce(p.time, 0) AS time, coalesce(p.duration, 0) AS duration, coalesce(p.seen, '') AS seen, coalesce(p.at, '') AS at
            FROM film_videos v LEFT JOIN film_progress p ON p.video = v.id AND p.person = ? WHERE {HERE} AND {_THEIRS} {more} ORDER BY {filmseen.ORDER}""", (child, child, *args)).fetchall():
        found.setdefault(v['film'], []).append(v)
    return found


def _long(v, f=None):
    """In seconds; 0 is not known."""
    minutes = json.loads(v['says']).get('minutes') or (json.loads(f['says']).get('minutes') if f and f['kind'] == 'film' else 0) or 0
    return v['duration'] or max(0, v['seconds']) or minutes * 60


def _card(v, title, f, star, channel, picture):
    return {'id': v['id'], 'title': title, 'channel': channel, 'film': True, 'time': v['time'], 'duration': _long(v, f), 'star': bool(star), 'picture': picture}


def titles(conn, child, language):
    """[(place, to go, card)] of every film and every series, as they stand under Films and TV: what it is in the middle of, what it did not see, and what it saw."""
    all_, found = _all(conn, child), []
    for f in conn.execute('SELECT f.*, k.at AS given, k.star FROM kid_films k JOIN films f ON f.id = k.film WHERE k.child = ?', (child,)).fetchall():
        videos = all_.get(f['id'])
        if not videos:
            continue
        last, seen, picture = max(v['at'] for v in videos), all(v['seen'] for v in videos if v['season'] != 0), f"/api/kids/films/{f['id']}/picture"
        begun = any(v['time'] for v in videos) or bool(last) and not seen
        place = (0, _later(last)) if begun else (2, last) if last else (1, _later(f['given']))
        if f['kind'] == 'film':
            v = videos[_where(videos)]
            card = _card(v, _name(f, language), f, f['star'], FILMS, picture)
            found.append((place, 0 if v['time'] else card['duration'] or float('inf'), card))
        else:
            found.append((place, 0, {'id': f"{TV}-{f['id']}", 'title': _name(f, language), 'channel': TV, 'series': True, 'many': len(videos), 'time': 0, 'duration': 0, 'star': bool(f['star']), 'picture': picture}))
    return sorted(found, key=lambda t: t[0])


def episodes(conn, child, film, language):
    """[(place, to go, card)] of a series: where the child is, what comes after it, and then those before it."""
    f = conn.execute("SELECT f.*, k.star FROM kid_films k JOIN films f ON f.id = k.film WHERE k.child = ? AND f.id = ? AND f.kind = 'series'", (child, film)).fetchone()
    videos = _all(conn, child, 'AND v.film = ?', (film,)).get(film) if f else None
    if not videos:
        return []
    at, name = _where(videos), _name(f, language)
    cards = [{**_card(v, _episode(v, language), f, f['star'], TV, f"/api/kids/episodes/{quote(v['id'])}/picture"), 'of': name} for v in videos[at:] + videos[:at]]
    return [((0, i), 0 if c['time'] else c['duration'] or float('inf'), c) for i, c in enumerate(cards)]


def going(conn, child, now, language):
    """[(moment, to go, card)] of the few that it was watching last: they go on with a tap, among all its videos."""
    found = []
    for v, time, duration in filmseen.going(conn, child, now.astimezone(timezone.utc), _THEIRS, (child,), GOING):
        f = conn.execute('SELECT f.*, k.star FROM films f JOIN kid_films k ON k.film = f.id AND k.child = ? WHERE f.id = ?', (child, v['film'])).fetchone()
        v = {**dict(v), 'time': time, 'duration': duration}
        name, film = _name(f, language), f['kind'] == 'film'
        card = _card(v, name if film else f'{name}: {_episode(v, language)}', f, f['star'], FILMS if film else TV, f"/api/kids/films/{f['id']}/picture" if film else f"/api/kids/episodes/{quote(v['id'])}/picture")
        last = conn.execute('SELECT MAX(p.at) FROM film_progress p JOIN film_videos v ON v.id = p.video WHERE p.person = ? AND v.film = ?', (child, f['id'])).fetchone()[0]
        found.append((last, (card['duration'] - time) if card['duration'] else float('inf'), card))
    return found


def watched(conn, child, since):
    """What it watched since then, for who looks after it, the last first."""
    return [{'id': r['video'], 'title': _name(r, '') if r['kind'] == 'film' else f"{_name(r, '')}: {_episode({**dict(r), 'says': r['its'], 'name': r['called']}, 'en')}", 'at': r['at'], 'time': r['duration'] if r['seen'] and not r['time'] else r['time'], 'duration': r['duration'], 'film': True}
            for r in conn.execute("""SELECT f.*, v.id AS video, v.says AS its, v.name AS called, v.episode, v.until, p.at, p.time, p.duration, p.seen FROM film_progress p JOIN film_videos v ON v.id = p.video JOIN films f ON f.id = v.film
                WHERE p.person = ? AND p.at > ? ORDER BY p.at DESC LIMIT 100""", (child, since)).fetchall()]


def under(conn, child, where, language):
    """[(place, to go, card)] of what stands under Films, under TV, or in one series."""
    if where in (FILMS, TV):
        return [t for t in titles(conn, child, language) if t[2]['channel'] == where]
    number = where[len(TV) + 1:]
    return episodes(conn, child, int(number), language) if number.isascii() and number.isdecimal() else []


def channels(conn, child):
    """Films and TV, when there is something in them."""
    many = dict(conn.execute(f"SELECT f.kind, COUNT(*) FROM kid_films k JOIN films f ON f.id = k.film WHERE k.child = ? AND EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND {HERE}) GROUP BY f.kind", (child,)).fetchall())
    return [{'id': i, 'name': name, 'picture': '', 'drawing': drawing, 'tint': tint, 'videos': many[kind]} for kind, i, name, drawing, tint in (('film', FILMS, 'Films', 'films', 5), ('series', TV, 'TV', 'tv', 1)) if many.get(kind)]


def _later(moment):
    """Sorts later moments first."""
    return tuple(-ord(c) for c in moment)
