"""Speaks with authentik, or another service with OpenID Connect: the authorization code flow with PKCE.

`begin` gives the address to go to and what to remember of that trip, `finish`
turns what somebody comes back with into who they are. PyJWT checks the tokens.
Only signatures with a key pair count, never one with the client secret.
"""
import base64
import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlencode, urlsplit

import jwt

import outside

WAIT, MOST = 10, 1_000_000  # seconds and bytes of one answer
LONGEST = 16_000  # characters of a token
HOUR, AGAIN = 3600, 10  # how long an answer is kept, and one that failed
OFF = 60  # seconds that two clocks may differ
JUST, OTHER = 30, 5  # seconds after signing in there that nobody has to do it again, and when somebody wants to come as somebody else
FEW = 8  # that may wait for it at the same time: the server answers 32 at once, and not only about this
SIGNED = ('RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512', 'EdDSA')
NO_KEY = 'It signs without a key pair. Choose a “Signing Key” for the provider there.'
ENDED = 'http://schemas.openid.net/event/backchannel-logout'  # what a message is about when a session there is over
clock = time.monotonic


class Trouble(Exception):
    """`what`: down (no answer, or no such service), refused (it said no), again (it let somebody through who had to sign in once more) or wrong (what it said does not hold)."""

    def __init__(self, what, text):
        super().__init__(text)
        self.what = what


# ── Asking it something ──

class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


_open = urllib.request.build_opener(_Stay).open
_room = threading.BoundedSemaphore(FEW)


def _ask(url, form=None, **headers):
    """Its answer in JSON, as (status, dict)."""
    if not _room.acquire(blocking=False):
        raise Trouble('down', 'Too many are waiting for it already.')
    try:
        return _answer(url, form, headers)
    finally:
        _room.release()


def _answer(url, form, headers):
    end, body = clock() + WAIT, b''
    request = urllib.request.Request(url, data=urlencode(form).encode() if form else None, headers={'User-Agent': 'UnTube', 'Accept': 'application/json', **headers})
    try:
        try:
            answer = _open(request, timeout=WAIT)
        except urllib.error.HTTPError as e:
            answer = e
        with answer:
            while piece := answer.read1(65536):
                body += piece
                if len(body) > MOST or clock() > end:
                    raise ValueError
        found = json.loads(body)
        if not isinstance(found, dict):
            raise ValueError
    except (OSError, ValueError, RecursionError, urllib.error.URLError) as e:
        status = getattr(e, 'code', None)
        raise Trouble('down', f'{urlsplit(url).hostname} did not answer as such a service does{f" ({status})" if status else ""}.') from None
    return answer.status, found


# ── What it says about itself ──

_known, _keys = {}, {}


def forget():
    _known.clear()
    _keys.clear()


def _place(url, secure):
    at = urlsplit(url) if isinstance(url, str) else None
    return bool(at and at.hostname) and at.scheme in (('https',) if secure else ('http', 'https'))


def about(issuer):
    """Its configuration. The same answer for an hour, also when it is a bad one for a few seconds."""
    here = outside.same(issuer)
    until, found = _known.get(here, (0, None))
    if clock() >= until:
        try:
            found = _about(here)
        except Trouble as e:
            found = e
        _known[here] = clock() + (AGAIN if isinstance(found, Trouble) else HOUR), found
    if isinstance(found, Trouble):
        raise Trouble(found.what, str(found))
    return found


def _about(here):
    status, found = _ask(here + outside.CONFIGURATION)
    if status != 200:
        raise Trouble('down', f'There is no such service at this address ({status}).')
    says = found.get('issuer')
    if not isinstance(says, str) or outside.same(says) != here:
        plain = isinstance(says, str) and re.fullmatch(r'https?://[\w.:/~-]{1,200}', says, re.ASCII)
        raise Trouble('down', f'The service there says that its address is {says}. Fill in that one.' if plain else 'This address belongs to another service than it says.')
    if not all(_place(found.get(k), here.startswith('https:')) for k in ('authorization_endpoint', 'token_endpoint', 'jwks_uri')):
        raise Trouble('down', 'Its configuration is not complete.')
    return found


