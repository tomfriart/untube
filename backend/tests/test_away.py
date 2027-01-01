"""Signing in with authentik through the addresses: there, back, the first time, and what goes wrong."""
import logging
import unittest
from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import kit
import away
import console
import door
import kids
import oidc
import outside
import people
import signing
from tests.standin import Standin
from tests.test_door import NOOR, PHONE, ROBIN, SAM, STRANGER, Browser, DoorCase

HOME = 'http://untube.home:3987'
FIRST = {'what': 'first', 'as': 'noor', 'name': 'Noor', 'new': True, 'same': 'Noor'}


class Away(Browser):
    def land(self, address):
        """Where the service sends one: opened by the browser itself, so without an Origin."""
        at = urlsplit(address); self.landed = f'{at.path}?{at.query}'
        self.last = self.client.get(self.landed, base_url=self.at, headers={'X-Real-IP': self.headers['X-Real-IP']})
        return self.last.status_code, self.last.headers.get('Location')

    def leave(self, **sent):
        return self.post('/door/away', {'stays': True, 'device': PHONE, **sent})


class AwayCase(DoorCase):
    @classmethod
    def setUpClass(cls):
        cls.there = Standin(backs=[HOME + '/signed-in', 'https://untube.example.com/signed-in'])

    @classmethod
    def tearDownClass(cls):
        cls.there.stop()

    def setUp(self):
        super().setUp(); self.family()
        oidc.forget(); door.trips.forget_all()
        self.there.spoil, self.there.codes = {}, {}; self.there.sign_in('noor', ago=3600)
        self.on()

    def on(self, **more):
        outside.save(self.conn, {'issuer': self.there.issuer, 'client': 'untube', 'secret': self.there.secret, 'on': True, **more})

    def who_is(self, name):
        return {'issuer': self.there.issuer, 'subject': f'id-of-{name}', 'username': name, 'name': name.title()}

    def connected(self, name='noor'):
        outside.connect(self.conn, self.who_is(name), self.who[name.title()], self.moment)

    def there_and_back(self, b=None, **sent):
        b = b or Away(); status, got = b.leave(**sent); self.assertEqual(status, 200, got)
        self.assertEqual(b.land(self.there.visit(got['to'])), (303, '/'))
        return b

    def arrived(self, b): return b.door().get('arrived')
    def me(self, b): return (b.get('/me')[1] or {}).get('name')


class ComingInTests(AwayCase):
    def test_what_the_door_says(self):
        self.assertEqual(Browser().door(), {**STRANGER, 'outside': {'name': 'authentik'}})
        outside.save(self.conn, {'on': False}); self.assertEqual(Browser().door(), STRANGER)

    def test_who_is_known(self):
        self.connected(); b = self.there_and_back(); d = b.door()
        self.assertEqual((d['at'], d['arrived']['what'], d['arrived']['person'], d['arrived']['look']['skin'], self.me(b)), ('in', 'in', self.who['Noor'], 'expressive', 'Noor'))
        self.assertNotIn('arrived', b.door())  # said once
        self.assertEqual((d['people'][0]['outside'], d['people'][0]['password'], b.get('/me')[1]['shared']), (True, True, False))

    def test_somebody_who_is_out_again(self):
        self.connected(); b = self.there_and_back(); b.post('/door/sign-out'); self.assertEqual(b.door(), {**STRANGER, 'outside': {'name': 'authentik'}})

    def test_the_cookie(self):
        self.connected(); b = self.there_and_back(); given = [c for c in b.last.headers.getlist('Set-Cookie') if c.startswith('untube_3987=')]
        self.assertRegex(given[0], r'^untube_3987=[\w-]{43}; Expires=[^;]+; Max-Age=7776000; HttpOnly; Path=/; SameSite=Lax$')
        b = Away(); b.leave(stays=False); self.assertRegex(b.last.headers['Set-Cookie'], r'^untube_3987_away=[\w-]{43}; Expires=[^;]+; Max-Age=600; HttpOnly; Path=/; SameSite=Lax$')
        b.land(self.there.visit(b.last.get_json()['to'])); self.assertRegex([c for c in b.last.headers.getlist('Set-Cookie') if c.startswith('untube_3987=')][0], r'^untube_3987=[\w-]{43}; HttpOnly; Path=/; SameSite=Lax$')
        self.assertEqual(self.conn.execute('SELECT name, kind, stays FROM devices ORDER BY id DESC').fetchone()[:], ('iPhone', 'phone', 0))
        self.assertEqual(b.last.headers['Cache-Control'], 'no-store')

    def test_through_https(self):
        b = Away('https://untube.example.com'); self.connected(); self.there_and_back(b)
        self.assertEqual(self.me(b), 'Noor'); self.assertTrue(all('Secure' in c for c in b.last.headers.getlist('Set-Cookie')))

    def test_a_password_typed_there_a_moment_ago_counts(self):
        """The admin pages want a password that was just typed, not a session that was open."""
        self.connected('robin'); self.there.sign_in('robin', ago=3600); b = self.there_and_back(); self.assertEqual(b.get('/admin/settings')[0], 403)
        self.there.sign_in('robin'); self.assertEqual(self.there_and_back().get('/admin/settings')[0], 200)

    def test_the_role_follows_the_group(self):
        self.connected(); self.there.accounts['noor']['groups'] = ['untube-admins']; self.addCleanup(self.there.accounts['noor'].update, groups=['untube-members'])
        self.there_and_back(); self.assertEqual(people.card(self.conn, self.who['Noor'])['role'], 'admin')
        self.there.accounts['noor']['groups'] = ['untube-members']; self.there_and_back(); self.assertEqual(people.card(self.conn, self.who['Noor'])['role'], 'member')

    def test_two_tabs(self):
        self.connected(); b = Away(); one, two = b.leave()[1]['to'], b.leave()[1]['to']
        self.assertEqual((b.land(self.there.visit(one)), self.me(b)), ((303, '/'), 'Noor')); self.assertEqual((b.land(self.there.visit(two)), self.me(b)), ((303, '/'), 'Noor'))
        self.assertEqual(self.count('devices'), 1)

    def test_the_same_address_again(self):
        """Loaded twice, or with the button back: one is in, and nothing changes."""
        self.connected(); b = self.there_and_back(); b.door(); again = b.landed
        self.assertEqual((b.land(HOME + again), self.me(b), self.arrived(b)), ((303, '/'), 'Noor', None))
        b = Away(); self.there.sign_in('tess', ago=9); self.there_and_back(b); self.assertEqual((b.land(HOME + b.landed), self.arrived(b)['what']), ((303, '/'), 'no-access'))


