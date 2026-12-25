"""Channels that a grown-up makes for a child: a name, a picture, and the videos that were put in.

A video in one still is what it was: a single one, or one of its real channel. It may be in several, and also be
on its way. The child sees such a channel as `own-<n>`, before the others.
"""
import library
import playlists
import schema

LETTERS = 40
DRAWINGS = ('', 'trains', 'sea', 'space', 'boats', 'bikes', 'plants', 'music', 'cooking')  # those of what a child can ask for; '' is a face
OWN = 'own-'


def _fit(values):
    """What was sent, as it is kept. ValueError: there is no such channel."""
    if not values or not values.keys() <= {'name', 'drawing', 'tint'}:
        raise ValueError('There is no such setting.')
    if 'name' in values:
        name = ' '.join(values['name'].split()) if isinstance(values['name'], str) else ''
        if not 0 < len(name) <= LETTERS:
            raise ValueError(f'Give the channel a name of at most {LETTERS} letters.')
        values = {**values, 'name': name}
    if values.get('drawing', '') not in DRAWINGS or type(values.get('tint', 0)) is not int or not 0 <= values.get('tint', 0) < 8:
        raise ValueError('There is no such picture.')
    return values


def make(conn, child, values):
    v = _fit({'name': None, 'drawing': '', 'tint': 0, **values})
    with schema.step(conn):
        return conn.execute('INSERT INTO shelves (person, name, drawing, tint, made) VALUES (?,?,?,?,?)', (child, v['name'], v['drawing'], v['tint'], schema.now())).lastrowid


def of(conn, child, n):
    """LookupError: this child has no such channel."""
    row = conn.execute('SELECT id, name, drawing, tint, photo FROM shelves WHERE person = ? AND id = ?', (child, n)).fetchone()
    if not row:
        raise LookupError(n)
    return dict(row)


def change(conn, child, n, values):
    with schema.step(conn):
        of(conn, child, n)
        for k, v in _fit(values).items():
            conn.execute(f'UPDATE shelves SET {k} = ? WHERE id = ?', (v, n))


def photo(conn, child, n, number):
    """It has this photo now; 0 is none."""
    with schema.step(conn):
        of(conn, child, n)
        conn.execute('UPDATE shelves SET photo = ? WHERE id = ?', (number, n))


def delete(conn, child, n):
    """The child keeps what was in it."""
    with schema.step(conn):
        of(conn, child, n)
        conn.execute('DELETE FROM shelves WHERE id = ?', (n,))


def all_of(conn, child):
    """In the order in which they were made. `videos`: also what is on its way or waits."""
    return [dict(r) for r in conn.execute(
        f"""SELECT s.id, s.name, s.drawing, s.tint, s.photo, (SELECT COUNT(*) FROM shelf_videos i JOIN library l ON l.video = i.video AND l.person = s.person AND l.state IN {library.KEEPS} WHERE i.shelf = s.id) AS videos
            FROM shelves s WHERE s.person = ? ORDER BY s.id""", (child,))]


def holding(conn, child):
    """Of each video in which ones it is."""
    found = {}
    for vid, n in conn.execute('SELECT i.video, i.shelf FROM shelf_videos i JOIN shelves s ON s.id = i.shelf WHERE s.person = ? ORDER BY i.shelf', (child,)):
        found.setdefault(vid, []).append(n)
    return found


def put(conn, child, n, vid):
    with schema.step(conn):
        of(conn, child, n)
        conn.execute('INSERT OR IGNORE INTO shelf_videos (shelf, video, added) VALUES (?,?,?)', (n, vid, schema.now()))


def take_out(conn, child, n, vid):
    with schema.step(conn):
        of(conn, child, n)
        conn.execute('DELETE FROM shelf_videos WHERE shelf = ? AND video = ?', (n, vid))


def nowhere(conn, child, vids):
    """The child does not have these any more."""
    with schema.step(conn):
        for vid in vids:
            conn.execute('DELETE FROM shelf_videos WHERE video = ? AND shelf IN (SELECT id FROM shelves WHERE person = ?)', (vid, child))


def grown(conn, child):
    """A member has playlists instead."""
    with schema.step(conn):
        for s in all_of(conn, child):
            there = [r[0] for r in conn.execute("SELECT i.video FROM shelf_videos i JOIN library l ON l.video = i.video AND l.person = ? AND l.state = 'active' WHERE i.shelf = ? ORDER BY i.added, i.rowid", (child, s['id']))]
            if there:
                playlists.put_in(conn, child, playlists.make(conn, child, s['name'])['id'], there)
        conn.execute('DELETE FROM shelves WHERE person = ?', (child,))


def name_of_file(n):
    """What its photo is called among those of people (faces.py)."""
    return f'{OWN}{int(n)}'
