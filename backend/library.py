"""The lists: one line per person and video, which says what that video is to them.

A file stays as long as one list keeps it. Nothing here deletes a file: `settle`
says which ones nobody keeps, and the bin does the rest.
"""
import json

import checking
import following
import schema

THERE = ('active', 'rejected', 'waiting')  # whoever has a video like this has its file
KEEPS = ('wanted', *THERE)

_in = lambda states: '(' + ', '.join(f"'{s}'" for s in states) + ')'  # noqa: E731
IN_THERE = _THERE = _in(THERE)
_KEEPS = _in(KEEPS)
# Of a line `l` of a child: a grown-up put the video in a channel of the child's own (shelves.py), so it stays whatever else goes.
# What a child has on its screen: of a line `l` and its video `v`. HAS counts what is still in a present too.
HAS = "l.state = 'active' AND v.file_path != ''"
SEES = f'{HAS} AND NOT l.wrapped'
# A single video that a grown-up put under a YouTube channel of a child, where it did not come from.
ATTACHED = """(l.channel NOT IN ('', 'uncategorized') AND (SELECT role FROM people WHERE id = l.person) = 'child'
    AND (l.was = 'kept' OR l.channel != COALESCE((SELECT o.channel_id FROM videos o WHERE o.id = l.video), (SELECT d.channel_id FROM downloads d WHERE d.video_id = l.video), l.channel)))"""
SHELVED = 'EXISTS (SELECT 1 FROM shelf_videos i JOIN shelves s ON s.id = i.shelf WHERE i.video = l.video AND s.person = l.person)'
KEPT = f'EXISTS (SELECT 1 FROM library WHERE video = videos.id AND state IN {_KEEPS})'
_NEEDED = f'EXISTS (SELECT 1 FROM library WHERE video = videos.id AND state IN {_in((*KEEPS, "removed"))})'


# The videos of :person as they are to them, under the names that the answers have. A grey card (`ghost`) is a deleted
# video, or one on its way back; its file is not theirs. `there`: it still is there, so they can take it back at once. Not in here: gone, skipped, and what is only wanted.
MINE = f"""(
    SELECT v.id, v.title, v.description, l.channel AS channel_id, v.channel_name, v.duration, v.upload_date, v.view_count, v.like_count, v.thumbnail,
        CASE WHEN l.state IN {_THERE} THEN v.file_path ELSE '' END AS file_path, l.placed AS downloaded_at, v.is_short, v.height, v.codec,
        l.state NOT IN {_THERE} AS ghost, l.state NOT IN {_THERE} AND v.file_path != '' AS there, CASE WHEN l.state IN {_THERE} THEN '' ELSE l.since END AS ghost_at,
        v.metadata_updates, v.metadata_updated_at, v.subtitle_path, v.subtitle_checked,
        CASE WHEN l.state = 'rejected' OR l.was = 'rejected' THEN 'rejected' ELSE 'active' END AS status, l.state, l.since, l.sent_at
    FROM library l JOIN videos v ON v.id = l.video
    WHERE l.person = :person AND (l.state IN ('active', 'rejected', 'removed') OR l.was = 'removed'))"""


def video(conn, person, vid):
    """A video as it is to someone, or None when it is not in their list."""
    row = conn.execute(f'SELECT * FROM {MINE} WHERE id = :vid', {'person': person, 'vid': vid}).fetchone()
    return _shown(row) if row else None


def _shown(row):
    return {k: bool(v) if k in ('ghost', 'there', 'is_short') else v for k, v in dict(row).items() if k not in ('state', 'since')}


def singles(conn, person, most):
    """The videos someone asked for one by one, the newest upload first."""
    return [_shown(r) for r in conn.execute(f"SELECT * FROM {MINE} WHERE channel_id = 'uncategorized' AND status != 'rejected' ORDER BY upload_date DESC, downloaded_at DESC LIMIT :most",
                                            {'person': person, 'most': most})]


