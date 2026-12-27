"""The waiting list for downloads, who wants what, and the workers that empty it.

One row per video, in the library, so a restart forgets nothing. What waits
has state 'queued', what a worker is busy with 'downloading'.
"""
import json
import logging
import threading
from datetime import datetime, timedelta, timezone

import checking
import following
import library
import people
import schema
from helpers import retry_delay

logger = logging.getLogger(__name__)

TRIES = 6
BY_HAND, FIRST = 10, 50  # priorities; a check gives 0, the page sets up to 100
LOST = 'It stopped, and the reason could not be saved'
LOOK_EVERY = 60  # seconds: for what gets due, quiet hours that end, a disk that has room again


# Who wants the video of a row; {on}: with its channel on, and that is not paused for everybody.
_BY = """FROM library w JOIN people p ON p.id = w.person LEFT JOIN subscriptions s ON s.person = w.person AND s.channel = w.channel LEFT JOIN channels k ON k.id = w.channel
                WHERE w.video = d.video_id AND w.state = 'wanted'"""
_ON = 's.enabled AND NOT k.paused'
# Who a download can start for. The rest of a paused channel waits, unless it was asked for by hand; so does who has no space left.
_FOR = f"{_BY} AND (d.priority > 0 OR {_ON}) AND w.person NOT IN (SELECT value FROM json_each(:full))"


def _row(channel='d.channel_id', only='', more=''):
    """A row, with what the page wants to know about it. `turn`: the longest ago that somebody had a turn for whom it can start, None when it has to wait."""
    return f"""
    SELECT d.n, d.video_id, {channel} AS channel_id, d.url, d.title, d.duration, d.thumbnail, d.attempts, d.next_attempt, d.last_error, d.created_at, d.state, d.started_at, d.priority,
        CASE WHEN {channel} = 'uncategorized' AND v.channel_name != '' THEN v.channel_name ELSE COALESCE(c.name, '') END AS channel_name, COALESCE(v.upload_date, '') AS upload_date,
        EXISTS (SELECT 1 {_BY} AND {_ON}) AS channel_on, (SELECT MIN(p.last_turn) {_FOR}) AS turn{more}
    FROM downloads d {only} LEFT JOIN channels c ON c.id = {channel} LEFT JOIN videos v ON v.id = d.video_id"""


_ROW = _row()
_ALL = _row(more=f', (SELECT COUNT(*) {_BY}) AS people')
_OWN = _row('l.channel', "JOIN library l ON l.video = d.video_id AND l.person = :person AND l.state = 'wanted'")
_ORDER = " ORDER BY d.state != 'downloading', d.priority DESC, d.next_attempt, d.n"  # what runs, then the rest as it is taken


def rows(conn):
    """The whole list, for everybody. `people`: how many want it, which is for admins only."""
    return [dict(r) for r in conn.execute(_ALL + _ORDER, _full(conn))]


def own_rows(conn, person):
    """What someone wants, each under the channel where they have it."""
    return [dict(r) for r in conn.execute(_OWN + _ORDER, {'person': person, **_full(conn)})]


def _full(conn):
    """For the queries above: who has no space left. Only counted when something waits."""
    waits = conn.execute("SELECT 1 FROM downloads WHERE state = 'queued' LIMIT 1").fetchone()
    return {'full': json.dumps(sorted(library.full(conn)) if waits else [])}


def takers(conn, vid):
    """Everyone who wants a video: the person, the channel they want it under, that channel as they have it (None when they left it), their settings, and the highest quality they may have."""
    found = []
    for person in library.wanted_by(conn, vid):
        cid = library.line(conn, person, vid)['channel']
        found.append({'person': person, 'channel': cid, 'wish': following.channel(conn, person, cid), 'settings': people.settings(conn, person), 'quality': people.quality(conn, person)})
    return found


def due(conn, busy=(), turns=True, full=None):
    """The next one to download, or None: by hand first, then with `turns` for who had their last turn longest ago, then the oldest.

    `busy`: what a worker is still stopping with; asked for again meanwhile it waits for that.
    """
    row = conn.execute(f"""{_ROW} WHERE d.state = 'queued' AND d.next_attempt <= :now AND turn IS NOT NULL AND d.video_id NOT IN (SELECT value FROM json_each(:busy))
                           ORDER BY d.priority DESC, {'turn,' if turns else ''} d.n LIMIT 1""", {'now': schema.now(), 'busy': json.dumps(list(busy)), **(full or _full(conn))}).fetchone()
    return dict(row) if row else None