class TheFirstTimeTests(AwayCase):
    def test_connecting(self):
        b = self.there_and_back(); d = b.door(); self.assertEqual((d['at'], d['arrived'], self.me(b)), ('sign-in', FIRST, None))
        self.assertEqual(b.post('/door/connect', {'name': 'noor', 'password': NOOR})[0], 200)
        self.assertEqual((self.me(b), outside.person_of(self.conn, self.there.issuer, 'id-of-noor'), self.arrived(b)), ('Noor', self.who['Noor'], None))
        self.assertEqual(self.me(self.there_and_back()), 'Noor')
        self.assertEqual(b.post('/door/connect', {'name': 'Noor', 'password': NOOR})[0], 409)

    def test_a_wrong_password_counts(self):
        b = self.there_and_back(); got = b.post('/door/connect', {'name': 'Noor', 'password': 'no'})
        self.assertEqual(got, (403, {'error': 'That name and password do not belong together.', 'left': 4})); self.assertEqual(self.arrived(b), FIRST)
        for _ in range(4): got = b.post('/door/connect', {'name': 'Noor', 'password': 'no'})
        self.assertEqual((got[0], got[1]['wait']), (429, 30)); self.assertEqual(b.post('/door/connect', {'name': 'Noor', 'password': NOOR})[0], 429)

    def test_connecting_somebody_who_is_connected(self):
        outside.connect(self.conn, {**self.who_is('noor'), 'subject': 'another'}, self.who['Noor'], self.moment)
        b = self.there_and_back(); self.assertEqual(b.post('/door/connect', {'name': 'Noor', 'password': NOOR}), (400, {'error': 'Noor is connected to another account already.'})); self.assertIsNone(self.me(b))

    def test_connecting_the_first_admin_keeps_the_role(self):
        b = self.there_and_back(); self.assertEqual(b.post('/door/connect', {'name': 'Robin', 'password': ROBIN})[0], 200); self.assertEqual(people.card(self.conn, 1)['role'], 'admin')

    def test_somebody_new(self):
        self.there.accounts['tess']['groups'] = ['untube-members']; self.addCleanup(self.there.accounts['tess'].update, groups=['friends']); self.there.sign_in('tess', ago=3600)
        b = self.there_and_back(); self.assertEqual((self.arrived(b)['name'], 'same' in self.arrived(b)), ('Tess', False)); self.assertEqual(b.post('/door/new')[0], 200)
        self.assertEqual((self.me(b), b.get('/me')[1]['role'], b.post('/door/new')[0], len(people.everyone(self.conn))), ('Tess', 'member', 409, 5))
        d = b.door(); self.assertEqual((d['people'][0]['password'], d['people'][0]['pin']), (False, 0)); self.assertEqual(self.conn.execute('SELECT proved FROM devices').fetchone()[0], '')

    def test_who_is_called_the_same(self):
        """So that nobody with an account makes a second, empty one by mistake."""
        def same(name, username='somebody'): self.there.accounts['noor'].update(name=name, preferred_username=username); return self.arrived(self.there_and_back()).get('same')
        self.addCleanup(self.there.accounts['noor'].update, name='Noor', preferred_username='noor')
        self.assertEqual([same('Noor'), same(' nOOR '), same('N. from there', 'noor'), same('Tess'), same('x' * 90), same('')], ['Noor', 'Noor', 'Noor', None, None, None])
        self.assertIsNone(same('Finn'))  # a child is nobody to connect with
        outside.connect(self.conn, {**self.who_is('noor'), 'subject': 'another'}, self.who['Noor'], self.moment); self.assertIsNone(same('Noor'))  # and neither is who has an account there already

    def test_nobody_new(self):
        outside.save(self.conn, {'new': False}); b = self.there_and_back(); self.assertEqual(self.arrived(b), {**FIRST, 'new': False})
        self.assertEqual((b.post('/door/new')[0], len(people.everyone(self.conn))), (403, 4)); self.assertEqual(b.post('/door/connect', {'name': 'Noor', 'password': NOOR})[0], 200)

    def test_only_after_coming_back(self):
        for path in ('/door/connect', '/door/new'):
            b = Away(); self.assertEqual(b.post(path, {'name': 'Noor', 'password': NOOR})[0], 409); b.leave(); self.assertEqual(b.post(path, {'name': 'Noor', 'password': NOOR})[0], 409)

    def test_too_late(self):
        b = self.there_and_back(); self.later(minutes=11); self.assertIsNone(self.arrived(b)); self.assertEqual(b.post('/door/new')[0], 409)

    def test_giving_up(self):
        b = self.there_and_back(); self.assertEqual(b.delete('/door/arrived')[0], 200); self.assertIsNone(self.arrived(b)); self.assertEqual(b.post('/door/new')[0], 409)

    def test_the_groups_changed_meanwhile(self):
        b = self.there_and_back(); outside.save(self.conn, {'groups': []}); self.assertEqual(b.post('/door/new')[0], 409)
        self.on(groups=outside.AT_FIRST['groups']); b = self.there_and_back(); outside.save(self.conn, {'on': False}); self.assertIsNone(self.arrived(b)); self.assertEqual(b.post('/door/new')[0], 409)


class NotInTests(AwayCase):
    def test_no_access(self):
        self.there.sign_in('tess', ago=3600); b = self.there_and_back(); self.assertEqual((self.arrived(b), self.me(b)), ({'what': 'no-access', 'as': 'tess'}, None)); self.assertEqual(b.post('/door/new')[0], 409)
        self.connected('noor'); self.there.sign_in('noor', ago=3600); outside.save(self.conn, {'groups': []}); b = self.there_and_back(); self.assertEqual((self.arrived(b)['what'], self.me(b)), ('no-access', None))

    def test_another_account(self):
        b = Away(); self.assertNotIn('max_age', b.leave()[1]['to']); self.assertIn('max_age=5', b.leave(other=True)[1]['to'])
        self.there.sign_in('tess', ago=3600); self.there_and_back(b); self.assertEqual(self.arrived(b)['what'], 'no-access'); b.leave(other=True); self.assertIsNone(self.arrived(b))  # gone again, and came home by itself

    def test_it_does_not_answer(self):
        self.there.spoil = {'configuration': {'issuer': None}}; b = Away(); self.assertEqual(b.leave(), (502, {'error': 'authentik does not answer.'}))
        self.there.spoil = {}; oidc.forget(); to = b.leave()[1]['to']
        self.there.spoil = {'paths': {'/application/o/token/': lambda h: h.answer(502, '')}}
        with self.assertLogs('app', logging.WARNING): b.land(self.there.visit(to))
        self.assertEqual(self.arrived(b), {'what': 'down'})

    def test_it_said_no(self):
        b = Away(); to = b.leave()[1]['to']; state = parse_qs(urlsplit(to).query)['state'][0]
        with self.assertLogs('app', logging.WARNING) as log: b.land(f'{HOME}/signed-in?error=access_denied&state={state}')
        self.assertEqual(self.arrived(b), {'what': 'failed', 'why': 'refused'}); self.assertIn('access_denied', log.output[0])

    def test_a_token_that_does_not_hold(self):
        self.connected(); self.there.spoil = {'claims': {'nonce': 'another'}}
        with self.assertLogs('app', logging.WARNING) as log: b = self.there_and_back()
        self.assertEqual((self.arrived(b), self.me(b)), ({'what': 'failed', 'why': 'wrong'}, None))
        for secret in (self.there.secret, 'eyJ', parse_qs(urlsplit(b.landed).query)['code'][0]): self.assertNotIn(secret, str(log.output))

    def test_another_browser(self):
        """As from the home screen of a phone, when it comes back somewhere else."""
        self.connected(); a, b = Away(), Away(); back = self.there.visit(a.leave()[1]['to'])
        self.assertEqual((b.land(back), self.arrived(b), self.me(b)), ((303, '/'), {'what': 'failed', 'why': 'lost'}, None))
        self.assertIsNone(self.me(a)); b.delete('/door/arrived'); self.assertIsNone(self.arrived(b))

    def test_an_answer_nobody_asked_for(self):
        self.connected(); b = Away(); b.leave(); self.assertEqual((b.land(HOME + '/signed-in?code=x&state=y'), self.arrived(b), self.me(b)), ((303, '/'), {'what': 'failed', 'why': 'lost'}, None))
        for odd in ('', '?', '?state=', '?state=%00%ff', '?code=1&code=2&state=a&state=b'): self.assertEqual(Away().land(f'{HOME}/signed-in{odd}'), (303, '/'))

    def test_too_late(self):
        self.connected(); b = Away(); back = self.there.visit(b.leave()[1]['to']); self.later(minutes=11); b.land(back); self.assertEqual((self.arrived(b), self.me(b)), ({'what': 'failed', 'why': 'lost'}, None))

    def test_while_it_is_off(self):
        self.connected(); b = Away(); back = self.there.visit(b.leave()[1]['to']); outside.save(self.conn, {'on': False})
        self.assertEqual((b.land(back), self.me(b), b.leave()[0]), ((303, '/'), None, 409))

    def test_what_a_stranger_can_leave_here(self):
        b = Away(); b.leave(device={'name': 'x' * 100_000, 'kind': ['phone'] * 1000, 'more': 'y' * 100_000}); self.assertLess(len(str(door.trips.seen)), 1500)
        b.leave(device='x' * 100_000); self.assertLess(len(str(door.trips.seen)), 2500)

    def test_another_website(self):
        self.assertEqual(Away(headers={}).post('/door/away', {}, headers={'Origin': 'https://elsewhere.example.com'})[0], 403)