def at(conn, path):
    """The videos whose file this is."""
    return [r[0] for r in conn.execute('SELECT id FROM videos WHERE file_path = ?', (path,))]


def may_open(conn, person, path):
    """Whether it is in their list, or in that of a child they look after: also what waits there until they looked at it."""
    return conn.execute(f'SELECT 1 FROM videos v JOIN library l ON l.video = v.id WHERE v.file_path = ? AND (l.person = ? OR l.person IN (SELECT child FROM guardians WHERE person = ?)) AND l.state IN {_THERE}',
                        (path, person, person)).fetchone() is not None


def files(conn, person, vids):
    """{video: its file}, of those that may_open lets them open."""
    vids, found = list(vids), {}
    for i in range(0, len(vids), 500):
        some = vids[i:i + 500]
        found.update(conn.execute(f"""SELECT v.id, v.file_path FROM videos v WHERE v.id IN ({','.join('?' * len(some))}) AND v.file_path != '' AND EXISTS (SELECT 1 FROM library l
            WHERE l.video = v.id AND (l.person = ? OR l.person IN (SELECT child FROM guardians WHERE person = ?)) AND l.state IN {_THERE})""", (*some, person, person)).fetchall())
    return found


# ── One line ──

def line(conn, person, vid):
    row = conn.execute('SELECT * FROM library WHERE person = ? AND video = ?', (person, vid)).fetchone()
    return dict(row) if row else None


def _new(conn, person, vid, state, cid, added, placed):
    conn.execute('INSERT OR REPLACE INTO library (person, video, state, channel, added, placed, since) VALUES (?,?,?,?,?,?,?)',
                 (person, vid, state, cid, added, placed, schema.now()))


def _change(conn, person, vid, **values):
    conn.execute(f"UPDATE library SET {', '.join(f'{k} = ?' for k in values)} WHERE person = ? AND video = ?", (*values.values(), person, vid))


def give(conn, person, vid, cid, *, added='', placed='', looked=False):
    """Someone has this video now; its file is there. `placed` is its place in the feed. Without both: now, and on top.

    For a child 18+ waits, and so does a channel that is looked at first, unless a grown-up `looked` already.
    """
    with schema.step(conn):
        waits = conn.execute("""SELECT 1 FROM videos v, people p WHERE v.id = ? AND p.id = ? AND p.role = 'child'
            AND (v.adult OR NOT ? AND EXISTS (SELECT 1 FROM subscriptions WHERE person = p.id AND channel = ? AND look_first))""", (vid, person, looked, cid)).fetchone()
        _new(conn, person, vid, 'waiting' if waits else 'active', cid, added or schema.now(), placed or schema.now())


def show(conn, person, vid):
    """A grown-up looked at it: the child has it now, in front among the new ones. False when it does not wait any more."""
    now = schema.now()
    with schema.step(conn):
        return conn.execute("UPDATE library SET state = 'active', added = ?, placed = ?, since = ? WHERE person = ? AND video = ? AND state = 'waiting'", (now, now, now, person, vid)).rowcount > 0


def pass_over(conn, person, vid):
    """The child does not get it, and no check brings it back. False when it does not wait any more."""
    with schema.step(conn):
        if not _turn(conn, person, [vid], 'waiting', 'skipped'):
            return False
        opened(conn, person, vid)
        _change(conn, person, vid, was='', reason='a grown-up passed it over')
        settle(conn, [vid])
        return True


def wish(conn, person, vid, cid):
    """Someone wants this video, and its file is not there yet. A grey card stays where it is meanwhile."""
    with schema.step(conn):
        has = line(conn, person, vid)
        if has and has['state'] == 'wanted':
            if has['channel'] == 'uncategorized':
                _change(conn, person, vid, channel=cid)
        elif has and has['state'] == 'removed':
            _change(conn, person, vid, state='wanted', was='removed', channel=cid)
        else:
            _new(conn, person, vid, 'wanted', cid, schema.now(), schema.now())


