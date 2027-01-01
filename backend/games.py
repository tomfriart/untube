"""The games in the Kids look: which there are for a child, how far it is, and the drawings it hung up.

What a level asks is up to the device (web/src/games). Here a level is a number: a child may play all up to the
one that is open, and finishing that one opens the next. A grown-up may say from which one a game goes on. How long it may play is in kids.py.
"""
import json
import re
from datetime import timedelta
from urllib.parse import quote

import kids
import library
import schema

GAMES = ('puzzle', 'differences', 'drawing', 'dressing', 'hairdresser', 'caring', 'baby', 'dentist', 'racing', 'building', 'cooking', 'shop', 'washing', 'trash', 'planets', 'dinos', 'shapes', 'train', 'pairs', 'counting', 'sums', 'tracing', 'writing', 'numbers', 'name', 'first', 'next', 'music', 'hiding')
LEVELS = 60  # as in web/src/games/chance.ts
HANG = 100  # so many drawings are kept; the oldest goes for a new one
DAYS, RECENT, AT_ONCE = 28, 8, 200  # how far back the time of a game is counted, how many times of a letter are kept, and how many a device tells in one go
SAVED_MOST = 200_000  # letters of a game that was left
SIGN, SKILLS = re.compile(r'[a-z]|\d|[1-9]\d|100', re.ASCII), ('know', 'write')


def played(conn, child, now):
    """Seconds, today."""
    found = conn.execute('SELECT seconds FROM play_stats WHERE person = ? AND date = ?', (child, now.date().isoformat())).fetchone()
    return found[0] if found else 0


def _add_to_day(conn, child, game, day, column, n):
    conn.execute(f'INSERT INTO game_days (person, game, date, {column}) VALUES (?,?,?,?) ON CONFLICT(person, game, date) DO UPDATE SET {column} = {column} + excluded.{column}', (child, game, day.isoformat(), n))


def add_seconds(conn, child, n, day, game=''):
    """`game`: which one it was. A device of before 4.4 does not say."""
    with schema.step(conn):
        if game in GAMES and n:
            _add_to_day(conn, child, game, day, 'seconds', n)
        conn.execute('INSERT INTO play_stats (person, date, seconds) VALUES (?,?,?) ON CONFLICT(person, date) DO UPDATE SET seconds = seconds + excluded.seconds', (child, day.isoformat(), n))


def all_of(conn, child):
    """Of each game the level that is open, and whether the child has it."""
    known = {r['game']: r for r in conn.execute('SELECT game, open, off FROM games WHERE person = ?', (child,))}
    return {name: {'level': known[name]['open'], 'on': not known[name]['off']} if name in known else {'level': 1, 'on': True} for name in GAMES}


def how(conn, child, now):
    """What the device of a child has to know; None without games. `left`: seconds, or None when there is no end. `aloud`: a voice names the letters and numbers. `sounds`: tools and animals can be heard. `puzzle`: the pictures a grown-up chose for it."""
    s = kids.of(conn, child)
    if not s['games']:
        return None
    return {'aloud': s['games_aloud'], 'sounds': s['games_sounds'], 'puzzle': [f'/api/kids/videos/{quote(v)}/picture' for v in puzzle(conn, child)], 'left': kids.to_play(conn, child, now), 'finish': s['finish'] and not kids.stopped(conn, child, now), 'open': {name: g['level'] for name, g in all_of(conn, child).items() if g['on']}}


def _game(name):
    if name not in GAMES:
        raise LookupError(name)


def _set(conn, child, name, column, value):
    conn.execute(f'INSERT INTO games (person, game, {column}) VALUES (?,?,?) ON CONFLICT(person, game) DO UPDATE SET {column} = excluded.{column}', (child, name, value))


def finished(conn, child, name, level, now):
    """The child finished this level."""
    _game(name)
    with schema.step(conn):
        _add_to_day(conn, child, name, now.date(), 'levels', 1)
        if level == all_of(conn, child)[name]['level'] <= LEVELS:
            _set(conn, child, name, 'open', level + 1)


def begin_all_at(conn, child, level):
    """All of them go on from this level."""
    if type(level) is not int or not 1 <= level <= LEVELS:
        raise ValueError(f'Choose a level from 1 to {LEVELS}.')
    with schema.step(conn):
        for name in GAMES:
            _set(conn, child, name, 'open', level)
            _forget(conn, child, name)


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
            _forget(conn, child, name)


# ── Where it left a game ──

# An empty sheet to draw on has no level, and is no game to choose, but it can be left as well.
LEFT = (*GAMES, 'sheet')


def _forget(conn, child, name):
    conn.execute('DELETE FROM game_saves WHERE person = ? AND game = ?', (child, name))


