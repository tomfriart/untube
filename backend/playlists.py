"""Playlists. Each belongs to one person; one of somebody else does not exist.

Films and episodes stand among the videos, for who sees Cinema (`films`).
"""
import time

import filmseen
import library
import schema


def _shown(row):
    return {k: row[k] for k in row.keys() if k != 'person'}


def _get(conn, person, pid):
    return conn.execute('SELECT * FROM playlists WHERE person = ? AND id = ?', (person, pid)).fetchone()


def all_of(conn, person, films=False):
    more = f' + (SELECT COUNT(*) FROM playlist_films x JOIN film_videos v ON v.id = x.film AND {filmseen.HERE} WHERE x.playlist = p.id)' if films else ''
    return [_shown(r) for r in conn.execute(
        f'SELECT p.*, (SELECT COUNT(*) FROM playlist_videos WHERE playlist_id = p.id){more} AS video_count'
        ' FROM playlists p WHERE person = ? ORDER BY updated_at DESC, name', (person,))]


def make(conn, person, name, description=''):
    with schema.step(conn):
        n = int(time.time() * 1000)
        while conn.execute('SELECT 1 FROM playlists WHERE id = ?', (f'pl_{n}',)).fetchone():
            n += 1
        now = schema.now()
        conn.execute('INSERT INTO playlists (id, person, name, description, created_at, updated_at) VALUES (?,?,?,?,?,?)',
                     (f'pl_{n}', person, name, description, now, now))
        return _shown(_get(conn, person, f'pl_{n}'))


def change(conn, person, pid, *, name='', description=None):
    """What is left empty stays as it is. None when there is no such playlist."""
    with schema.step(conn):
        was = _get(conn, person, pid)
        if not was:
            return None
        conn.execute('UPDATE playlists SET name = ?, description = ?, updated_at = ? WHERE id = ?',
                     ((name or was['name']).strip(), was['description'] if description is None else description, schema.now(), pid))
        return _shown(_get(conn, person, pid))


def delete(conn, person, pid):
    with schema.step(conn):
        conn.execute('DELETE FROM playlists WHERE person = ? AND id = ?', (person, pid))  # what is in it goes along


def put_in(conn, person, pid, vids, films=False):
    """Adds videos at the end; returns how many were not in it yet, None when there is no such playlist."""
    with schema.step(conn):
        if not _get(conn, person, pid):
            return None
        now = schema.now()
        last = conn.execute('SELECT MAX(COALESCE((SELECT MAX(position) FROM playlist_videos WHERE playlist_id = ?), -1), COALESCE((SELECT MAX(position) FROM playlist_films WHERE playlist = ?), -1))', (pid, pid)).fetchone()[0]
        film = lambda i: films and conn.execute(f'SELECT 1 FROM film_videos v WHERE id = ? AND {filmseen.HERE}', (i,)).fetchone()  # noqa: E731
        added = 0
        for n, vid in enumerate(vids, 1):
            table = 'playlist_videos (playlist_id, video_id' if library.video(conn, person, vid) else 'playlist_films (playlist, film' if film(vid) else ''
            if table:
                added += conn.execute(f'INSERT OR IGNORE INTO {table}, position, added_at) VALUES (?,?,?,?)', (pid, vid, last + n, now)).rowcount
        _changed(conn, pid, now)
        return added


def take_out(conn, person, pid, vid):
    with schema.step(conn):
        if _get(conn, person, pid):
            conn.execute('DELETE FROM playlist_videos WHERE playlist_id = ? AND video_id = ?', (pid, vid))
            conn.execute('DELETE FROM playlist_films WHERE playlist = ? AND film = ?', (pid, vid))
            _changed(conn, pid, schema.now())


def order(conn, person, pid, vids):
    with schema.step(conn):
        if _get(conn, person, pid):
            places = [(n, pid, vid) for n, vid in enumerate(vids)]
            conn.executemany('UPDATE playlist_videos SET position = ? WHERE playlist_id = ? AND video_id = ?', places)
            conn.executemany('UPDATE playlist_films SET position = ? WHERE playlist = ? AND film = ?', places)
            _changed(conn, pid, schema.now())


def _changed(conn, pid, now):
    conn.execute('UPDATE playlists SET updated_at = ? WHERE id = ?', (now, pid))


def holding(conn, person, vid):
    """The playlists this video or film is in."""
    return [_shown(r) for r in conn.execute(
        'SELECT * FROM playlists WHERE person = ? AND id IN (SELECT playlist_id FROM playlist_videos WHERE video_id = ? UNION ALL SELECT playlist FROM playlist_films WHERE film = ?) ORDER BY name', (person, vid, vid))]
