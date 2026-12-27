"""The games in the Kids look: which there are for a child, how far it is, and the drawings it hung up.

What a level asks is up to the device (web/src/games). Here a level is a number: a child may play all up to the
one that is open, and finishing that one opens the next, unless a grown-up chooses. How long it may play is in kids.py.
"""
import kids
import schema

GAMES = ('puzzle', 'drawing', 'racing', 'building', 'cooking', 'washing', 'shapes', 'train', 'pairs', 'counting', 'tracing', 'writing', 'numbers', 'name', 'first', 'next', 'music', 'hiding')
LEVELS = 60  # as in web/src/games/chance.ts
HANG = 100  # so many drawings are kept; the oldest goes for a new one


def played(conn, child, now):
    """Seconds, today."""
    found = conn.execute('SELECT seconds FROM play_stats WHERE person = ? AND date = ?', (child, now.date().isoformat())).fetchone()
    return found[0] if found else 0


def add_seconds(conn, child, n, day):
    with schema.step(conn):
        conn.execute('INSERT INTO play_stats (person, date, seconds) VALUES (?,?,?) ON CONFLICT(person, date) DO UPDATE SET seconds = seconds + excluded.seconds', (child, day.isoformat(), n))


def all_of(conn, child):
    """Of each game the level that is open, and whether the child has it."""
    known = {r['game']: r for r in conn.execute('SELECT game, open, off FROM games WHERE person = ?', (child,))}
    return {name: {'level': known[name]['open'], 'on': not known[name]['off']} if name in known else {'level': 1, 'on': True} for name in GAMES}


def how(conn, child, now):
    """What the device of a child has to know; None without games. `left`: seconds, or None when there is no end. `grow`: finishing a level opens the next. `aloud`: a voice names the letters and numbers."""
    s = kids.of(conn, child)
    if not s['games']:
        return None
    return {'aloud': s['games_aloud'], 'left': kids.to_play(conn, child, now), 'finish': s['finish'] and not kids.stopped(conn, child, now), 'open': {name: g['level'] for name, g in all_of(conn, child).items() if g['on']}, 'grow': bool(s['games_grow'])}


def _game(name):
    if name not in GAMES:
        raise LookupError(name)


def _set(conn, child, name, column, value):
    conn.execute(f'INSERT INTO games (person, game, {column}) VALUES (?,?,?) ON CONFLICT(person, game) DO UPDATE SET {column} = excluded.{column}', (child, name, value))


def finished(conn, child, name, level):
    """The child finished this level."""
    _game(name)
    with schema.step(conn):
        if level == all_of(conn, child)[name]['level'] <= LEVELS and kids.of(conn, child)['games_grow']:
            _set(conn, child, name, 'open', level + 1)


def change(conn, child, name, *, on=None, level=None):
    """A grown-up says whether the child has it, and which level is open."""
    _game(name)
    if on is None and level is None or on is not None and type(on) is not bool or level is not None and (type(level) is not int or not 1 <= level <= LEVELS):
        raise ValueError(f'Choose a level from 1 to {LEVELS}.')
    with schema.step(conn):
        if on is not None:
            _set(conn, child, name, 'off', not on)
        if level is not None:
            _set(conn, child, name, 'open', level)


# ── Drawings ──

def name_of_file(n):
    """What its picture is called among the photos of people (faces.py)."""
    return f'drawing-{int(n)}'


def draw(conn, child):
    """Another one hangs. Returns its number."""
    with schema.step(conn):
        return conn.execute('INSERT INTO drawings (person, made) VALUES (?,?)', (child, schema.now())).lastrowid


def drawings(conn, child):
    """The newest first."""
    return [dict(r) for r in conn.execute('SELECT id, made FROM drawings WHERE person = ? ORDER BY id DESC', (child,))]


def take_down(conn, child, n):
    """LookupError: the child has no such drawing."""
    with schema.step(conn):
        if not conn.execute('DELETE FROM drawings WHERE person = ? AND id = ?', (child, n)).rowcount:
            raise LookupError(n)


def grown(conn, child):
    """A member has no games."""
    with schema.step(conn):
        for table in ('games', 'play_stats', 'drawings'):
            conn.execute(f'DELETE FROM {table} WHERE person = ?', (child,))
