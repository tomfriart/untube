"""Speaking with authentik: the whole way, and every false answer a service, or somebody in between, could give."""
import threading
import time
import unittest
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import jwt

import kit  # noqa: F401  (the folders and the path)
import oidc
from tests.standin import ENDED, KEYS, PATH, public, Standin

BACK = 'http://untube.home:3987/signed-in'


class OidcCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.there = Standin()

    @classmethod
    def tearDownClass(cls):
        cls.there.stop()

    def setUp(self):
        s = self.there
        s.spoil, s.asked, s.codes = {}, [], {}
        s.signing, s.kid, s.keys = KEYS[0], 'one', {'keys': [public(KEYS[0], 'one')]}
        s.sign_in('noor', ago=3600)
        oidc.forget()
        self.conf = {'issuer': s.issuer, 'client': s.client, 'secret': s.secret}

    def go(self, change=lambda args: args, **how):
        """All the way: away, and back with what the address says."""
        address, trip = oidc.begin(self.conf, BACK, **how)
        args = {k: v[0] for k, v in parse_qs(urlsplit(self.there.visit(address)).query).items()}
        return oidc.finish(self.conf, trip, change(args))

    def fails(self, what, change=lambda args: args, **how):
        with self.assertRaises(oidc.Trouble) as e:
            self.go(change, **how)
        self.assertEqual(e.exception.what, what, e.exception)
        for secret in (self.there.secret, 'access token', 'eyJ'):
            self.assertNotIn(secret, str(e.exception))
        return str(e.exception)

    def count(self, end):
        return sum(path.endswith(end) for _, path in self.there.asked)


class TheWholeWayTests(OidcCase):
    def test_who_it_is(self):
        self.assertEqual(self.go(), {'issuer': self.there.issuer, 'subject': 'id-of-noor', 'username': 'noor', 'name': 'Noor', 'groups': ['untube-members'], 'fresh': False, 'session': self.there.session})

    def test_what_it_asks(self):
        address, trip = oidc.begin(self.conf, BACK); asked = {k: v[0] for k, v in parse_qs(urlsplit(address).query).items()}
        self.assertEqual((asked['redirect_uri'], asked['scope'], 'prompt' in asked, asked['state'], asked['nonce']), (BACK, 'openid profile', False, trip['state'], trip['nonce']))
        self.assertNotIn(trip['verifier'], address); self.assertNotIn(self.there.secret, address)
        other = oidc.begin(self.conf, BACK)[1]; self.assertFalse({trip[k] for k in ('state', 'nonce', 'verifier')} & {other[k] for k in ('state', 'nonce', 'verifier')})

    def test_however_the_address_is_typed(self):
        for typed in (self.there.issuer, self.there.issuer.rstrip('/')):
            self.conf['issuer'] = typed; oidc.forget(); self.assertEqual(self.go()['issuer'], self.there.issuer)

    def test_its_configuration_is_kept_for_an_hour(self):
        now = time.monotonic()
        self.go(); self.go(); self.assertEqual((self.count('openid-configuration'), self.count('jwks/')), (1, 1))
        with mock.patch.object(oidc, 'clock', lambda: now + 3700): self.go()
        self.assertEqual(self.count('openid-configuration'), 2)

    def test_a_new_key_of_the_service(self):
        self.go(); self.there.signing, self.there.kid, self.there.keys = KEYS[1], 'two', {'keys': [public(KEYS[1], 'two')]}
        with mock.patch.object(oidc, 'clock', lambda at=time.monotonic(): at + 61): self.assertEqual(self.go()['name'], 'Noor')
        self.assertEqual(self.count('jwks/'), 2)

    def test_keys_are_not_asked_for_again_and_again(self):
        self.go(); self.there.signing, self.there.kid = KEYS[1], 'two'
        for _ in range(4): self.fails('wrong')
        self.assertLessEqual(self.count('jwks/'), 2)

    def test_what_the_token_does_not_say(self):
        self.there.spoil = {'without': ('groups', 'name', 'preferred_username')}
        self.assertEqual({k: self.go()[k] for k in ('groups', 'name', 'username')}, {'groups': ['untube-members'], 'name': 'Noor', 'username': 'noor'})
        self.there.spoil['userinfo'] = {'sub': 'id-of-robin', 'groups': ['untube-admins']}; self.fails('wrong')
        self.there.spoil = {'without': ('name',), 'userinfo': {'groups': ['untube-admins'], 'name': 'Noor there'}}; got = self.go(); self.assertEqual((got['groups'], got['name']), (['untube-members'], 'Noor there'))  # what is signed counts

    def test_somebody_without_groups(self):
        self.there.spoil = {'claims': {'groups': []}}; self.assertEqual(self.go()['groups'], [])
        for odd in ('untube-admins', {'untube-admins': 1}, [1, None, 'family']):
            self.there.spoil = {'claims': {'groups': odd}}; self.assertEqual(self.go()['groups'], ['family'] if isinstance(odd, list) else [])

    def test_only_a_header_with_the_secret(self):
        self.there.spoil = {'configuration': {'token_endpoint_auth_methods_supported': ['client_secret_basic']}}; self.assertEqual(self.go()['name'], 'Noor')

    def test_how_it_says_that(self):
        """authentik listens to `prompt` once in a session, and asks two times when there is none yet. How long ago it was always counts."""
        asked = lambda **how: {k: v[0] for k, v in parse_qs(urlsplit(oidc.begin(self.conf, BACK, **how)[0]).query).items() if k in ('prompt', 'max_age')}  # noqa: E731
        self.assertEqual((asked(), asked(again=True), asked(again=True, other=True)), ({}, {'max_age': '30'}, {'max_age': '5'}))
        self.there.spoil = {'configuration': {'authorization_endpoint': self.there.at + '/authorize'}}; oidc.forget()
        self.assertEqual((asked(), asked(again=True), asked(again=True, other=True)), ({}, {'prompt': 'login', 'max_age': '30'}, {'prompt': 'login', 'max_age': '5'}))

    def test_it_asks_once(self):
        ask = lambda **more: (self.there.visit(oidc.begin(self.conf, BACK, again=True)[0], **more), self.there.typed)[1]  # noqa: E731
        self.assertEqual(ask(signs_in='noor'), 1)
        for _ in range(3):
            self.there.since -= 3600; self.assertEqual(ask(), 1)
        self.assertEqual(ask(), 0)  # a moment ago is good enough

    def test_the_password_again(self):
        self.assertTrue(self.go(again=True)['fresh'])
        self.there.sign_in('noor', ago=3600); self.assertFalse(self.go()['fresh']); self.assertTrue(self.go(again=True)['fresh'])
        self.there.sign_in('noor'); self.assertTrue(self.go()['fresh'])  # typed just now, although it was not asked for