class SharedDevicesTests(AwayCase):
    def test_a_session_there_opens_no_profile(self):
        """Whoever holds the tablet could open it otherwise: a child, for one."""
        self.connected(); b = Away(); b.sign_in('Sam', 'the password of Sam'); b.post('/door/leave')
        self.assertIn('max_age=30', b.leave()[1]['to'])
        self.there.spoil = {'ignores_prompt': True}
        with self.assertLogs('app', logging.WARNING): self.there_and_back(b)
        self.assertEqual((self.arrived(b), self.me(b)), ({'what': 'failed', 'why': 'again'}, None))
        self.there.spoil = {}; self.there_and_back(b); self.assertEqual((self.me(b), [p['name'] for p in b.door()['people']], b.get('/me')[1]['shared']), ('Noor', ['Noor', 'Sam'], True))

    def test_out_and_in_again(self):
        """The same evening, with the session there still open: every time it asks, and every time they get in."""
        self.connected(); b = Away(); b.sign_in('Sam', 'the password of Sam'); b.post('/door/leave'); self.there.sign_in('noor', ago=3600)
        for _ in range(3):
            b.land(self.there.visit(b.leave()[1]['to'])); self.assertEqual(self.me(b), 'Noor'); b.post('/door/leave'); self.there.since -= 3600

    def test_not_from_the_kids_look(self):
        self.connected('robin'); kids.add(self.conn, self.who['Finn'], 1, 'en'); b = Away(); b.sign_in('Robin', ROBIN); to = b.leave()[1]['to']; b.post('/door/open', {'person': self.who['Finn']}); self.assertEqual(self.me(b), 'Finn')
        self.there.sign_in('robin')
        self.assertEqual((b.leave()[0], b.land(self.there.visit(to)), self.me(b)), (403, (303, '/'), 'Finn'))
        self.assertEqual([b.post(p, {'name': 'Robin', 'password': ROBIN})[0] for p in ('/door/connect', '/door/new')], [403, 403])


class TheAddressTests(AwayCase):
    """The service knows one address of UnTube. Everybody signs in there, wherever they begin."""
    THERE = 'https://untube.example.com'

    def setUp(self):
        super().setUp(); self.connected(); self.on(address=self.THERE)

    def test_from_that_one(self):
        b = Away(self.THERE); to = b.leave()[1]['to']; self.assertTrue(to.startswith(self.there.at)); self.assertEqual(parse_qs(urlsplit(to).query)['redirect_uri'], [self.THERE + '/signed-in'])
        self.there_and_back(b); self.assertEqual(self.me(b), 'Noor')

    def test_from_another_one(self):
        """It goes to that one first: what this browser has to remember is of no use to another address."""
        b = Away(); self.assertEqual(b.leave(), (200, {'to': self.THERE + '/'})); self.assertEqual(self.there.asked, [a for a in self.there.asked if a[0] != 'POST']); self.assertNotIn('arrived', b.door())

    def test_none_chosen(self):
        """Everybody comes back to where they began. The browser knows best where that is: what stands in front of UnTube can hide https."""
        self.on(address='')
        for at, says in ((HOME, HOME), (self.THERE, self.THERE), ('http://untube.example.com', self.THERE)):
            b = Away(at); b.headers['Origin'] = says
            with self.subTest(at + ' ' + says): self.assertEqual(parse_qs(urlsplit(b.leave()[1]['to']).query)['redirect_uri'], [says + '/signed-in'])

    def test_behind_something_that_hides_https(self):
        """Otherwise it would be sent to where it is already, for ever."""
        b = Away('http://untube.example.com'); b.headers['Origin'] = self.THERE; self.assertTrue(b.leave()[1]['to'].startswith(self.there.at))


