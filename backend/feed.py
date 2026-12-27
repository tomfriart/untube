"""The feed list and the "what changed" signatures, for one person.

Pure database code without Flask, so it can be tested on its own. The rules
match the ones version 1.5.8 applied in the browser.
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone

import filmrows
import following
import library
import people
import playlists
import schema
import watching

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
_FROM = (f' FROM {library.MINE} v LEFT JOIN watch_progress p ON p.person = :person AND p.video_id = v.id'
         ' LEFT JOIN seen_videos s ON s.person = :person AND s.video_id = v.id'
         ' LEFT JOIN watch_later l ON l.person = :person AND l.video_id = v.id')
_CARD = ('v.id, v.title, v.channel_id, v.channel_name, v.duration, v.view_count, v.upload_date, v.downloaded_at,'
         f' v.height, v.ghost, v.there, {_TIME} AS time, {_WATCHED} AS watched, {_FRESH} AS fresh, l.video_id IS NOT NULL AS later')
_FLAGS = ('ghost', 'there', 'watched', 'fresh', 'later')
# Playable, of known length and not watched: what "mark all watched" changes.
_TO_WATCH = f'(v.ghost = 0 AND v.duration > 0 AND NOT {_WATCHED})'
CONTINUE_LIMIT = 12
_NOT_IN_FEED = '(SELECT channel FROM subscriptions WHERE person = :person AND NOT in_feed)'


def _card(row):
    return {**dict(row), **{k: bool(row[k]) for k in _FLAGS}}


def _select(conn, person, *, flt='All', sort='date', q='', channel_id=None, within='', watched=True,
            day=None, tz=0, new_days=2):
    """FROM and WHERE, ORDER BY and the values for one list.

    `within` is '' for the feed, 'later', 'rejected', 'continue', 'sent' or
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

    args = {'person': person, 'fresh_after': (now - timedelta(days=new_days)).isoformat()}
    source, where, order = _FROM, [], SORTS[sort]
    if within == '':
        where.append("v.status != 'rejected'")
        if flt == 'All' and not channel_id and not q.strip():
            where.append("v.sent_at = ''")  # what somebody sent stands above this list, until it is opened
    elif within == 'sent':
        where.append("v.sent_at != '' AND v.state = 'active'")
        order = 'v.sent_at DESC, v.id'
    elif within == 'later':
        where.append('l.video_id IS NOT NULL')
        order = 'l.bucket, l.scheduled_at, v.id'
    elif within == 'rejected':
        where.append("v.status = 'rejected' AND v.ghost = 0")
        order = "COALESCE(NULLIF(v.since, ''), v.downloaded_at) DESC, v.id"
    elif within == 'continue':
        where.append(f"v.ghost = 0 AND v.file_path != '' AND {_TIME} >= 30 AND NOT {_WATCHED}")
        order = 'p.updated_at DESC, v.id'
    elif within.startswith('playlist:'):
        source += (' JOIN playlist_videos pv ON pv.video_id = v.id AND pv.playlist_id = :playlist'
                   ' JOIN playlists pl ON pl.id = pv.playlist_id AND pl.person = :person')
        args['playlist'] = within[len('playlist:'):]
        where.append('1')
        order = 'pv.position, pv.added_at, v.id'
    else:
        raise ValueError(f'Unknown list: {within}')
    if within in ('', 'continue') and not channel_id and not q.strip():
        where.append(f'v.channel_id NOT IN {_NOT_IN_FEED}')  # those are on the page of their channel, and can be found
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


