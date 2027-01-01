"""Who asks, and what they may open: the one check before every address.

Each address says its level with @level(...). While nobody has to sign in, who
asks is the first admin and only the API key counts, as it always did.
"""
import hmac
import logging
from types import SimpleNamespace
from urllib.parse import urlsplit

from flask import g, has_request_context, jsonify, request

import network
import people
import schema
import signing

logger = logging.getLogger(__name__)
LEFT_OPEN = 'A write was left open by'
server = SimpleNamespace()  # what other files with addresses need of the server that runs; app.py fills it in
LEVELS = {'open': 0, 'child': 1, 'member': 2, 'admin': 3}


def level(name, key=None, again=None, passes=None, anywhere=False, cinema=False):
    """Who may open an address.

    `key`: whether it needs the API key while nobody signs in; what changes something does.
    `again`: whether a PIN is not enough and the password is asked again; for admins it is, unless an admin chose that it never is.
    `anywhere`: whether the page of another website may ask as well, where a code in the address says who it is and no cookie counts.
    `cinema`: only for whom Cinema is open.
    `passes`: says which videos the address is about, and then a pass for one of them opens it as well.
    """
    assert name in LEVELS

    def mark(view):
        view.level, view.needs_key, view.again, view.passes, view.anywhere, view.cinema = name, key, name == 'admin' and 'admin' if again is None else again, passes, anywhere, cinema
        return view
    return mark


# ── Whether people sign in ──

def on(conn):
    return conn.execute("SELECT 1 FROM settings WHERE key = 'signing_in'").fetchone() is not None


def open_to_all(conn, key):
    return not key and not on(conn)


def turn(conn, signing_in):
    """A row of its own, so no form with settings can touch it."""
    with schema.step(conn):
        if signing_in:
            conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('signing_in', '1')")
        else:
            conn.execute("DELETE FROM settings WHERE key IN ('signing_in', 'idle')")


# ── The request that is being answered ──

def person():
    who = g.get('person') if has_request_context() else None
    if who is None:
        raise RuntimeError('Nobody asks here: hand the person over')
    return who


def is_admin():
    return g.role == 'admin'


def signing_in():
    """Whether people sign in, as the check before this request found it."""
    return g.on


def where():
    """The address somebody comes from, as nginx in this container saw it."""
    return request.remote_addr if request.remote_addr not in ('127.0.0.1', '::1') else request.headers.get('X-Real-IP') or request.remote_addr


def address():
    """The address of somebody's own device, as far as the proxies on the way pass it on. See network.whose: never to decide what somebody may."""
    return network.whose(request.headers.get('X-Came-By'), where())


def cookie_name():
    """Browsers share cookies between the ports of one machine, so the port is in its name."""
    port = _place(request.host, '').rpartition(':')[2]
    return f'untube_{port}' if port.isdigit() else 'untube'


def token():
    return request.cookies.get(cookie_name())


def keep_cookie(answer, token, stays):
    """Scripts can not read it, other websites can not send it, and without `stays` it goes when the browser closes."""
    answer.set_cookie(cookie_name(), token, max_age=signing.STAYS if stays else None, httponly=True, samesite='Lax', secure=request.is_secure)


def away_token():
    return request.cookies.get(cookie_name() + '_away')


def keep_away_cookie(answer, token, time):
    """For who goes to sign in with another service: Lax, because that one sends them back."""
    answer.set_cookie(cookie_name() + '_away', token, max_age=time, httponly=True, samesite='Lax', secure=request.is_secure)


def here():
    """The address of UnTube that this browser uses, as it says itself when it sends something: what stands in front of UnTube can hide that it is https."""
    return request.headers.get('Origin') or f'{request.scheme}://{_place(request.host, request.scheme)}'


def drop_cookie(answer):
    answer.delete_cookie(cookie_name(), httponly=True, samesite='Lax', secure=request.is_secure)


def sign_out():
    """Who asks leaves this device; its cookie goes with the last one."""
    gone = not g.device or signing.sign_out(g.db, g.device, g.person)
    answer = jsonify({'ok': True, 'at': 'sign-in' if gone else 'who'})
    if gone:
        drop_cookie(answer)
    return answer


def _place(host, scheme):
    """The host with its port, without a port that says nothing."""
    host = host.lower()
    return host.removesuffix({'http': ':80', 'https': ':443'}.get(scheme, ':'))


def from_elsewhere(origins):
    """Whether another website makes the browser send this. Without an Origin it is no page that asks."""
    origin = request.headers.get('Origin')
    if origin is None or origin in origins:
        return False
    try:
        at = urlsplit(origin)
        return at.scheme not in ('http', 'https') or _place(at.netloc, at.scheme) != _place(request.host, at.scheme)
    except ValueError:
        return True