def take(conn, busy=(), turns=True):
    """The next one, now marked as downloading, or None. It is the turn of one of those who want it."""
    with schema.step(conn):
        full = _full(conn)
        job = due(conn, busy, turns, full)
        if job:
            conn.execute(f'UPDATE people SET last_turn = :now WHERE id = (SELECT (SELECT w.person {_FOR} ORDER BY p.last_turn, p.id LIMIT 1) FROM downloads d WHERE d.video_id = :vid)',
                         {'now': schema.now(), 'vid': job['video_id'], **full})
            job.update(state='downloading', started_at=schema.now())
            _set(conn, job['video_id'], state=job['state'], started_at=job['started_at'])
        return job


def _set(conn, vid, **values):
    return conn.execute(f"UPDATE downloads SET {', '.join(f'{k} = ?' for k in values)} WHERE video_id = ?", (*values.values(), vid)).rowcount > 0


def _add(conn, stub, cid, priority=0):
    """Puts a video on the list. One that waits there after a failure keeps waiting, unless it is asked for by hand now."""
    now, vid = schema.now(), stub['id']
    with schema.step(conn):
        conn.execute(
            'INSERT INTO downloads (video_id, channel_id, url, title, duration, thumbnail, next_attempt, created_at, priority) VALUES (?,?,?,?,?,?,?,?,?)'
            ' ON CONFLICT(video_id) DO UPDATE SET priority = MAX(priority, excluded.priority),'
            "  channel_id = CASE WHEN excluded.channel_id = 'uncategorized' THEN channel_id ELSE excluded.channel_id END,"
            "  next_attempt = CASE WHEN excluded.priority > 0 AND state = 'queued' THEN excluded.next_attempt ELSE next_attempt END",
            (vid, cid, stub.get('url') or f'https://www.youtube.com/watch?v={vid}', stub.get('title') or '', int(stub.get('duration') or 0),
             stub.get('thumbnail') or '', now, now, int(priority)))


def put_off(conn, vid, error, *, count=True, seconds=None):
    """Tries it again later. False when all tries are used up; then nothing changed."""
    with schema.step(conn):
        row = conn.execute('SELECT attempts FROM downloads WHERE video_id = ?', (vid,)).fetchone()
        if not row:
            return True  # taken off the list meanwhile
        tries = row[0] + bool(count)
        if tries > TRIES:
            return False
        later = datetime.now(timezone.utc) + timedelta(seconds=seconds or retry_delay(tries))
        return _set(conn, vid, state='queued', started_at='', attempts=tries, next_attempt=later.isoformat(), last_error=str(error)[:500])


def want(conn, person, stub, cid, priority=0):
    """Someone wants this video, under this channel. Returns 'active' when it is there, 'wanted' when it has to be downloaded first."""
    vid = stub['id']
    with schema.step(conn):
        has = library.line(conn, person, vid)
        if has and has['state'] in library.THERE:
            return 'active'
        there = conn.execute("SELECT channel_id, downloaded_at FROM videos WHERE id = ? AND file_path != ''", (vid,)).fetchone()
        if not there:
            library.wish(conn, person, vid, cid)
            _add(conn, stub, cid, priority)
            return 'wanted'
        # What a check found stands at the day it was downloaded, so older videos do not push new ones down.
        library.give(conn, person, vid, cid, placed=there['downloaded_at'] if priority < BY_HAND else '')
        if there['channel_id'] in ('', 'uncategorized'):
            conn.execute('UPDATE videos SET channel_id = ? WHERE id = ?', (cid, vid))
        pass_on(conn, person, vid, cid, priority >= BY_HAND, placed=there['downloaded_at'] if priority < BY_HAND else '')
        library.settle(conn, [vid])
        return 'active'


