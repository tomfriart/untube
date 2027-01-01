"""Questions of children: more time, or something to see; and new videos that a grown-up looks at first.

Everybody who looks after the child gets them, and the first answer counts. They stand in the same table as those of
members (asking.py), but nobody else sees or answers them. A new video waits in the list of the child (library.py);
here is what was said about it.
"""
import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone

import kids
import library
import people
import schema

DAYS = 30  # so long a subject waits, and an answer stays
MORE, CHOICES = 15, (15, 30, 60)  # minutes
SUBJECTS = ('trains', 'sea', 'space', 'boats', 'bikes', 'plants', 'music', 'cooking', 'surprise')
LETTERS, AT_ONCE = 80, 5  # of own words, and how many questions like that may wait
ANSWERS = {'time': ('no', 'more', 'games', 'end'), 'subject': ('no', 'sent'), 'words': ('no', 'sent')}
LATE = 'late'  # nobody answered

_KINDS = "('time', 'subject', 'words', 'new')"
# One for more time is about the day on which it was asked.
_OPEN = "r.answer = '' AND (r.kind IN ('subject', 'words') OR r.kind = 'time' AND r.subject = :day)"
_MINE = '(SELECT child FROM guardians WHERE person = :person)'
_THEIRS = f'r.person IN {_MINE}'
_NEW = f"library l JOIN videos v ON v.id = l.video WHERE l.state = 'waiting' AND v.file_path != '' AND l.person IN {_MINE}"


def _day(now):
    return now.date().isoformat()


def _add(conn, child, kind, subject, **facts):
    if conn.execute("SELECT 1 FROM requests WHERE person = ? AND kind = ? AND subject = ? AND answer = ''", (child, kind, subject)).fetchone():
        return None
    return conn.execute('INSERT INTO requests (person, kind, subject, facts, made) VALUES (?,?,?,?,?)', (child, kind, subject, json.dumps(facts), schema.now())).lastrowid


def _time(conn, child, now):
    """'' while there is nothing to ask for, else 'may', 'asked' or 'no'."""
    if kids.time(conn, child, now)['why'] not in ('minutes', 'hours'):
        return ''
    row, may = conn.execute("SELECT answer FROM requests WHERE person = ? AND kind = 'time' AND subject = ? ORDER BY id DESC LIMIT 1", (child, _day(now))).fetchone(), 'may' if kids.of(conn, child)['may_ask'] else ''
    return may if not row else {'': 'asked', 'no': 'no'}.get(row[0], may)


def ask_time(conn, child, now):
    """Its number, or None when it waits already. ValueError: not now."""
    with schema.step(conn):
        if _time(conn, child, now) not in ('may', 'asked'):
            raise ValueError('There is no more time to ask for now.')
        return _add(conn, child, 'time', _day(now))


def ask_end(conn, child, now):
    """The time is over in the middle of a film, and a grown-up wants to be asked then. Its number, or None when there is nothing to ask, or it was asked."""
    with schema.step(conn):
        film = kids.stays(conn, child, now) if kids.of(conn, child)['films_over'] == 'ask' and _time(conn, child, now) in ('', 'may') else None
        return _add(conn, child, 'time', _day(now), film=film['title'], left=film['left']) if film else None


def ask_subject(conn, child, subject):
    if subject not in SUBJECTS:
        raise ValueError('There is no such subject.')
    with schema.step(conn):
        return _add(conn, child, 'subject', subject)


def ask_words(conn, child, text):
    """In its own words, which only the older look has."""
    text = ' '.join(text.split()) if isinstance(text, str) else ''
    if not 0 < len(text) <= LETTERS:
        raise ValueError(f'Say what it is about, in at most {LETTERS} letters.')
    with schema.step(conn):
        if kids.of(conn, child)['look'] != 'older':
            raise ValueError('Own words are for the older look.')
        waits = _asked(conn, child, 'words')
        if text not in waits and len(waits) >= AT_ONCE:
            raise ValueError(f'{AT_ONCE} questions wait already.')
        return _add(conn, child, 'words', text)