class FalseAnswersTests(OidcCase):
    def sign(self, private=KEYS[0], algorithm='RS256', kid='one', **changed):
        self.there.spoil = {'sign': lambda claims: jwt.encode({k: v for k, v in {**claims, **changed}.items() if v is not None}, private, algorithm, {'kid': kid})}

    def test_the_signature_of_another(self):
        self.sign(KEYS[1]); self.fails('wrong')

    def test_a_signature_with_the_secret(self):
        self.sign('x' * 32 + self.there.secret, 'HS256'); self.assertIn('Signing Key', self.fails('wrong'))
        self.there.keys = {'keys': []}; oidc.forget(); self.assertIn('Signing Key', self.fails('wrong'))

    def test_no_signature(self):
        self.sign(None, 'none'); self.fails('wrong')

    def test_a_changed_token(self):
        def changed(claims):
            head, _, sign = jwt.encode(claims, KEYS[0], 'RS256', {'kid': 'one'}).split('.')
            return f"{head}.{jwt.encode({**claims, 'sub': 'id-of-robin'}, 'x' * 32, 'HS256').split('.')[1]}.{sign}"
        self.there.spoil = {'sign': changed}; self.fails('wrong')

    def test_what_it_says(self):
        now = int(time.time())
        for changed in ({'iss': 'https://elsewhere.example.com/'}, {'iss': None}, {'aud': 'another-app'}, {'aud': None}, {'aud': ['untube', 'another-app']}, {'aud': ['untube', 'x'], 'azp': 'x'}, {'exp': now - 120}, {'exp': None}, {'iat': now + 600}, {'iat': None},
                        {'nonce': 'another one'}, {'nonce': None}, {'nonce': 5}, {'sub': None}, {'sub': ''}, {'sub': 'x' * 300}):
            with self.subTest(changed):
                self.sign(**changed); self.fails('wrong')

    def test_a_clock_that_is_a_little_off(self):
        now = int(time.time()); self.sign(iat=now + 30, exp=now - 10); self.assertEqual(self.go()['name'], 'Noor')

    def test_no_token(self):
        for given in ('', 'x.y.z', 5, None):
            self.there.spoil = {'sign': lambda claims, given=given: given}; self.fails('wrong')

    def test_the_address_one_comes_back_with(self):
        self.fails('wrong', lambda a: {**a, 'state': 'another'}); self.fails('wrong', lambda a: {k: v for k, v in a.items() if k != 'state'}); self.fails('wrong', lambda a: {**a, 'iss': 'https://elsewhere.example.com/'})
        self.assertEqual(self.go(lambda a: {**a, 'iss': self.there.issuer})['name'], 'Noor')
        self.fails('wrong', lambda a: {k: v for k, v in a.items() if k != 'code'})

    def test_the_service_said_no(self):
        self.assertIn('access_denied', self.fails('refused', lambda a: {'state': a['state'], 'error': 'access_denied', 'error_description': '<b>No</b>'}))
        self.assertNotIn('<', self.fails('refused', lambda a: {'state': a['state'], 'error': '<b>x</b>'}))
        self.fails('wrong', lambda a: {'state': 'another', 'error': 'access_denied'})

    def test_a_code_works_once(self):
        address, trip = oidc.begin(self.conf, BACK); args = {k: v[0] for k, v in parse_qs(urlsplit(self.there.visit(address)).query).items()}
        oidc.finish(self.conf, trip, args)
        with self.assertRaises(oidc.Trouble) as e: oidc.finish(self.conf, trip, args)
        self.assertEqual(e.exception.what, 'refused')

    def test_a_wrong_secret(self):
        self.conf['secret'] = 'no'; self.assertIn('secret', self.fails('refused'))

    def test_the_password_was_not_asked_again(self):
        self.there.spoil = {'ignores_prompt': True}; self.fails('again', again=True)
        for changed in ({'auth_time': None}, {'auth_time': 'now'}, {'auth_time': True}):
            self.sign(**changed); self.fails('wrong', again=True)


