"""The door: turning it on, signing in and out, PINs, the cookie, and the ways back in."""
import io
import json
import os
import re
import subprocess
import sys
import unittest
from datetime import timedelta
from pathlib import Path
from unittest import mock

import access
import kit
import people
import schema
import signing

backend = kit.backend
PHONE = {'name': 'iPhone', 'kind': 'phone'}
ROBIN, NOOR, SAM = 'the password of Robin', 'the password of Noor', 'the password of Sam'
STRANGER = {'on': True, 'at': 'sign-in', 'people': [], 'shared': False, 'always': None, 'admin': ''}


class Browser:
    """Sends what a browser sends, and keeps its cookies."""

    def __init__(self, at='http://untube.home:3987', address='192.168.1.20', **headers):
        self.client, self.at = backend.app.test_client(), at
        self.headers = {'Origin': at, 'X-Real-IP': address, **headers}

    def ask(self, method, path, body=None, **kw):
        headers = {**self.headers, **kw.pop('headers', {})}
        self.last = self.client.open('/api' + path, method=method, base_url=self.at, headers=headers, **({'json': body} if body is not None else {}), **kw)
        return self.last.status_code, self.last.get_json(silent=True)

    def get(self, path, **kw): return self.ask('GET', path, **kw)
    def post(self, path, body=None, **kw): return self.ask('POST', path, {} if body is None else body, **kw)
    def put(self, path, body, **kw): return self.ask('PUT', path, body, **kw)
    def delete(self, path, **kw): return self.ask('DELETE', path, **kw)
    def door(self): return self.get('/door')[1]
    def sign_in(self, name, password, stays=True): return self.post('/door/sign-in', {'name': name, 'password': password, 'stays': stays, 'device': PHONE})
    def cookie(self): return next((c.value for c in self.client._cookies.values()), None)


class DoorCase(unittest.TestCase):
    def setUp(self):
        signing.tries.forget()
        for patch in (mock.patch.object(backend, 'API_KEY', ''),):
            patch.start(); self.addCleanup(patch.stop)
        self.conn = kit.empty_library(self)
        self.moment = signing.now()
        patch = mock.patch.object(signing, 'now', lambda: self.moment); patch.start(); self.addCleanup(patch.stop)

    def later(self, **t):
        self.moment += timedelta(**t)

    def family(self):
        self.who = kit.family(self.conn)

    def count(self, table):
        return self.conn.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]