def _asked(conn, child, kind):
    return [r[0] for r in conn.execute("SELECT subject FROM requests WHERE person = ? AND kind = ? AND answer = '' ORDER BY id", (child, kind))]


def how(conn, child, now):
    """What the child can ask for now, and what it waits for."""
    return {'time': _time(conn, child, now), 'subjects': _asked(conn, child, 'subject'), 'words': _asked(conn, child, 'words')}


# ── For who looks after them ──

def _shown(conn, row):
    return {'id': row['id'], 'kind': row['kind'], 'subject': row['subject'], 'who': people.card(conn, row['person']), 'made': row['made'], **json.loads(row['facts'])}


def waiting(conn, person, now, child=None):
    """What there is to answer: the questions, and then the new videos, each from the oldest on."""
    rows = conn.execute(f'SELECT r.* FROM requests r WHERE {_OPEN} AND {_THEIRS} AND (:child IS NULL OR r.person = :child) ORDER BY r.id', {'day': _day(now), 'person': person, 'child': child}).fetchall()
    found = []
    for r in rows:
        shown = _shown(conn, r)
        if r['kind'] == 'time':
            t = kids.time(conn, r['person'], now)
            s = kids.of(conn, r['person'])
            shown.update(watched=t['watched'], most=t['most'], closes=s['closes'], games=s['games'] and kids.to_play(conn, r['person'], now) is not None)
        found.append(shown)
    new = conn.execute(f'SELECT l.person, l.since, v.id, v.title, v.channel_name, v.duration, v.file_path, v.adult FROM {_NEW} AND (:child IS NULL OR l.person = :child) ORDER BY l.since, l.rowid', {'person': person, 'child': child})
    return found + [{'id': v['id'], 'kind': 'new', 'who': people.card(conn, v['person']), 'made': v['since'], 'title': v['title'], 'channel': v['channel_name'], 'duration': v['duration'],
                     'file': v['file_path'], 'adult': bool(v['adult'])} for v in new.fetchall()]


def count(conn, person, now):
    """How much there is to answer, for each child that has anything."""
    return dict(conn.execute(f'SELECT child, COUNT(*) FROM (SELECT r.person AS child FROM requests r WHERE {_OPEN} AND {_THEIRS} UNION ALL SELECT l.person FROM {_NEW}) GROUP BY child',
                             {'day': _day(now), 'person': person}).fetchall())


def answered(conn, person):
    since = (datetime.now(timezone.utc) - timedelta(days=DAYS)).isoformat()
    rows = conn.execute(f"SELECT r.* FROM requests r WHERE r.kind IN {_KINDS} AND r.answer != '' AND r.answered > :since AND {_THEIRS} ORDER BY r.answered DESC, r.id DESC", {'since': since, 'person': person}).fetchall()
    return [{**_shown(conn, r), 'answer': r['answer'], 'answered': r['answered'], 'by': people.card(conn, r['answered_by']) if r['answered_by'] else None} for r in rows]


def signature(conn, person, now):
    """A short text that is another one when something changed in the questions of these children."""
    rows = conn.execute(f"SELECT r.id, r.answer FROM requests r WHERE r.kind IN {_KINDS} AND {_THEIRS} ORDER BY r.id", {'person': person})
    new = conn.execute(f'SELECT l.person, l.video FROM {_NEW} ORDER BY l.person, l.video', {'person': person})
    return hashlib.blake2b(repr([_day(now), *map(tuple, rows), *map(tuple, new)]).encode(), digest_size=8).hexdigest()


def answer(conn, request, person, what, now, minutes=MORE):
    """'done', or 'late' when somebody was first or the day is over. LookupError: not a question for them."""
    with schema.step(conn):
        row = conn.execute(f"SELECT * FROM requests WHERE id = ? AND kind IN {_KINDS} AND kind != 'new'", (request,)).fetchone()
        if not row or not kids.looks_after(conn, person, row['person']):
            raise LookupError(request)
        left = json.loads(row['facts']).get('left')
        if what not in ANSWERS[row['kind']] or what == 'end' and not left or what in ('more', 'games') and (type(minutes) is not int or minutes not in CHOICES):
            raise ValueError('There is no such answer.')
        if row['answer'] or row['kind'] == 'time' and row['subject'] != _day(now):
            return 'late'
        _close(conn, 'id = ?', (request,), what, person, minutes if what in ('more', 'games') else None)
        if what == 'more':
            kids.more(conn, row['person'], minutes, now)
        elif what == 'games':
            kids.more_games(conn, row['person'], minutes, now)
        elif what == 'end':
            kids.more(conn, row['person'], left + 2, now)  # standing still for a moment is no end
        return 'done'


