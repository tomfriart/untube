"""What UnTube does every so often. It remembers when it did something last, so a restart does not begin the wait anew."""
import json
from datetime import datetime, timedelta

import schema

SOON = timedelta(minutes=2)  # after a start, for what is late: the network may not be there yet


def _all(conn):
    row = conn.execute("SELECT value FROM settings WHERE key = 'last_done'").fetchone()
    try:
        said = json.loads(row[0]) if row else {}
    except ValueError:
        said = {}
    return said if isinstance(said, dict) else {}


def last(conn, job):
    """When this was done last, or when the wait for it began; None when that is not known."""
    try:
        at = datetime.fromisoformat(_all(conn)[job])
        return at if at.tzinfo else None
    except (KeyError, TypeError, ValueError):
        return None


def done(conn, job, now):
    """A row of its own, so no form with settings can touch it."""
    with schema.step(conn):
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_done', ?)", (json.dumps({**_all(conn), job: now.isoformat()}),))


def first(conn, job, every, now, since=None):
    """When something has to be done first after a start. `since`: when it was done last, as far as that shows elsewhere."""
    at = last(conn, job)
    if at is None or at > now:  # a clock that was wrong counts for nothing
        at = min(since or now, now)
        done(conn, job, at)
    return max(at + every, now + SOON)