class OnAndOffTests(DoorCase):
    def on(self, browser=None, **more):
        return (browser or Browser()).post('/several', {'name': 'Robin', 'password': ROBIN, 'device': PHONE, **more})

    def test_turning_it_on(self):
        robin, other = Browser(), Browser()
        kit.save_settings({**kit.settings(), 'accent': 'violet', 'skin': 'glass'})
        nobody = {'on': False, 'at': 'in', 'people': [], 'shared': False, 'always': None, 'admin': ''}
        self.assertEqual((robin.door(), robin.get('/feed')[0], other.get('/version')[0]), (nobody, 200, 200))
        status, answer = self.on(robin, name='  Robin ')
        self.assertEqual((status, answer['person'], answer['look']['accent'], answer['look']['skin']), (200, 1, 'violet', 'glass'))
        self.assertEqual(robin.door(), {'on': True, 'at': 'in', 'people': [{'id': 1, 'name': 'Robin', 'role': 'admin', 'shape': '', 'tint': 0, 'photo': 0, 'pin': 0}], 'shared': False, 'always': None, 'admin': 'Robin'})
        self.assertEqual((robin.get('/feed')[0], robin.get('/version')[0]), (200, 200))
        self.assertEqual((other.door(), other.get('/feed')), (STRANGER, (401, {'error': 'Sign in first.', 'door': 'sign-in'})))
        self.assertEqual(backend.app.test_client().get('/healthz').status_code, 200)
        self.assertEqual(self.on(robin)[0], 409)
        self.assertEqual(self.on(other)[0], 401)

    def test_what_is_asked_first(self):
        for body, says in (({'name': ' '}, '1 to 40'), ({'name': None}, '1 to 40'), ({'password': 'short'}, 'at least 8'), ({'password': None}, 'at least 8')):
            with self.subTest(body):
                status, answer = self.on(**body)
                self.assertEqual(status, 400); self.assertIn(says, answer['error'])
        self.assertEqual(Browser().ask('POST', '/several', ['x'])[0], 400)
        self.assertEqual((Browser().door()['on'], people.card(self.conn, 1)['name'], self.count('devices')), (False, '', 0))

    def test_where_messages_go(self):
        for own, server in (('', 'https://ntfy.sh'), ('https://robin:secret@push.home:8443/my-topic', 'https://push.home:8443'), ('http://[fd00::5]:80/x', 'http://[fd00::5]:80'), ('no address', 'https://ntfy.sh')):
            kit.save_settings({**kit.settings(), 'ntfy_url': own})
            robin = Browser(); self.on(robin)
            self.assertEqual((people.server_settings(self.conn)['ntfy_server'], kit.settings()['ntfy_url']), (server, own))
            robin.ask('DELETE', '/several')

    def test_turning_it_off_only_alone(self):
        robin = Browser(); self.on(robin)
        robin.put('/me/pin', {'pin': '1234'})
        noor = people.add(self.conn, 'Noor')
        self.assertEqual(robin.ask('DELETE', '/several'), (409, {'error': 'Remove the other people first.'}))
        self.conn.execute('DELETE FROM people WHERE id = ?', (noor,)); self.conn.commit()
        self.later(minutes=16)
        self.assertEqual(robin.ask('DELETE', '/several')[0], 403)
        robin.post('/door/prove', {'password': ROBIN})
        self.assertEqual(robin.ask('DELETE', '/several'), (200, {'ok': True}))
        self.assertIsNone(robin.cookie())
        self.assertEqual((Browser().door()['on'], Browser().get('/version')[0], self.count('devices'), self.count('signins')), (False, 200, 0, 0))
        self.assertEqual(tuple(self.conn.execute('SELECT name, role, password, password_at, pin, pin_digits FROM people').fetchone()), ('', 'admin', '', '', '', 0))
        self.assertEqual(people.server_settings(self.conn)['ntfy_server'], '')
        self.assertEqual(self.on(password='another password')[0], 200)

    def test_behind_a_proxy_that_hides_the_address(self):
        hidden = Browser(Origin='https://untube.example.org')
        self.assertEqual(self.on(hidden), (403, {'error': 'This address is not known to UnTube. Add it to UNTube_CORS_ORIGINS first.'}))
        self.assertFalse(hidden.door()['on'])
        with mock.patch.object(backend, '_cors_origins', ['https://untube.example.org']):
            self.assertEqual((self.on(hidden)[0], hidden.post('/watch-stats', {'seconds': 1})[0]), (200, 200))

    def test_nobody_has_to_sign_in(self):
        """Then the door has nothing to do."""
        b = Browser()
        for method, path in (('POST', '/door/sign-in'), ('POST', '/door/open'), ('PUT', '/me/pin'), ('PUT', '/me/password'), ('POST', '/door/prove')):
            self.assertEqual(b.ask(method, path, {'name': '', 'password': '', 'pin': '1234'}), (409, {'error': 'Nobody signs in here.'}), path)
        self.assertEqual(b.get('/me')[1]['id'], 1)
        self.assertEqual((b.post('/door/leave')[0], b.post('/door/sign-out')[0], b.ask('DELETE', '/several')[0]), (200, 200, 200))