def _left(name):
    if name not in LEFT:
        raise LookupError(name)


def saved(conn, child):
    """Of each game that it left in the middle: the level, and what the device wrote about it."""
    return {r['game']: {'level': r['level'], 'state': json.loads(r['state'])} for r in conn.execute('SELECT game, level, state FROM game_saves WHERE person = ? ORDER BY game', (child,)) if r['game'] in LEFT}


def save(conn, child, name, level, state):
    """One for each game: the last. What is in `state` is up to the device."""
    _left(name)
    if type(level) is not int or not 1 <= level <= LEVELS or not isinstance(state, dict) or len(text := json.dumps(state)) > SAVED_MOST:
        raise ValueError('What should be kept of this game?')
    with schema.step(conn):
        conn.execute('INSERT INTO game_saves (person, game, level, state, at) VALUES (?,?,?,?,?) ON CONFLICT(person, game) DO UPDATE SET level = excluded.level, state = excluded.state, at = excluded.at', (child, name, level, text, schema.now()))


def forget(conn, child, name):
    """It is finished, or begins anew."""
    _left(name)
    with schema.step(conn):
        _forget(conn, child, name)


# ── The pictures of the puzzle ──

def puzzle(conn, child):
    """The videos of which a grown-up chose the picture, in that order; only what the child has at this moment."""
    return [r[0] for r in conn.execute(f'SELECT z.video FROM puzzle_pictures z JOIN library l ON l.person = z.person AND l.video = z.video JOIN videos v ON v.id = z.video WHERE z.person = ? AND {library.SEES} ORDER BY z.rowid', (child,))]


def to_puzzle(conn, child):
    """All one can choose from, what came last first."""
    chosen = set(puzzle(conn, child))
    return [{'id': r['id'], 'title': r['title'], 'thumbnail': f"/api/children/{child}/videos/{quote(r['id'])}/thumb", 'chosen': r['id'] in chosen}
            for r in conn.execute(f'SELECT v.id, v.title FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND {library.SEES} ORDER BY l.placed DESC, v.id', (child,))]


def choose_for_puzzle(conn, child, videos):
    """These, and nothing else of what the child has. A choice of a video that is away for a while stays."""
    if not isinstance(videos, list) or not all(isinstance(v, str) for v in videos):
        raise ValueError('Which videos?')
    with schema.step(conn):
        there = {v['id'] for v in to_puzzle(conn, child)}
        if not there.issuperset(videos):
            raise LookupError(child)
        conn.executemany('DELETE FROM puzzle_pictures WHERE person = ? AND video = ?', [(child, v) for v in there])
        conn.executemany('INSERT INTO puzzle_pictures (person, video) VALUES (?,?)', [(child, v) for v in dict.fromkeys(videos)])


# ── How it goes ──

def note(conn, child, signs, now):
    """What the child did with letters and numbers: [[sign, skill, whether it was right at once], …], in that order."""
    if not isinstance(signs, list) or len(signs) > AT_ONCE or not all(isinstance(s, list) and len(s) == 3 and isinstance(s[0], str) and SIGN.fullmatch(s[0]) and s[1] in SKILLS and type(s[2]) is bool for s in signs):
        raise ValueError('Which letters and numbers?')
    with schema.step(conn):
        for sign, skill, good in signs:
            conn.execute(f'''INSERT INTO game_signs (person, sign, skill, recent, times, at) VALUES (?,?,?,?,1,?)
                ON CONFLICT(person, sign, skill) DO UPDATE SET recent = substr(recent || excluded.recent, -{RECENT}), times = times + 1, at = excluded.at''', (child, sign, skill, '1' if good else '0', now.date().isoformat()))


def how_it_goes(conn, child, now):
    """For who looks after it: how long it played each game in the last weeks, and how it goes with the letters and numbers."""
    since = (now.date() - timedelta(days=DAYS - 1)).isoformat()
    played = {r['game']: {'seconds': r['seconds'], 'levels': r['levels'], 'last': r['last']} for r in conn.execute('''SELECT game, MAX(date) last, SUM(CASE WHEN date >= ? THEN seconds ELSE 0 END) seconds, SUM(CASE WHEN date >= ? THEN levels ELSE 0 END) levels
        FROM game_days WHERE person = ? GROUP BY game''', (since, since, child)) if r['game'] in GAMES}
    return {'days': DAYS, 'games': played, 'signs': [dict(r) for r in conn.execute('SELECT sign, skill, recent, times, at FROM game_signs WHERE person = ? ORDER BY sign, skill', (child,))]}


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
        for table in ('games', 'play_stats', 'drawings', 'game_days', 'game_signs', 'puzzle_pictures', 'game_saves'):
            conn.execute(f'DELETE FROM {table} WHERE person = ?', (child,))
