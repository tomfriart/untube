"""Messages: on each person's phone through ntfy, and to the webhook. No answer and no download waits for them."""
import json
import logging
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse, urlsplit

import kids
import people
import schema
import wishes
from speaking import of, say
from helpers import header_value

logger = logging.getLogger(__name__)
WAIT = 10  # seconds, for a server that does not answer
AGENT = 'UnTube/1.0'
LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'  # without those that look alike


# ── Where to ──

def about(conn, person):
    """How someone gets messages: {on, own, topic, server, address}."""
    s, row = people.settings(conn, person), conn.execute('SELECT role FROM people WHERE id = ?', (person,)).fetchone()
    own = str(s.get('ntfy_url') or '').strip() if row and row['role'] == 'admin' else ''  # the server opens it, so only an admin's counts
    server = s['ntfy_server']
    topic = s.get('ntfy_topic', '') if server and not own else ''
    to = own or (f'{server}/{topic}' if topic else '')
    return {'on': bool(to), 'own': bool(own), 'topic': topic, 'server': server, 'address': to, 'login': bool(_token(conn, to or server))}


def address(conn, person):
    """An admin's own address, else the server's with one's own topic, else ''."""
    return about(conn, person)['address']


def turn(conn, person, on):
    """On gives a topic nobody guesses, off forgets it. Returns the topic. They all begin alike, so a server with a lock can allow untube-*."""
    with schema.step(conn):
        s = people.settings(conn, person)
        topic = on and (s.get('ntfy_topic') or 'untube-' + ''.join(secrets.choice(LETTERS) for _ in range(16))) or ''
        s.pop('ntfy_topic', None)
        people.save_settings(conn, person, {**s, **({'ntfy_topic': topic} if topic else {})}, server=False)
    return topic


# ── The token of a server with a lock ──

def origin(url):
    """The server in an address, or ''."""
    try:
        at = urlsplit(url)
    except ValueError:
        return ''
    host = at.netloc.rpartition('@')[2]
    return f'{at.scheme}://{host}'.lower() if at.scheme in ('http', 'https') and host else ''


def _kept(conn):
    """The token and the server it is for. A row of its own, because pages get the settings of the server."""
    row = conn.execute("SELECT value FROM settings WHERE key = 'ntfy'").fetchone()
    return json.loads(row[0]) if row else {'at': '', 'token': ''}


def _token(conn, url):
    """What opens this address. No other server ever gets it."""
    kept = _kept(conn)
    return kept['token'] if kept['at'] and origin(url) == kept['at'] else ''


def about_token(conn):
    """{the server that messages go through, the one the token is for, whether there is one}"""
    s, kept = people.settings(conn, people.first_admin(conn)), _kept(conn)
    return {'server': origin(s['ntfy_server'] or s['ntfy_url']), 'at': kept['at'], 'set': bool(kept['token'])}


def set_token(conn, token):
    """For the server of now; '' forgets it."""
    token = token.strip() if isinstance(token, str) else None
    if token != '' and not re.fullmatch(r'tk_[A-Za-z0-9]{8,100}', token or ''):
        raise ValueError('An access token of ntfy begins with tk_.')
    with schema.step(conn):
        at = about_token(conn)['server']
        if token and not at:
            raise ValueError('Fill in the address of the ntfy server first.')
        conn.execute("DELETE FROM settings WHERE key = 'ntfy'")
        if token:
            conn.execute("INSERT INTO settings (key, value) VALUES ('ntfy', ?)", (json.dumps({'at': at, 'token': token}),))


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
    urllib.request.urlopen(urllib.request.Request(url, data=body, headers={'User-Agent': AGENT, **headers}), timeout=WAIT)


class _Stay(urllib.request.HTTPRedirectHandler):
    """A page to sign in, of something in front of ntfy, says all is well to whoever is sent there: the message would be gone."""
    def redirect_request(self, *a):
        return None