def judge(conn, child, vid, person, what):
    """A grown-up looked at a new video: 'show' or 'skip'. Returns 'done', or 'late' when somebody was first. LookupError: nothing of a child of theirs."""
    with schema.step(conn):
        line = library.line(conn, child, vid)
        if not line or not kids.looks_after(conn, person, child):
            raise LookupError(vid)
        if what not in ('show', 'skip'):
            raise ValueError('There is no such answer.')
        return 'done' if _judged(conn, child, vid, line['since'], what, person) else 'late'


def _judged(conn, child, vid, since, what, person):
    facts = library.facts(conn, vid)
    if not (library.show if what == 'show' else library.pass_over)(conn, child, vid):
        return False
    conn.execute("INSERT INTO requests (person, kind, subject, facts, made, answer, answered, answered_by) VALUES (?,'new',?,?,?,?,?,?)",
                 (child, vid, json.dumps({'title': facts['title'], 'channel': facts['channel_name']}), since, what, schema.now(), person))
    return True


def _close(conn, which, values, what, person, minutes=None):
    if minutes:
        conn.execute(f"UPDATE requests SET facts = json_set(facts, '$.minutes', ?) WHERE answer = '' AND {which}", (minutes, *values))
    conn.execute(f"UPDATE requests SET answer = ?, answered = ?, answered_by = ? WHERE answer = '' AND {which}", (what, schema.now(), person, *values))


def settled(conn, child, person, what, minutes=None):
    """Somebody gave time or stopped it on their own: nobody has to answer any more."""
    with schema.step(conn):
        _close(conn, "kind = 'time' AND person = ?", (child,), what, person, minutes)


# ── From a message on a phone ──

def _hash(code):
    return hashlib.sha256(code.encode()).hexdigest()


def code(conn, request, person):
    """Whoever has this answers that question as that person, once. It is only told to that person."""
    new = secrets.token_urlsafe(32)
    with schema.step(conn):
        conn.execute('INSERT INTO answer_codes (code, request, person) VALUES (?,?,?)', (_hash(new), request, person))
    return new


def buttons(conn, request):
    """What fits on a phone, which shows three: (what it says, what it does)."""
    film = 'left' in json.loads(conn.execute('SELECT facts FROM requests WHERE id = ?', (request,)).fetchone()[0])
    return (('To the end', 'end'), ('15 minutes', '15'), ('No', 'no')) if film else (('15 minutes', '15'), ('30 minutes', '30'), ('No', 'no'))


def answer_with(conn, given, what, now):
    """As answer(). LookupError: there is no such code or button."""
    row = conn.execute('SELECT request, person FROM answer_codes WHERE code = ?', (_hash(given),)).fetchone()
    if not row or what not in [does for _, does in buttons(conn, row['request'])]:
        raise LookupError(what)
    return answer(conn, row['request'], row['person'], *(('more', now, int(what)) if what.isdigit() else (what, now)))


def expire(conn, now):
    """Closes what nobody answered. Returns the new videos that the child does not get because of that."""
    with schema.step(conn):
        long_ago = (now - timedelta(days=DAYS)).astimezone(timezone.utc).isoformat()
        _close(conn, "(kind = 'time' AND subject != ? OR kind IN ('subject', 'words') AND made < ?)", (_day(now), long_ago), LATE, None)
        conn.execute("DELETE FROM answer_codes WHERE request IN (SELECT id FROM requests WHERE answer != '')")
        old = conn.execute("SELECT person, video, since FROM library WHERE state = 'waiting' AND since < ?", (long_ago,)).fetchall()
        return [vid for child, vid, since in old if _judged(conn, child, vid, since, LATE, None)]