def pass_on(conn, person, vid, cid, by_hand, *, added='', placed=''):
    """Someone has a video of a channel now. A child they look after that has this channel gets it too: at once, or when somebody looked at it first.

    Not what the child had before, or was not to have. What was not chosen by hand has to be within its limits. Returns who got it.
    """
    got = []
    for child, in conn.execute("SELECT g.child FROM guardians g JOIN subscriptions s ON s.person = g.child AND s.channel = ? WHERE g.person = ? AND s.channel != 'uncategorized' AND NOT s.picked ORDER BY g.child", (cid, person)).fetchall():
        if library.line(conn, child, vid) or not by_hand and checking.refusal(library.facts(conn, vid), following.channel(conn, child, cid), people.settings(conn, child)):
            continue
        library.give(conn, child, vid, cid, added=added, placed=placed)
        got.append(child)
    return got


def take_out(conn, person, vid):
    """Someone takes this video out of the bin. False when it is not in there any more."""
    with schema.step(conn):
        row = conn.execute("SELECT channel_id FROM videos WHERE id = ? AND file_path != '' AND bin_since != ''", (vid,)).fetchone()
        if not row:
            return False
        cid = row[0] if row[0] and following.channel(conn, person, row[0]) else following.singles(conn, person)['id']
        return want(conn, person, {'id': vid}, cid, BY_HAND) == 'active'


def cancel(conn, person, vid):
    """Someone does not want it any more. Returns '' when they did not, 'kept' when others do, 'dropped', or 'stop' when it runs, for nobody now."""
    return library.unwish(conn, person, vid)


def stop(conn, vid):
    """Nobody gets it. Returns '' when nobody wanted it, 'dropped', or 'stop' when it runs."""
    with schema.step(conn):
        last = ''
        for person in library.wanted_by(conn, vid):
            last = library.unwish(conn, person, vid)
        return last


def refuse(conn, person, vid, reason):
    """The limits of this person say no. Returns the same as `cancel`."""
    return library.unwish(conn, person, vid, 'skipped', reason)


def arrive(conn, new):
    """The file is there. Returns who has it now: who wanted it, and the children they look after. For nobody it goes to the bin."""
    vid = new['id']
    with schema.step(conn):
        library.store(conn, new)
        row = conn.execute('SELECT priority FROM downloads WHERE video_id = ?', (vid,)).fetchone()
        who, by_hand, when = library.wanted_by(conn, vid), bool(row) and row[0] >= BY_HAND, {'added': new['downloaded_at'], 'placed': new['downloaded_at']}
        channel_of = {person: library.line(conn, person, vid)['channel'] for person in who}
        for person in who:
            was = library.line(conn, person, vid)
            library.give(conn, person, vid, was['channel'], **when, looked=bool(was['sent_at']))
            if was['was'] == 'kept':  # put under a channel by hand, while it was on its way
                library.hold(conn, person, vid)
            if was['sent_at']:
                library.sent(conn, was['sent_by'], person, vid, was['note'], asked=was['wrapped'] == 2)
        for person, cid in channel_of.items():  # after everybody who asked for it
            who += pass_on(conn, person, vid, cid, by_hand, **when)
        conn.execute('DELETE FROM downloads WHERE video_id = ?', (vid,))
        conn.execute('DELETE FROM leftovers WHERE video = ? AND file_path = ?', (vid, new['file_path']))
        library.settle(conn, [vid])
    return who


def give_up(conn, vid, reason=''):
    """Takes it off the list, for everybody who wants it. A reason is remembered: no check brings the video back then."""
    with schema.step(conn):
        row = conn.execute('SELECT channel_id FROM downloads WHERE video_id = ?', (vid,)).fetchone()
        stop(conn, vid)
        conn.execute('DELETE FROM downloads WHERE video_id = ?', (vid,))
        if reason:
            skip(conn, vid, reason, row[0] if row else '')


def skip(conn, vid, reason='', cid=''):
    """Remembers that YouTube does not give this video, and why."""
    with schema.step(conn):
        conn.execute(
            'INSERT INTO skipped_ids (video_id, reason, channel_id, created_at) VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET '
            "reason=CASE WHEN excluded.reason != '' THEN excluded.reason ELSE skipped_ids.reason END, "
            "channel_id=CASE WHEN excluded.channel_id != '' THEN excluded.channel_id ELSE skipped_ids.channel_id END, "
            "created_at=CASE WHEN skipped_ids.created_at = '' THEN excluded.created_at ELSE skipped_ids.created_at END",
            (vid, str(reason or '')[:500], cid or '', schema.now()))


