"""Messages: on each person's phone through ntfy, and to the webhook. No answer and no download waits for them."""
import json
import logging
import secrets
import threading
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import kids
import people
import schema
from speaking import of, say
from helpers import header_value

logger = logging.getLogger(__name__)
WAIT = 10  # seconds, for a server that does not answer
LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'  # without those that look alike


# ── Where to ──

def about(conn, person):
    """How someone gets messages: {on, own, topic, server, address}."""
    s, row = people.settings(conn, person), conn.execute('SELECT role FROM people WHERE id = ?', (person,)).fetchone()
    own = str(s.get('ntfy_url') or '').strip() if row and row['role'] == 'admin' else ''  # the server opens it, so only an admin's counts
    server = s['ntfy_server']
    topic = s.get('ntfy_topic', '') if server and not own else ''
    return {'on': bool(own or topic), 'own': bool(own), 'topic': topic, 'server': server, 'address': own or (f'{server}/{topic}' if topic else '')}


def address(conn, person):
    """An admin's own address, else the server's with one's own topic, else ''."""
    return about(conn, person)['address']


def turn(conn, person, on):
    """On gives a topic nobody guesses, off forgets it. Returns the topic."""
    with schema.step(conn):
        s = people.settings(conn, person)
        topic = on and (s.get('ntfy_topic') or ''.join(secrets.choice(LETTERS) for _ in range(16))) or ''
        s.pop('ntfy_topic', None)
        people.save_settings(conn, person, {**s, **({'ntfy_topic': topic} if topic else {})}, server=False)
    return topic


def app_link(conn, fragment=''):
    """A link into the UnTube web app, or '' while its address is not set.

    `fragment` is an in-app route such as '#watch/<id>'. An address without a
    scheme is taken as http, and a route copied along from the address bar
    (…/#feed) is dropped.
    """
    base = str(people.server_settings(conn).get('app_url') or '').strip()
    if not base:
        return ''
    if '://' not in base:
        base = 'http://' + base
    p = urlparse(base)
    if p.scheme not in ('http', 'https') or not p.netloc:
        return ''
    return f"{p.scheme}://{p.netloc}{p.path.rstrip('/')}/{fragment}"


# ── Sending ──

def _post(url, body, headers):
    urllib.request.urlopen(urllib.request.Request(url, data=body, headers={'User-Agent': 'UnTube/1.0', **headers}), timeout=WAIT)


def _phone(url, title, text, picture='', link=''):
    headers = {'Title': header_value(title)}
    if picture:
        headers['Attach'] = picture
    if link:
        headers['Click'] = link
    _post(url, text.encode('utf-8'), headers)


def _hook(url, data):
    """The webhook, in the form Discord wants when it is Discord."""
    if 'discord.com/api/webhooks' in url:
        # An embed's link only works on its title.
        embed = {}
        title = str(data.get('title') or '')[:256]
        if title:
            embed['title'] = title
            if data.get('url'):
                embed['url'] = data['url']
        description = data.get('message') or (f"**{data['channel']}**" if data.get('channel') else '')
        if description:
            embed['description'] = description[:4096]
        if data.get('thumbnail'):
            embed['thumbnail'] = {'url': data['thumbnail']}
        data = {'embeds': [embed]}
    _post(url, json.dumps(data).encode('utf-8'), {'Content-Type': 'application/json'})


def _soon(send, *what):
    """Sends it on the side. A server that is away is only worth a line in the log."""
    def run():
        try:
            send(*what)
        except Exception as e:
            logger.warning(f"{'ntfy' if send is _phone else 'Webhook'} notification failed: {e}")
    threading.Thread(target=run, daemon=True).start()


# ── What about ──

def new_video(conn, person, video, channel):
    """A new video of a channel somebody follows. The webhook hears what the first admin hears."""
    to, picture, link = address(conn, person), (video.get('thumbnail') or '').strip(), app_link(conn, f"#watch/{video['id']}")
    if to:
        _soon(_phone, to, say(of(conn, person), f"New video from {channel['name']}"), video['title'], picture, link)
    hook = _webhook(conn) if person == people.first_admin(conn) else ''
    if hook:
        _soon(_hook, hook, {'channel': channel['name'], 'channel_id': channel['id'], 'title': video['title'], 'video_id': video['id'], 'thumbnail': picture, 'url': link})


