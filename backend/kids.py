"""A Kids profile: who looks after it, how long the child may watch, and what.

Every moment is handed in, by the clock of the server and without a time zone:
a day of a child begins at midnight there.
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import filmkids
import filmseen
import following
import games
import library
import people
import schema
import searching
import settings
import shelves
import watching

LANGUAGES = ('en', 'nl')
LOOKS = ('younger', 'older')
GAMES_TIME = ('together', 'own', 'free')  # playing uses the minutes of watching, has minutes of its own, or no limit
FILMS_OVER = ('tomorrow', 'finish', 'ask')  # a film that takes longer than the day has: it goes on tomorrow, may be watched to its end, or a grown-up is asked
EVENING = 10 * 60  # seconds left from which on it is evening
FINISH = timedelta(minutes=30)  # so much longer the last video may go on
WORD = 20  # the most characters of what a child calls somebody
PAUSE = timedelta(minutes=10)  # that a film may stand still when it may finish however long it takes
REPORT = 60  # the most seconds one report of a player counts for


# ── Who looks after whom ──

def add(conn, child, person, language):
    """`person` looks after this child from now on."""
    with schema.step(conn):
        conn.execute('INSERT INTO kids (person) VALUES (?)', (child,))
        conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (child, person))
        change(conn, child, language=language)


def looks_after(conn, person, child):
    return conn.execute('SELECT 1 FROM guardians WHERE person = ? AND child = ?', (person, child)).fetchone() is not None


def guardians(conn, child):
    return [r[0] for r in conn.execute('SELECT person FROM guardians WHERE child = ? ORDER BY person', (child,))]


def called(conn, child):
    """What the child calls them, by their number; not who goes by name."""
    return dict(conn.execute("SELECT person, called FROM guardians WHERE child = ? AND called != '' ORDER BY person", (child,)).fetchall())


def calls(conn, child, person, word):
    """The child calls who looks after it so; '' is by name. ValueError: not a short word."""
    word = ' '.join(word.split()) if isinstance(word, str) else None
    if word is None or len(word) > WORD:
        raise ValueError(f'Use a word of at most {WORD} characters.')
    with schema.step(conn):
        conn.execute('UPDATE guardians SET called = ? WHERE child = ? AND person = ?', (word, child, person))


def children_of(conn, person):
    return [r[0] for r in conn.execute('SELECT child FROM guardians WHERE person = ? ORDER BY child', (person,))]


def looked_after_by(conn, child, who):
    """These look after the child from now on, and nobody else. ValueError: nobody, or somebody who may not."""
    if not who or not all(people.may_look_after(conn, person) for person in who):
        raise ValueError('Choose who looks after the child.')
    with schema.step(conn):
        conn.executemany('DELETE FROM guardians WHERE child = ? AND person = ?', [(child, person) for person in guardians(conn, child) if person not in who])
        conn.executemany('INSERT OR IGNORE INTO guardians (child, person) VALUES (?,?)', [(child, person) for person in sorted(set(who))])


def looks_after_nobody(conn, person, instead):
    """`person` stops with it. A child that nobody else looks after goes to `instead`."""
    with schema.step(conn):
        for child in children_of(conn, person):
            if guardians(conn, child) == [person]:
                conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (child, instead))
        conn.execute('DELETE FROM guardians WHERE person = ?', (person,))


def grown(conn, child):
    """A member from now on, with everything it has. What waited for a grown-up is there, and a channel the server does not have yet asks an admin first."""
    with schema.step(conn):
        _row(conn, child)
        conn.execute("UPDATE library SET state = 'active', since = ? WHERE person = ? AND state = 'waiting'", (schema.now(), child))
        conn.execute('UPDATE subscriptions SET look_first = 0, picked = 0 WHERE person = ?', (child,))
        shelves.grown(conn, child)
        filmkids.grown(conn, child)
        library.unwrap(conn, child)
        games.grown(conn, child)
        for sql in ('DELETE FROM requests WHERE person = ?', 'DELETE FROM guardians WHERE child = ?', 'DELETE FROM kids WHERE person = ?'):
            conn.execute(sql, (child,))
        people.change(conn, child, role='member', asks=True)


# ── What a grown-up sets ──

def _row(conn, child):
    row = conn.execute('SELECT * FROM kids WHERE person = ?', (child,)).fetchone()
    if not row:
        raise LookupError(f'{child} is no child')
    return dict(row)


def of(conn, child):
    row = _row(conn, child)
    return {**{k: row[k] for k in ('look', 'language', 'school', 'weekend', 'opens', 'closes', 'leave_digits', 'games_time', 'games_minutes', 'films_over')}, **{k: bool(row[k]) for k in ('aloud', 'finish', 'may_ask', 'games', 'games_grow', 'games_aloud', 'games_sounds', 'wraps')}}


def _minutes(n):
    if type(n) is not int or not 0 <= n <= 24 * 60:
        raise ValueError('Choose a number of minutes, at most a day.')
    return n


def _flag(v):
    if type(v) is not bool:
        raise ValueError('Choose yes or no.')
    return v


def _language(v):
    if v not in LANGUAGES:
        raise ValueError('UnTube speaks English and Dutch to children.')
    return v


def _look(v):
    if v not in LOOKS:
        raise ValueError('There is a younger and an older look.')
    return v


def _games_time(v):
    if v not in GAMES_TIME:
        raise ValueError('Games go with the videos, have minutes of their own, or no limit.')
    return v


def _films_over(v):
    if v not in FILMS_OVER:
        raise ValueError('A long film goes on tomorrow, may finish, or asks you.')
    return v


def _hour(v):
    fits = v if v == '' else settings.clock(v, None)
    if fits is None:
        raise ValueError('An hour looks like 07:00.')
    return fits


_FIT = {'school': _minutes, 'weekend': _minutes, 'aloud': _flag, 'finish': _flag, 'may_ask': _flag, 'language': _language, 'look': _look, 'opens': _hour, 'closes': _hour,
        'games': _flag, 'games_grow': _flag, 'games_aloud': _flag, 'games_sounds': _flag, 'games_time': _games_time, 'films_over': _films_over, 'wraps': _flag, 'games_minutes': _minutes}


def change(conn, child, **values):
    """Any of school, weekend, opens, closes, finish, may_ask, language, look, aloud, games, games_time, games_minutes, games_grow, games_aloud, games_sounds, films_over and wraps. Without hours both are ''."""
    if not values.keys() <= _FIT.keys():
        raise ValueError('There is no such setting.')
    values = {k: _FIT[k](v) for k, v in values.items()}
    with schema.step(conn):
        now = {**_row(conn, child), **values}
        if bool(now['opens']) != bool(now['closes']) or now['opens'] and now['opens'] >= now['closes']:
            raise ValueError('The end has to be later than the start.')
        for k, v in values.items():
            conn.execute(f'UPDATE kids SET {k} = ? WHERE person = ?', (v, child))
        if values.get('wraps') is False:
            library.unwrap(conn, child)


# ── What a grown-up looks at first ──

def looks_first(conn, child):
    """The channels of which somebody looks at what comes before the child gets it."""
    return {r[0] for r in conn.execute('SELECT channel FROM subscriptions WHERE person = ? AND look_first', (child,))}


def look_first(conn, child, cid, on):
    """From now on, or not any more: then the child gets what still waits, except what is for 18 and over."""
    with schema.step(conn):
        if not conn.execute('UPDATE subscriptions SET look_first = ? WHERE person = ? AND channel = ?', (_flag(on), child, cid)).rowcount:
            raise LookupError(cid)
        if not on:
            for vid, in conn.execute("SELECT l.video FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.channel = ? AND l.state = 'waiting' AND NOT v.adult ORDER BY l.placed, l.rowid", (child, cid)).fetchall():
                library.show(conn, child, vid)


def picks(conn, child):
    """The channels of which it only has what somebody picked."""
    return {r[0] for r in conn.execute('SELECT channel FROM subscriptions WHERE person = ? AND picked', (child,))}


def only_picked(conn, child, cid, on):
    """From now on, or not any more. What it has stays, and what waits for an answer still does."""
    with schema.step(conn):
        if not conn.execute('UPDATE subscriptions SET picked = ?, look_first = look_first AND NOT ? WHERE person = ? AND channel = ?', (_flag(on), on, child, cid)).rowcount:
            raise LookupError(cid)


# ── The time ──

def _most(row, day):
    return row['school' if day.weekday() < 5 else 'weekend'] * 60


def _at(now, clock):
    return now.replace(hour=int(clock[:2]), minute=int(clock[3:]), second=0, microsecond=0)


def _today(row, now):
    """What was given or taken today: extra seconds, open until when, and whether it was stopped."""
    return (row['extra'], row['until'], bool(row['stopped'])) if row['day'] == now.date().isoformat() else (0, '', False)


def _before(row, now):
    """Seconds watched and played today that do not count any more, since the day began anew."""
    return (row['watched_before'], row['played_before']) if row['day'] == now.date().isoformat() else (0, 0)


def _until_it_closes(row, now, until):
    """Seconds, or None when there are no hours."""
    if not row['closes']:
        return None
    opens, closes, end = _at(now, row['opens']), _at(now, row['closes']), now
    if opens <= now < closes:
        end = closes
    if until and datetime.fromisoformat(until) > now:
        until = datetime.fromisoformat(until)
        end = max(until, closes) if until >= opens else until
    return round((end - now).total_seconds())


def _back(row, now, today):
    """When there is time again: how many days from now, which day of the week (0 is Monday), and at what hour. None: never, as it is set."""
    for days in range(0 if today else 1, 8):
        day = now + timedelta(days=days)
        if _most(row, day):
            return {'days': days, 'weekday': day.weekday(), 'at': row['opens']}
    return None


def in_games(conn, child, now):
    """Seconds in games, since the day began for it."""
    return max(0, games.played(conn, child, now) - _before(_row(conn, child), now)[1])


def time(conn, child, now):
    """What is left of today, in seconds: the minutes or the hour, whichever ends first. Playing counts as watching where the two go together."""
    row, day = _row(conn, child), now.date().isoformat()
    (extra, until, stopped), before = _today(row, now), _before(row, now)[0]
    found = conn.execute('SELECT seconds_watched FROM watch_stats WHERE person = ? AND date = ?', (child, day)).fetchone()
    most, watched = _most(row, now), max(0, (found[0] if found else 0) - before) + (in_games(conn, child, now) if row['games_time'] == 'together' else 0)
    minutes, hours = max(0, most + extra - watched), _until_it_closes(row, now, until)
    left = minutes if hours is None else min(minutes, hours)
    why = '' if left else 'stopped' if stopped else 'minutes' if not minutes else 'early' if now < _at(now, row['opens']) else 'hours'
    return {'left': left, 'most': most, 'watched': watched, 'part': 'day' if left > EVENING else 'evening' if left else 'night', 'why': why,
            'back': None if left else _back(row, now, why == 'early')}


def stopped(conn, child, now):
    """Whether somebody said that it is enough for today."""
    return _today(_row(conn, child), now)[2]


def for_games(conn, child, now):
    """Seconds for games alone that somebody gave today, as far as they are left."""
    row = _row(conn, child)
    return row['games_more'] if row['day'] == now.date().isoformat() else 0


def _by_itself(conn, child, now):
    """How long it may play games without what somebody gave for them; None when there is no end. The hours of the day and a stop count for games too."""
    row = _row(conn, child)
    if row['games_time'] == 'together':
        return time(conn, child, now)['left']
    _, until, stop_ = _today(row, now)
    ends = [n for n in (0 if stop_ else None, _until_it_closes(row, now, until), row['games_minutes'] * 60 - in_games(conn, child, now) if row['games_time'] == 'own' else None) if n is not None]
    return max(0, min(ends)) if ends else None


def to_play(conn, child, now):
    """How long it may play games, in seconds; None when there is no end."""
    left = _by_itself(conn, child, now)
    return None if left is None else left + for_games(conn, child, now)


def _set_today(conn, child, now, extra, until, stopped, before=None, for_games_=None):
    watched, played = before or _before(_row(conn, child), now)
    more_ = for_games(conn, child, now) if for_games_ is None else for_games_
    conn.execute('UPDATE kids SET day = ?, extra = ?, until = ?, stopped = ?, watched_before = ?, played_before = ?, games_more = ? WHERE person = ?', (now.date().isoformat(), extra, until, stopped, watched, played, more_, child))


def more_games(conn, child, minutes, now):
    """So many minutes more for games alone, for today: also once the watching is over, past the hour, and after a stop. They take nothing from what it may watch."""
    with schema.step(conn):
        _set_today(conn, child, now, *_today(_row(conn, child), now), for_games_=for_games(conn, child, now) + _minutes(minutes) * 60)


def no_more_games(conn, child, now):
    """What is left of the minutes for games alone is taken back. Nothing else of the day changes."""
    with schema.step(conn):
        if for_games(conn, child, now):
            _set_today(conn, child, now, *_today(_row(conn, child), now), for_games_=0)


def more(conn, child, minutes, now):
    """So many minutes more than there are now, for today. Also past the hour, and after a stop."""
    with schema.step(conn):
        t, (extra, until, _) = time(conn, child, now), _today(_row(conn, child), now)
        wanted = t['left'] + _minutes(minutes) * 60
        _set_today(conn, child, now, max(extra, wanted - t['most'] + t['watched']), max(until, (now + timedelta(seconds=wanted)).isoformat(timespec='seconds')), False)


def reset(conn, child, now):
    """The day begins anew: all minutes are there again, for the games too, and nothing was given or taken. When it closes stays as it was."""
    with schema.step(conn):
        row = conn.execute('SELECT seconds_watched FROM watch_stats WHERE person = ? AND date = ?', (child, now.date().isoformat())).fetchone()
        _set_today(conn, child, now, 0, _today(_row(conn, child), now)[1], False, (row[0] if row else 0, games.played(conn, child, now)), 0)


def stop(conn, child, now):
    """Nothing plays any more today, also not to its end."""
    with schema.step(conn):
        t = time(conn, child, now)
        _set_today(conn, child, now, t['watched'] - t['most'], '', True, for_games_=0)
        conn.execute("UPDATE kids SET last_video = '', last_at = '' WHERE person = ?", (child,))


# ── What may play ──

def theirs(conn, child, vid):
    """Whether this video, film or episode is there for the child. Everything else does not exist for it."""
    return filmkids.theirs(conn, child, vid) is not None or conn.execute(f'SELECT 1 FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.video = ? AND {library.SEES}', (child, vid)).fetchone() is not None


def may_play(conn, child, vid, now):
    if not theirs(conn, child, vid):
        return False
    if time(conn, child, now)['left']:
        return True
    row = _row(conn, child)
    if row['last_video'] != vid:
        return False
    over = now - datetime.fromisoformat(row['last_at'])
    if filmkids.theirs(conn, child, vid):
        if row['films_over'] == 'finish':
            return over < timedelta(seconds=row['last_rest']) + PAUSE
        if row['last_rest'] > FINISH.total_seconds():  # it would stop in the middle after all
            return False
    return bool(row['finish'] and over < FINISH)


def played(conn, child, vid, place, seconds, now, duration=0):
    """A player says how far it is and how long it played since it last did; of a film also how long all of it is. Returns the time that is left. LookupError: that video is not there."""
    with schema.step(conn):
        if not theirs(conn, child, vid):
            raise LookupError(vid)
        may, row = may_play(conn, child, vid, now), _row(conn, child)
        # What it says while it closes, as the day just ended, is still where it was.
        if may or row['last_video'] == vid and now - datetime.fromisoformat(row['last_at']) < timedelta(seconds=REPORT):
            if time(conn, child, now)['left']:
                conn.execute('UPDATE kids SET last_video = ?, last_at = ?, last_rest = ? WHERE person = ?', (vid, now.isoformat(timespec='seconds'), max(0, duration - place), child))
            if filmkids.theirs(conn, child, vid):
                filmseen.save(conn, child, vid, place, duration, now.astimezone(timezone.utc))
            else:
                watching.set_time(conn, child, vid, place)
                library.opened(conn, child, vid)
            if may:
                watching.add_seconds(conn, child, max(0, min(REPORT, int(seconds))), now.date())
        return time(conn, child, now)


def stays(conn, child, now):
    """The film that the end of the day stopped, and how many minutes it still takes: it goes on where it was. None when there is none."""
    row = _row(conn, child)
    if not row['last_at'].startswith(now.date().isoformat()) or time(conn, child, now)['left'] or may_play(conn, child, row['last_video'], now):
        return None
    card = next((c for _, _, c in filmkids.going(conn, child, now, row['language']) if c['id'] == row['last_video'] and c['time']), None)
    return card and {'title': card['title'], 'left': max(1, round((card['duration'] - card['time']) / 60))}


def played_a_game(conn, child, seconds, now, game=''):
    """So long since the last time, and which one. It also counts while a level is finished after the time is up."""
    seconds = max(0, min(REPORT, int(seconds)))
    with schema.step(conn):
        # What was given for games goes first, and does not count for the day. Where only the hour ends it, it waits for that.
        given = min(seconds, for_games(conn, child, now)) if _row(conn, child)['games_time'] != 'free' or not _by_itself(conn, child, now) else 0
        games.add_seconds(conn, child, seconds, now.date(), game)
        if given:
            conn.execute('UPDATE kids SET games_more = games_more - ?, played_before = played_before + ? WHERE person = ?', (given, given, child))


# ── The hill ──

CARDS = 40
SHORT = FINISH.total_seconds()  # what fits in an evening
WATCHED = .95  # of a video; the same as everywhere


def channels(conn, child):
    """The channels that have something for the child: those that were made for it, then the others, each in the order in which they came."""
    there, holds = {r[0] for r in conn.execute(f'SELECT l.video FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND {library.SEES}', (child,))}, {}
    for vid, those in shelves.holding(conn, child).items():
        for s in those if vid in there else ():
            holds[s] = holds.get(s, 0) + 1
    own = [{'id': f"{shelves.OWN}{s['id']}", 'name': s['name'], 'picture': f"/api/kids/channels/{shelves.OWN}{s['id']}/picture?{s['photo']}" if s['photo'] else '', 'drawing': s['drawing'], 'tint': s['tint'], 'videos': holds[s['id']]}
           for s in shelves.all_of(conn, child) if s['id'] in holds]
    n = dict(conn.execute(f'SELECT l.channel, COUNT(*) FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND {library.SEES} GROUP BY l.channel', (child,)).fetchall())
    return filmkids.channels(conn, child) + own + [{'id': c['id'], 'name': c['name'], 'picture': f"/api/kids/channels/{quote(c['id'])}/picture" if c['thumbnail'] else '', 'videos': n[c['id']]}
            for c in following.channels(conn, child) if n.get(c['id']) and c['id'] != 'uncategorized']


def star(conn, child, vid, on):
    """A favourite is what a grown-up keeps for later, so cleaning leaves it alone. LookupError: that video is not there."""
    with schema.step(conn):
        if filmkids.theirs(conn, child, vid):
            filmkids.star(conn, child, vid, on)
            return
        if not theirs(conn, child, vid):
            raise LookupError(vid)
        if on:
            watching.later(conn, child, vid, 'today')
        else:
            watching.not_later(conn, child, vid)


def cards(conn, child, now, channel=None, stars=False, *, q='', only='', start=0):
    """Its videos: sent by a grown-up and not watched yet, not finished, new ones, of each channel in turn, then what was not watched for the longest. In the evening only short ones.

    `q` looks in the titles and the names of the channels, `only` is new or unfinished: both choose from what is there at this hour."""
    part = time(conn, child, now)['part']
    if part == 'night':
        return []
    language, start = _row(conn, child)['language'], max(0, start)
    if channel and channel.startswith('cinema-'):
        return [c for _, _, c in _for_now(filmkids.under(conn, child, channel, language), part)][start:start + CARDS]
    found, turn, holds = [], {}, shelves.holding(conn, child)
    real, own = {c['id'] for c in following.channels(conn, child)} - {'uncategorized'}, channel[len(shelves.OWN):] if channel and channel.startswith(shelves.OWN) else ''
    for r in conn.execute(f"""SELECT v.id, v.title, v.channel_name, l.channel, v.duration, v.file_path, v.codec, COALESCE(p.time, 0) AS time, COALESCE(p.updated_at, '') AS seen, l.placed, l.sent_by, l.sent_at,
                   EXISTS (SELECT 1 FROM watch_later w WHERE w.person = l.person AND w.video_id = v.id) AS star
            FROM library l JOIN videos v ON v.id = l.video LEFT JOIN watch_progress p ON p.video_id = v.id AND p.person = l.person
            WHERE l.person = ? AND {library.SEES} AND (? IS NULL OR l.channel = ? OR l.video IN (SELECT i.video FROM shelf_videos i JOIN shelves s ON s.id = i.shelf WHERE s.person = l.person AND CAST(s.id AS TEXT) = ?))
            ORDER BY l.placed DESC, v.id""", (child, channel, channel, own)).fetchall():
        if stars and not r['star']:
            continue
        under = channel if own else r['channel'] if r['channel'] in real or r['id'] not in holds else f"{shelves.OWN}{holds[r['id']][0]}"
        done, sent = bool(r['duration']) and r['time'] >= r['duration'] * WATCHED, r['sent_by']
        to_go = (r['duration'] or 0) - (0 if done else r['time'])
        if sent:
            place = (-1, _backwards(r['sent_at']))
        elif r['time'] and not done:
            place = (0, _backwards(r['seen']))
        elif not r['time']:
            turn[under] = turn.get(under, 0) + 1
            place = (1, turn[under], _backwards(r['placed']))
        else:
            place = (2, r['seen'])
        what = '' if done else 'unfinished' if r['time'] else 'new'
        found.append((place, to_go if r['duration'] else float('inf'), {**{k: r[k] for k in ('id', 'title', 'duration', 'file_path', 'codec')}, 'channel': under, 'time': 0 if done else r['time'], 'star': bool(r['star']), 'picture': f"/api/kids/videos/{quote(r['id'])}/picture",
                                      **({'sent': {k: people.card(conn, r['sent_by'])[k] for k in ('name', 'shape', 'tint')}} if sent else {})},
                      only not in ('new', 'unfinished') or only == what, r['channel_name'] or ''))
    if stars or q:
        found += [((3, n), to_go, card, not stars or card['star'], '') for n, (_, to_go, card) in enumerate(filmkids.titles(conn, child, language))]
    elif not channel:
        found += [((0, _backwards(at)), to_go, card, only != 'new', '') for at, to_go, card in filmkids.going(conn, child, now, language)]
    found = _for_now([f for f in found if f[3]], part)
    return [f[2] for f in sorted(found, key=lambda f: f[0]) if searching.finds(q, f[2]['title'], f[4])][start:start + CARDS]


def _for_now(found, part):
    """In the evening only what is short: [(place, to go, …)]"""
    return [f for f in found if f[1] <= SHORT] or sorted(found, key=lambda f: f[1])[:3] if part == 'evening' else found


def _backwards(moment):
    """Sorts later moments first."""
    try:
        return -datetime.fromisoformat(moment).timestamp()
    except ValueError:
        return 0


def sign(conn, child, now):
    """A short text that is another one when the hill is."""
    lists = conn.execute("SELECT COUNT(*), MAX(since), MAX(placed), SUM(wrapped != 0), MAX(CASE WHEN wrapped THEN sent_at END) FROM library WHERE person = ? AND state = 'active'", (child,)).fetchone()
    names = conn.execute("SELECT GROUP_CONCAT(c.id || c.name || COALESCE(c.thumbnail, ''), '|') FROM subscriptions s JOIN channels c ON c.id = s.channel WHERE s.person = ?", (child,)).fetchone()
    stars = conn.execute('SELECT COUNT(*), MAX(scheduled_at) FROM watch_later WHERE person = ?', (child,)).fetchone()
    own = conn.execute("SELECT GROUP_CONCAT(id || name || drawing || tint || '.' || photo, '|') FROM shelves WHERE person = ?", (child,)).fetchone()
    put = conn.execute(f"SELECT GROUP_CONCAT(l.video || l.channel, '|') FROM library l WHERE l.person = ? AND l.state = 'active' AND {library.ATTACHED}", (child,)).fetchone()
    about = [*lists, *names, *stars, *own, *put, shelves.holding(conn, child), filmkids.mark(conn, child), guardians(conn, child), called(conn, child), *of(conn, child).values(), time(conn, child, now)['part'], now.date().isoformat(), *people.card(conn, child).values()]
    return hashlib.blake2b(json.dumps(about).encode(), digest_size=8).hexdigest()


def now():
    return datetime.now()
