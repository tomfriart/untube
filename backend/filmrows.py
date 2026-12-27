"""What stands on the pages of Cinema: what one was watching, what is new, and what one could see."""
import hashlib
import json
import random
from datetime import timedelta

import filmlist
import filmnames
import filmseen

HERE = filmseen.HERE
NEW, ROW, KINDS, FOUND = timedelta(days=30), 24, 14, 60
SHORT = 90  # minutes
# The specials do not count for whether somebody saw a series.
LIST = f"""SELECT f.*, max(v.added) AS newest, min(v.added) AS oldest, count(*) AS videos, count(DISTINCT CASE WHEN v.season > 0 THEN v.season END) AS seasons, max(v.quality) AS quality,
    sum(v.season IS NOT 0 AND coalesce(p.seen, '') = '') AS unseen, coalesce(max(p.time), 0) > 0 AS going, coalesce(max(p.seen), '') != '' AS some
    FROM films f JOIN film_videos v ON v.film = f.id AND {HERE} LEFT JOIN film_progress p ON p.video = v.id AND p.person = ?"""


def names(r):
    """All that it is called; the first is how it is shown."""
    return list(dict.fromkeys(n for n in (r['title'], r['name'], *json.loads(r['says']).get('title', {}).values()) if n))


def title(r):
    says, (shown, *also) = json.loads(r['says']), names(r)
    return {'id': r['id'], 'kind': r['kind'], 'title': shown, 'also': also, 'year': says.get('from') or r['year'], 'age': r['age'], 'poster': r['poster'], 'backdrop': r['backdrop'], 'genres': says.get('genres', []),
            'minutes': says.get('minutes'), 'added': r['newest'], 'videos': r['videos'], 'seasons': r['seasons'], 'folder': r['folder'], 'quality': max(r['quality'], 0),
            # How many of it one did not see, whether one saw all of it, and whether one is in the middle of it.
            'left': r['unseen'], 'seen': bool(r['some'] and not r['unseen']), 'begun': bool(r['going'] or r['some'] and r['unseen']),
            **({'to': says.get('to'), 'ended': says.get('ended', False)} if r['kind'] == 'series' else {})}


def titles(conn, person, where='1', args=(), end=''):
    return conn.execute(f'{LIST} WHERE {where} GROUP BY f.id {end}', (person, *args)).fetchall()


def video(v, language='en'):
    """An episode, a part or a song. Its text is in `language` when somebody wrote it."""
    says = json.loads(v['says'])
    return {'id': v['id'], 'season': v['season'], 'part': v['part'], 'episode': v['episode'], 'until': v['until'], 'title': says.get('title') or v['name'], 'text': says.get(language) or says.get('text', ''), 'date': says.get('date', ''), 'minutes': says.get('minutes'),
            'still': f"{v['id']}.{v['changed']}"}


def _of(conn, ids):
    marks = ','.join('?' * len(ids))
    return {r['id']: r for r in conn.execute(f'SELECT * FROM films WHERE id IN ({marks})', (*ids,))}


def _cards(conn, found):
    """What plays at once with a tap: [(video, time, duration)]"""
    films, cards = _of(conn, [v['film'] for v, *_ in found]), []
    for v, time, duration in found:
        f, card = films[v['film']], video(v)
        says = json.loads(f['says'])
        cards.append({**{k: card[k] for k in ('id', 'season', 'part', 'episode', 'until', 'title', 'still')}, 'of': f['id'], 'kind': f['kind'], 'name': f['title'] or f['name'], 'year': says.get('from') or f['year'], 'folder': f['folder'],
                      'poster': f['poster'], 'backdrop': f['backdrop'], 'time': time, 'duration': duration or (card['minutes'] or (says.get('minutes') if f['kind'] == 'film' else 0) or 0) * 60,
                      **({'title': card['title'] or f['title'] or f['name']} if f['kind'] == 'film' and not v['episode'] else {})})
    return cards


def one(conn, video):
    """A film or episode, whoever watches it; None when it is not there."""
    found = conn.execute(f'SELECT v.* FROM film_videos v WHERE v.id = ? AND {HERE}', (video,)).fetchone()
    return _cards(conn, [(found, 0, 0)])[0] if found else None


