"""The feed list and the "what changed" signatures.

Pure database code without Flask, so it can be tested and later moved on its
own. The rules match the ones version 1.5.8 applied in the browser.
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone

FILTERS = ('All', 'New', 'Unseen', 'Today', 'This week', 'Unwatched', 'In progress')
SORTS = {
    'date': 'v.downloaded_at DESC, v.id',
    'views': 'v.view_count DESC, v.id',
    'channel': 'fold(v.channel_name), v.downloaded_at DESC, v.id',
}

# Seconds watched, and the share of the video that is. A video of unknown
# length can never count as watched or in progress.
_TIME = 'COALESCE(p.time, 0)'
_SHARE = f'(CASE WHEN v.duration > 0 THEN {_TIME} / v.duration ELSE 0 END)'
_WATCHED = f'{_SHARE} >= 0.95'
_FRESH = f'(v.ghost = 0 AND NOT {_WATCHED} AND s.video_id IS NULL AND v.downloaded_at > :fresh_after)'
_FROM = (' FROM videos v LEFT JOIN watch_progress p ON p.video_id = v.id'
         ' LEFT JOIN seen_videos s ON s.video_id = v.id LEFT JOIN watch_later l ON l.video_id = v.id')
_CARD = ('v.id, v.title, v.channel_id, v.channel_name, v.duration, v.view_count, v.upload_date, v.downloaded_at,'
         f' v.height, v.ghost, {_TIME} AS time, {_WATCHED} AS watched, {_FRESH} AS fresh, l.video_id IS NOT NULL AS later')
_FLAGS = ('ghost', 'watched', 'fresh', 'later')
# Playable, of known length and not watched: what "mark all watched" changes.
_TO_WATCH = f'(v.ghost = 0 AND v.duration > 0 AND NOT {_WATCHED})'
CONTINUE_LIMIT = 12


def _card(row):
    return {**dict(row), **{k: bool(row[k]) for k in _FLAGS}}


def _select(conn, *, flt='All', sort='date', q='', channel_id=None, within='', watched=True,
            day=None, tz=0, new_days=2):
    """FROM and WHERE, ORDER BY and the values for one list.

    `within` is '' for the feed, 'later', 'rejected', 'continue' or
    'playlist:<id>'; those have an order of their own. `day` (YYYYMMDD) is
    today for the viewer and `tz` their minutes ahead of UTC, so "Today"
    follows the viewer's calendar and not the server's.
    Raises ValueError for an unknown list, filter, sort or day.
    """
    if flt not in FILTERS:
        raise ValueError(f'Unknown filter: {flt}')
    if sort not in SORTS:
        raise ValueError(f'Unknown sort: {sort}')
    now = datetime.now(timezone.utc)
    today = datetime.strptime(day or (now + timedelta(minutes=tz)).strftime('%Y%m%d'), '%Y%m%d')
    conn.create_function('fold', 1, lambda s: (s or '').casefold(), deterministic=True)

    args = {'fresh_after': (now - timedelta(days=new_days)).isoformat()}
    source, where, order = _FROM, [], SORTS[sort]
    if within == '':
        where.append("COALESCE(v.status, 'active') != 'rejected'")
    elif within == 'later':
        where.append('l.video_id IS NOT NULL')
        order = 'l.bucket, l.scheduled_at, v.id'
    elif within == 'rejected':
        where.append("v.status = 'rejected' AND v.ghost = 0")
        order = "COALESCE(NULLIF(v.rejected_at, ''), v.downloaded_at) DESC, v.id"
    elif within == 'continue':
        where.append(f"v.ghost = 0 AND v.file_path != '' AND {_TIME} >= 30 AND NOT {_WATCHED}")
        order = 'p.updated_at DESC, v.id'
    elif within.startswith('playlist:'):
        source += ' JOIN playlist_videos pv ON pv.video_id = v.id AND pv.playlist_id = :playlist'
        args['playlist'] = within[len('playlist:'):]
        where.append('1')
        order = 'pv.position, pv.added_at, v.id'
    else:
        raise ValueError(f'Unknown list: {within}')
    if not watched:
        where.append(f'NOT {_WATCHED}')
    if channel_id:
        where.append('v.channel_id = :channel')
        args['channel'] = channel_id
    if q.strip():
        where.append('(instr(fold(v.title), :q) OR instr(fold(v.channel_name), :q))')
        args['q'] = q.strip().casefold()
    if flt == 'New':
        where.append(_FRESH)
    elif flt == 'Unseen':
        where.append(f'v.ghost = 0 AND NOT {_WATCHED} AND s.video_id IS NULL')
    elif flt == 'Unwatched':
        where.append(f'NOT {_WATCHED}')
    elif flt == 'In progress':
        where.append(f'{_TIME} >= 2 AND {_SHARE} > 0 AND NOT {_WATCHED}')
    elif flt in ('Today', 'This week'):
        first = today if flt == 'Today' else today - timedelta(days=6)
        # Upload dates are plain days; download times are UTC instants.
        where.append("(CASE WHEN v.upload_date != '' THEN v.upload_date >= :first_day"
                     ' ELSE v.downloaded_at >= :first_instant END)')
        args['first_day'] = first.strftime('%Y%m%d')
        args['first_instant'] = (first - timedelta(minutes=tz)).replace(tzinfo=timezone.utc).isoformat()
    return source + ' WHERE ' + ' AND '.join(where), order, args


def feed_page(conn, *, ghosts=True, page=1, per_page=100, **which):
    """One page of video cards. See _select for `which`."""
    source, order, args = _select(conn, **which)
    total, ghost_count, unwatched = conn.execute(
        f'SELECT COUNT(*), COALESCE(SUM(v.ghost), 0), COALESCE(SUM({_TO_WATCH}), 0){source}', args).fetchone()
    if not ghosts:
        source += ' AND v.ghost = 0'
        total -= ghost_count
    if which.get('within') == 'continue':
        total, per_page = min(total, CONTINUE_LIMIT), CONTINUE_LIMIT
    rows = conn.execute(f'SELECT {_CARD}{source} ORDER BY {order} LIMIT :limit OFFSET :offset',
                        {**args, 'limit': per_page, 'offset': (page - 1) * per_page}).fetchall()
    return {'videos': [_card(r) for r in rows], 'total': total, 'ghosts': ghost_count, 'unwatched': unwatched,
            'page': page, 'pages': max(1, -(-total // per_page))}


def mark_watched(conn, **which):
    """Marks every playable video of a list as watched; returns how many."""
    source, _, args = _select(conn, **which)
    rows = conn.execute(f'SELECT v.id, v.duration{source} AND {_TO_WATCH}', args).fetchall()
    now = datetime.now(timezone.utc).isoformat()
    with conn:
        conn.executemany('INSERT OR REPLACE INTO watch_progress (video_id, time, updated_at) VALUES (?,?,?)',
                         [(r[0], r[1], now) for r in rows])
    return len(rows)


def video_page(conn, vid, new_days=2):
    """Everything the video page shows about one video, or None."""
    fresh_after = (datetime.now(timezone.utc) - timedelta(days=new_days)).isoformat()
    row = conn.execute(f'SELECT {_CARD}, v.description, v.like_count, v.file_path, v.status{_FROM} WHERE v.id = :id',
                       {'id': vid, 'fresh_after': fresh_after}).fetchone()
    if not row:
        return None
    return {**_card(row), 'playlists': [r[0] for r in conn.execute(
        'SELECT playlist_id FROM playlist_videos WHERE video_id = ? ORDER BY playlist_id', (vid,))]}


# What each signature covers. Hashing the rows keeps this exact without extra
# columns or triggers, so the database layout stays the same as 1.5.8's.
_TOPICS = {
    'videos': 'SELECT id, title, channel_id, channel_name, duration, view_count, upload_date,'
              ' downloaded_at, height, ghost, status FROM videos ORDER BY id',
    'channels': 'SELECT * FROM channels ORDER BY rowid',
    'progress': 'SELECT video_id, time FROM watch_progress ORDER BY video_id',
    'later': 'SELECT * FROM watch_later ORDER BY video_id',
    'seen': 'SELECT video_id FROM seen_videos ORDER BY video_id',
}


def _hash(rows):
    h = hashlib.blake2b(digest_size=8)
    for r in rows:
        h.update(repr(tuple(r)).encode())
    return h.hexdigest()


def signatures(conn, settings):
    """A short text per subject that differs when that subject changed."""
    out = {topic: _hash(conn.execute(sql)) for topic, sql in _TOPICS.items()}
    out['playlists'] = _hash(
        [*conn.execute('SELECT * FROM playlists ORDER BY id'),
         *conn.execute('SELECT playlist_id, video_id, position FROM playlist_videos'
                       ' ORDER BY playlist_id, position, video_id')])
    # The volume is saved while watching and is of no interest to other pages.
    kept = {k: v for k, v in settings.items() if k != 'volume'}
    out['settings'] = _hash([(json.dumps(kept, sort_keys=True, default=str),)])
    return out


def latest_uploads(conn):
    """Newest upload day (YYYYMMDD) of each channel that has videos."""
    return {r[0]: r[1] for r in conn.execute(
        "SELECT channel_id, MAX(replace(substr(CASE WHEN upload_date != '' THEN upload_date"
        " ELSE downloaded_at END, 1, 10), '-', '')) FROM videos WHERE ghost = 0 GROUP BY channel_id")}


def counts(conn, new_days=2):
    """The numbers in the menu, by the same rules as the lists they open."""
    fresh_after = (datetime.now(timezone.utc) - timedelta(days=new_days)).isoformat()
    new = conn.execute(f"SELECT v.channel_id, COUNT(*){_FROM} WHERE {_FRESH}"
                       " AND COALESCE(v.status, 'active') != 'rejected' GROUP BY v.channel_id",
                       {'fresh_after': fresh_after})
    return {
        'new': {r[0]: r[1] for r in new},
        'later': conn.execute('SELECT COUNT(*) FROM watch_later').fetchone()[0],
        'rejected': conn.execute("SELECT COUNT(*) FROM videos WHERE status = 'rejected' AND ghost = 0").fetchone()[0],
    }