def unwish(conn, person, vid, otherwise='', reason=''):
    """Takes back a wish. A deleted video is a deleted one again; of others the line goes, or becomes `otherwise`.

    Returns '' when it was not wanted, 'kept' when others want it, 'dropped', or
    'stop' when it is being downloaded, for nobody now.
    """
    with schema.step(conn):
        has = line(conn, person, vid)
        if not has or has['state'] != 'wanted':
            return ''
        if has['was'] == 'removed':
            _change(conn, person, vid, state='removed', was='')
        elif otherwise:
            _change(conn, person, vid, state=otherwise, reason=str(reason)[:500], since=schema.now())
        else:
            conn.execute('DELETE FROM library WHERE person = ? AND video = ?', (person, vid))
        if wanted_by(conn, vid):
            return 'kept'
        row = conn.execute('DELETE FROM downloads WHERE video_id = ? RETURNING state', (vid,)).fetchall()
        return 'stop' if row and row[0][0] == 'downloading' else 'dropped'


def skip(conn, person, vid, cid, reason):
    """The limits of this person say no before it was wanted. Does nothing when it is in their list."""
    with schema.step(conn):
        if not line(conn, person, vid):
            _new(conn, person, vid, 'skipped', cid, '', '')
            _change(conn, person, vid, reason=str(reason)[:500])


def wanted_by(conn, vid):
    return [r[0] for r in conn.execute("SELECT person FROM library WHERE video = ? AND state = 'wanted' ORDER BY person", (vid,))]


# ── What someone does with it ──

def _turn(conn, person, vids, was, becomes):
    now = schema.now()
    with schema.step(conn):
        return sum(conn.execute('UPDATE library SET state = ?, since = ? WHERE person = ? AND video = ? AND state = ?', (becomes, now, person, v, was)).rowcount for v in vids)


def reject(conn, person, vids):
    """Also hides the grey card of a deleted video. Returns how many."""
    with schema.step(conn):
        for vid in vids:
            opened(conn, person, vid)
        return _turn(conn, person, vids, 'active', 'rejected') + sum(
            conn.execute("UPDATE library SET was = 'rejected' WHERE person = ? AND video = ? AND state = 'removed' AND was = ''", (person, vid)).rowcount for vid in vids)


def unreject(conn, person, vids):
    return _turn(conn, person, vids, 'rejected', 'active')


def remove(conn, person, vids):
    """Deletes videos from someone's list; a grey card stays. Returns how many."""
    n = 0
    with schema.step(conn):
        for vid in vids:
            if conn.execute(f"UPDATE library SET was = CASE state WHEN 'rejected' THEN state ELSE '' END, state = 'removed', since = ?"
                            f' WHERE person = ? AND video = ? AND state IN {_THERE}', (schema.now(), person, vid)).rowcount:
                conn.execute('DELETE FROM watch_progress WHERE person = ? AND video_id = ?', (person, vid))
                opened(conn, person, vid)
                n += 1
    return n


def ready(conn, person, cid, settings):
    """Which videos of a channel someone would have at once: their files are here, their own limits allow them and they had none of them before."""
    wish = following.channel(conn, person, cid)
    return [v['id'] for v in conn.execute("SELECT id, duration FROM videos WHERE channel_id = ? AND file_path != '' AND id NOT IN (SELECT video FROM library WHERE person = ?)"
                                          ' ORDER BY downloaded_at, id', (cid, person)) if not checking.refusal(dict(v), wish, settings)]


def under(conn, person, vid, cid):
    """A single video of somebody stands under its channel from now on. False when it stood under one already."""
    with schema.step(conn):
        return conn.execute("UPDATE library SET channel = ?, was = CASE was WHEN 'kept' THEN '' ELSE was END WHERE person = ? AND video = ? AND channel = 'uncategorized'", (cid, person, vid)).rowcount > 0