class MyOwnTests(AwayCase):
    """Connecting and disconnecting by somebody who is in, under Settings, You."""
    def setUp(self):
        super().setUp(); self.noor = Away(); self.noor.sign_in('Noor', NOOR)

    def mine(self, b=None): return (b or self.noor).get('/me')[1].get('outside')

    def go(self, b=None, account='noor'):
        """There and back from that page. Returns where it lands and how it went."""
        b = b or self.noor; status, got = b.post('/me/outside'); self.assertEqual(status, 200, got); self.asked = parse_qs(urlsplit(got['to']).query)
        self.there.sign_in(account); lands = b.land(self.there.visit(got['to'])); self.assertEqual(b.door().get('arrived'), None)  # that is not about the door
        return lands, b.get('/me/outside')[1]

    def test_connecting(self):
        self.assertEqual(self.mine(), {'name': 'authentik', 'as': None, 'since': None})
        self.assertEqual(self.go(), ((303, '/#settings/you'), {'back': True, 'bad': ''})); self.assertEqual(self.asked['max_age'], ['5'])  # not with whoever has a session open there, nor who signed in there a moment ago
        got = self.mine(); self.assertEqual((got['as'], got['since'][:4]), ('noor', str(self.moment.year))); self.assertEqual(self.noor.get('/me/outside')[1], {'back': False, 'bad': ''})  # said once
        self.assertEqual((self.me(self.noor), self.me(self.there_and_back())), ('Noor', 'Noor'))
        self.tellNothing()

    def tellNothing(self):
        """Who typed a password of here stays in when a session there ends."""
        Browser().client.post('/signed-out', data={'logout_token': self.there.goodbye(sid=None)}, base_url=HOME); self.assertEqual(self.me(self.noor), 'Noor')

    def test_when_it_does_not_go(self):
        self.assertIn('no access', self.go(account='tess')[1]['bad']); self.assertIsNone(self.mine()['as'])
        outside.connect(self.conn, self.who_is('robin'), self.who['Robin'], self.moment); self.assertEqual(self.go(account='robin')[1]['bad'], 'This account belongs to somebody else here already.')
        self.there.spoil = {'back': {'error': 'access_denied'}}; self.assertIn('Log', self.go()[1]['bad']); self.assertIsNone(self.mine()['as'])
        self.there.spoil = {}; self.go(); self.there.accounts['noor']['sub'] = 'another'; self.addCleanup(self.there.accounts['noor'].update, sub='id-of-noor'); self.assertEqual(self.go()[1]['bad'], 'Noor is connected to another account already.')

    def test_somebody_else_is_in_by_then(self):
        to = self.noor.post('/me/outside')[1]['to']; self.noor.sign_in('Sam', 'the password of Sam'); self.noor.land(self.there.visit(to))
        self.assertEqual((self.noor.get('/me/outside')[1], self.mine()['as'], outside.account(self.conn, self.who['Noor'])), ({'back': False, 'bad': ''}, None, None))

    def test_only_after_the_password(self):
        """A PIN is not enough: whoever holds this device could let their own account open it for ever."""
        self.conn.execute("UPDATE devices SET proved = ''"); self.conn.commit(); self.assertEqual([self.noor.post('/me/outside')[1]['ask'], self.noor.delete('/me/outside')[1]['ask'], self.noor.get('/me/outside')[0]], ['password', 'password', 200])

    def test_at_the_address_the_service_knows(self):
        self.on(address='https://untube.example.com'); self.assertEqual(self.noor.post('/me/outside'), (200, {'to': 'https://untube.example.com/#settings/you'}))

    def test_when_the_service_is_away_or_off(self):
        self.there.spoil = {'configuration': {'issuer': 'https://x.example.com/'}}; oidc.forget(); self.assertEqual(self.noor.post('/me/outside')[0], 502); outside.save(self.conn, {'on': False}); self.assertEqual((self.noor.post('/me/outside')[0], self.mine()), (409, None))

    def test_disconnecting(self):
        """What came in with that account is out: it can have been the wrong one."""
        self.go(); phone = self.there_and_back(); mac = Browser(); mac.sign_in('Noor', NOOR); self.assertEqual(self.noor.delete('/me/outside'), (200, {'ok': True}))
        self.assertEqual((self.mine()['as'], self.me(self.noor), self.me(phone), self.me(mac)), (None, 'Noor', None, 'Noor')); self.assertEqual(self.arrived(self.there_and_back())['what'], 'first')

    def test_disconnecting_where_one_came_in_with_it(self):
        self.go(); phone = self.there_and_back(); phone.post('/door/prove', {'password': NOOR}); self.assertEqual(phone.delete('/me/outside')[0], 200); self.assertEqual(self.me(phone), 'Noor'); self.tell_all(); self.assertEqual(self.me(phone), 'Noor')

    def tell_all(self): Browser().client.post('/signed-out', data={'logout_token': self.there.goodbye()}, base_url=HOME)

    def test_not_without_a_password(self):
        """Nobody could get in any more."""
        self.there.accounts['tess']['groups'] = ['untube-members']; self.addCleanup(self.there.accounts['tess'].update, groups=['friends']); self.there.sign_in('tess'); b = self.there_and_back(); b.post('/door/new')
        status, got = b.delete('/me/outside'); self.assertEqual((status, got['error']), (400, 'Choose a password first. Without one you can not get in any more.')); self.assertEqual(self.mine(b)['as'], 'tess')
        self.assertEqual((b.put('/me/password', {'password': 'a password of my own'})[0], b.delete('/me/outside')[0]), (200, 200))

    def test_a_child_hears_nothing_of_it(self):
        kids.add(self.conn, self.who['Finn'], 1, 'en'); robin = Browser(); robin.sign_in('Robin', ROBIN); self.assertIn('outside', robin.get('/me')[1]); self.assertEqual(robin.post('/door/open', {'person': self.who['Finn']})[0], 200); self.assertNotIn('outside', robin.get('/me')[1])


