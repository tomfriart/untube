"""What somebody sent to a child, or what it asked for, waits in a present until the child opens it.

A line of its library is wrapped then: 1 it was sent, 2 it was asked for. What a channel brings is never wrapped.
"""
import kids
import library
import people
import schema


def waiting(conn, child):
    """What is in it, for who looks after the child, the last sent first."""
    return [{**dict(r), 'asked': r['asked'] == 2} for r in conn.execute(f"""SELECT v.id, v.title, v.thumbnail, COALESCE(v.duration, 0) AS duration, l.sent_by AS by, l.sent_at AS at, l.wrapped AS asked
        FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.wrapped AND {library.HAS} ORDER BY l.sent_at DESC, l.rowid DESC""", (child,))]


def _now(conn, child, now):
    """What may come out at this hour: at night nothing, and in the evening only what is short."""
    part, all_ = kids.time(conn, child, now)['part'], waiting(conn, child)
    return [] if part == 'night' else [v for v in all_ if 0 < v['duration'] <= kids.SHORT] if part == 'evening' else all_, all_


def how(conn, child, now):
    """How many can be opened, how many sleep until tomorrow, and who from. None: there is no present."""
    now_, all_ = _now(conn, child, now)
    return {'videos': len(now_), 'later': len(all_) - len(now_), 'from': [people.card(conn, p)['name'] for p in sorted({v['by'] for v in all_ if v['by']})]} if all_ else None


def open_now(conn, child, now):
    """The child opens it. Returns which videos came out."""
    with schema.step(conn):
        out = [v['id'] for v in _now(conn, child, now)[0]]
        library.unwrap(conn, child, out)
        return out