_direct = urllib.request.build_opener(_Stay)


def _refused(code, token):
    """Why a message was not taken, where that is about who sends it."""
    if 300 <= code < 400:
        return f'The ntfy server sends UnTube on to another page ({code}), such as one to sign in. Fill in the address where ntfy itself answers.'
    if not token and code in (401, 403):
        return f'The ntfy server only takes messages with an access token ({code}). An admin fills it in below the address of that server.'
    return {401: 'The ntfy server does not accept the access token (401).',
            403: 'The access token may not send to this topic (403). Its user needs the right to write there. The topics that UnTube makes begin with untube-.'}.get(code)


def _stopped(url, word, data=None):
    """Whether something in front of UnTube, such as a page to sign in, stands at this address of it, where UnTube itself says only this word. None: it can not be seen from here."""
    try:
        with _direct.open(urllib.request.Request(url, data=data, headers={'User-Agent': AGENT}), timeout=WAIT) as r:
            return r.read(1000).strip().replace(b' ', b'') != b'{"%s":true}' % word
    except urllib.error.HTTPError as e:
        return True if 300 <= e.code < 400 or e.code in (401, 403, 407) else None
    except Exception:
        return None


def kept_out(base):
    """Whether it takes what a phone sends to UnTube. It says all is well to that phone, while nothing was answered."""
    return _stopped(f'{base}api/answer/try', b'answers', b'')


def links_kept_out(base):
    """Whether it stops who opens a link to watch along."""
    return _stopped(f'{base}together/try', b'links')


def _actions(base, buttons):
    """Buttons as ntfy has them. The message goes away once the answer came in."""
    return json.dumps([{'action': 'http', 'label': label, 'url': base + path, 'method': 'POST', 'clear': True} for label, path in buttons])


def _phone(url, title, text, picture='', link='', token='', base='', buttons=()):
    headers = {'User-Agent': AGENT, 'Title': header_value(title)}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    if picture:
        headers['Attach'] = picture
    if link:
        headers['Click'] = link
    if buttons and not kept_out(base):
        headers['Actions'] = _actions(base, buttons)
    try:
        _direct.open(urllib.request.Request(url, data=text.encode('utf-8'), headers=headers), timeout=WAIT).close()
    except urllib.error.HTTPError as e:
        why = _refused(e.code, token)
        if why:
            raise RuntimeError(why) from None
        raise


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


PAUSES = (20, 120, 600)  # seconds until it goes again, when the server is away for a moment, such as while it is updated
ONCE = 1  # more, when it may have arrived: two of the same are better than none, and four are not
_missed = {}  # by address, until something arrives there again


def _again(e):
    """How many times more it may go after this. Without a connection (URLError) it can not have arrived; when only the answer did not come, it may have."""
    if isinstance(e, urllib.error.HTTPError):
        return ONCE if e.code == 504 else len(PAUSES) if e.code == 429 or e.code >= 500 else 0
    return len(PAUSES) if isinstance(e, urllib.error.URLError) else ONCE if isinstance(e, OSError) else 0


def _try(send, *what):
    """(what went wrong or 'ok', how many times more it may go). missed() knows it from then on."""
    try:
        send(*what)
        _missed.pop(what[0], None)
        return 'ok', 0
    except Exception as e:
        why = str(e) or type(e).__name__
        if isinstance(e, OSError) and not isinstance(e, urllib.error.HTTPError):
            why = 'The ntfy server does not answer.' if send is _phone else 'The webhook does not answer.'
        _missed[what[0]] = {'at': schema.now(), 'why': why}
        return why, _again(e)


def _deliver(send, *what):
    for n in range(len(PAUSES) + 1):
        why, more = _try(send, *what)
        if why == 'ok':
            return
        if n >= more:
            break
        time.sleep(PAUSES[n])
    logger.warning(f"{'ntfy' if send is _phone else 'Webhook'} notification failed: {why}")