class ItIsYouTests(AwayCase):
    """Saying who one is once more, with the account there instead of a password of here."""
    AT = '#admin/people'

    def setUp(self):
        super().setUp(); self.connected('robin'); self.robin = Away(); self.robin.sign_in('Robin', ROBIN); self.forget_proof()

    def forget_proof(self): self.conn.execute("UPDATE devices SET proved = ''"); self.conn.commit()
    def sure(self, b=None): return (b or self.robin).get('/admin/people')[0] == 200
    def how(self, b=None): return (b or self.robin).get('/me/outside?for=prove')[1]
    def sessions(self): return [r[0] for r in self.conn.execute('SELECT session FROM signins ORDER BY device')]

    def go(self, b=None, account='robin', at=AT):
        b = b or self.robin; status, got = b.post('/door/prove/away', {'at': at}); self.assertEqual(status, 200, got); self.asked = parse_qs(urlsplit(got['to']).query)
        self.there.sign_in(account, ago=3600); return b.land(self.there.visit(got['to']))

    def test_it_is_them(self):
        self.assertFalse(self.sure()); self.assertEqual(self.go(), (303, '/#admin/people')); self.assertEqual(self.asked['max_age'], ['30'])
        self.assertTrue(self.sure()); self.assertEqual((self.how(), self.how()), ({'back': True, 'bad': ''}, {'back': False, 'bad': ''})); self.assertEqual(self.sessions(), [None])  # they came with a password of here
        self.later(minutes=16); self.assertFalse(self.sure())

    def test_it_is_somebody_else(self):
        self.go(account='noor'); self.assertFalse(self.sure()); self.assertEqual(self.how()['bad'], 'You signed in there as noor, and that is another account than yours.'); self.assertEqual(self.me(self.robin), 'Robin')

    def test_an_open_session_there_is_not_enough(self):
        self.there.spoil = {'ignores_prompt': True}; self.go(); self.assertFalse(self.sure()); self.assertEqual(self.how()['bad'], 'authentik let you through without asking who you are. Sign out there, and try again.')

    def test_once_more_in_the_same_session(self):
        """An hour later, and another hour, and nobody signed out there in the meantime."""
        self.go(); self.assertTrue(self.sure()); self.how()
        for _ in range(2):
            self.forget_proof(); self.there.since -= 3600; self.assertFalse(self.sure())
            self.robin.land(self.there.visit(self.robin.post('/door/prove/away', {'at': self.AT})[1]['to'])); self.assertEqual((self.how(), self.sure()), ({'back': True, 'bad': ''}, True))

    def test_no_access_any_more(self):
        self.there.accounts['robin']['groups'] = []; self.addCleanup(self.there.accounts['robin'].update, groups=['untube-admins', 'family']); self.go(); self.assertFalse(self.sure()); self.assertIn('no access', self.how()['bad'])

    def test_only_who_is_connected(self):
        b = Away(); b.sign_in('Noor', NOOR); self.assertEqual(b.post('/door/prove/away', {'at': '#feed'}), (409, {'error': 'Your account here is not connected to authentik.'}))

    def test_where_it_goes_back_to(self):
        for at, to in (('#settings/you?at=pin', '/#settings/you?at=pin'), ('//evil.example.com', '/'), ('#x\r\nSet-Cookie: a=b', '/'), (None, '/'), ('#' + 'x' * 400, '/')):
            with self.subTest(at): self.assertEqual(self.go(at=at), (303, to))

    def test_somebody_else_is_in_by_then(self):
        to = self.robin.post('/door/prove/away', {'at': self.AT})[1]['to']; self.there.sign_in('robin'); back = self.there.visit(to); self.robin.sign_in('Sam', SAM); self.robin.land(back); self.assertEqual((self.me(self.robin), self.how()), ('Sam', {'back': False, 'bad': ''}))

    def test_the_session_goes_on(self):
        """Signing in there again ends the session from before, and it says so. That is about the old one."""
        self.there.sign_in('robin'); b = self.there_and_back(); old = self.there.goodbye(); self.forget_proof(); self.go(b); new = self.there.session
        self.assertIn(new, self.sessions()); Browser().client.post('/signed-out', data={'logout_token': old}, base_url=HOME); self.assertEqual(self.me(b), 'Robin')
        Browser().client.post('/signed-out', data={'logout_token': self.there.goodbye()}, base_url=HOME); self.assertIsNone(self.me(b))

    def test_it_ends_the_old_one_first(self):
        """The message can be here before they are: then this device is out already, and they typed their password a moment ago."""
        self.there.sign_in('robin'); b = self.there_and_back(); self.forget_proof(); to = b.post('/door/prove/away', {'at': self.AT})[1]['to']
        Browser().client.post('/signed-out', data={'logout_token': self.there.goodbye()}, base_url=HOME); self.assertIsNone(self.me(b))
        self.there.sign_in('robin'); self.assertEqual(b.land(self.there.visit(to)), (303, '/#admin/people')); self.assertEqual((self.me(b), self.sure(b)), ('Robin', True)); self.assertEqual(b.get('/me/devices')[1][0]['name'], 'iPhone')

    def test_it_does_not_answer(self):
        self.there.spoil = {'configuration': {'issuer': 'https://x.example.com/'}}; oidc.forget(); self.assertEqual(self.robin.post('/door/prove/away', {'at': '#feed'}), (502, {'error': 'authentik does not answer.'}))


class TheFirstPinTests(AwayCase):
    def new(self, **settings):
        self.there.accounts['tess']['groups'] = ['untube-members']; self.addCleanup(self.there.accounts['tess'].update, groups=['friends']); self.there.sign_in('tess', ago=3600); b = self.there_and_back(); self.assertEqual(b.post('/door/new')[0], 200); return b

    def test_somebody_new_chooses_one(self):
        """Their password was typed there an hour ago, and there is none here to ask for."""
        b = self.new(); self.assertEqual(b.put('/me/password', {'password': 'a password of my own'})[1]['ask'], 'password'); self.assertEqual(b.put('/me/pin', {'pin': '2468'}), (200, {'ok': True, 'pin': 4})); self.assertEqual(b.put('/me/pin', {'pin': '1357'})[1]['ask'], 'password')

    def test_not_much_later(self):
        b = self.new(); self.conn.execute("UPDATE people SET added = '' WHERE name = 'Tess'"); self.conn.commit(); self.assertEqual(b.put('/me/pin', {'pin': '2468'})[1]['ask'], 'password')  # nobody knows since when
        self.conn.execute("UPDATE people SET added = ? WHERE name = 'Tess'", (self.moment.isoformat(),)); self.conn.commit()
        self.later(minutes=11); self.assertEqual(b.put('/me/pin', {'pin': '2468'})[1]['ask'], 'password')

    def test_not_for_who_has_a_password(self):
        b = Away(); b.sign_in('Noor', NOOR); self.conn.execute("UPDATE devices SET proved = ''"); self.conn.execute('UPDATE people SET added = ?', (self.moment.isoformat(),)); self.conn.commit(); self.assertEqual(b.put('/me/pin', {'pin': '2468'})[1]['ask'], 'password')

    def test_no_kids_look_without_a_way_out(self):
        b = self.new(); tess = b.get('/me')[1]['id']; people.change(self.conn, tess, may_look=True); kids.add(self.conn, self.who['Finn'], tess, 'en'); said = 'Choose a PIN first, under Settings, You. Without one nobody gets out of the Kids look here.'
        self.assertEqual([b.post('/door/open', {'person': self.who['Finn']}), b.put('/door/always', {'person': self.who['Finn']})], [(400, {'error': said})] * 2); self.assertEqual(self.me(b), 'Tess')
        b.put('/me/pin', {'pin': '2468'}); self.assertEqual(b.post('/door/open', {'person': self.who['Finn']})[0], 200); self.assertEqual(b.get('/kids')[1]['leave'], {'pin': True, 'people': []}); self.assertEqual(b.post('/kids/leave', {'pin': '2468'})[0], 200)


class TryItTests(AwayCase):
    def setUp(self):
        super().setUp(); self.robin = Away(); self.robin.sign_in('Robin', ROBIN)

    def go(self, account='robin'):
        status, got = self.robin.post('/admin/sign-in/try'); self.assertEqual(status, 200, got); self.there.sign_in(account); self.assertEqual(self.robin.land(self.there.visit(got['to'])), (303, '/#admin/sign-in'))
        return self.robin.get('/me/outside?for=try')[1]

    def test_what_comes_back(self):
        self.on(on=False); before = [tuple(r) for r in self.conn.execute('SELECT * FROM accounts')]
        self.assertEqual(self.go(), {'back': True, 'bad': '', 'as': 'robin', 'groups': ['untube-admins', 'family'], 'role': 'admin'}); self.assertEqual(self.go('tess'), {'back': True, 'bad': '', 'as': 'tess', 'groups': ['friends'], 'role': ''})
        self.assertEqual(([tuple(r) for r in self.conn.execute('SELECT * FROM accounts')], self.me(self.robin), self.robin.get('/me/outside?for=try')[1]), (before, 'Robin', {'back': False, 'bad': ''}))

    def test_why_not(self):
        """For an admin the reason itself."""
        self.on(secret='not that one'); self.assertEqual(self.go(), {'back': True, 'bad': 'It does not accept the client ID and the client secret.'})
        self.there.spoil = {'configuration': {'issuer': 'https://x.example.com/'}}; status, got = self.robin.post('/admin/sign-in/try'); self.assertEqual(status, 502); self.assertIn('https://x.example.com/', got['error'])

    def test_not_filled_in(self):
        outside.save(self.conn, {'on': False, 'client': ''}); self.assertEqual(self.robin.post('/admin/sign-in/try'), (400, {'error': 'Fill in the address of authentik and the client ID first.'}))

    def test_the_door_hears_nothing_of_it(self):
        to = self.robin.post('/admin/sign-in/try')[1]['to']; self.robin.land(self.there.visit(to)); self.assertNotIn('arrived', self.robin.door()); self.assertTrue(self.robin.get('/me/outside?for=try')[1]['back'])