def key_fits(key):
    given = request.headers.get('X-API-Key', '') or request.args.get('api_key', '')
    return bool(key) and hmac.compare_digest(given.encode(), key.encode())


def no(status, error, **more):
    answer = jsonify({'error': error, **more})
    answer.status_code = status
    return answer


def wrong(e, said):
    """The answer to a wrong password or PIN."""
    return no(429, 'Too many wrong tries.', wait=e.wait) if e.wait else no(403, said, left=e.left)


def asks():
    """Whether an admin has to say yes before something comes that is not here yet."""
    return signing_in() and not is_admin() and people.asks_first(g.db, g.person)


def sure():
    """Whether whoever came in with a PIN typed the password a moment ago as well."""
    return not g.device or g.device['proved']


def ask_again():
    return no(403, 'This asks for your password.', ask='password')


def no_cinema():
    return no(403, 'Cinema is not open for you. An admin can let you in.')


# To another website this says nothing, it cannot read it. Behind a proxy that hides the address it is the owner who does.
UNKNOWN = 'This address is not known to UnTube. Add it to UNTube_CORS_ORIGINS first.'


def guard(app, conn, key, origins):
    """Puts the check before every address. `conn`, `key` and `origins` are asked each time."""

    @app.before_request
    def check():
        view = app.view_functions.get(request.endpoint)
        if view is None or request.method == 'OPTIONS':
            return None  # there is nothing here, or a browser asks what it may send
        needs = getattr(view, 'level', None)
        db = g.db = conn()
        g.begun = db.in_transaction  # by who asks, in a test
        g.on = on(db)
        g.elsewhere = request.method not in ('GET', 'HEAD') and not getattr(view, 'anywhere', False) and from_elsewhere(origins())
        if needs is None:
            return no(403, 'Nobody may open this.')
        if not g.on:
            needs_key = request.method not in ('GET', 'HEAD') if view.needs_key is None else view.needs_key
            if needs_key and key() and not key_fits(key()):
                return no(401, 'Unauthorized')
            g.person, g.role, g.device = people.first_admin(db), 'admin', None
            return None
        return _check(db, needs, view)

    def _check(db, needs, view):
        script = key_fits(key())
        if g.elsewhere and not script:
            return no(403, UNKNOWN)
        g.device = signing.find(db, token(), signing.now(), request.headers.get('X-Idle') or None)
        g.person = g.device and g.device['person']
        if token() is None and script:  # a browser that still knows the key has a cookie, or none any more
            g.person = people.first_admin(db)
        given = request.args.get('pass')
        if not g.person and given and view.passes:
            g.person = next((p for vid in view.passes(**request.view_args) if (p := signing.read_pass(db, given, vid, signing.now()))), None)
        g.role = people.card(db, g.person)['role'] if g.person else ''
        if g.person and request.headers.get('X-Person') not in (None, str(g.person)):
            return no(401, 'Somebody else has this open now.', door='changed')
        if needs == 'open':
            return None
        if not g.person:
            return no(401, 'Sign in first.', door='who' if g.device else 'sign-in')
        if LEVELS[g.role] < LEVELS[needs]:
            return no(403, 'This is not for a Kids profile.', kids=True) if g.role == 'child' else no(403, 'This is for admins.')
        if view.cinema and not people.sees_films(db, g.person):
            return no_cinema()
        if view.again and not sure() and not (view.again == 'admin' and not signing.idle_minutes(db)['password']):
            return ask_again()
        return None

    @app.teardown_request
    def finish(error):
        """A thread keeps its connection, so a write that nobody finished would lock the library for everybody else until a restart, and take along whatever this thread writes later."""
        db = g.get('db')
        if db is None or g.begun or not db.in_transaction:
            return
        logger.error(f'{LEFT_OPEN} {request.method} {request.url_rule}')
        if error:
            db.rollback()
        else:
            db.commit()

    @app.after_request
    def not_kept(answer):
        if g.get('device') and g.device['renew'] and 'Set-Cookie' not in answer.headers:
            keep_cookie(answer, token(), True)
        if g.get('on') and answer.cache_control.public:  # a picture says what somebody watches
            answer.cache_control.public, answer.cache_control.private = None, True
        if g.get('on') and request.path.startswith('/api/') and 'Cache-Control' not in answer.headers:
            answer.headers['Cache-Control'] = 'no-store'
        if g.get('person') and request.path.startswith('/api/'):
            answer.headers['X-Network'] = network.of(g.db, g.person, address())  # the quality a video begins in goes by it
        return answer
