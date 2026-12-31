"""The films and series in the folders of the server, as the database knows them. The folders are only read."""
import hashlib
import os
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

import filmfile
import filmnames
import schema

STAYS = timedelta(days=60)  # that a film is remembered when its file is not there
KINDS = ('films', 'series', 'each')
OF_A_VIDEO = (('film_progress', 'video'), ('film_fits', 'video'), ('film_parts', 'video'), ('playlist_films', 'film'))  # what goes with it when it gets another id


class File(NamedTuple):
    parts: list  # its folders and name, from the folder in /media
    path: bytes
    size: int
    changed: int


class Title(NamedTuple):
    kind: str
    name: str
    year: int | None
    videos: dict  # id: Video
    number: int | None = None  # on themoviedb.org, as its names say


class Video(NamedTuple):
    file: File
    season: int | None = None
    part: str = ''
    episode: int = 0
    until: int = 0
    name: str = ''


# ── What is there ──

def folders(media):
    """The folders that the container was given."""
    try:
        return sorted(e.name for e in os.scandir(media) if e.is_dir() and not e.name.startswith('.'))
    except OSError:
        return []


def text(name):
    """A name that is not in UTF-8 can still be read."""
    return os.fsencode(name).decode('utf-8', 'replace')


def files(media, top, told=lambda done, of: None):
    """([File], whether everything could be read). No links: one can point anywhere. `told` hears how much was looked at of what lies in the folder itself."""
    found, whole, root, done, of = [], True, os.path.join(media, top), 0, 0

    def trouble(_):
        nonlocal whole
        whole = False
    for at, inside, names in os.walk(root, onerror=trouble):
        inside[:] = [d for d in inside if not d.startswith('.')]
        if at == root:
            of = len(inside) + len(names)
        elif os.path.dirname(at) == root:
            told(done, of)
            done += 1
        for name in names:
            if at == root:
                told(done, of)
                done += 1
            if name.startswith('.') or not name.lower().endswith(filmfile.FILMS):
                continue
            path = os.path.join(at, name)
            parts = [text(p) for p in os.path.relpath(path, root).split(os.sep)]
            if os.path.islink(path) or filmnames.extra(parts):
                continue
            try:
                st = os.stat(path)
            except OSError:
                whole = False
                continue
            found.append(File(parts, os.fsencode(os.path.relpath(path, media)), st.st_size, st.st_mtime_ns))
    return found, whole


# ── Which films and series these are ──

def _id(text):
    return 'f' + hashlib.sha1(text if isinstance(text, bytes) else text.encode()).hexdigest()[:20]


def _key(top, kind, name, year):
    return f'{top}/{kind}/{filmnames.plain(name)}/{year or ""}'


def _keys(top, kind, named):
    """What each (name, year, number) is known by. The number only counts when there are two with the same name and year, and another number."""
    numbers = defaultdict(set)
    for name, year, number in named:
        numbers[_key(top, kind, name, year)].add(number)

    def key(name, year, number):
        its = _key(top, kind, name, year)
        return f'{its}/{number}' if number and len(numbers[its] - {None}) > 1 else its
    return key


def _add(titles, key, kind, name, year, number, i, video):
    title = titles.setdefault(key, Title(kind, name, year, {}, number))
    videos = title.videos
    if number and not title.number:
        titles[key] = title._replace(number=number)
    if i not in videos or videos[i].file.size < video.file.size:  # the largest is the best
        videos[i] = video
        titles[key] = titles[key]._replace(name=name)


def _films(titles, top, found):
    beside = defaultdict(list)
    for f in found:
        beside[tuple(f.parts[:-1])].append(filmnames.stem(f.parts[-1]))
    cut = {folder: filmnames.parts_of(stems) for folder, stems in beside.items()}
    named = [(*filmnames.film(f.parts), filmnames.film_number(f.parts)) for f in found]
    known_by = _keys(top, 'film', named)
    for f, (name, year, number) in zip(found, named):
        key, part = known_by(name, year, number), cut[tuple(f.parts[:-1])].get(filmnames.stem(f.parts[-1]), 0)
        _add(titles, key, 'film', name, year, number, _id(f'{key}/{part}'), Video(f, episode=part))


def _two_in_one(episodes):
    """The names of series that share a folder with another one: they have the same numbers, but not the same name."""
    own, at = filmnames.plain(episodes[0][1].show), defaultdict(set)
    for _, e in episodes:
        if e.episode is not None and e.front:
            at[e.season, e.episode].add(filmnames.plain(e.front))
    return {name for names in at.values() if len(names) > 1 for name in names if name != own}


def _years_apart(episodes):
    """The names of series that share a folder with one of the same name: they have the same numbers, but not the same year."""
    at = defaultdict(set)
    for _, e in episodes:
        if e.episode is not None and (year := e.when or e.year):
            at[filmnames.plain(e.front or e.show), e.season, e.episode].add(year)
    return {name for (name, _, _), years in at.items() if len(years) > 1}