# Without a person: an admin, for everybody.
_WANTS = " AND (:person IS NULL OR video_id IN (SELECT video FROM library WHERE person = :person AND state = 'wanted'))"


def hurry(conn, person, vid, *, again=False):
    """Now, and before others; for who wants it. With `again` its tries count from 0."""
    with schema.step(conn):
        return conn.execute(
            "UPDATE downloads SET state = 'queued', started_at = '', next_attempt = :now, priority = MAX(priority, :first), attempts = CASE WHEN :again THEN 0 ELSE attempts END"
            " WHERE video_id = :vid AND state = 'queued'" + _WANTS, {'now': schema.now(), 'first': FIRST, 'again': again, 'vid': vid, 'person': person}).rowcount > 0


def retry_all(conn, person):
    """Everything someone waits for is due now, and its tries count from 0. Returns how many."""
    with schema.step(conn):
        return conn.execute("UPDATE downloads SET next_attempt = :now, attempts = 0 WHERE state = 'queued'" + _WANTS, {'now': schema.now(), 'person': person}).rowcount


def prioritise(conn, person, vid, priority):
    with schema.step(conn):
        return conn.execute('UPDATE downloads SET priority = :priority WHERE video_id = :vid' + _WANTS, {'priority': priority, 'vid': vid, 'person': person}).rowcount > 0


def recover(conn):
    """At the start: what a worker was busy with waits again, before what never had its turn."""
    with schema.step(conn):
        conn.execute("UPDATE downloads SET state = 'queued', started_at = '', next_attempt = ?,"
                     " last_error = CASE WHEN last_error = '' THEN 'Interrupted by restart' ELSE last_error END WHERE state = 'downloading'", (schema.now(),))


def revive(conn, busy):
    """Nobody is busy with it, but the list says so: how it ended could not be written down. Counts as a try that failed."""
    for (vid,) in conn.execute("SELECT video_id FROM downloads WHERE state = 'downloading' AND video_id NOT IN (SELECT value FROM json_each(?))", (json.dumps(list(busy)),)).fetchall():
        logger.warning(f'{vid}: {LOST}')
        if not put_off(conn, vid, LOST):
            give_up(conn, vid, LOST)


class Workers:
    """Threads that do one job after the other: `take()` gives the next one or None, `work(job)` does it."""

    def __init__(self, take, work):
        self._take, self._work = take, work
        self._changed = threading.Condition()
        self._size = self._threads = self._busy = self._calls = 0
        self._stopped = False

    def resize(self, n):
        """At most `n` jobs at a time from now on. What runs is finished; threads start when they are needed first."""
        with self._changed:
            self._size = max(1, int(n))
            while self._threads < self._size and not self._stopped:
                self._threads += 1
                threading.Thread(target=self._run, name=f'download-{self._threads}', daemon=True).start()
            self._call()

    def wake(self):
        """There may be something to do."""
        with self._changed:
            self._call()

    def _call(self):
        self._calls += 1
        self._changed.notify_all()

    def stop(self, seconds):
        """No new jobs. Waits for those that run; False when they are not finished in time."""
        with self._changed:
            self._stopped = True
            self._changed.notify_all()
            return self._changed.wait_for(lambda: not self._busy, seconds)

    def _over(self):
        return self._stopped or self._threads > self._size

    def _run(self):
        while True:
            with self._changed:
                self._changed.wait_for(lambda: self._over() or self._busy < self._size)
                if self._over():
                    self._threads -= 1
                    return
                self._busy += 1
                calls = self._calls
            job = None
            try:
                job = self._take()
                if job is not None:
                    self._work(job)
            except Exception:
                logger.exception('A download worker ran into an error and goes on')
            with self._changed:
                self._busy -= 1
                self._changed.notify_all()
                if job is None:
                    self._changed.wait_for(lambda: self._over() or self._calls != calls, LOOK_EVERY)
