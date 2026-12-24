"""Questions: somebody who asks first wants what is not here yet, and an admin answers. The first answer counts."""
import hashlib
import json
from datetime import datetime, timedelta, timezone

import downloads
import following
import library
import people
import schema

DAYS = 30  # a question waits, and an answer stays, as long as this
SHOWN = 7  # days that who asked sees the answer
ANSWERS = {'channel': ('no', 'all', 'new'), 'video': ('no', 'yes')}
LATE = 'late'  # nobody answered

_KINDS = "('channel', 'video')"  # those of children are in wishes.py
# Open, and still of use: who asked may have got it another way.
_OPEN = f"""r.kind IN {_KINDS} AND r.answer = '' AND NOT CASE r.kind
    WHEN 'video' THEN EXISTS (SELECT 1 FROM library WHERE person = r.person AND video = r.subject AND state IN ('active', 'rejected', 'wanted'))
    ELSE EXISTS (SELECT 1 FROM subscriptions WHERE person = r.person AND channel = r.subject AND (download_mode = 'all' AND max_days_old = 0 OR NOT COALESCE(json_extract(r.facts, '$.older'), 0))) END"""
_DROP = f"DELETE FROM requests WHERE kind IN {_KINDS} AND answer = '' AND id NOT IN (SELECT r.id FROM requests r WHERE {_OPEN})"


def ask(conn, person, kind, subject, facts):
    """Returns its number, or None when the same question is open already. `facts`: name, url and thumbnail; `older`: they have the channel and want its older videos too."""
    with schema.step(conn):
        conn.execute(_DROP)
        if conn.execute("SELECT 1 FROM requests WHERE person = ? AND kind = ? AND subject = ? AND answer = ''", (person, kind, subject)).fetchone():
            return None
        return conn.execute('INSERT INTO requests (person, kind, subject, facts, made) VALUES (?,?,?,?,?)', (person, kind, subject, json.dumps(facts), schema.now())).lastrowid


def _before(days, now=None):
    return ((now or datetime.now(timezone.utc)) - timedelta(days=days)).isoformat()


def _list(conn, where, values=(), order='r.made DESC, r.id DESC'):
    minute, rows = _size_of_a_minute(conn), conn.execute(f'SELECT r.* FROM requests r WHERE {where} ORDER BY {order}', values).fetchall()
    return [_shown(conn, r, minute) for r in rows]


def _shown(conn, row, minute):
    facts = json.loads(row['facts'])
    space = lambda minutes: None if minutes is None or not minute else int(minutes * minute)
    seconds = facts.get('duration') or 0
    return {'id': row['id'], 'who': people.card(conn, row['person']), 'kind': row['kind'], 'subject': row['subject'], 'made': row['made'],
            'name': facts.get('name') or row['subject'], 'url': facts.get('url') or (f"https://www.youtube.com/watch?v={row['subject']}" if row['kind'] == 'video' else ''), 'picture': facts.get('thumbnail') or '', 'older': bool(facts.get('older')), 'duration': seconds,
            'videos': facts.get('videos'), 'newest': bool(facts.get('newest')), 'space': space(facts.get('minutes') if row['kind'] == 'channel' else seconds / 60 or None), 'monthly': space(facts.get('monthly')),
            'answer': row['answer'], 'answered': row['answered'], 'by': people.card(conn, row['answered_by']) if row['answered_by'] else None}


def _size_of_a_minute(conn):
    """Bytes, from what is here; 0 when that says nothing."""
    size, seconds = conn.execute("SELECT SUM(size), SUM(duration) FROM videos WHERE file_path != '' AND size > 0 AND duration > 0").fetchone()
    return size * 60 / seconds if seconds else 0


def mine(conn, person):
    """What someone asked for: what is still open, and the answers of the last days."""
    return _list(conn, f'r.person = ? AND ({_OPEN} OR r.answered > ?)', (person, _before(SHOWN)))


def videos(conn, person):
    """The videos somebody waits for an answer about."""
    return {r['subject'] for r in conn.execute(f"SELECT r.subject FROM requests r WHERE r.person = ? AND r.kind = 'video' AND {_OPEN}", (person,))}


