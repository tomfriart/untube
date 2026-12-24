"""Playlists. Each belongs to one person; one of somebody else does not exist."""
import time

import library
import schema


def _shown(row):
    return {k: row[k] for k in row.keys() if k != 'person'}


def _get(conn, person, pid):
    return conn.execute('SELECT * FROM playlists WHERE person = ? AND id = ?', (person, pid)).fetchone()


def all_of(conn, person):
    return [_shown(r) for r in conn.execute(
        'SELECT p.*, (SELECT COUNT(*) FROM playlist_videos WHERE playlist_id = p.id) AS video_count'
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


def put_in(conn, person, pid, vids):
    """Adds videos at the end; returns how many were not in it yet, None when there is no such playlist."""
    with schema.step(conn):
        if not _get(conn, person, pid):
            return None
        now = schema.now()
        last = conn.execute('SELECT COALESCE(MAX(position), -1) FROM playlist_videos WHERE playlist_id = ?', (pid,)).fetchone()[0]
        added = sum(conn.execute('INSERT OR IGNORE INTO playlist_videos (playlist_id, video_id, position, added_at)'
                                 ' VALUES (?,?,?,?)', (pid, vid, last + n, now)).rowcount
                    for n, vid in enumerate(vids, 1) if library.video(conn, person, vid))
        _changed(conn, pid, now)
        return added


def take_out(conn, person, pid, vid):
    with schema.step(conn):
        if _get(conn, person, pid):
            conn.execute('DELETE FROM playlist_videos WHERE playlist_id = ? AND video_id = ?', (pid, vid))
            _changed(conn, pid, schema.now())


def order(conn, person, pid, vids):
    with schema.step(conn):
        if _get(conn, person, pid):
            conn.executemany('UPDATE playlist_videos SET position = ? WHERE playlist_id = ? AND video_id = ?',
                             [(n, pid, vid) for n, vid in enumerate(vids)])
            _changed(conn, pid, schema.now())


def _changed(conn, pid, now):
    conn.execute('UPDATE playlists SET updated_at = ? WHERE id = ?', (now, pid))


def holding(conn, person, vid):
    """The playlists this video is in."""
    return [_shown(r) for r in conn.execute(
        'SELECT p.* FROM playlists p JOIN playlist_videos pv ON pv.playlist_id = p.id'
        ' WHERE p.person = ? AND pv.video_id = ? ORDER BY p.name', (person, vid))]