def check(issuer):
    """Whether somebody could sign in there. Asked again now: something was perhaps mended a moment ago."""
    forget()
    there = about(issuer)
    signs = there.get('id_token_signing_alg_values_supported')
    if isinstance(signs, list) and not any(s in SIGNED for s in signs):
        raise Trouble('wrong', NO_KEY)
    _keys_of(there['jwks_uri'])


def _fits(keys, kid):
    return next((k for k in keys if k.key_id == kid or kid is None and len(keys) == 1), None)


def _keys_of(url, kid=None):
    """Its keys. When the one that is looked for is not among them they are asked for again, once a minute at most."""
    at, keys = _keys.get(url, (None, []))
    if at is None or clock() - at > HOUR or not _fits(keys, kid) and clock() - at >= 60:
        status, found = _ask(url)
        if status != 200:
            raise Trouble('down', f'It does not give its keys ({status}).')
        keys = []
        for one in found.get('keys') or []:
            try:
                if one['kty'] in ('RSA', 'EC', 'OKP') and one.get('use', 'sig') == 'sig':
                    keys.append(jwt.PyJWK.from_dict(one))
            except (jwt.PyJWTError, TypeError, KeyError, AttributeError):
                continue  # one for something else
        _keys[url] = clock(), keys
    if not keys:
        raise Trouble('wrong', NO_KEY)
    return keys


def _key(url, kid):
    """The key a token names."""
    key = _fits(_keys_of(url, kid), kid)
    if not key:
        raise Trouble('wrong', 'Its token is signed with a key that it does not have.')
    return key


# ── There and back ──

def _authentik(there):
    return urlsplit(there['authorization_endpoint']).path.endswith('/application/o/authorize/')


def begin(conf, back, again=False, other=False):
    """(the address to go to, what to remember). `again`: it has to ask who somebody is, also when a session is open there; `other`: because they want to come as somebody else."""
    there = about(conf['issuer'])
    trip = {'state': secrets.token_urlsafe(32), 'nonce': secrets.token_urlsafe(32), 'verifier': secrets.token_urlsafe(48), 'back': back, 'again': again, 'at': time.time()}
    challenge = base64.urlsafe_b64encode(hashlib.sha256(trip['verifier'].encode()).digest()).decode().rstrip('=')
    asked = {'response_type': 'code', 'client_id': conf['client'], 'redirect_uri': back, 'scope': 'openid profile', 'state': trip['state'], 'nonce': trip['nonce'],
             'code_challenge': challenge, 'code_challenge_method': 'S256'}
    if again:
        asked['max_age'] = OTHER if other else JUST
        # authentik listens to `prompt` once in a session and lets everybody through after that, and it asks two times when there is no session yet.
        if not _authentik(there):
            asked['prompt'] = 'login'
    address = there['authorization_endpoint']
    return f"{address}{'&' if '?' in address else '?'}{urlencode(asked)}", trip


def finish(conf, trip, args):
    """Who came back. `fresh`: they signed in there on this trip, with a password or a passkey."""
    if not _equal(args.get('state'), trip['state']):
        raise Trouble('wrong', 'This is not the answer to what was asked.')
    there = about(conf['issuer'])
    if args.get('iss') is not None and args['iss'] != there['issuer']:
        raise Trouble('wrong', 'The answer comes from another service.')
    if args.get('error'):
        raise Trouble('refused', f"It said no: {_word(args['error'])}.")
    if not args.get('code'):
        raise Trouble('wrong', 'The answer has no code.')
    given = _exchange(conf, there, trip, args['code'])
    claims = _checked(conf, there, trip, given.get('id_token'))
    if any(k not in claims for k in ('groups', 'name', 'preferred_username')) and _place(there.get('userinfo_endpoint'), there['issuer'].startswith('https:')):
        status, more = _ask(there['userinfo_endpoint'], Authorization=f"Bearer {given.get('access_token')}")
        if status != 200 or more.get('sub') != claims['sub']:
            raise Trouble('wrong', 'It does not say who this is.')
        claims = {**more, **claims}
    text = lambda k: claims[k] if isinstance(claims.get(k), str) else ''  # noqa: E731
    groups = claims.get('groups')
    return {'issuer': there['issuer'], 'subject': claims['sub'], 'username': text('preferred_username')[:100] or text('name')[:100], 'name': text('name')[:100],
            'groups': [g for g in groups if isinstance(g, str)] if isinstance(groups, list) else [], 'fresh': _typed(claims, trip), 'session': _called(claims.get('sid')) or ''}


