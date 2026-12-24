"""Tags, and the rules that tag, keep or reject a new video. Each belongs to one person."""
import sqlite3

import schema
from helpers import evaluate_rules


def _shown(row):
    return {k: row[k] for k in row.keys() if k != 'person'}


def _own_tag(conn, person, tag):
    return conn.execute('SELECT 1 FROM tags WHERE person = ? AND id = ?', (person, tag)).fetchone() is not None


# ── Tags ──

def tags(conn, person):
    return [_shown(r) for r in conn.execute(
        'SELECT t.*, (SELECT COUNT(*) FROM video_tags WHERE tag_id = t.id) AS video_count,'
        ' (SELECT COUNT(*) FROM channel_tags WHERE tag_id = t.id) AS channel_count'
        ' FROM tags t WHERE person = ? ORDER BY name', (person,))]


def make_tag(conn, person, name, colour):
    """Returns its number, or None when this person has a tag of that name."""
    with schema.step(conn):
        made = conn.execute('INSERT OR IGNORE INTO tags (person, name, color) VALUES (?,?,?)', (person, name, colour))
        return made.lastrowid if made.rowcount else None


def change_tag(conn, person, tag, *, name=None, color=None):
    """False when another tag has that name already."""
    try:
        with schema.step(conn):
            for column, value in (('name', name), ('color', color)):
                if value is not None:
                    conn.execute(f'UPDATE tags SET {column} = ? WHERE person = ? AND id = ?', (value.strip(), person, tag))
    except sqlite3.IntegrityError:
        return False
    return True


def delete_tag(conn, person, tag):
    with schema.step(conn):
        conn.execute('DELETE FROM tags WHERE person = ? AND id = ?', (person, tag))


def channel_tags(conn, person, cid):
    return [_shown(r) for r in conn.execute(
        'SELECT t.* FROM tags t JOIN channel_tags ct ON ct.tag_id = t.id'
        ' WHERE t.person = ? AND ct.channel_id = ? ORDER BY t.name', (person, cid))]


def tag_channel(conn, person, cid, tag):
    """False when this person has no such tag."""
    with schema.step(conn):
        if not _own_tag(conn, person, tag):
            return False
        conn.execute('INSERT OR IGNORE INTO channel_tags (channel_id, tag_id) VALUES (?,?)', (cid, tag))
        return True


def untag_channel(conn, person, cid, tag=None):
    """Takes one tag off a channel, or all of this person's."""
    with schema.step(conn):
        conn.execute('DELETE FROM channel_tags WHERE channel_id = :channel AND (:tag IS NULL OR tag_id = :tag)'
                     ' AND tag_id IN (SELECT id FROM tags WHERE person = :person)', {'channel': cid, 'tag': tag, 'person': person})


# ── Rules ──

_FIELDS = ('name', 'pattern', 'match_type', 'field', 'action', 'tag_id', 'enabled')


def _checked(conn, person, fields):
    unknown = set(fields) - set(_FIELDS)
    if unknown:
        raise ValueError(f'Unknown: {sorted(unknown)[0]}')
    if fields.get('tag_id') is not None and not _own_tag(conn, person, fields['tag_id']):
        raise ValueError('Unknown tag')
    fields = {k: (v or '').strip() if k in ('name', 'pattern') else v for k, v in fields.items()}
    return {**fields, 'enabled': int(bool(fields['enabled']))} if 'enabled' in fields else fields


def all_of(conn, person):
    return [_shown(r) for r in conn.execute('SELECT * FROM rules WHERE person = ? ORDER BY id', (person,))]


def make_rule(conn, person, **fields):
    """Raises ValueError for a value that can not be."""
    try:
        with schema.step(conn):
            given = {**_checked(conn, person, fields), 'person': person, 'created_at': schema.now()}
            return conn.execute(f"INSERT INTO rules ({', '.join(given)}) VALUES ({', '.join('?' * len(given))})", list(given.values())).lastrowid
    except sqlite3.IntegrityError as e:
        raise ValueError('That can not be in a rule') from e


def change_rule(conn, person, rule, **fields):
    try:
        with schema.step(conn):
            for column, value in _checked(conn, person, fields).items():
                conn.execute(f'UPDATE rules SET {column} = ? WHERE person = ? AND id = ?', (value, person, rule))
    except sqlite3.IntegrityError as e:
        raise ValueError('That can not be in a rule') from e


def delete_rule(conn, person, rule):
    with schema.step(conn):
        conn.execute('DELETE FROM rules WHERE person = ? AND id = ?', (person, rule))


def apply(conn, person, vid):
    """Gives a video this person's tags; True when one of their rules rejects it.

    "Keep" beats "reject": a kept video is simply never rejected by a rule. It
    does not take back one that was rejected by hand.
    """
    with schema.step(conn):
        video = conn.execute('SELECT title, description FROM videos WHERE id = ?', (vid,)).fetchone()
        if not video:
            return False
        found, decision = evaluate_rules(conn.execute('SELECT * FROM rules WHERE person = ? AND enabled = 1', (person,)).fetchall(),
                                         video['title'], video['description'])
        conn.executemany('INSERT OR IGNORE INTO video_tags (video_id, tag_id) VALUES (?,?)', [(vid, tag) for tag in found])
        return decision == 'reject'


def kept(conn, person, rows):
    """Ids among `rows` (with id, title and description) that a "keep" rule protects."""
    keep = conn.execute("SELECT * FROM rules WHERE person = ? AND enabled = 1 AND action = 'keep'", (person,)).fetchall()
    return {r['id'] for r in rows if keep and evaluate_rules(keep, r['title'], r['description'])[1] == 'keep'}