def in_list(conn, person, playlist):
    """The films and episodes of a playlist, as the lists of videos show one: [(position, when it was put there, video)]"""
    found = conn.execute(f"""SELECT v.*, x.position, x.added_at, coalesce(p.time, 0) AS time, coalesce(p.duration, 0) AS duration, coalesce(p.seen, '') != '' AS saw FROM playlist_films x JOIN playlists l ON l.id = x.playlist AND l.person = ?
        JOIN film_videos v ON v.id = x.film AND {HERE} LEFT JOIN film_progress p ON p.video = v.id AND p.person = l.person WHERE x.playlist = ?""", (person, playlist)).fetchall()
    rows = []
    for v, card in zip(found, _cards(conn, [(v, v['time'], v['duration']) for v in found])):
        series = card['kind'] == 'series'
        rows.append((v['position'], v['added_at'], {'id': v['id'], 'title': ': '.join(filter(None, (card['name'], card['title']))) if series else card['name'], 'channel_id': '', 'channel_name': card['name'] if series else '', 'duration': card['duration'], 'view_count': 0, 'upload_date': '', 'downloaded_at': '', 'height': 0,
                                                     'ghost': False, 'there': False, 'time': card['time'], 'watched': bool(v['saw']) and not card['time'], 'fresh': False, 'later': False, 'film': card}))
    return rows


def _fresh(conn, person, now, where, args):
    """New episodes that somebody did not see yet, together for each series."""
    new = {}
    for v in conn.execute(f"""SELECT v.film, v.season, v.episode, v.until FROM film_videos v JOIN films f ON f.id = v.film LEFT JOIN film_progress p ON p.video = v.id AND p.person = ?
            WHERE {HERE} AND v.added > ? AND coalesce(p.seen, '') = '' AND f.kind = 'series' AND {where} ORDER BY v.added DESC""", (person, (now - NEW).isoformat(), *args)):
        new.setdefault(v['film'], []).append(v)
    new = dict(list(new.items())[:ROW])
    marks, whole = ','.join('?' * len(new)), {}
    for r in conn.execute(f'SELECT v.film, v.season, count(*) AS n FROM film_videos v WHERE {HERE} AND v.film IN ({marks}) GROUP BY v.film, v.season', (*new,)):
        whole[r['film'], r['season']] = r['n']
    films, rows = _of(conn, list(new)), []
    for n, those in new.items():
        seasons = {}
        for v in those:
            seasons.setdefault(v['season'], []).append(v)
        f = films[n]
        rows.append({'id': n, 'title': f['title'] or f['name'], 'folder': f['folder'], 'poster': f['poster'], 'backdrop': f['backdrop'], 'new': len(those),
                     'seasons': [{'season': s, 'from': min(v['episode'] for v in vs), 'to': max(max(v['until'], v['episode']) for v in vs), 'all': len(vs) == whole[n, s]} for s, vs in sorted(seasons.items(), key=lambda x: (not x[0], x[0] or 0))]})
    return rows


def _newest(conn, folder):
    return _cards(conn, [(v, 0, 0) for v in conn.execute(f'SELECT v.* FROM film_videos v JOIN films f ON f.id = v.film WHERE {HERE} AND f.folder = ? ORDER BY v.added DESC, f.name, v.episode LIMIT ?', (folder, ROW)).fetchall()])


def _folder(conn, person, now, place):
    """What is new in a folder with a place of its own."""
    kind, folder = conn.execute('SELECT kind FROM film_folders WHERE name = ?', (place['folder'],)).fetchone()['kind'], place['folder']
    many = conn.execute(f'SELECT count(DISTINCT v.film) AS titles, count(*) AS videos FROM film_videos v JOIN films f ON f.id = v.film WHERE {HERE} AND f.folder = ?', (folder,)).fetchone()
    shows = {'films': 'titles', 'series': 'episodes'}.get(kind, 'videos')
    items = [title(r) for r in titles(conn, person, 'f.folder = ?', (folder,), f'ORDER BY newest DESC LIMIT {ROW}')] if shows == 'titles' else _fresh(conn, person, now, 'f.folder = ?', (folder,)) if shows == 'episodes' else _newest(conn, folder)
    return {'is': 'folder', 'folder': folder, 'name': place['name'], 'shows': shows, 'items': items, 'many': dict(many)}


def _short(all_, now):
    """Films for an evening that is short, others every day."""
    day = now.date().isoformat()
    return sorted((t for t in all_ if t['minutes'] and t['minutes'] < SHORT and t['left'] and not t['begun']), key=lambda t: hashlib.md5(f"{day} {t['id']}".encode()).digest())[:ROW]


def _genres(all_):
    """The largest ones, each with a picture that no other has."""
    of = {}
    for t in all_:
        for name in t['genres']:
            of.setdefault(name, []).append(t)
    rows, used = [], set()
    for name, those in sorted(of.items(), key=lambda x: (-len(x[1]), x[0]))[:KINDS]:
        picture = next((p for t in those if (p := t['backdrop'] or t['poster']) and p not in used), '')
        used.add(picture)
        rows.append({'name': name, 'many': len(those), 'picture': picture})
    return rows