def attach(conn, person, vid, cid, new=False):
    """A single video of a child stands under this channel from now on; 'uncategorized' takes it out again. False when it is not a single one: it came with its channel, and not just now (`new`). `kept`: one of that channel itself stays as well, whatever its limits say."""
    with schema.step(conn):
        return conn.execute(f"UPDATE library AS l SET channel = ?, was = 'kept' WHERE person = ? AND video = ? AND state IN {_KEEPS} AND (channel = 'uncategorized' OR ? OR {ATTACHED})", (cid, person, vid, new)).rowcount > 0


def hold(conn, person, vid):
    """No rule takes this one away."""
    with schema.step(conn):
        _change(conn, person, vid, was='kept')


def take(conn, person, cid, vids, looked=False):
    """Someone has these now, each at the day it was downloaded, so older ones do not push newer ones down. Returns those whose file is still here. `looked`: as in `give`."""
    with schema.step(conn):
        found = conn.execute("SELECT id, downloaded_at FROM videos WHERE file_path != '' AND id IN (SELECT value FROM json_each(?)) ORDER BY downloaded_at, id", (json.dumps(list(vids)),)).fetchall()
        for vid, day in found:
            give(conn, person, vid, cid, placed=day, looked=looked)
            _change(conn, person, vid, was='taken')
        settle(conn, [vid for vid, _ in found])
        return [vid for vid, _ in found]


def send(conn, person, to, vid, note, asked=False):
    """`person` sends someone a video whose file is here: it stands on top of their feed with a note, until they open it. Returns whether it is new to them."""
    with schema.step(conn):
        has = line(conn, to, vid)
        new, sees = not has or has['state'] not in THERE, bool(has) and has['state'] == 'active' and not has['wrapped']
        if new:
            cid = facts(conn, vid)['channel_id']
            give(conn, to, vid, cid if cid and following.channel(conn, to, cid) else following.singles(conn, to)['id'], looked=True)
        elif not facts(conn, vid)['adult']:
            show(conn, to, vid)
        unreject(conn, to, [vid])
        sent(conn, person, to, vid, note, asked, wrap=not sees)  # nothing disappears from the screen of a child
        settle(conn, [vid])
        return new


def sent(conn, person, to, vid, note='', asked=False, wrap=True):
    """It is in their list, or on its way there, because `person` sent it; to a child that `asked` for it or not. A child finds it in a present, unless its grown-ups do not want that."""
    wraps = conn.execute('SELECT wraps FROM kids WHERE person = ?', (to,)).fetchone()
    _change(conn, to, vid, sent_by=person, note=note, sent_at=schema.now(), wrapped=(2 if asked else 1) if wrap and wraps and wraps[0] else 0)


def unwrap(conn, person, vids=None):
    """These come out of the present, or everything does. They stay sent until they are watched."""
    with schema.step(conn):
        for vid in [r[0] for r in conn.execute('SELECT video FROM library WHERE person = ? AND wrapped', (person,))] if vids is None else vids:
            _change(conn, person, vid, wrapped=0)


def opened(conn, person, vid):
    """Nobody sent it any more: it stands in the feed like any other."""
    with schema.step(conn):
        conn.execute("UPDATE library SET sent_by = NULL, note = '', sent_at = '', wrapped = 0 WHERE person = ? AND video = ? AND sent_at != ''", (person, vid))


def take_back(conn, person, vid):
    """A removed video is back where it was, if its file is still there. Days count from now, and no rule looks at it again. False: it has to be downloaded."""
    with schema.step(conn):
        if not conn.execute("SELECT 1 FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.video = ? AND l.state = 'removed' AND v.file_path != ''", (person, vid)).fetchone():
            return False
        _change(conn, person, vid, state='active', was='', added=schema.now(), since=schema.now())
        settle(conn, [vid])
        return True


def forget(conn, person, vid):
    """Removes a deleted video for good: it never comes back by itself. False when it is not a deleted one."""
    with schema.step(conn):
        if not _turn(conn, person, [vid], 'removed', 'gone'):
            return False
        _clear(conn, person, vid)
        return True


