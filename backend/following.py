"""Channels: the facts of each, which are the same for everybody, and who follows it with which wishes."""
import rules
import schema
from helpers import normalize_channel_url


def _text(v):
    return str(v or '')


def _flag(v):
    return 1 if v else 0


def _within(low, high, kind=int):
    return lambda v: max(low, min(high, kind(v or low)))


# How a new value is checked. A wrong one raises TypeError or ValueError.
_FACTS = {'name': _text, 'url': _text, 'thumbnail': _text, 'subscriber_count': lambda v: v, 'rate_limit_kbps': _within(0, 10_000_000)}
_WISHES = {
    'download_mode': lambda v: v,
    'max_days_old': int,
    'enabled': _flag,
    'quality': lambda v: v or None,
    'notify': _flag,
    'in_feed': _flag,
    'auto_delete_days': lambda v: None if v is None else int(v),
    'playback_speed': lambda v: max(0.25, min(4.0, float(v))),
    'keep_last_n': _within(0, 100_000),
    'max_storage_gb': _within(0.0, 100_000.0, float),
    'max_video_duration': lambda v: None if v in (None, '') else _within(0, 100_000)(int(v)),
    'skip_shorts': _flag,
}
FACTS, WISHES = tuple(_FACTS), tuple(_WISHES)

_CHANNEL = """
    SELECT c.id, c.name, c.url, c.thumbnail, c.subscriber_count, s.download_mode, s.max_days_old, s.enabled AND NOT c.paused AS enabled, s.in_feed,
        '' AS received_at, s.quality, s.notify, s.auto_delete_days, s.playback_speed, c.last_checked, c.last_error, c.error_count,
        c.rate_limit_kbps, s.keep_last_n, s.max_storage_gb, s.max_video_duration, s.skip_shorts
    FROM subscriptions s JOIN channels c ON c.id = s.channel WHERE s.person = ?"""


def _shown(row):
    return {**dict(row), **{k: bool(row[k]) for k in ('enabled', 'notify', 'in_feed', 'skip_shorts')}}


def channels(conn, person):
    """What someone follows, in the order of adding. Off is a channel this person paused, or one that is paused for everybody."""
    return [_shown(r) for r in conn.execute(_CHANNEL + ' ORDER BY s.n', (person,))]


def channel(conn, person, cid):
    row = conn.execute(_CHANNEL + ' AND s.channel = ?', (person, cid)).fetchone()
    return _shown(row) if row else None


def follow(conn, person, ch):
    """False when this person follows it already. A channel that was paused for everybody starts again.

    Once somebody follows it, only what is not known of it yet is taken over: a
    list that somebody else reads in later may call it anything.
    """
    new = {k: _FACTS[k](ch[k]) for k in ('name', 'url', 'thumbnail', 'subscriber_count') if ch.get(k)}
    enabled = _flag(ch.get('enabled', True))
    with schema.step(conn):
        if conn.execute('SELECT 1 FROM subscriptions WHERE person = ? AND channel = ?', (person, ch['id'])).fetchone():
            return False
        conn.execute('INSERT OR IGNORE INTO channels (id) VALUES (?)', (ch['id'],))
        if followers(conn, ch['id']):
            has = facts(conn, ch['id'])
            new = {k: v for k, v in new.items() if not has[k]}
        _set(conn, 'channels', {**new, **({'paused': 0} if enabled else {})}, 'id = ?', (ch['id'],))
        conn.execute('INSERT INTO subscriptions (person, channel, download_mode, max_days_old, enabled) VALUES (?,?,?,?,?)',
                     (person, ch['id'], ch.get('download_mode', 'latest'), int(ch.get('max_days_old') or 0), enabled))
        if ch.get('in_feed') is False:
            _set(conn, 'subscriptions', {'in_feed': 0}, 'person = ? AND channel = ?', (person, ch['id']))
        return True