class SignedOutThereTests(OidcCase):
    """What it says by itself when a session there ends."""
    def over(self, token=None, **changed): return oidc.over(self.conf, self.there.goodbye(**changed) if token is None else token)

    def test_which_session(self):
        got, s = self.over(), self.there
        self.assertEqual({k: got[k] for k in ('issuer', 'subject', 'session')}, {'issuer': s.issuer, 'subject': 'id-of-noor', 'session': s.session}); self.assertLess(abs(got['at'] - time.time()), 5)
        self.assertEqual([(g['subject'], g['session']) for g in (self.over(sid=None), self.over(sub=None))], [('id-of-noor', None), (None, s.session)])

    def test_somebody_without_the_name_of_a_session(self):
        self.there.spoil = {'without': (), 'claims': {'sid': None}}; self.assertEqual(self.go()['session'], '')
        for odd in (5, '', 'x' * 300, ['a']):
            self.there.spoil = {'claims': {'sid': odd}}; self.assertEqual(self.go()['session'], '')

    def test_what_does_not_count(self):
        address, _ = oidc.begin(self.conf, BACK); self.go(); signed_in, s = self.there.last[0], self.there
        now = int(time.time()); said = {'iss': s.issuer, 'aud': 'untube', 'iat': now, 'exp': now + 60, 'jti': 'a', 'events': {ENDED: {}}, 'sid': s.session}
        for why, token in {'for another application': s.goodbye(aud='another'), 'of another service': s.goodbye(iss='https://auth.example.com/'), 'too old': s.goodbye(iat=now - 7200, exp=now - 3600), 'without an end': s.goodbye(exp=None),
                           'about nothing': s.goodbye(events=None), 'about something else': s.goodbye(events={'http://schemas.openid.net/event/another': {}}), 'an odd event': s.goodbye(events=[ENDED]), 'about nobody': s.goodbye(sub=None, sid=None),
                           'odd names': s.goodbye(sub=5, sid=['a']), 'empty names': s.goodbye(sub='', sid=''), 'with what belongs to signing in': s.goodbye(nonce='a'), 'one to sign in with': signed_in,
                           'another key': jwt.encode(said, KEYS[1], 'RS256', {'kid': 'one'}), 'a key nobody knows': jwt.encode(said, KEYS[1], 'RS256', {'kid': 'two'}), 'the secret': jwt.encode(said, 'x' * 40, 'HS256', {'kid': 'one'}),
                           'not signed': jwt.encode(said, None, 'none'), 'nothing': '', 'no text': None, 'no token': 'a.b.c', 'much too long': 'a' * 20_000}.items():
            with self.subTest(why):
                with self.assertRaises(oidc.Trouble) as e: oidc.over(self.conf, token)
                self.assertEqual(e.exception.what, 'wrong', e.exception); self.assertNotIn('eyJ', str(e.exception))
        self.assertEqual(oidc.over(self.conf, jwt.encode(said, KEYS[0], 'RS256', {'kid': 'one'}))['session'], s.session)  # so it was not for another reason

    def test_when_it_does_not_answer(self):
        token = self.there.goodbye(); self.there.spoil = {'paths': {PATH + 'jwks/': lambda h: h.answer(500, {})}}
        with self.assertRaises(oidc.Trouble) as e: oidc.over(self.conf, token)
        self.assertEqual(e.exception.what, 'down')


