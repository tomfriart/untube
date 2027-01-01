"""A made-up service with OpenID Connect, for tests: gives the right answers, or false ones when asked.

As a program (`python standin.py PORT NAME TELLS BACK…`) it is there for a browser too: NAME is how it is reached, TELLS where it says that somebody signed out, BACK where people may go back to.
"""
import base64
import hashlib
import html
import json
import secrets
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

PATH = '/application/o/untube/'
ACCOUNTS = {
    'robin': {'sub': 'id-of-robin', 'name': 'Robin', 'preferred_username': 'robin', 'groups': ['untube-admins', 'family']},
    'noor': {'sub': 'id-of-noor', 'name': 'Noor', 'preferred_username': 'noor', 'groups': ['untube-members']},
    'tess': {'sub': 'id-of-tess', 'name': 'Tess', 'preferred_username': 'tess', 'groups': ['friends']},
}


def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


ENDED = 'http://schemas.openid.net/event/backchannel-logout'
KEYS = [key(), key()]  # made once: it takes a moment


def public(private, kid):
    return {**json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private.public_key())), 'kid': kid, 'use': 'sig', 'alg': 'RS256'}


class Standin:
    def __init__(self, port=0, name='127.0.0.1', backs=('http://untube.home:3987/signed-in',), ask=False, tells=''):
        self.server = Quiet(('127.0.0.1' if port == 0 else '', port), type('Handler', (Handler,), {'here': self}))
        self.at = f'http://{name}:{self.server.server_port}'
        self.issuer, self.client, self.secret, self.backs, self.ask = self.at + PATH, 'untube', 'the made-up client secret', list(backs), ask
        self.accounts = json.loads(json.dumps(ACCOUNTS))
        self.signing, self.kid, self.keys = KEYS[0], 'one', {'keys': [public(KEYS[0], 'one')]}
        self.who, self.since, self.session = None, 0, ''  # who has a session there, when the password was typed, and what the session is called
        self.login, self.before, self.typed = 0, None, 0  # which time of signing in this is, which one it was when somebody had to do it again, and how often that was on one visit
        self.tells = tells  # where it says that somebody signed out
        self.codes, self.asked, self.spoil = {}, [], {}
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def stop(self):
        self.server.shutdown(); self.server.server_close()

    def sign_in(self, name, ago=0):
        self.who, self.since, self.session, self.before = name, int(time.time()) - ago, secrets.token_hex(32), None
        self.login += 1

    def asks_again(self, asked):
        """Whether somebody with a session has to sign in once more. As authentik does it: `prompt` counts once in a session, and `max_age` every time."""
        if self.spoil.get('ignores_prompt'):
            return False
        old = int(asked.get('max_age') or 0) and time.time() - self.since > int(asked['max_age'])
        if old or asked.get('prompt') == 'login' and self.before in (None, self.login):
            self.before = self.login
            return True
        return False

    def goodbye(self, **changed):
        """What it says when the session that is open there ends. None takes something out."""
        now = int(time.time())
        claims = {'iss': self.issuer, 'aud': self.client, 'iat': now, 'exp': now + 3600, 'jti': secrets.token_hex(8), 'events': {ENDED: {}}, 'sub': self.accounts[self.who]['sub'], 'sid': self.session, **changed}
        return jwt.encode({k: v for k, v in claims.items() if v is not None}, self.signing, 'RS256', {'kid': self.kid, 'typ': 'logout+jwt'})

    def sign_out(self):
        """Ends it, and says so. Returns what was answered."""
        said = urllib.request.urlopen(self.tells, urlencode({'logout_token': self.goodbye()}).encode(), timeout=5).status
        self.who = None
        return said

    def configuration(self):
        return {'issuer': self.issuer, 'authorization_endpoint': self.at + '/application/o/authorize/', 'token_endpoint': self.at + '/application/o/token/', 'userinfo_endpoint': self.at + '/application/o/userinfo/',
                'jwks_uri': self.issuer + 'jwks/', 'end_session_endpoint': self.issuer + 'end-session/', 'token_endpoint_auth_methods_supported': ['client_secret_post', 'client_secret_basic'],
                'id_token_signing_alg_values_supported': ['RS256'], 'code_challenge_methods_supported': ['plain', 'S256'], **self.spoil.get('configuration', {})}

    def go_back(self, asked, name):
        """What the page of the service does after the password: the address with a code."""
        code = secrets.token_urlsafe(16)
        self.codes[code] = {**asked, 'who': name, 'since': self.since, 'sid': self.session}
        return asked['redirect_uri'] + '?' + urlencode({'code': code, 'state': asked['state'], **self.spoil.get('back', {})})

    def visit(self, address, signs_in=None):
        """A browser that has a session there, or types the password because it has to. `signs_in`: nobody has a session there yet, and this is who comes. Returns where it is sent."""
        at = urlsplit(address); asked = {k: v[0] for k, v in parse_qs(at.query).items()}
        assert at.path == '/application/o/authorize/' and asked['client_id'] == self.client and asked['redirect_uri'] in self.backs and asked['response_type'] == 'code', asked
        assert 'openid' in asked['scope'].split() and asked['code_challenge_method'] == 'S256' and len(asked['code_challenge']) == 43 and len(asked['state']) > 20 and len(asked['nonce']) > 20
        self.typed = 0
        if signs_in:
            self.sign_in(signs_in); self.typed += 1
        while self.asks_again(asked):  # every time it is back at the same address
            self.since, self.login, self.typed = int(time.time()), self.login + 1, self.typed + 1
        return self.go_back(asked, self.who)

    def claims(self, code):
        account = self.accounts[code['who']]
        given = {k: v for k, v in account.items() if k not in self.spoil.get('without', ())}
        now = int(time.time())
        return {'iss': self.issuer, 'aud': self.client, 'exp': now + 300, 'iat': now, 'auth_time': code['since'], 'nonce': code['nonce'], 'sid': code['sid'], **given, **self.spoil.get('claims', {})}

    def token(self, sent, given):
        """(status, answer) for a code."""
        code = self.codes.pop(sent.get('code'), None)
        if given != (self.client, self.secret):
            return 401, {'error': 'invalid_client'}
        challenge = base64.urlsafe_b64encode(hashlib.sha256(sent.get('code_verifier', '').encode()).digest()).decode().rstrip('=')
        if not code or sent.get('grant_type') != 'authorization_code' or sent.get('redirect_uri') != code['redirect_uri'] or challenge != code['code_challenge']:
            return 400, {'error': 'invalid_grant'}
        claims = {k: v for k, v in self.claims(code).items() if v is not None}
        id_token = self.spoil['sign'](claims) if 'sign' in self.spoil else jwt.encode(claims, self.signing, 'RS256', {'kid': self.kid})
        self.last = id_token, self.accounts[code['who']]
        return 200, {'access_token': 'the made-up access token', 'token_type': 'Bearer', 'expires_in': 300, 'id_token': id_token}