def _series(titles, top, found, read):
    numbered = read is filmnames.episode
    shows, alone, those = defaultdict(list), [], []
    for f, home in zip(found, filmnames.homes([f.parts for f in found]) if numbered else [0] * len(found)):
        e = read(f.parts[home:]) if len(f.parts) > 1 or numbered else None
        shows[tuple(f.parts[:home + 1]) if len(f.parts) > 1 else e.show].append((f, e)) if e else alone.append(f)
    for show, episodes in shows.items():
        others, years = _two_in_one(episodes), _years_apart(episodes)
        for f, e in episodes:
            name, year, number = (e.front, None, None) if filmnames.plain(e.front) in others else (e.show, e.year, e.number)
            if e.when and e.when != year and filmnames.plain(e.front or e.show) in years:
                year, number = e.when, None
            those.append((show, f, e, (name, year, number)))
    known_by, unnumbered = _keys(top, 'series', [named for *_, named in those]), defaultdict(list)
    for show, f, e, named in those:
        key = known_by(*named)
        if e.episode is None:
            unnumbered[show, key, named, e.group].append((f, e))
        else:
            _add(titles, key, 'series', *named, _id(f'{key}/{e.season}/{e.episode}'), Video(f, e.season, '', e.episode, e.until, e.name))
    for (_, key, named, group), these in unnumbered.items():
        for n, (f, e) in enumerate(sorted(these, key=lambda x: (filmnames.order(x[1].name), x[0].path)), 1):
            _add(titles, key, 'series', *named, _id(f.path), Video(f, None, group, n, n, e.name))
    _films(titles, top, alone)


def titles_in(top, kind, found):
    """{key: Title}"""
    titles = {}
    if kind == 'films':
        _films(titles, top, found)
    else:
        _series(titles, top, found, filmnames.episode if kind == 'series' else filmnames.loose)
    return titles


# ── Into the database ──

def choose(conn, name, kind):
    """What a folder holds; '' when that follows from what is in it."""
    if kind not in ('', *KINDS):
        raise ValueError('A folder holds films or series.')
    with schema.step(conn):
        if not conn.execute("UPDATE film_folders SET kind = coalesce(nullif(?, ''), kind), chosen = ? WHERE name = ?", (kind, kind != '', name)).rowcount:
            raise ValueError('This folder is not there.')


def own_place(folder):
    """The name of its own place in the menu, or ''. One without seasons has one until an admin says something else."""
    if folder['shown'] is not None:
        return folder['shown']
    return folder['name'][:1].upper() + folder['name'][1:] if folder['kind'] == 'each' else ''


def places(conn):
    """The folders that have a place of their own, in the order of those names."""
    all_of_them = [{'folder': r['name'], 'name': own_place(r)} for r in conn.execute('SELECT * FROM film_folders')]
    return sorted((p for p in all_of_them if p['name']), key=lambda p: filmnames.order(p['name']))


def show(conn, name, shown):
    """What the place of a folder is called; '': it stands among the films and series."""
    shown = ' '.join(shown.split()) if isinstance(shown, str) else None
    if shown is None or len(shown) > 40:
        raise ValueError('This name is too long.' if shown else 'A name is needed.')
    with schema.step(conn):
        if not conn.execute('UPDATE film_folders SET shown = ? WHERE name = ?', (shown, name)).rowcount:
            raise ValueError('This folder is not there.')


def look(conn, media, now, told=lambda done, of: None, only=None):
    """Compares all folders, or `only` those with these names, with what is known. A folder that is suddenly empty is a disk that is away: nothing of it changes.
    Returns {folder: (new films, new episodes)}."""
    names = {top: text(top) for top in folders(media)}
    tops, new = [top for top in names if only is None or names[top] in only], {}
    for n, top in enumerate(tops):
        told(n, len(tops))
        found, whole = files(media, top, lambda done, of: told(n + done / of, len(tops)))
        new[names[top]] = _compare(conn, names[top], found, whole, now)
    with schema.step(conn):
        marks = ','.join('?' * len(names))
        conn.execute(f'DELETE FROM film_folders WHERE name NOT IN ({marks})', (*names.values(),))
        conn.execute(f"UPDATE film_videos SET gone = ? WHERE gone = '' AND film IN (SELECT id FROM films WHERE folder NOT IN ({marks}))", (now.isoformat(), *names.values()))
        conn.execute("DELETE FROM film_videos WHERE gone != '' AND gone < ?", ((now - STAYS).isoformat(),))
        conn.execute('DELETE FROM films WHERE NOT EXISTS (SELECT 1 FROM film_videos v WHERE v.film = films.id)')
    return new