class NoAnswerTests(OidcCase):
    def test_a_configuration_that_is_not_one(self):
        for changed in ({'issuer': 'https://elsewhere.example.com/'}, {'issuer': None}, {'token_endpoint': None}, {'authorization_endpoint': 'javascript:alert(1)'}, {'jwks_uri': 'file:///etc/passwd'}, {'jwks_uri': 'ftp://127.0.0.1/keys'}, {'token_endpoint': 5}):
            with self.subTest(changed):
                self.there.spoil = {'configuration': changed}; oidc.forget(); self.fails('down')

    def test_not_everybody_waits_for_a_slow_one(self):
        """It hangs: a few wait for it, the rest hears right away that it does not answer, and UnTube has room for all else."""
        go = threading.Event(); self.addCleanup(go.set); said = []
        self.there.spoil = {'paths': {PATH + '.well-known/openid-configuration': lambda h: (go.wait(5), h.answer(200, self.there.configuration()))}}
        def ask():
            try: oidc.about(self.there.issuer); said.append('fine')
            except oidc.Trouble as e: said.append(e.what)
        all_ = [threading.Thread(target=ask) for _ in range(oidc.FEW + 5)]
        for t in all_: t.start()
        end = time.time() + 3
        while len(said) < 5 and time.time() < end: time.sleep(.01)
        self.assertEqual(said, ['down'] * 5); go.set()
        for t in all_: t.join()
        self.assertEqual(sorted(said), ['down'] * 5 + ['fine'] * oidc.FEW); oidc.forget(); self.there.spoil = {}; oidc.about(self.there.issuer)

    def test_with_https_all_of_it_is(self):
        there = {'issuer': 'https://auth.example.com/', **{k: 'https://auth.example.com/x' for k in ('authorization_endpoint', 'token_endpoint', 'jwks_uri', 'userinfo_endpoint')}}
        for plain in ('authorization_endpoint', 'token_endpoint', 'jwks_uri', 'userinfo_endpoint'):
            oidc.forget()
            with mock.patch.object(oidc, '_ask', lambda url, *_, plain=plain, **__: (200, {**there, plain: 'http://auth.example.com/x'})):
                if plain != 'userinfo_endpoint':
                    with self.assertRaises(oidc.Trouble): oidc.about('https://auth.example.com')
                    continue
                asked = []
                with mock.patch.object(oidc, '_exchange', lambda *_: {}), mock.patch.object(oidc, '_checked', lambda *_: {'sub': 'x'}):
                    trip = oidc.begin({**self.conf, 'issuer': 'https://auth.example.com/'}, BACK)[1]
                    with mock.patch.object(oidc, '_ask', lambda *a, **_: asked.append(a)): self.assertEqual(oidc.finish({**self.conf, 'issuer': 'https://auth.example.com/'}, trip, {'state': trip['state'], 'code': 'c'})['groups'], [])
                self.assertEqual(asked, [])

    def test_no_such_service(self):
        for answer in (lambda h: h.answer(404, {}), lambda h: h.answer(200, 'Hello', 'text/html'), lambda h: h.answer(200, [1]), lambda h: h.answer(200, {**self.there.configuration(), 'more': 'x' * 1_100_000}), lambda h: h.answer(302, '', Location=self.there.at + '/other')):
            self.there.spoil = {'paths': {PATH + '.well-known/openid-configuration': answer}}; oidc.forget(); self.fails('down')
        self.assertEqual(self.count('/other'), 0)

    def test_nobody_there(self):
        self.conf['issuer'] = 'http://127.0.0.1:9/'; self.fails('down')

    def test_a_slow_one(self):
        self.there.spoil = {'paths': {PATH + '.well-known/openid-configuration': lambda h: [h.send_response(200), h.end_headers(), [(h.wfile.write(b' '), h.wfile.flush(), time.sleep(.1)) for _ in range(12)]]}}
        with mock.patch.object(oidc, 'WAIT', .4):
            start = time.monotonic(); self.fails('down'); self.assertLess(time.monotonic() - start, 1)

    def test_a_failure_is_not_tried_all_the_time(self):
        self.there.spoil = {'configuration': {'issuer': None}}
        for _ in range(3): self.fails('down')
        self.assertEqual(self.count('openid-configuration'), 1)
        self.there.spoil = {}
        with mock.patch.object(oidc, 'clock', lambda at=time.monotonic(): at + 11): self.assertEqual(self.go()['name'], 'Noor')

    def test_it_goes_down_while_somebody_is_away(self):
        for path in ('/application/o/token/', PATH + 'jwks/'):
            self.there.spoil = {'paths': {path: lambda h: h.answer(502, 'Bad gateway', 'text/html')}}; oidc.forget(); self.fails('down')


if __name__ == '__main__':
    unittest.main()