def _clear(conn, person, vid, *, watched=True):
    """Everything of this person that hangs on a video; whether they opened it and their place in it only with `watched`."""
    for sql in ('DELETE FROM playlist_videos WHERE video_id = ? AND playlist_id IN (SELECT id FROM playlists WHERE person = ?)',
                'DELETE FROM video_tags WHERE video_id = ? AND tag_id IN (SELECT id FROM tags WHERE person = ?)',
                'DELETE FROM watch_later WHERE video_id = ? AND person = ?',
                'DELETE FROM shelf_videos WHERE video = ? AND shelf IN (SELECT id FROM shelves WHERE person = ?)',
                *(['DELETE FROM seen_videos WHERE video_id = ? AND person = ?', 'DELETE FROM watch_progress WHERE video_id = ? AND person = ?'] if watched else [])):
        conn.execute(sql, (vid, person))


def leave(conn, person, cid, *, keep):
    """Someone removes a channel, and keeps its videos among the single ones or not. What is kept, no rule about days deletes.

    What was wanted is not any more, and deleted videos never come back by
    themselves. Others do when the channel is added again, and what was watched
    still is then. Returns the downloads that run for nobody now.
    """
    with schema.step(conn):
        for vid, state in conn.execute(f'SELECT l.video, l.state FROM library l WHERE l.person = ? AND l.channel = ? AND ({SHELVED} OR {ATTACHED})', (person, cid)).fetchall():
            if state in KEEPS:
                _change(conn, person, vid, channel=following.singles(conn, person)['id'], **({'was': 'kept'} if state in THERE else {}))
        found = conn.execute('SELECT video, state FROM library WHERE person = ? AND channel = ?', (person, cid)).fetchall()
        stop = [vid for vid, state in found if state == 'wanted' and unwish(conn, person, vid) == 'stop']
        for vid, state in found:
            if state in THERE and keep:
                _change(conn, person, vid, channel=following.singles(conn, person)['id'], was='kept')
            elif state in THERE:
                conn.execute('DELETE FROM library WHERE person = ? AND video = ?', (person, vid))
                _clear(conn, person, vid, watched=False)
            else:
                forget(conn, person, vid)
        return stop


def remove_for_all(conn, vid):
    """The file is missing: a grey card for everybody who had it."""
    with schema.step(conn):
        for (person,) in conn.execute(f'SELECT person FROM library WHERE video = ? AND state IN {_THERE}', (vid,)).fetchall():
            remove(conn, person, [vid])
        conn.execute("UPDATE videos SET file_path = '', subtitle_path = NULL, bin_since = '' WHERE id = ?", (vid,))


# ── What is in a list ──

def states(conn, person, cid=None):
    """What each video is to someone, of one channel or of all."""
    return dict(conn.execute('SELECT video, state FROM library WHERE person = ? AND (? IS NULL OR channel = ?)', (person, cid, cid)).fetchall())


def known(conn, person):
    """What is not new to this person: every line, and what YouTube gives nobody."""
    return {*states(conn, person), *(r[0] for r in conn.execute('SELECT video_id FROM skipped_ids'))}


def has_channel(conn, person, cid):
    """Whether someone has a video of it. What they took over when they added it does not count: no check has looked back for them yet."""
    return conn.execute(f"SELECT 1 FROM library WHERE person = ? AND channel = ? AND state IN {_THERE} AND was != 'taken' LIMIT 1", (person, cid)).fetchone() is not None


# What YouTube gives nobody is for who looks after the server.
_ADMIN = "(SELECT role FROM people WHERE id = ?) = 'admin'"


def skipped(conn, person):
    """Skipped videos with the reason, the newest first. `refused`: by YouTube, for everybody."""
    return [{**dict(r), 'refused': bool(r['refused'])} for r in conn.execute(
        "SELECT video AS video_id, reason, channel AS channel_id, since AS created_at, 0 AS refused FROM library WHERE person = ? AND state = 'skipped'"
        f' UNION ALL SELECT video_id, reason, channel_id, created_at, 1 FROM skipped_ids WHERE {_ADMIN} ORDER BY created_at DESC, video_id DESC', (person, person))]