def change(conn, person, cid, updates):
    """Changes someone's wishes, and facts for everybody. Does nothing for who does not follow it."""
    facts_, wishes = ({k: check(updates[k]) for k, check in known.items() if k in updates} for known in (_FACTS, _WISHES))
    with schema.step(conn):
        now = channel(conn, person, cid)
        if not now:
            return
        if wishes.get('enabled'):
            facts_['paused'] = 0
        elif 'enabled' in wishes and not now['enabled']:
            del wishes['enabled']  # it is off already: for everybody, or by this person
        _set(conn, 'channels', facts_, 'id = ?', (cid,))
        _set(conn, 'subscriptions', wishes, 'person = ? AND channel = ?', (person, cid))


def _set(conn, table, values, where, which):
    if values:
        conn.execute(f"UPDATE {table} SET {', '.join(f'{k} = ?' for k in values)} WHERE {where}", (*values.values(), *which))


def unfollow(conn, person, cid):
    """Stops following it; this person's tags on it go too."""
    with schema.step(conn):
        conn.execute('DELETE FROM subscriptions WHERE person = ? AND channel = ?', (person, cid))
        rules.untag_channel(conn, person, cid)


def singles(conn, person):
    """The channel of videos that were asked for one by one."""
    follow(conn, person, {'id': 'uncategorized', 'name': 'Uncategorized', 'download_mode': 'all'})
    return channel(conn, person, 'uncategorized')


# ── For everybody ──

def facts(conn, cid):
    row = conn.execute('SELECT * FROM channels WHERE id = ?', (cid,)).fetchone()
    return dict(row) if row else None


def record(conn, cid, error='', pause_after=0):
    """Notes how a check went. After `pause_after` failures in a row the channel is paused for everybody (0: never)."""
    with schema.step(conn):
        was = facts(conn, cid)
        if not was:
            return None
        count = was['error_count'] + 1 if error else 0
        paused = bool(error) and 0 < pause_after <= count
        conn.execute('UPDATE channels SET last_checked = ?, last_error = ?, error_count = ?, paused = paused OR ? WHERE id = ?',
                     (schema.now(), str(error)[:300], count, paused, cid))
        return {'name': was['name'], 'count': count, 'paused': paused, 'was_failing': was['error_count'] > 0}


def by_link(conn, link):
    """The facts of the channel an address, a handle or an id stands for, if it is here; a handle only when its address here is that handle."""
    url = (normalize_channel_url(link) or '').lower()
    for row in conn.execute('SELECT * FROM channels'):
        if url and url in (f"https://www.youtube.com/channel/{row['id']}".lower(), (normalize_channel_url(row['url']) or '').lower()):
            return dict(row)
    return None


def followers(conn, cid):
    return [r[0] for r in conn.execute('SELECT person FROM subscriptions WHERE channel = ? ORDER BY person', (cid,))]


def to_check(conn, cid=None, person=None, of=None):
    """The facts of each channel to look at, with `followers`: who has not paused it, and with which wishes. In the order of adding.

    With `cid` only that one. The pause of `person`, who asks for it, does not count then.
    `of`: only what this person follows and has not paused.
    """
    found = {}
    for row in conn.execute('SELECT s.channel, s.person FROM subscriptions s JOIN channels c ON c.id = s.channel'
                            " WHERE s.channel != 'uncategorized' AND NOT s.picked AND (s.enabled AND NOT c.paused OR s.person = :person) AND (:cid IS NULL OR s.channel = :cid)"
                            ' AND (:of IS NULL OR s.channel IN (SELECT channel FROM subscriptions WHERE person = :of AND enabled)) ORDER BY s.n', {'cid': cid, 'person': person, 'of': of}).fetchall():
        found.setdefault(row[0], []).append({'person': row[1], 'wish': channel(conn, row[1], row[0])})
    return [{**facts(conn, cid), 'followers': who} for cid, who in found.items()]


def forget_unused(conn):
    """Channels nobody follows and nobody has a video of."""
    with schema.step(conn):
        conn.execute('DELETE FROM channels WHERE NOT EXISTS (SELECT 1 FROM subscriptions WHERE channel = channels.id)'
                     ' AND NOT EXISTS (SELECT 1 FROM videos WHERE channel_id = channels.id)')