class OnlyWithTheServiceTests(AwayCase):
    """Name and password are switched off: only the admin who did that keeps theirs."""
    def setUp(self):
        super().setUp(); self.robin = Away(); self.robin.sign_in('Robin', ROBIN)

    def off(self, connected=('robin',)):
        for name in connected: self.connected(name)
        got = self.robin.put('/admin/sign-in', {'passwords': False}); self.assertEqual(got[0], 200, got[1]); return got[1]

    def test_what_it_needs(self):
        self.assertEqual(self.robin.put('/admin/sign-in', {'passwords': False}), (400, {'error': 'Connect your own account first, under Settings, You. Then it is certain that signing in with authentik works.'})); self.connected('robin')
        self.on(on=False); self.assertEqual(self.robin.put('/admin/sign-in', {'passwords': False})[0], 400); self.on()
        self.conn.execute("UPDATE people SET role = 'admin', password = '' WHERE id = ?", (self.who['Noor'],)); self.conn.commit(); self.connected('noor'); b = self.there_and_back(); b.put('/me/pin', {'pin': '2468'})
        self.conn.execute('UPDATE devices SET proved = ?', (self.moment.isoformat(),)); self.conn.commit(); self.assertEqual(b.put('/admin/sign-in', {'passwords': False}), (400, {'error': 'Choose a password first, under Settings, You. It is for when authentik does not answer.'}))

    def test_what_the_page_shows(self):
        got = self.robin.get('/admin/sign-in')[1]; self.assertEqual((got['passwords'], got['keeper'], got['unconnected']), (True, '', ['Robin', 'Noor', 'Sam'])); self.assertNotIn('only', got)
        got = self.off(('robin', 'noor')); self.assertEqual((got['passwords'], got['keeper'], got['unconnected']), (False, 'Robin', ['Sam'])); self.assertEqual(self.robin.put('/admin/sign-in', {'passwords': True})[1]['passwords'], True)

    def test_signing_in(self):
        self.off(); self.assertEqual(Browser().door()['outside'], {'name': 'authentik', 'only': True})
        self.assertEqual(Browser().sign_in('Noor', NOOR), (403, {'error': 'This is right, but here you sign in with authentik.'})); self.assertEqual(Browser().sign_in('Robin', ROBIN)[0], 200)
        self.assertEqual(Browser().sign_in('Noor', 'something else')[1]['error'], 'That name and password do not belong together.')  # says nothing about who keeps it

    def test_what_a_new_password_is_for(self):
        """It opens nothing by itself, but connects who gets it."""
        self.assertNotIn('service', self.robin.post('/admin/people', {'name': 'Kim', 'role': 'member', 'space_gb': 5})[1]); self.off(); self.assertEqual([self.robin.post(p, b)[1].get('service') for p, b in (('/admin/people', {'name': 'Lee', 'role': 'member', 'space_gb': 5}), (f"/admin/people/{self.who['Sam']}/password", None))], ['authentik'] * 2)

    def test_connecting_still_goes_with_a_password(self):
        self.off(); b = self.there_and_back(); self.assertEqual(self.arrived(b)['what'], 'first'); self.assertEqual(b.post('/door/connect', {'name': 'Noor', 'password': NOOR})[0], 200); self.assertEqual(self.me(b), 'Noor')

    def test_whos_watching(self):
        b = Away(); b.sign_in('Noor', NOOR); b.sign_in('Sam', SAM); b.post('/door/leave'); self.off(('robin', 'noor'))
        self.assertEqual({p['name']: (p['outside'], p['password']) for p in b.door()['people']}, {'Noor': (True, False), 'Sam': (False, False)})
        self.assertEqual(b.post('/door/open', {'person': self.who['Noor'], 'password': NOOR})[1]['error'], 'This is right, but here you sign in with authentik.'); self.assertIsNone(self.me(b))
        signing.set_pin(self.conn, self.who['Noor'], '2468'); self.assertEqual(b.post('/door/open', {'person': self.who['Noor'], 'pin': '2468'})[0], 200)

    def test_who_is_in_stays_in(self):
        b = Away(); b.sign_in('Noor', NOOR); self.off(); self.assertEqual(self.me(b), 'Noor')

    def test_saying_who_one_is(self):
        noor, sam = Away(), Away(); noor.sign_in('Noor', NOOR); sam.sign_in('Sam', SAM); self.off(('robin', 'noor'))
        self.assertEqual([b.post('/door/prove', {'password': p})[0] for b, p in ((noor, NOOR), (sam, SAM), (self.robin, ROBIN))], [403, 200, 200])  # who is not connected yet has nothing else
        self.assertEqual([b.get('/me')[1]['outside'].get('only') for b in (noor, sam, self.robin)], [True, True, None])

    def test_disconnecting(self):
        noor = Away(); noor.sign_in('Noor', NOOR); self.off(('robin', 'noor')); self.assertEqual(noor.delete('/me/outside'), (400, {'error': 'Here everybody signs in with authentik. Without it you can not get in any more.'}))

    def test_the_way_out_of_the_kids_look(self):
        noor = Away(); noor.sign_in('Noor', NOOR); people.change(self.conn, self.who['Noor'], may_look=True); kids.looked_after_by(self.conn, self.who['Finn'], {1, self.who['Noor']}); self.off(('robin', 'noor'))
        self.assertEqual(noor.post('/door/open', {'person': self.who['Finn']})[0], 200); self.assertEqual(noor.post('/kids/leave', {'person': self.who['Noor'], 'password': NOOR})[0], 200)

    def test_who_keeps_it_stays_an_admin(self):
        self.conn.execute("UPDATE people SET role = 'admin', admin_since = ? WHERE id = ?", (self.moment.isoformat(), self.who['Noor'])); self.conn.commit(); self.connected('noor'); noor = Away(); noor.sign_in('Noor', NOOR); self.assertEqual(noor.put('/admin/sign-in', {'passwords': False})[0], 200)
        self.assertEqual(self.robin.post('/door/prove', {'password': ROBIN})[0], 200)  # not connected
        said = (409, {'error': 'Noor is the only one who still gets in with a password. Switch “Name and password” on first, under Sign-in.'})
        self.assertEqual([self.robin.put(f"/admin/people/{self.who['Noor']}", {'role': 'member'}), self.robin.delete(f"/admin/people/{self.who['Noor']}")], [said, said])
        self.there_and_back(); self.assertEqual(people.card(self.conn, self.who['Noor'])['role'], 'admin')  # there Noor is in a group for members

    def test_everybody_has_theirs_back(self):
        def once_more(change):
            self.robin.put('/admin/sign-in', {'passwords': False}); self.assertEqual(Browser().sign_in('Noor', NOOR)[0], 403); change(); self.assertEqual(Browser().sign_in('Noor', NOOR)[0], 200)
        self.connected('robin')
        once_more(lambda: self.robin.put('/admin/sign-in', {'passwords': True}))
        once_more(lambda: (self.robin.put('/admin/sign-in', {'on': False}), self.on())); self.assertTrue(self.robin.get('/admin/sign-in')[1]['passwords'])  # also once it is on again
        once_more(lambda: (self.conn.execute("UPDATE people SET password = '' WHERE id = 1"), self.conn.commit()))

    def test_a_new_password_from_the_console(self):
        self.off(); self.assertNotIn('everybody', console.new_password(self.conn, 'Robin')[0]); says, code = console.new_password(self.conn, 'Noor'); self.assertEqual(code, 0); self.assertIn('Name and password work for everybody again.', says)
        self.assertEqual(Browser().sign_in('Noor', says.splitlines()[0].rpartition(' ')[2])[0], 200)