def unskip(conn, person, *, vid=None, cid=None, reason='', of=''):
    """The next check judges them again: one video, those of a channel, or those with a reason that starts like this. Returns how many.

    `of`: 'me' for what this person skipped, 'nobody' for what YouTube gives nobody; else both."""
    n = 0
    with schema.step(conn):
        for whose, table, who, video, channel in (('me', 'library', "person = ? AND state = 'skipped'", 'video', 'channel'), ('nobody', 'skipped_ids', _ADMIN, 'video_id', 'channel_id')):
            if of in ('', whose):
                n += conn.execute(f'DELETE FROM {table} WHERE {who} AND (? IS NULL OR {video} = ?) AND (? IS NULL OR {channel} = ?) AND reason LIKE ?',
                                  (person, vid, vid, cid, cid, reason + '%')).rowcount
    return n


# ── The store: what is there, for whoever keeps it ──

def facts(conn, vid):
    """What is known of a video, whoever has it."""
    row = conn.execute('SELECT * FROM videos WHERE id = ?', (vid,)).fetchone()
    return dict(row) if row else None


def shared(conn, person, vids):
    """How many of these videos somebody else keeps too."""
    return conn.execute(f'SELECT COUNT(DISTINCT video) FROM library WHERE person != ? AND state IN {_KEEPS} AND video IN (SELECT value FROM json_each(?))', (person, json.dumps(list(vids)))).fetchone()[0]


def owners(conn, vid):
    """Who has it as an active video."""
    return [r[0] for r in conn.execute("SELECT person FROM library WHERE video = ? AND state = 'active' ORDER BY person", (vid,))]


_FACTS = {'title': '', 'description': '', 'channel_id': '', 'channel_name': '', 'duration': 0, 'upload_date': '', 'view_count': 0, 'like_count': 0, 'thumbnail': '',
          'file_path': '', 'downloaded_at': '', 'is_short': 0, 'height': 0, 'subtitle_path': None, 'size': 0, 'adult': 0, 'codec': ''}


def store(conn, new):
    """Writes what is known of a video whose file is there. What hangs on it stays, and so does a real channel."""
    values = {k: (int(new.get(k) or 0) if other == 0 else new.get(k) or other) for k, other in _FACTS.items()}
    with schema.step(conn):
        conn.execute(f"INSERT INTO videos (id, {', '.join(values)}) VALUES (?{', ?' * len(values)}) ON CONFLICT(id) DO UPDATE SET "
                     + ', '.join(f'{k} = excluded.{k}' for k in values if k not in ('channel_id', 'adult'))
                     + ", adult = MAX(adult, excluded.adult), channel_id = CASE WHEN excluded.channel_id = 'uncategorized' AND channel_id != '' THEN channel_id ELSE excluded.channel_id END",
                     (new['id'], *values.values()))


def settle(conn, vids=None):
    """Which files nobody keeps, after lists changed (of these videos, or any): they are in the bin from now on.

    Facts that nobody needs go: no file, and in no list but perhaps as gone or
    skipped. Returns the ids of those.
    """
    which, args = ('', ()) if vids is None else (' AND id IN (SELECT value FROM json_each(?))', (json.dumps(list(vids)),))
    with schema.step(conn):
        conn.execute(f"UPDATE videos SET bin_since = '' WHERE bin_since != '' AND {KEPT}{which}", args)
        conn.execute(f"UPDATE videos SET bin_since = ? WHERE bin_since = '' AND file_path != '' AND NOT {KEPT}{which}", (schema.now(), *args))
        forgotten = [r[0] for r in conn.execute(f"DELETE FROM videos WHERE file_path = '' AND NOT {_NEEDED}{which} RETURNING id", args).fetchall()]
        conn.executemany('DELETE FROM subtitle_jobs WHERE video_id = ?', [(vid,) for vid in forgotten])
    return forgotten


def room(conn, person):
    """Someone's part in bytes, and the most they may have in GB (0: no limit)."""
    used, most = space(conn)[person], conn.execute('SELECT space_gb FROM people WHERE id = ?', (person,)).fetchone()[0]
    return {'used': used, 'most': most, 'full': 0 < most * 1024 ** 3 <= used}