def _soon(send, *what):
    """Sends it on the side."""
    threading.Thread(target=_deliver, args=(send, *what), daemon=True).start()


def missed(conn, person, own=False):
    """What did not arrive last on someone's phone: {to, at, why}, or None. An admin hears that about everybody and about the webhook too, as it is mostly the server of all."""
    if not _missed:
        return None
    everybody = [(r[0], r[1]) for r in conn.execute('SELECT id, role FROM people ORDER BY id != ?, id', (person,)).fetchall()]
    admin = (person, 'admin') in everybody and not own
    for one, _ in everybody if admin else everybody[:1]:
        if gone := _missed.get(address(conn, one)):  # another one can arrive at any moment
            return {'to': 'phone', **gone}
    gone = _missed.get(_webhook(conn)) if admin else None
    return {'to': 'webhook', **gone} if gone else None


# ── What about ──

def new_video(conn, person, video, channel):
    """A new video of a channel somebody follows. The webhook hears what the first admin hears."""
    to, picture, link = address(conn, person), (video.get('thumbnail') or '').strip(), app_link(conn, f"#watch/{video['id']}")
    if to:
        _soon(_phone, to, say(of(conn, person), f"New video from {channel['name']}"), video['title'], picture, link, _token(conn, to))
    hook = _webhook(conn) if person == people.first_admin(conn) else ''
    if hook:
        _soon(_hook, hook, {'channel': channel['name'], 'channel_id': channel['id'], 'title': video['title'], 'video_id': video['id'], 'thumbnail': picture, 'url': link})


def _webhook(conn):
    return (people.server_settings(conn).get('webhook_url') or '').strip()


def _to_each(conn, persons, words, picture='', link='', buttons=None):
    """To everybody of these who gets messages, in their own language, and once when two share an address. `words` makes the title and the text, `buttons` what one person can answer."""
    done = set()
    for person in persons:
        to = address(conn, person)
        if to and to not in done:
            done.add(to)
            language = of(conn, person)
            _soon(_phone, to, *words(lambda text: say(language, text)), picture, link, _token(conn, to), app_link(conn), [(say(language, label), path) for label, path in buttons(person)] if buttons else ())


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


def wish(conn, child, kind, request=None):
    """A child asks something: everybody who looks after it hears that, without a name, because the server for messages may be a public one. One for more time (`request`) can be answered from there."""
    def buttons(person):
        code = wishes.code(conn, request, person)
        return [(label, f'api/answer/{code}/{does}') for label, does in wishes.buttons(conn, request)]
    _to_guardians(conn, child, {'time': 'One of your children asks for more time', 'film': 'One of your children would like to see the end of a film'}.get(kind, 'One of your children would like to see something'), buttons if request and app_link(conn) else None)


def along(conn, person, asked):
    """Somebody asks others to watch along. Not what plays, nor the code: the server for messages may be a public one."""
    asks = f"{people.card(conn, person)['name']} asks you to watch along"
    _to_each(conn, asked, lambda own: ('UnTube', own(asks)), link=app_link(conn, '#feed'))


def _to_guardians(conn, child, text, buttons=None):
    _to_each(conn, kids.guardians(conn, child), lambda own: ('UnTube', own(text)), '', app_link(conn, f'#child/{child}'), buttons)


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

def try_it(conn, person):
    """Sends a test to someone's phone: 'ok', what went wrong, or '' without an address. Tapping it opens UnTube, which checks that address too."""
    to = address(conn, person)
    language = of(conn, person)
    return _try(_phone, to, say(language, 'UnTube test'), say(language, 'UnTube test notification'), '', app_link(conn), _token(conn, to))[0] if to else ''


def try_webhook(conn):
    hook = _webhook(conn)
    return _try(_hook, hook, {'channel': 'UnTube', 'title': say(of(conn, people.first_admin(conn)), 'Test notification'), 'type': 'test', 'url': app_link(conn)})[0] if hook else ''