class Quiet(ThreadingHTTPServer):
    def handle_error(self, *_):
        pass  # somebody did not wait for the answer


class Handler(BaseHTTPRequestHandler):
    here: Standin

    def log_message(self, *_):
        pass

    def answer(self, status, body, kind='application/json', **headers):
        body = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body)).encode()
        self.send_response(status)
        for k, v in {'Content-Type': kind, 'Content-Length': str(len(body)), **{k.replace('_', '-'): v for k, v in headers.items()}}.items():
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        s, at = self.here, urlsplit(self.path)
        s.asked.append(('GET', at.path))
        if at.path in s.spoil.get('paths', {}):
            return s.spoil['paths'][at.path](self)
        if at.path == PATH + '.well-known/openid-configuration':
            return self.answer(200, s.configuration())
        if at.path == PATH + 'jwks/':
            return self.answer(200, s.keys)
        if at.path == '/application/o/userinfo/':
            if self.headers['Authorization'] != 'Bearer the made-up access token':
                return self.answer(401, {})
            return self.answer(200, {**s.last[1], **s.spoil.get('userinfo', {})})
        if at.path == '/application/o/authorize/':
            return self.page(at.query)
        if at.path == '/goodbye' and s.tells:
            return self.answer(200, str(s.sign_out()), 'text/plain')
        return self.answer(404, {})

    def page(self, query):
        """For a browser: goes on with the session, or asks who one is."""
        s, asked = self.here, {k: v[0] for k, v in parse_qs(query).items()}
        if asked.get('client_id') != s.client or asked.get('redirect_uri') not in s.backs:
            return self.answer(400, 'This address is not known here.', 'text/plain')
        if 'as' in asked:
            s.sign_in(asked.pop('as'))
        elif s.who is None or s.ask or s.asks_again(asked):
            rest = html.escape(query)
            links = ''.join(f'<p><a id="{n}" href="?{rest}&amp;as={n}">Go on as {n}</a></p>' for n in s.accounts)
            return self.answer(200, f'<!doctype html><meta name="viewport" content="width=device-width"><title>Made-up service</title><h1>A made-up service for tests</h1>{links}', 'text/html')
        return self.answer(302, '', 'text/plain', Location=s.go_back(asked, s.who))

    def do_POST(self):
        s, at = self.here, urlsplit(self.path)
        s.asked.append(('POST', at.path))
        sent = {k: v[0] for k, v in parse_qs(self.rfile.read(int(self.headers['Content-Length'] or 0)).decode()).items()}
        if at.path in s.spoil.get('paths', {}):
            return s.spoil['paths'][at.path](self)
        if at.path != '/application/o/token/':
            return self.answer(404, {})
        given = sent.get('client_id'), sent.get('client_secret')
        if (self.headers['Authorization'] or '').startswith('Basic '):
            given = tuple(base64.b64decode(self.headers['Authorization'][6:]).decode().split(':', 1))
        return self.answer(*s.token(sent, given))


if __name__ == '__main__':
    made = Standin(int(sys.argv[1]), sys.argv[2], sys.argv[4:], ask=True, tells=sys.argv[3])
    print(made.issuer, flush=True)
    threading.Event().wait()