def _others(conn):
    """The condition for what is in no folder with a place of its own."""
    own = [p['folder'] for p in filmlist.places(conn)]
    return f"f.folder NOT IN ({','.join('?' * len(own))})", (*own,)


def home(conn, person, now, tab):
    places, (others, own) = filmlist.places(conn), _others(conn)
    kind = {'films': 'film', 'series': 'series'}.get(tab)
    where, args = (f'{others} AND f.kind = ?', (*own, kind)) if kind else ('1', ())
    many = {r['kind']: r['n'] for r in conn.execute(f'SELECT f.kind, count(DISTINCT f.id) AS n FROM films f JOIN film_videos v ON v.film = f.id AND {HERE} WHERE {others} GROUP BY f.kind', own)}
    rows, genres = [], []
    if tab != 'films':
        rows.append({'is': 'episodes', 'shows': 'episodes', 'items': _fresh(conn, person, now, others, own)})
    if tab == 'films':
        films = sorted((title(r) for r in titles(conn, person, where, args)), key=lambda t: t['added'], reverse=True)
        rows += [{'is': 'films', 'shows': 'titles', 'items': films[:ROW]}, {'is': 'short', 'shows': 'titles', 'items': _short(films, now)}]
        genres = _genres(films)
    elif tab == 'series':
        rows.append({'is': 'series', 'shows': 'titles', 'items': [title(r) for r in titles(conn, person, where, args, f'ORDER BY oldest DESC, f.name LIMIT {ROW}')]})
    else:
        rows.append({'is': 'films', 'shows': 'titles', 'items': [title(r) for r in titles(conn, person, f"{others} AND f.kind = 'film'", own, f'ORDER BY newest DESC LIMIT {ROW}')]})
        rows += [_folder(conn, person, now, p) for p in places]
    return {'going': _cards(conn, filmseen.going(conn, person, now, where, args)), 'rows': [r for r in rows if r['items']], 'genres': genres, 'many': {'films': many.get('film', 0), 'series': many.get('series', 0)}}


def folder(conn, person, now, name):
    """The page of a folder with a place of its own; None when there is none."""
    place = next((p for p in filmlist.places(conn) if p['folder'] == name), None)
    if not place:
        return None
    new, all_ = _folder(conn, person, now, place), sorted(map(title, titles(conn, person, 'f.folder = ?', (name,))), key=lambda t: filmnames.by_name(t['title']))
    return {'going': _cards(conn, filmseen.going(conn, person, now, 'f.folder = ?', (name,))), 'rows': [r for r in (new, {'is': 'all', 'shows': 'titles', 'items': all_[:ROW]}) if r['items']], 'genres': [], 'many': new['many']}


def any_one(conn, person, kind, name=None):
    """Some film or series that somebody did not see, or did when there is no other."""
    others, own = _others(conn)
    all_ = titles(conn, person, *(('f.folder = ?', (name,)) if name else (f'{others} AND f.kind = ?', (*own, kind))))
    fresh = [r for r in all_ if r['unseen'] and not r['going']] or all_
    return title(random.choice(fresh)) if fresh else None


def find(conn, person, q):
    """What has these words in one of its names. Of a folder without seasons also the videos in it. `plays`: what a film consists of."""
    q = filmnames.bare(q).strip()
    if not q:
        return {'titles': [], 'videos': []}
    hits = [(min(0 if n.startswith(q) else 1 if f' {q}' in n else 2 for n in fit), filmnames.by_name(r['title'] or r['name']), r['id']) for r in conn.execute('SELECT id, title, name, says FROM films').fetchall() if (fit := [n for n in map(filmnames.bare, names(r)) if q in n])]
    ids = [n for *_, n in sorted(hits)[:FOUND]]
    marks = ','.join('?' * len(ids))
    got = {r['id']: title(r) for r in titles(conn, person, f'f.id IN ({marks})', ids)}
    for v in conn.execute(f"SELECT v.film, v.id FROM film_videos v JOIN films f ON f.id = v.film AND f.kind = 'film' WHERE {HERE} AND v.film IN ({marks}) ORDER BY {filmseen.ORDER}", ids):
        got[v['film']].setdefault('plays', []).append(v['id'])
    videos = [v for v in conn.execute(f"SELECT v.* FROM film_videos v JOIN films f ON f.id = v.film JOIN film_folders d ON d.name = f.folder WHERE d.kind = 'each' AND {HERE} ORDER BY v.name").fetchall() if q in filmnames.bare(v['name'])]
    return {'titles': [got[n] for n in ids if n in got], 'videos': _cards(conn, [(v, 0, 0) for v in videos[:ROW]])}