def _compare(conn, top, found, whole, now):
    """(new films, new episodes)"""
    films = episodes = 0
    known = conn.execute('SELECT kind, chosen FROM film_folders WHERE name = ?', (top,)).fetchone()
    had = {r['id']: r for r in conn.execute('SELECT v.* FROM film_videos v JOIN films f ON f.id = v.film WHERE f.folder = ?', (top,))}
    away = not found and any(not r['gone'] for r in had.values())
    kind = known['kind'] if known and (known['chosen'] or away) else filmnames.kind([f.parts for f in found])
    with schema.step(conn):
        conn.execute('INSERT INTO film_folders (name, kind, away) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET kind = excluded.kind, away = excluded.away', (top, kind, away or not whole))
        if away:
            return 0, 0
        titles, seen = titles_in(top, kind, found), set()
        out_of = _move(conn, top, had, titles)
        for key, t in titles.items():
            came = {i: had[i]['added'] if i in had else _came(v.file, now, first=known is None) for i, v in t.videos.items()}
            row = conn.execute('SELECT id, name, named FROM films WHERE key = ?', (key,)).fetchone()
            film = row['id'] if row else conn.execute('INSERT INTO films (key, folder, kind, name, year, named, added) VALUES (?, ?, ?, ?, ?, ?, ?)', (key, top, t.kind, t.name, t.year, t.number, max(came.values()))).lastrowid
            for one in out_of.get(key, ()):  # a child keeps all that it had
                conn.execute('INSERT OR IGNORE INTO kid_films (child, film, star, at) SELECT child, ?, star, at FROM kid_films WHERE film = ?', (film, one))
            if row and row['name'] != t.name:
                conn.execute('UPDATE films SET name = ? WHERE id = ?', (t.name, film))
            if row and row['named'] != t.number:
                conn.execute("UPDATE films SET named = ?1, asked = CASE WHEN chosen OR ?1 IS NULL OR tmdb IS ?1 THEN asked ELSE '' END WHERE id = ?2", (t.number, film))
            new = sum(i not in had or had[i]['gone'] != '' for i in t.videos)
            films, episodes = films + (t.kind == 'film' and new > 0), episodes + (new if t.kind == 'series' else 0)
            for i, v in t.videos.items():
                seen.add(i)
                _keep(conn, i, film, v, had.get(i), came[i])
        if whole:
            there = {f.path for f in found}  # what was taken for something else before is not remembered
            conn.executemany('DELETE FROM film_videos WHERE id = ?', [(i,) for i, r in had.items() if i not in seen and r['path'] in there])
            conn.executemany("UPDATE film_videos SET gone = ? WHERE id = ? AND gone = ''", [(now.isoformat(), i) for i in had if i not in seen])
    return films, episodes


def _move(conn, top, had, titles):
    """A file that is of another film or series than before, without being moved, takes along what people did with it. Returns {key of a new one: the films that it comes out of}."""
    was = {r['path']: i for i, r in sorted(had.items(), key=lambda x: x[1]['gone'] == '')}
    films, now, out_of = {r['id']: r for r in conn.execute('SELECT id, key, kind FROM films WHERE folder = ?', (top,))}, defaultdict(set), defaultdict(set)
    conn.execute('PRAGMA defer_foreign_keys = ON')  # until this step is ready
    for key, t in titles.items():
        for i, v in t.videos.items():
            if (old := was.get(v.file.path)) is None:
                continue
            now[had[old]['film']].add(key)
            if i not in had:
                conn.execute("UPDATE film_videos SET id = ?, says = '{}' WHERE id = ?", (i, old))
                for table, column in OF_A_VIDEO:
                    conn.execute(f'UPDATE {table} SET {column} = ? WHERE {column} = ?', (i, old))
                had[i] = had.pop(old)
    there = {f['key'] for f in films.values()}
    for film, keys in now.items():
        f, new = films[film], [k for k in keys if k not in there and titles[k].kind == films[film]['kind']]
        if new and len(keys) == 1 and f['key'] not in titles:  # all of it, so it is the same one
            t = titles[new[0]]
            conn.execute("UPDATE films SET key = ?, name = ?, year = ?, tmdb = CASE WHEN chosen THEN tmdb END, asked = '' WHERE id = ?", (new[0], t.name, t.year, film))
            there.add(new[0])
        else:
            for k in new:
                out_of[k].add(film)
    return out_of


def _came(file, now, first):
    """When it came. What is there the first time was there before that."""
    at = datetime.fromtimestamp(file.changed / 1e9, timezone.utc) if first else now
    return min(at, now).isoformat()


def _keep(conn, i, film, v, had, came):
    new = (film, v.season, v.part, v.episode, v.until, v.name, v.file.path, v.file.size, v.file.changed)
    if had is None:
        conn.execute('INSERT INTO film_videos (id, film, season, part, episode, until, name, path, size, changed, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', (i, *new, came))
    elif had['gone'] or new != tuple(had[k] for k in ('film', 'season', 'part', 'episode', 'until', 'name', 'path', 'size', 'changed')):
        conn.execute("UPDATE film_videos SET film = ?, season = ?, part = ?, episode = ?, until = ?, name = ?, path = ?, size = ?, changed = ?, quality = 0, seconds = 0, gone = '' WHERE id = ?", (*new, i))