def signature(conn, person):
    """A short text that differs when something changed in what this person sees of questions: an admin sees all of them."""
    rows = conn.execute(f"SELECT id, answer, facts FROM requests WHERE kind IN {_KINDS} AND (person = :person OR (SELECT role FROM people WHERE id = :person) = 'admin') ORDER BY id", {'person': person})
    return hashlib.blake2b(repr([tuple(r) for r in rows]).encode(), digest_size=8).hexdigest()


# ── For admins ──

def waiting(conn):
    return _list(conn, _OPEN, order='r.id')


def how_many(conn):
    return conn.execute(f'SELECT COUNT(*) FROM requests r WHERE {_OPEN}').fetchone()[0]


def answered(conn, days=DAYS):
    return _list(conn, f"r.kind IN {_KINDS} AND r.answer != '' AND r.answered > ?", (_before(days),), 'r.answered DESC, r.id DESC')


def one(conn, request):
    row = conn.execute(f'SELECT r.* FROM requests r WHERE r.id = ? AND r.kind IN {_KINDS}', (request,)).fetchone()
    return _shown(conn, row, _size_of_a_minute(conn)) if row else None


def learn(conn, request, facts):
    """Keeps what was looked up meanwhile."""
    with schema.step(conn):
        row = conn.execute('SELECT facts FROM requests WHERE id = ?', (request,)).fetchone()
        if row:
            conn.execute('UPDATE requests SET facts = ? WHERE id = ?', (json.dumps({**json.loads(row['facts']), **facts}), request))


def answer(conn, request, by, what):
    """Does what was answered. None when somebody was first; else {person, kind, subject, next, taken}: `next` is what there is to do now ('check', 'download', 'sort' or ''), `taken` what they have at once of a channel."""
    with schema.step(conn):
        if not conn.execute(f"UPDATE requests SET answer = ?, answered = ?, answered_by = ? WHERE id = ? AND kind IN {_KINDS} AND answer = ''", (what, schema.now(), by, request)).rowcount:
            return None
        row = conn.execute('SELECT person, kind, subject, facts FROM requests WHERE id = ?', (request,)).fetchone()
        person, kind, subject, facts = row['person'], row['kind'], row['subject'], json.loads(row['facts'])
        then, taken = ('', []) if what == 'no' else _give(conn, person, subject, facts, what) if kind == 'channel' else (_fetch(conn, person, subject, facts), [])
        return {'person': person, 'kind': kind, 'subject': subject, 'next': then, 'taken': taken}


def _give(conn, person, cid, facts, what):
    """Returns what there is to do, and which videos they have at once: those that are here already."""
    mode = {'all': 'all', 'new': 'latest'}[what]
    if following.follow(conn, person, {**{k: facts.get(k) for k in ('name', 'url', 'thumbnail', 'subscriber_count')}, 'id': cid, 'download_mode': mode}):
        return 'check', library.take(conn, person, cid, library.ready(conn, person, cid, people.settings(conn, person)))
    if what == 'new':
        return '', []
    following.change(conn, person, cid, {'download_mode': mode, 'max_days_old': 0})
    return 'check', []


def _fetch(conn, person, vid, facts):
    cid = facts.get('channel')
    if not cid or not following.channel(conn, person, cid):
        cid = following.singles(conn, person)['id']
    stub = {'id': vid, 'title': facts.get('name') or vid, 'duration': facts.get('duration') or 0, 'thumbnail': facts.get('thumbnail') or '', 'url': facts.get('url') or f'https://www.youtube.com/watch?v={vid}'}
    return 'sort' if downloads.want(conn, person, stub, cid, downloads.BY_HAND) == 'active' else 'download'


def expire(conn, now=None):
    """Nobody answered in time. What nobody needs to answer any more goes without a trace."""
    with schema.step(conn):
        conn.execute(_DROP)
        conn.execute(f"UPDATE requests SET answer = ?, answered = ? WHERE kind IN {_KINDS} AND answer = '' AND made < ?", (LATE, (now or datetime.now(timezone.utc)).isoformat(), _before(DAYS, now)))
