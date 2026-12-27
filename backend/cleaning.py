"""Which videos the four automatic jobs pick from someone's list. Nothing is changed here."""
from datetime import datetime, timedelta, timezone

import following
import library
import rules


def _before(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _age(moment):
    """In days; None when that is not known."""
    try:
        when = datetime.fromisoformat(moment)
    except ValueError:
        return None
    when = when if when.tzinfo else when.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - when).total_seconds() / 86400


# What waits for a grown-up is not there yet for the child; its days begin when it is.
_THERE = "('active', 'rejected')"

# A favourite of a child stays until it takes the star away, whatever else is cleaned; so does what a grown-up put in a channel.
_NO_FAVOURITE = f" AND NOT (l.video IN (SELECT video_id FROM watch_later WHERE person = l.person) AND (SELECT role FROM people WHERE id = l.person) = 'child') AND NOT {library.SHELVED} AND NOT {library.ATTACHED}"


def old(conn, person, settings):
    """In the list for as many days as the channel keeps videos, or else as the general setting says; 0 keeps them, and so does "keep its videos". What somebody sent has them all from then on."""
    general, picked = int(settings.get('auto_delete_days') or 0), []
    for vid, added, own in conn.execute('SELECT l.video, MAX(l.added, l.sent_at), s.auto_delete_days FROM library l LEFT JOIN subscriptions s ON s.person = l.person AND s.channel = l.channel'
                                        f" WHERE l.person = ? AND l.state IN {_THERE} AND l.was != 'kept'{_NO_FAVOURITE} ORDER BY l.video", (person,)):
        days, age = general if own is None else own, _age(added)
        if days > 0 and age is not None and age >= days:
            picked.append(vid)
    return picked


def over_limit(conn, person, size):
    """Per channel what is more than "keep the last N" or than its most space, the oldest first out. What somebody sent is left out until it is opened. `size(path)` gives bytes."""
    picked = {}
    for ch in following.channels(conn, person):
        keep, most = int(ch['keep_last_n'] or 0), float(ch['max_storage_gb'] or 0) * 1024 ** 3
        if ch['id'] == 'uncategorized' or (keep <= 0 and most <= 0):
            continue
        # An upload day is YYYYMMDD and a moment is ISO: both as days, so videos without an upload day are in their place.
        rows = conn.execute(f"""SELECT v.id, v.file_path FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.channel = ? AND l.state IN {_THERE} AND l.sent_at = ''{_NO_FAVOURITE}
            ORDER BY CASE WHEN v.upload_date != '' THEN substr(v.upload_date, 1, 8) ELSE replace(substr(l.placed, 1, 10), '-', '') END DESC, v.rowid""", (person, ch['id'])).fetchall()
        stay, out = (rows[:keep], rows[keep:]) if keep > 0 else (rows, [])
        if most > 0:
            sizes = [size(r['file_path']) for r in stay]
            while stay and sum(sizes) > most:
                out.append(stay.pop()); sizes.pop()
        if out:
            picked[ch['id']] = [r['id'] for r in out]
    return picked


def watched(conn, person, settings):
    """Watched to the end more than so many days ago; not what a "keep" rule protects or was kept from a removed channel, nor what is saved when that is set, nor what somebody sent and was not opened yet."""
    days = int(settings.get('smart_retention_days') or 0)
    if days <= 0:
        return []
    saved = '' if not settings.get('smart_retention_protect_liked', True) else (
        ' AND v.id NOT IN (SELECT video_id FROM playlist_videos JOIN playlists ON id = playlist_id WHERE person = :person)'
        ' AND v.id NOT IN (SELECT video_id FROM watch_later WHERE person = :person)')
    rows = conn.execute('SELECT v.id, v.title, v.description FROM library l JOIN videos v ON v.id = l.video JOIN watch_progress p ON p.person = l.person AND p.video_id = l.video'
                        " WHERE l.person = :person AND l.state = 'active' AND l.was != 'kept' AND l.sent_at = '' AND v.duration > 0 AND p.time >= v.duration * 0.95 AND p.updated_at != '' AND p.updated_at < :before" + _NO_FAVOURITE + saved,
                        {'person': person, 'before': _before(days)}).fetchall()
    kept = rules.kept(conn, person, rows)
    return [r['id'] for r in rows if r['id'] not in kept]


def long_rejected(conn, person, settings):
    """Rejected more than so many days ago; counts from the rejecting, so nothing goes sooner than that."""
    days = int(settings.get('rejected_retention_days') or 0)
    return [] if days <= 0 else [r[0] for r in conn.execute(
        "SELECT video FROM library WHERE person = ? AND state = 'rejected' AND since != '' AND since < ? ORDER BY video", (person, _before(days)))]