def biggest(conn, person, most):
    """What takes most of someone's space: the videos with their part of each."""
    return [dict(r) for r in conn.execute(
        f"""SELECT v.id, v.title, v.channel_name, v.size / (SELECT COUNT(*) FROM library WHERE video = v.id AND state IN {_KEEPS}) AS part
            FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.state IN {_THERE} AND v.file_path != '' ORDER BY part DESC, v.id LIMIT ?""", (person, most))]


def stored(conn):
    """What all files take: the part of each person, the bin, and what a copy for each would have cost more. The parts add up to the byte."""
    kept, saved = conn.execute(
        f"""SELECT COALESCE(SUM(size), 0), COALESCE(SUM(size * (n - 1)), 0) FROM (
                SELECT v.size, (SELECT COUNT(*) FROM library WHERE video = v.id AND state IN {_KEEPS}) AS n FROM videos v WHERE v.file_path != '') WHERE n > 0""").fetchone()
    parts = space(conn)
    parts[max(parts, key=parts.get)] += kept - sum(parts.values())  # a byte that did not divide
    size, n = conn.execute("SELECT COALESCE(SUM(size), 0), COUNT(*) FROM videos WHERE file_path != '' AND bin_since != ''").fetchone()
    return {'people': parts, 'bin': {'bytes': size, 'videos': n}, 'saved': saved}


_SHARED = f'(SELECT COUNT(*) FROM library WHERE video = v.id AND state IN {_KEEPS})'
_ENOUGH = '(SELECT COUNT(*) FROM people) > 2'  # with two it would tell the one what the other has


def several(conn, most=20):
    """Videos that more than one person has, and how many. Never who."""
    return [dict(r) for r in conn.execute(
        f"""SELECT v.id, v.title, v.channel_name AS channel, v.size, {_SHARED} AS people FROM videos v
            WHERE {_ENOUGH} AND v.file_path != '' AND {_SHARED} > 1 ORDER BY people DESC, v.size DESC, v.id LIMIT ?""", (most,))]


def on_storage(conn, vid):
    """Whether the pages of an admin show this video: it is in the bin, or in `several`."""
    return conn.execute(f"SELECT 1 FROM videos v WHERE v.id = ? AND v.file_path != '' AND (v.bin_since != '' OR ({_ENOUGH} AND {_SHARED} > 1))", (vid,)).fetchone() is not None


def full(conn):
    """Who has no space left: their part is as much as they may have."""
    most = dict(conn.execute('SELECT id, space_gb FROM people WHERE space_gb > 0').fetchall())
    return {p for p, used in space(conn).items() if p in most and used >= most[p] * 1024 ** 3} if most else set()


def only(conn):
    """Bytes per person of the videos that nobody else keeps."""
    return dict(conn.execute(
        f"""WITH one AS (SELECT video, MIN(person) AS person FROM library WHERE state IN {_KEEPS} GROUP BY video HAVING COUNT(*) = 1)
            SELECT p.id, COALESCE(SUM(v.size), 0) FROM people p LEFT JOIN one ON one.person = p.id LEFT JOIN videos v ON v.id = one.video AND v.file_path != '' GROUP BY p.id""").fetchall())


def space(conn):
    """Bytes per person: the size of each video, divided by how many keep it."""
    return dict(conn.execute(
        f"""WITH kept AS (SELECT person, video FROM library WHERE state IN {_KEEPS}),
                 part AS (SELECT v.id, 1.0 * v.size / COUNT(*) AS size FROM videos v JOIN kept ON kept.video = v.id WHERE v.file_path != '' GROUP BY v.id)
            SELECT p.id, CAST(COALESCE(SUM(part.size), 0) AS INTEGER) FROM people p LEFT JOIN kept ON kept.person = p.id LEFT JOIN part ON part.id = kept.video GROUP BY p.id""").fetchall())