def feed_page(conn, person, *, ghosts=True, page=1, per_page=100, films=False, **which):
    """One page of video cards. See _select for `which`. `films`: this person sees Cinema, so those of a playlist stand in it."""
    source, order, args = _select(conn, person, **which)
    total, ghost_count, unwatched = conn.execute(
        f'SELECT COUNT(*), COALESCE(SUM(v.ghost), 0), COALESCE(SUM({_TO_WATCH}), 0){source}', args).fetchone()
    if not ghosts:
        source += ' AND v.ghost = 0'
        total -= ghost_count
    if which.get('within') == 'continue':
        total, per_page = min(total, CONTINUE_LIMIT), CONTINUE_LIMIT
    others = filmrows.in_list(conn, person, args['playlist']) if films and 'playlist' in args and not any(which.get(k) for k in ('q', 'channel_id')) and which.get('flt', 'All') == 'All' and which.get('watched', True) else []
    if others:
        total += len(others)
        videos = _among(conn, others, source, order, args, (page - 1) * per_page, per_page)
    else:
        videos = [_card(r) for r in conn.execute(f'SELECT {_CARD}{source} ORDER BY {order} LIMIT :limit OFFSET :offset', {**args, 'limit': per_page, 'offset': (page - 1) * per_page})]
    if which.get('within') == 'sent':
        with_note = {r['video']: r for r in conn.execute("SELECT video, sent_by, note, sent_at FROM library WHERE person = ? AND sent_at != ''", (person,))}
        for v in videos:
            line = with_note[v['id']]
            v.update({'from': people.card(conn, line['sent_by']) if line['sent_by'] else None, 'note': line['note'], 'sent_at': line['sent_at']})
    return {'videos': videos, 'total': total, 'ghosts': ghost_count, 'unwatched': unwatched,
            'page': page, 'pages': max(1, -(-total // per_page))}


def _among(conn, films, source, order, args, start, many):
    """So many of a playlist from `start` on, with its films in their places."""
    all_ = [(r['position'], r['added_at'], r['id'], None) for r in conn.execute(f'SELECT v.id, pv.position, pv.added_at{source} ORDER BY {order}', args)]
    part = sorted(all_ + [(at, when, f['id'], f) for at, when, f in films], key=lambda x: x[:3])[start:start + many]
    ids = {f'v{n}': i for n, (_, _, i, film) in enumerate(part) if not film}
    cards = {r['id']: _card(r) for r in conn.execute(f"SELECT {_CARD}{source} AND v.id IN ({','.join(':' + k for k in ids)})", {**args, **ids})}
    return [film or cards[i] for _, _, i, film in part]


def mark_watched(conn, person, **which):
    """Marks every playable video of a list as watched; returns how many."""
    source, _, args = _select(conn, person, **which)
    rows = conn.execute(f'SELECT v.id, v.duration{source} AND {_TO_WATCH}', args).fetchall()
    with schema.step(conn):
        for vid, seconds in rows:
            watching.set_time(conn, person, vid, seconds)
    return len(rows)


def video_page(conn, person, vid, new_days=2):
    """Everything the video page shows about one video, or None."""
    fresh_after = (datetime.now(timezone.utc) - timedelta(days=new_days)).isoformat()
    row = conn.execute(f"SELECT {_CARD}, v.description, v.like_count, v.file_path, v.codec, v.status, v.sent_at != '' AS sent{_FROM} WHERE v.id = :id",
                       {'person': person, 'id': vid, 'fresh_after': fresh_after}).fetchone()
    if not row:
        return None
    return {**_card(row), 'sent': bool(row['sent']), 'playlists': sorted(p['id'] for p in playlists.holding(conn, person, vid))}


# What each signature covers. Hashing the rows keeps this exact without extra
# columns or triggers, so the database layout stays the same as 1.5.8's.
_TOPICS = {
    'videos': 'SELECT id, title, channel_id, channel_name, duration, view_count, upload_date,'
              f' downloaded_at, height, ghost, there, status FROM {library.MINE} ORDER BY id',
    'progress': 'SELECT video_id, time FROM watch_progress WHERE person = :person ORDER BY video_id',
    'later': 'SELECT * FROM watch_later WHERE person = :person ORDER BY video_id',
    'seen': 'SELECT video_id FROM seen_videos WHERE person = :person ORDER BY video_id',
    'sent': "SELECT video, sent_by, note, sent_at FROM library WHERE person = :person AND sent_at != '' ORDER BY video",
}


def _hash(rows):
    return hashlib.blake2b(repr([tuple(r) for r in rows]).encode(), digest_size=8).hexdigest()  # in one go: every open page asks this all the time


def signatures(conn, person, settings):
    """A short text per subject that differs when that subject changed."""
    out = {topic: _hash(conn.execute(sql, {'person': person})) for topic, sql in _TOPICS.items()}
    away = conn.execute('SELECT channel FROM subscriptions WHERE person = ? AND NOT in_feed ORDER BY channel', (person,)).fetchall()
    if away:
        out['videos'] = _hash([(out['videos'],), *away])  # the lists change with it
    out['channels'] = _hash(ch.values() for ch in following.channels(conn, person))
    out['playlists'] = _hash(
        [*conn.execute('SELECT * FROM playlists WHERE person = ? ORDER BY id', (person,)),
         *conn.execute('SELECT playlist_id, video_id, position FROM playlist_videos WHERE playlist_id IN'
                       ' (SELECT id FROM playlists WHERE person = ?) ORDER BY playlist_id, position, video_id', (person,)),
         *conn.execute('SELECT x.playlist, x.film, x.position, v.gone, f.title, f.poster, f.backdrop, p.time, p.seen FROM playlist_films x JOIN playlists l ON l.id = x.playlist AND l.person = ? JOIN film_videos v ON v.id = x.film'
                       ' JOIN films f ON f.id = v.film LEFT JOIN film_progress p ON p.video = x.film AND p.person = l.person ORDER BY x.playlist, x.position, x.film', (person,))])
    # The volume is saved while watching and is of no interest to other pages.
    kept = {k: v for k, v in settings.items() if k != 'volume'}
    out['settings'] = _hash([(json.dumps(kept, sort_keys=True, default=str),)])
    return out


def latest_uploads(conn, person):
    """Newest upload day (YYYYMMDD) of each channel that has videos."""
    return {r[0]: r[1] for r in conn.execute(
        "SELECT channel_id, MAX(replace(substr(CASE WHEN upload_date != '' THEN upload_date"
        f" ELSE downloaded_at END, 1, 10), '-', '')) FROM {library.MINE} WHERE ghost = 0 GROUP BY channel_id", {'person': person})}


def counts(conn, person, new_days=2):
    """The numbers in the menu, by the same rules as the lists they open."""
    fresh_after = (datetime.now(timezone.utc) - timedelta(days=new_days)).isoformat()
    new = conn.execute(f"SELECT v.channel_id, COUNT(*){_FROM} WHERE {_FRESH}"
                       f" AND v.status != 'rejected' AND v.channel_id NOT IN {_NOT_IN_FEED} GROUP BY v.channel_id",
                       {'person': person, 'fresh_after': fresh_after})
    rejected, sent = conn.execute("SELECT COALESCE(SUM(state = 'rejected'), 0), COALESCE(SUM(state = 'active' AND sent_at != ''), 0) FROM library WHERE person = ?", (person,)).fetchone()
    return {
        'new': {r[0]: r[1] for r in new},
        'later': conn.execute('SELECT COUNT(*) FROM watch_later WHERE person = ?', (person,)).fetchone()[0],
        'rejected': rejected,
        'sent': sent,
    }