class OnThePageOfAPersonTests(AwayCase):
    def setUp(self):
        super().setUp(); self.robin = Away(); self.robin.sign_in('Robin', ROBIN)

    def row(self, name='Noor'): return next(p for p in self.robin.get('/admin/people')[1] if p['name'] == name)

    def test_who_is_connected(self):
        self.connected(); self.assertEqual((self.row()['outside'], self.row('Sam')['outside'], self.row()['password']), ({'name': 'authentik', 'as': 'noor', 'group': None}, {'name': 'authentik', 'as': None, 'group': None}, True))  # not known yet which group
        self.assertNotIn('outside', self.row('Finn')); self.on(on=False); self.assertNotIn('outside', self.row())

    def test_where_the_role_comes_from(self):
        self.connected(); self.there_and_back(); self.assertEqual(self.row()['outside']['group'], 'untube-members')
        self.robin.put(f"/admin/people/{self.who['Noor']}", {'role': 'admin'}); self.assertIsNone(self.row()['outside']['group'])  # not the role of that group: until the next time
        self.on(groups=[], others='member'); self.there_and_back(); self.assertEqual((self.row()['role'], self.row()['outside']['group']), ('member', ''))
        self.connected('robin'); self.on(groups=[{'name': 'untube-admins', 'role': 'admin'}]); self.there.sign_in('robin'); self.there_and_back(); self.assertIsNone(self.row('Robin')['outside']['group'])  # the first admin follows nothing

    def test_disconnecting(self):
        self.connected(); phone, mac = self.there_and_back(), Browser(); mac.sign_in('Noor', NOOR); at = f"/admin/people/{self.who['Noor']}/outside"
        self.assertEqual(self.robin.delete(at)[0], 200); self.assertEqual((self.row()['outside']['as'], self.me(phone), self.me(mac)), (None, None, 'Noor')); self.assertEqual([self.robin.delete('/admin/people/1/outside')[0], self.robin.delete('/admin/people/99/outside')[0]], [409, 404])

    def test_not_without_a_password(self):
        self.connected(); self.conn.execute("UPDATE people SET password = '' WHERE id = ?", (self.who['Noor'],)); self.conn.commit(); self.assertEqual(self.robin.delete(f"/admin/people/{self.who['Noor']}/outside"), (400, {'error': 'Give Noor a password first. Without one Noor can not get in any more.'})); self.assertFalse(self.row()['password'])


class SignedOutThereTests(AwayCase):
    """The service says that a session there is over."""
    def setUp(self):
        super().setUp(); self.connected(); door.said_no.clear()

    def tell(self, token=None, **changed):
        """The service itself, so without a cookie and without an Origin."""
        self.last = Browser().client.post('/signed-out', data={'logout_token': self.there.goodbye(**changed) if token is None else token}, base_url=HOME)
        return self.last.status_code

    def heard(self): return outside.heard(self.conn)

    def two(self):
        """Noor on two devices, each with a session of its own."""
        phone = self.there_and_back(); first = self.there.session
        self.there.sign_in('noor'); return phone, first, self.there_and_back()

    def test_only_that_session(self):
        phone, first, tablet = self.two(); self.assertEqual((self.me(phone), self.me(tablet), self.heard()), ('Noor', 'Noor', ''))
        self.assertEqual((self.tell(sid=first), self.last.headers['Cache-Control']), (200, 'no-store')); self.assertEqual((self.me(phone), phone.door()['at'], self.me(tablet)), (None, 'sign-in', 'Noor')); self.assertTrue(self.heard())
        self.assertEqual((self.tell(sid=first), self.me(tablet)), (200, 'Noor'))  # once more does nothing

    def test_somebody_without_a_session_by_name(self):
        """All of theirs, but not one of after it was said, and not where a password of here was typed."""
        phone, _, tablet = self.two(); mine = Browser(); mine.sign_in('Noor', NOOR)
        self.tell(sid=None, iat=int(self.moment.timestamp()) - 3600); self.assertEqual(self.me(phone), 'Noor')
        self.assertEqual((self.tell(sid=None), self.me(phone), self.me(tablet), self.me(mine)), (200, None, None, 'Noor'))

    def test_a_password_of_here_counts_by_itself(self):
        b = self.there_and_back(); b.sign_in('Noor', NOOR); self.assertEqual((self.tell(), self.me(b)), (200, 'Noor'))

    def test_the_first_time(self):
        """Also who connected, or was made, on the way back."""
        self.there.sign_in('robin'); b = self.there_and_back(); self.assertEqual(b.post('/door/connect', {'name': 'Robin', 'password': ROBIN})[0], 200); self.tell(); self.assertIsNone(self.me(b))
        self.there.accounts['tess']['groups'] = ['untube-members']; self.addCleanup(self.there.accounts['tess'].update, groups=['friends'])
        self.there.sign_in('tess'); b = self.there_and_back(); b.post('/door/new'); self.assertEqual(self.me(b), 'Tess'); self.tell(); self.assertIsNone(self.me(b))

    def test_a_shared_device(self):
        """The other one stays, and nobody is in by themselves."""
        b = self.there_and_back(); device = self.conn.execute('SELECT id FROM devices WHERE person = ?', (self.who['Noor'],)).fetchone()[0]
        self.conn.execute('INSERT INTO signins (device, person, since) VALUES (?,?,?)', (device, self.who['Sam'], self.moment.isoformat())); self.conn.commit()
        self.tell(); d = b.door(); self.assertEqual((d['at'], [p['name'] for p in d['people']]), ('who', ['Sam']))

    def test_what_does_not_hold(self):
        b = self.there_and_back()
        with self.assertLogs(door.logger, 'WARNING') as said: self.assertEqual([self.tell(aud='another'), self.tell('nonsense'), self.tell('')], [400, 400, 400])
        self.assertEqual((self.me(b), self.heard()), ('Noor', '')); self.assertNotIn('eyJ', str(said.output)); self.assertEqual(len(said.output), 1)  # anybody can send something: it does not push everything else out of the log
        self.assertEqual(Browser().client.post('/signed-out', data=b'x' * 100, base_url=HOME).status_code, 400)

    def test_when_the_service_does_not_answer(self):
        b, token = self.there_and_back(), self.there.goodbye(); oidc.forget(); self.there.spoil = {'paths': {'/application/o/untube/jwks/': lambda h: h.answer(500, {})}}
        self.assertEqual((self.tell(token), self.me(b)), (503, 'Noor'))

    def test_while_it_is_off(self):
        b = self.there_and_back(); outside.save(self.conn, {'on': False}); self.assertEqual((self.tell(), self.me(b)), (404, 'Noor'))

    def test_another_service(self):
        """What the one before called its sessions says nothing to the next."""
        b = self.there_and_back(); self.tell(sid='another'); self.assertTrue(self.heard()); outside.save(self.conn, {'issuer': 'https://auth.example.com/'}); self.assertEqual(self.heard(), '')
        self.on(); self.assertEqual((self.tell(sub=None), self.me(b)), (200, 'Noor'))