class SignInTests(DoorCase):
    def setUp(self):
        super().setUp(); self.family()

    def test_signing_in_and_out(self):
        noor = Browser()
        self.assertEqual(noor.sign_in('nOOR', NOOR), (200, {'ok': True, 'person': self.who['Noor'], 'look': noor.last.get_json()['look']}))
        self.assertEqual(set(noor.last.get_json()['look']), {'theme', 'accent', 'accent_custom', 'skin', 'glass_tint', 'glass_colours', 'glass_strength', 'dot_accent', 'dot_mono', 'expressive_colours', 'dot_colours'})
        self.assertEqual((noor.door()['at'], noor.get('/feed')[0]), ('in', 200))
        row = self.conn.execute('SELECT name, kind, stays FROM devices').fetchone()
        self.assertEqual(tuple(row), ('iPhone', 'phone', 1))
        self.assertEqual(noor.post('/door/sign-out'), (200, {'ok': True, 'at': 'sign-in'}))
        self.assertEqual((noor.cookie(), noor.door(), noor.get('/feed')[0], self.count('devices')), (None, STRANGER, 401, 0))
        self.assertEqual(noor.post('/door/sign-out')[0], 200)  # once more

    def test_wrong(self):
        for name, password in (('Noor', ROBIN), ('Nobody', NOOR), ('Finn', ''), ('Finn', NOOR), ('', ''), (None, None), (['x'], {'y': 1}), ('Noor', '')):
            signing.tries.forget()
            b = Browser()
            self.assertEqual(b.sign_in(name, password), (403, {'error': 'That name and password do not belong together.', 'left': 4}), name)
            self.assertIsNone(b.cookie())
        self.assertEqual(Browser().ask('POST', '/door/sign-in', data='no json')[0], 403)

    def test_waiting(self):
        b = Browser()
        for left in (4, 3, 2, 1):
            self.assertEqual(b.sign_in('Noor', 'wrong')[1]['left'], left)
        self.assertEqual(b.sign_in('Noor', 'wrong'), (429, {'error': 'Too many wrong tries.', 'wait': 30}))
        self.later(seconds=20)
        self.assertEqual(b.sign_in('Noor', NOOR), (429, {'error': 'Too many wrong tries.', 'wait': 10}))
        self.assertEqual(Browser(address='192.168.1.21').sign_in('Noor', NOOR)[0], 200)  # from elsewhere it does
        self.assertEqual(b.sign_in('Sam', SAM)[0], 200)
        self.later(seconds=11)
        self.assertEqual(Browser().sign_in('Noor', NOOR)[0], 200)

    def test_somebody_else_cannot_make_a_known_device_wait(self):
        """Behind a proxy that hides them, everybody has the same address."""
        mine, other = Browser(), Browser()
        mine.sign_in('Noor', NOOR); other.sign_in('Noor', NOOR)
        for _ in range(6): Browser().sign_in('Noor', 'wrong')
        self.assertEqual([mine.post('/door/prove', {'password': NOOR})[0], Browser().sign_in('Noor', NOOR)[0]], [200, 429])
        mine.post('/door/leave')
        self.assertEqual(mine.post('/door/open', {'person': self.who['Noor'], 'password': NOOR})[0], 200)
        # Its own tries count, for the question and the door together.
        self.assertEqual([mine.post('/door/prove', {'password': 'wrong'})[1].get('left') for _ in range(3)], [4, 3, 2])
        mine.post('/door/leave')
        self.assertEqual([mine.post('/door/open', {'person': self.who['Noor'], 'password': 'wrong'})[0] for _ in range(2)], [403, 429])
        self.assertEqual(other.post('/door/prove', {'password': NOOR})[0], 200)

    def test_a_new_password_ends_the_waiting(self):
        b = Browser()
        for _ in range(6): b.sign_in('Noor', 'wrong')
        signing.set_password(self.conn, self.who['Noor'], 'kettle-harbour-52-moss', self.moment)
        self.assertEqual(b.sign_in('Noor', 'kettle-harbour-52-moss')[0], 200)

    def test_the_address_is_what_nginx_saw(self):
        seen = []
        real = signing.password_ok
        with mock.patch.object(signing, 'password_ok', lambda conn, name, password, where, now: seen.append(where) or real(conn, name, password, where, now)):
            Browser(address='10.0.0.7').sign_in('Noor', NOOR)
            Browser(address='10.0.0.7').ask('POST', '/door/sign-in', {}, environ_base={'REMOTE_ADDR': '172.17.0.9'})
        self.assertEqual(seen, ['10.0.0.7', '172.17.0.9'])  # only nginx in the same container is believed

    def test_the_door_names_nobody_to_a_stranger(self):
        for b in (Browser(), Browser(Cookie='untube_3987=x')):
            self.assertEqual(b.door(), STRANGER)
        self.assertNotRegex(json.dumps(Browser().sign_in('Robin', 'x')), 'Robin|Noor|Sam')
        noor = Browser(); noor.sign_in('Noor', NOOR); noor.post('/door/leave')
        self.assertEqual(([p['name'] for p in noor.door()['people']], noor.door()['admin'], noor.door()['at']), (['Noor'], 'Robin', 'who'))

    def test_the_cookie(self):
        def marks(b):
            name, *rest = b.last.headers['Set-Cookie'].split('; ')
            return re.sub('=.*', '', name), sorted(r for r in rest if not r.startswith('Expires'))
        b = Browser(); b.sign_in('Noor', NOOR)
        self.assertEqual(marks(b), ('untube_3987', ['HttpOnly', 'Max-Age=7776000', 'Path=/', 'SameSite=Lax']))
        b = Browser(at='https://untube.example.org'); b.sign_in('Noor', NOOR)
        self.assertEqual(marks(b), ('untube', ['HttpOnly', 'Max-Age=7776000', 'Path=/', 'SameSite=Lax', 'Secure']))
        b = Browser(); b.sign_in('Noor', NOOR, stays=False)
        self.assertEqual((marks(b), 'Expires' in b.last.headers['Set-Cookie']), (('untube_3987', ['HttpOnly', 'Path=/', 'SameSite=Lax']), False))
        b.get('/feed', headers={'X-Idle': '0'})
        self.assertNotIn('Set-Cookie', b.last.headers)
        b.post('/door/sign-out')
        self.assertIn('Max-Age=0', b.last.headers['Set-Cookie'])
        self.assertNotRegex(json.dumps([list(map(str, r)) for r in self.conn.execute('SELECT * FROM devices')]), Browser.cookie(b) or 'no cookie')

    def test_the_cookie_is_renewed_once_a_day(self):
        stays, session = Browser(), Browser()
        self.moment = self.moment.replace(hour=22)
        stays.sign_in('Noor', NOOR); session.sign_in('Sam', SAM, stays=False)
        got = []
        for hours in (1, 3, 1, 5):
            self.later(hours=hours)
            for b in (stays, session):
                b.get('/feed', headers={'X-Idle': '0'}); got.append('Set-Cookie' in b.last.headers)
        self.assertEqual(got, [False, False, True, False, False, False, False, False])
        for _ in range(4):  # so it does not end while it is used
            self.later(days=80); self.assertEqual(stays.get('/feed', headers={'X-Idle': '0'})[0], 200)
        self.later(days=91); self.assertEqual(stays.get('/feed')[1]['door'], 'sign-in')

    def test_each_password_gives_a_new_cookie(self):
        b = Browser(); b.sign_in('Noor', NOOR); first = b.cookie()
        b.sign_in('Sam', SAM); second = b.cookie()
        old = backend.app.test_client(use_cookies=False).get('/api/feed', base_url=b.at, headers={'Cookie': f'untube_3987={first}'})
        self.assertEqual((first != second, old.status_code, self.count('devices'), b.door()['shared']), (True, 401, 1, True))

    def test_leaving_without_a_device(self):
        self.assertEqual(Browser().post('/door/leave'), (200, {'ok': True, 'at': 'sign-in'}))

    def test_the_answer_with_the_new_cookie_gets_lost(self):
        """The connection drops: the browser still has the old one. It can do what it could, and nothing more."""
        b, noor = Browser(), self.who['Noor']
        b.sign_in('Sam', SAM); b.sign_in('Noor', NOOR); b.put('/me/pin', {'pin': '2468'}); b.post('/door/leave')
        for hours in (0, 30):
            lost = Browser(); lost.client = backend.app.test_client(use_cookies=False); lost.headers['Cookie'] = f'untube_3987={b.cookie()}'
            self.assertEqual(lost.post('/door/open', {'person': noor, 'password': NOOR})[0], 200)
            self.later(hours=hours)
            self.assertEqual((lost.door()['at'], [p['name'] for p in lost.door()['people']], lost.get('/feed')), ('who', ['Noor', 'Sam'], (401, {'error': 'Sign in first.', 'door': 'who'})))
            self.assertEqual(self.count('devices'), 1)
        self.assertEqual((b.post('/door/open', {'person': noor, 'pin': '2468'})[0], b.get('/me')[1]['name']), (200, 'Noor'))
        # Once the new cookie has arrived, the old one is worth nothing.
        old = Browser(); old.client = backend.app.test_client(use_cookies=False); old.headers['Cookie'] = f'untube_3987={b.cookie()}'
        b.sign_in('Sam', SAM); b.get('/feed')
        self.assertEqual((old.door(), b.get('/me')[1]['name']), (STRANGER, 'Sam'))

    def test_who_never_signed_in_here(self):
        b = Browser(); b.sign_in('Noor', NOOR)
        for person in (self.who['Sam'], self.who['Finn'], 1, 999, 0, -1, None, 'x', [1], {}, '2'):
            for body in ({'pin': '1234'}, {'password': SAM}, {}):
                self.assertEqual(b.post('/door/open', {'person': person, **body})[0], 404, person)
        self.assertEqual((b.door()['at'], Browser().post('/door/open', {'person': 1, 'password': ROBIN})), ('in', (401, {'error': 'Sign in first.', 'door': 'sign-in'})))

    def test_pin_password_and_waiting(self):
        b, noor, sam = Browser(), self.who['Noor'], self.who['Sam']
        b.sign_in('Sam', SAM); b.sign_in('Noor', NOOR)
        self.assertEqual(b.put('/me/pin', {'pin': '2468'}), (200, {'ok': True, 'pin': 4}))
        self.assertEqual(b.post('/door/leave'), (200, {'ok': True, 'at': 'who'}))
        self.assertEqual((b.get('/feed')[1]['door'], {p['name']: p['pin'] for p in b.door()['people']}), ('who', {'Noor': 4, 'Sam': 0}))
        for left in (4, 3, 2, 1):
            self.assertEqual(b.post('/door/open', {'person': noor, 'pin': '0000'}), (403, {'error': 'Wrong PIN.', 'left': left}))
        self.assertEqual(b.post('/door/open', {'person': noor, 'pin': '0000'}), (429, {'error': 'Too many wrong tries.', 'wait': 30}))
        self.assertEqual(b.post('/door/open', {'person': noor, 'pin': '2468'})[0], 429)
        self.assertEqual(b.post('/door/open', {'person': sam, 'pin': ''}), (403, {'error': 'Wrong PIN.', 'left': 4}))  # has none
        self.assertEqual(b.post('/door/open', {'person': sam, 'password': 'wrong'}), (403, {'error': 'Wrong password.', 'left': 4}))
        self.later(seconds=31)
        self.assertEqual((b.post('/door/open', {'person': noor, 'pin': '2468'})[1]['person'], b.get('/me')[1]['name']), (noor, 'Noor'))
        before = b.cookie()
        self.assertEqual((b.post('/door/open', {'person': sam, 'password': SAM})[1]['person'], b.get('/me')[1]['name'], b.cookie() != before), (sam, 'Sam', True))
        self.assertEqual(tuple(self.conn.execute('SELECT name, kind, stays, shared FROM devices').fetchone()), ('iPhone', 'phone', 1, 2))

    def test_a_new_pin_ends_the_waiting(self):
        b, noor = Browser(), self.who['Noor']; b.sign_in('Noor', NOOR); b.put('/me/pin', {'pin': '2468'}); b.post('/door/leave')
        for _ in range(6): b.post('/door/open', {'person': noor, 'pin': '0000'})
        b.post('/door/open', {'person': noor, 'password': NOOR}); b.put('/me/pin', {'pin': '13579'}); b.post('/door/leave')
        self.assertEqual((b.door()['people'][0]['pin'], b.post('/door/open', {'person': noor, 'pin': '13579'})[0]), (5, 200))

    def test_a_pin_is_not_enough(self):
        b = Browser(); b.sign_in('Robin', ROBIN); b.put('/me/pin', {'pin': '1357'}); b.post('/door/leave'); b.post('/door/open', {'person': 1, 'pin': '1357'})
        doors = [('GET', '/version', None), ('PUT', '/me/pin', {'pin': ''}), ('PUT', '/me/password', {'password': 'another password'}), ('DELETE', '/several', None)]
        for method, path, body in doors:
            self.assertEqual(b.ask(method, path, body), (403, {'error': 'This asks for your password.', 'ask': 'password'}), path)
        self.assertEqual(b.post('/door/prove', {'password': 'wrong'}), (403, {'error': 'Wrong password.', 'left': 4}))
        self.assertEqual(b.get('/version')[0], 403)
        self.assertEqual(b.post('/door/prove', {'password': ROBIN}), (200, {'ok': True}))
        self.assertEqual((b.get('/version')[0], b.put('/me/pin', {'pin': ''})), (200, (200, {'ok': True, 'pin': 0})))
        self.later(minutes=16)
        self.assertEqual(b.get('/version')[0], 403)

    def test_a_new_password_of_ones_own(self):
        phone, laptop = Browser(), Browser()
        phone.sign_in('Noor', NOOR); laptop.sign_in('Noor', NOOR)
        self.assertIn('at least 8', phone.put('/me/password', {'password': 'short'})[1]['error'])
        self.assertEqual(phone.put('/me/password', {'password': 'a better password'}), (200, {'ok': True}))
        self.assertEqual((phone.get('/feed')[0], laptop.get('/feed')[1]['door'], Browser().sign_in('Noor', NOOR)[0], Browser().sign_in('Noor', 'a better password')[0]), (200, 'sign-in', 403, 200))

    def test_what_a_pin_can_be(self):
        b = Browser(); b.sign_in('Noor', NOOR)
        for no in ('123', '1234567', 'abcd', '12 4', 1234, None, '１２３４'):
            self.assertEqual(b.put('/me/pin', {'pin': no}), (400, {'error': 'A PIN has 4 to 6 digits.'}), no)

    def test_me(self):
        b = Browser(); b.sign_in('Noor', NOOR)
        me = b.get('/me')[1]
        card = lambda name, role: {'id': self.who[name], 'name': name, 'role': role, 'shape': '', 'tint': 0, 'photo': 0}  # noqa: E731
        self.assertEqual(me, {**card('Noor', 'member'), 'pin': 0, 'asks': False, 'shared': False, 'always': None, 'may_look': False, 'idle': 30, 'language': 'auto', 'again': 15, 'children': [], 'password_at': me['password_at'], 'others': [card('Robin', 'admin'), card('Sam', 'member'), {**card('Finn', 'child'), 'tint': (self.who['Finn'] * 3 + 2) % 8}]})
        self.assertTrue(me['password_at'])
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM people WHERE last_here != ''").fetchone()[0], 1)

    def test_a_page_hears_whose_it_is(self):
        """With the question that every page asks all the time."""
        def heard(browser):
            return browser.get('/changes')[1]['topics'].get('me')
        noor, sam = Browser(), Browser()
        for browser, name, password in ((noor, 'Noor', NOOR), (sam, 'Sam', SAM)): browser.sign_in(name, password)
        now = heard(noor)
        self.assertTrue(now); self.assertNotEqual(now, heard(sam)); self.assertEqual(now, heard(noor))
        for change in (lambda: noor.put('/me/pin', {'pin': '1234'}), lambda: people.rename(self.conn, self.who['Sam'], 'Samir'), lambda: people.add(self.conn, 'Lou', 'child'),
                       lambda: noor.sign_in('Samir', SAM) and noor.sign_in('Noor', NOOR), lambda: noor.put('/me/password', {'password': 'another password'})):
            self.later(minutes=1); change(); was, now = now, heard(noor)
            self.assertNotEqual(was, now)
        access.turn(self.conn, False)
        self.assertIsNone(heard(noor))

    def test_an_old_page_signs_nobody_else_out(self):
        b, noor = Browser(), {'X-Person': str(self.who['Noor'])}
        b.sign_in('Noor', NOOR); b.sign_in('Sam', SAM)
        for path in ('/door/sign-out', '/door/leave'):
            self.assertEqual(b.post(path, headers=noor)[1]['door'], 'changed')
        self.assertEqual((b.door()['at'], b.get('/me')[1]['name'], len(b.door()['people'])), ('in', 'Sam', 2))
        self.assertEqual(b.post('/door/sign-out', headers={'X-Person': str(self.who['Sam'])}), (200, {'ok': True, 'at': 'who'}))
        self.assertEqual((b.door()['at'], [p['name'] for p in b.door()['people']], b.post('/door/sign-out')), ('who', ['Noor'], (401, {'error': 'Sign in first.', 'door': 'who'})))

    def test_orders_from_another_website(self):
        b = Browser(); b.sign_in('Noor', NOOR)
        for path, body in (('/door/sign-in', {'name': 'Sam', 'password': SAM}), ('/door/sign-out', {}), ('/door/leave', {})):
            self.assertEqual(b.post(path, body, headers={'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(b.get('/me')[1]['name'], 'Noor')

    def test_nothing_secret_in_the_log(self):
        with self.assertLogs(level='DEBUG') as log:
            backend.logger.info('something')
            b = Browser(); b.sign_in('Noor', 'a wrong password'); b.sign_in('Noor', NOOR); b.put('/me/pin', {'pin': '975312'}); cookie = b.cookie()
            b.post('/door/leave'); b.post('/door/open', {'person': self.who['Noor'], 'pin': '975313'}); b.post('/door/open', {'person': self.who['Noor'], 'pin': '975312'})
        rows = [list(map(str, r)) for r in self.conn.execute('SELECT * FROM activity_log')]
        for text in ('\n'.join(log.output), json.dumps(rows)):
            for secret in ('a wrong password', NOOR, '97531', cookie, 'Noor'):
                self.assertNotIn(secret, text)


class RestoreTests(DoorCase):
    def test_what_converts_ends_with_untube(self):
        """An ffmpeg that writes files goes on without UnTube. The films first: a player that still asks for a piece of a video would begin a new one."""
        self.family(); robin, done = Browser(), []; robin.sign_in('Robin', ROBIN); name = backend._backup_db('manual').name
        with mock.patch.object(backend.os, '_exit', lambda code: done.append('end')), mock.patch.object(backend.time, 'sleep'), mock.patch.object(backend.conversions, 'stop_all', lambda: done.append('videos')), \
             mock.patch.object(backend.filmstream, 'stop_all', lambda: done.append('films')), mock.patch.object(backend.threading, 'Thread', lambda target, args=(), **_: mock.Mock(start=lambda: target(*args))):
            self.assertEqual(robin.post('/app/restart', {})[0], 200); self.assertEqual(done, ['films', 'videos', 'end']); done.clear()
            self.assertEqual(robin.post('/backups/restore', {'name': name})[0], 200); self.assertEqual(done, ['films', 'videos', 'end'])
        backend._hold_downloads.clear()

    def restore(self, browser, name=None, **more):
        with mock.patch.object(backend.os, '_exit'), mock.patch.object(backend.time, 'sleep'):
            r = browser.post('/backups/restore', {'name': name, **more})
        backend._hold_downloads.clear()
        return r

    def test_after_a_restore(self):
        self.family()
        robin, noor = Browser(), Browser()
        robin.sign_in('Robin', ROBIN); noor.sign_in('Noor', NOOR)
        self.assertEqual(self.restore(robin, backend._backup_db('manual').name)[0], 200)
        self.assertEqual([b.get('/feed')[1].get('door') for b in (robin, noor)], ['sign-in', 'sign-in'])
        self.assertEqual((robin.sign_in('Robin', ROBIN)[0], self.count('devices')), (200, 1))

    def test_a_backup_from_before_asks_first(self):
        old = backend.DATA_DIR / 'backups' / 'db-20261223-000000-daily.sqlite'
        kit.library_7(old)
        alone = backend._backup_db('manual').name  # version 8, but nobody signed in
        self.family()
        robin = Browser(); robin.sign_in('Robin', ROBIN)
        for name in (old.name, alone):
            backups = lambda: len(list(old.parent.iterdir()))  # noqa: E731
            before = backups()
            status, answer = self.restore(robin, name)
            self.assertEqual((status, answer['ask'], backups(), robin.get('/feed')[0]), (409, 'nobody-signs-in', before, 200))
            self.assertIn('nobody signs in', answer['error'])
        with open(old, 'rb') as f:
            r = robin.client.post('/api/backups/restore', base_url=robin.at, headers=robin.headers, data={'file': (io.BytesIO(f.read()), 'x.sqlite')})
        self.assertEqual((r.status_code, list(backend.DATA_DIR.glob('restore-upload-*'))), (409, []))
        self.assertEqual(self.restore(robin, alone, confirm='nobody-signs-in')[0], 200)
        self.assertEqual((Browser().door()['on'], Browser().get('/version')[0]), (False, 200))
        self.assertEqual(self.restore(Browser(), alone)[0], 200)  # nobody signs in now either


class ConsoleTests(DoorCase):
    def console(self, *args, **env):
        r = subprocess.run([sys.executable, Path(kit.__file__).parent.parent / 'console.py', *args], capture_output=True, text=True, timeout=60,
                           env={**os.environ, 'DATA_DIR': str(backend.DATA_DIR), 'PYTHONDONTWRITEBYTECODE': '1', **env})
        return r.returncode, r.stdout + r.stderr

    def test_the_console(self):
        """While the server runs: this test has the library open."""
        self.family()
        phone = Browser(); phone.sign_in('Robin', ROBIN)
        code, says = self.console('password', 'rObIn')
        password = re.search(r'\b[a-z]+-[a-z]+-\d\d-[a-z]+\b', says)[0]
        self.assertEqual((code, says), (0, f'The new password of Robin is {password}\nEvery device of Robin has to sign in again.\n'))
        self.assertEqual((phone.get('/feed')[1]['door'], Browser().sign_in('Robin', ROBIN)[0], Browser().sign_in('Robin', password)[0]), ('sign-in', 403, 200))
        self.assertEqual(self.console('password', 'Noor')[0], 0)
        self.assertEqual(self.console('password', 'Finn'), (1, 'A Kids profile has no password.\n'))
        for args in (('password',), ('password', 'Nobody')):
            code, says = self.console(*args)
            self.assertEqual((code, 'Admins: Robin' in says, 'Noor' in says), (1, True, False), says)
        for args in ((), ('x',), ('password', 'a', 'b')):
            code, says = self.console(*args)
            self.assertEqual((code, 'console.py password' in says), (2, True))

    def test_when_there_is_nothing_to_do(self):
        self.assertEqual(self.console('password', 'Robin'), (1, 'Nobody signs in here, so there is no password.\n'))
        self.assertEqual(self.console('password', DATA_DIR='/nowhere'), (1, 'There is no library here.\n'))
        old = backend.DATA_DIR / 'older'; old.mkdir(); kit.library_7(old / 'db.sqlite')
        self.assertEqual(self.console('password', 'Robin', DATA_DIR=str(old)), (1, 'Start this version of UnTube once first.\n'))
        self.assertEqual(schema.version(old / 'db.sqlite'), 7)

    @unittest.skipUnless(hasattr(os, 'geteuid') and os.geteuid() == 0, 'only root can give files away')
    def test_files_stay_whose_they_were(self):
        """The console is root; the server is not, and could not open files of root."""
        self.family(); self.conn.close(); backend._local.conn = None
        for p in (backend.DATA_DIR, *backend.DATA_DIR.glob('db.sqlite*')):
            os.chown(p, 99, 100)
        self.assertEqual(self.console('password', 'Robin')[0], 0)
        self.assertEqual({p.stat().st_uid for p in backend.DATA_DIR.glob('db.sqlite*')}, {99})


if __name__ == '__main__':
    unittest.main()