def _webhook(conn):
    return (people.server_settings(conn).get('webhook_url') or '').strip()


def _to_each(conn, persons, words, picture='', link=''):
    """To everybody of these who gets messages, in their own language, and once when two share an address. `words` makes the title and the text."""
    done = set()
    for person in persons:
        to = address(conn, person)
        if to and to not in done:
            done.add(to)
            language = of(conn, person)
            _soon(_phone, to, *words(lambda text: say(language, text)), picture, link)


def to_admins(conn, words, video=None, link=''):
    _to_each(conn, [r[0] for r in conn.execute("SELECT id FROM people WHERE role = 'admin' ORDER BY id").fetchall()], words, (video or {}).get('thumbnail') or '', link)


def about_server(conn, event, title, message='', video=None):
    """Something went wrong on the server: for the admins and the webhook."""
    to_admins(conn, lambda own: (f'UnTube — {own(title)}', f'{own(title)}: {own(message)}' if message else own(title)), video)
    hook, video = _webhook(conn), video or {}
    if hook:
        language = of(conn, people.first_admin(conn))
        _soon(_hook, hook, {'event': event, 'title': say(language, title), 'message': say(language, message), 'channel': video.get('channel_name', ''), 'channel_id': video.get('channel_id', ''),
                            'video_id': video.get('id', ''), 'thumbnail': video.get('thumbnail', '')})


def question(conn, person, kind, facts):
    """Somebody asks for a channel or a video. Tapping it opens where it is answered."""
    wish = ' wants to add a video' if kind == 'video' else ' wants the older videos of a channel' if facts.get('older') else ' wants to add a channel'
    asks = f"{people.card(conn, person)['name']}{wish}"
    to_admins(conn, lambda own: (own(asks), facts.get('name') or ''), link=app_link(conn, '#admin/requests'))


def wish(conn, child, kind):
    """A child asks something: everybody who looks after it hears that, without a name, because the server for messages may be a public one."""
    _to_guardians(conn, child, {'time': 'One of your children asks for more time', 'film': 'One of your children would like to see the end of a film'}.get(kind, 'One of your children would like to see something'))


def _to_guardians(conn, child, text):
    _to_each(conn, kids.guardians(conn, child), lambda own: ('UnTube', own(text)), '', app_link(conn, f'#child/{child}'))


def new_ones(conn):
    """Something came that a grown-up looks at first: said at most once an hour for each child, about whatever came since."""
    with schema.step(conn):
        hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        children = [r[0] for r in conn.execute("SELECT person FROM kids WHERE told < ? AND EXISTS (SELECT 1 FROM library WHERE person = kids.person AND state = 'waiting' AND since > kids.told)", (hour_ago,)).fetchall()]
        conn.executemany('UPDATE kids SET told = ? WHERE person = ?', [(schema.now(), child) for child in children])
    for child in children:
        _to_guardians(conn, child, 'New videos wait until you have looked at them')


_disk_lock, _last_disk = threading.Lock(), None


def disk_low(conn, free_gb, minimum_gb):
    """At most once every 6 hours."""
    global _last_disk
    if not people.server_settings(conn).get('notify_disk', True):
        return
    with _disk_lock:
        now = time.monotonic()
        if _last_disk is not None and now - _last_disk < 6 * 3600:
            return
        _last_disk = now
    about_server(conn, 'disk_low', 'Low disk space', f'Only {free_gb:.1f} GB free on the downloads volume (minimum {minimum_gb:g} GB). Downloads are paused until space is available.')


# ── Trying it ──

def _tried(send, *what):
    try:
        send(*what)
        return 'ok'
    except Exception as e:
        return str(e) or type(e).__name__


def try_it(conn, person):
    """Sends a test to someone's phone: 'ok', what went wrong, or '' without an address. Tapping it opens UnTube, which checks that address too."""
    to = address(conn, person)
    language = of(conn, person)
    return _tried(_phone, to, say(language, 'UnTube test'), say(language, 'UnTube test notification'), '', app_link(conn)) if to else ''


def try_webhook(conn):
    hook = _webhook(conn)
    return _tried(_hook, hook, {'channel': 'UnTube', 'title': say(of(conn, people.first_admin(conn)), 'Test notification'), 'type': 'test', 'url': app_link(conn)}) if hook else ''