class AdminPageTests(AwayCase):
    PAGE = '/admin/sign-in'

    def setUp(self):
        super().setUp(); outside.save(self.conn, {'on': False}); self.robin = Browser(); self.robin.sign_in('Robin', ROBIN)

    def put(self, **what): return self.robin.put(self.PAGE, what)

    def test_what_it_shows(self):
        status, got = self.robin.get(self.PAGE)
        self.assertEqual((status, got), (200, {**{k: v for k, v in outside.AT_FIRST.items() if k != 'only'}, 'passwords': True, 'keeper': '', 'unconnected': ['Robin', 'Noor', 'Sam'], 'issuer': self.there.issuer, 'client': 'untube', 'secret': True, 'heard': ''}))
        self.assertNotIn(self.there.secret, str(got) + str(self.put(client='another')))

    def test_turning_it_on(self):
        self.assertEqual((self.put(on=True)[0], outside.conf(self.conn)['on'], 'outside' in Browser().door()), (200, True, True))
        self.assertEqual((self.put(on=False)[1]['on'], 'outside' in Browser().door()), (False, False))

    def test_it_has_to_answer_first(self):
        for spoil, why in (({'configuration': {'issuer': 'https://auth.example.com/'}}, 'its address is https://auth.example.com/. '), ({'configuration': {'issuer': 'https://x/<b>'}}, 'another service'), ({'keys': []}, 'Signing Key'), ({'configuration': {'id_token_signing_alg_values_supported': ['HS256']}}, 'Signing Key')):
            with self.subTest(why):
                self.there.spoil = {k: v for k, v in spoil.items() if k != 'keys'}
                if 'keys' in spoil: self.there.spoil['paths'] = {'/application/o/untube/jwks/': lambda h: h.answer(200, {'keys': []})}
                status, got = self.put(on=True); self.assertEqual((status, outside.conf(self.conn)['on']), (502, False)); self.assertIn(why, got['error'])
        self.there.spoil = {}; self.assertEqual(self.put(on=True)[0], 200)  # right away, once it is mended there

    def test_nobody_waits_while_it_is_asked(self):
        held = []
        with mock.patch.object(oidc, 'check', lambda _: held.append(self.conn.in_transaction)): self.assertEqual(self.put(on=True, name='Family')[1]['name'], 'Family')
        self.assertEqual(held, [False])

    def test_not_filled_in(self):
        outside.save(self.conn, {'issuer': ''}); self.assertEqual(self.put(on=True), (400, {'error': 'Fill in the address of authentik and the client ID first.'}))
        self.assertEqual(self.put(issuer='auth.example.com')[0], 400); self.assertEqual(self.put(groups='x')[0], 400)

    def test_another_service_starts_switched_off(self):
        self.put(on=True); status, got = self.put(issuer='https://auth.example.com/application/o/untube/'); self.assertEqual((status, got['on'], got['secret']), (200, False, False))
        self.assertEqual(self.put(issuer=self.there.issuer.rstrip('/'))[1]['secret'], False)

    def test_choosing_the_address(self):
        for typed, kept in ((' HTTPS://UnTube.example.com/ ', 'https://untube.example.com'), ('https://untube.example.com:443', 'https://untube.example.com'), ('http://tower:3987/signed-in', 'http://tower:3987'), ('http://tower:80/', 'http://tower'), ('http://[fd00::4]:3987', 'http://[fd00::4]:3987')):
            with self.subTest(typed): self.assertEqual(self.put(address=typed)[1]['address'], kept)
        for odd in ('untube.example.com', 'ftp://a.example.com', 'https://a@b.example.com', 'https://a.example.com/films', 'https://a.example.com?a=b', 'https://a.example.com#a', 'https://a.example.com:x', 'https://', 5):
            with self.subTest(odd): self.assertEqual(self.put(address=odd)[0], 400)
        self.assertEqual(self.put(address='')[1]['address'], '')

    def test_for_admins_who_were_asked_for_their_password(self):
        sam = Browser(); sam.sign_in('Sam', 'the password of Sam'); self.assertEqual((sam.get(self.PAGE)[0], sam.put(self.PAGE, {'on': True})[0]), (403, 403))
        self.conn.execute("UPDATE devices SET proved = ''"); self.conn.commit(); self.assertEqual(self.robin.get(self.PAGE)[1]['ask'], 'password')


class RememberingTests(unittest.TestCase):
    def test_trips(self):
        t, now = away.Trips(), signing.now()
        token = t.leave(None, {'state': 'a'}, now); self.assertEqual(t.leave(token, {'state': 'b'}, now), token); self.assertNotEqual(t.leave('made up', {'state': 'b'}, now), 'made up')
        self.assertEqual([t.back(token, s, now) for s in ('a', 'a', 'x', None, 'b')], [{'state': 'a'}, None, None, None, {'state': 'b'}])
        t.leave(token, {'state': 'c'}, now); self.assertIsNone(t.back(token, 'c', now + timedelta(minutes=10, seconds=1)))

    def test_not_too_many(self):
        t, now = away.Trips(), signing.now(); first = t.leave(None, {'state': 'a'}, now)
        for i in range(12): t.leave(first, {'state': str(i)}, now)
        self.assertIsNone(t.back(first, 'a', now)); self.assertIsNotNone(t.back(first, '11', now))
        for _ in range(t.MOST): t.leave(None, {'state': 'a'}, now)
        self.assertIsNone(t.back(first, '10', now)); self.assertEqual(len(t.seen), t.MOST)


if __name__ == '__main__':
    unittest.main()