def _equal(a, b):
    return isinstance(a, str) and hmac.compare_digest(a.encode(), b.encode())


def _word(text):
    return text if re.fullmatch(r'[\w-]{1,60}', str(text), re.ASCII) else 'an error without a name'


def _exchange(conf, there, trip, code):
    form = {'grant_type': 'authorization_code', 'code': code, 'redirect_uri': trip['back'], 'code_verifier': trip['verifier'], 'client_id': conf['client']}
    how, headers = there.get('token_endpoint_auth_methods_supported') or ['client_secret_basic'], {}
    if conf['secret'] and 'client_secret_post' in how:
        form['client_secret'] = conf['secret']
    elif conf['secret']:
        headers['Authorization'] = 'Basic ' + base64.b64encode(f"{conf['client']}:{conf['secret']}".encode()).decode()
    status, given = _ask(there['token_endpoint'], form, **headers)
    if status != 200:
        said = _word(given.get('error'))
        raise Trouble('refused', 'It does not accept the client ID and the client secret.' if said == 'invalid_client' else f'It said no: {said}.')
    return given


def _opened(conf, there, token, needs):
    """What a token says. It is signed by this service, for UnTube, and it is not too old."""
    if not isinstance(token, str) or not 0 < len(token) <= LONGEST:
        raise Trouble('wrong', 'The answer has no token.')
    try:
        head = jwt.get_unverified_header(token)
        if str(head.get('alg')).startswith('HS'):
            raise Trouble('wrong', NO_KEY)
        return jwt.decode(token, _key(there['jwks_uri'], head.get('kid')), algorithms=SIGNED, audience=conf['client'], issuer=there['issuer'], leeway=OFF, options={'require': needs})
    except jwt.PyJWTError as e:
        raise Trouble('wrong', f'Its token does not hold ({type(e).__name__}).') from None


def _called(text):
    """A name the service gives to somebody, or to a session."""
    return text if isinstance(text, str) and 0 < len(text) <= 255 else None


def _checked(conf, there, trip, token):
    """What the token says, once all of it holds."""
    claims = _opened(conf, there, token, ['iss', 'sub', 'aud', 'exp', 'iat', 'nonce'])
    if not _called(claims['sub']):
        raise Trouble('wrong', 'The token does not say who this is.')
    if claims.get('azp', conf['client']) != conf['client'] or isinstance(claims['aud'], list) and len(claims['aud']) > 1 and 'azp' not in claims:
        raise Trouble('wrong', 'The token is for another application.')
    if not _equal(claims['nonce'], trip['nonce']):
        raise Trouble('wrong', 'The token belongs to another time of signing in.')
    if trip['again'] and _when(claims) is None:
        raise Trouble('wrong', 'It does not say when somebody signed in.')
    if trip['again'] and not _typed(claims, trip):
        raise Trouble('again', 'It did not ask to sign in again.')
    return claims


def _when(claims):
    at = claims.get('auth_time')
    return at if type(at) in (int, float) else None


def _typed(claims, trip):
    return (_when(claims) or 0) >= trip['at'] - OFF


# ── A session there is over ──

def over(conf, token):
    """Whose session ended, as the service says by itself. `subject` or `session` can be None: then it is any session of theirs, or it does not say whose."""
    there = about(conf['issuer'])
    claims = _opened(conf, there, token, ['iss', 'aud', 'exp', 'iat', 'events'])
    subject, session = _called(claims.get('sub')), _called(claims.get('sid'))
    # With a nonce it is one to sign in with: that one must not work here, nor the other way round.
    if not isinstance(claims['events'], dict) or ENDED not in claims['events'] or 'nonce' in claims or not (subject or session):
        raise Trouble('wrong', 'It does not say whose session is over.')
    return {'issuer': there['issuer'], 'subject': subject, 'session': session, 'at': claims['iat']}
