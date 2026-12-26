"""After how long without use somebody else is asked for, and an admin's password is asked again. An admin chooses both."""
import unittest
from datetime import timedelta
from unittest import mock

import access
import signing
from test_children import ROBIN
from test_guardians import Several

AT = '/admin/idle'


class IdleTests(Several):
    def setUp(self):
        super().setUp()
        signing.set_pin(self.conn, self.robin, '2580')
        self.moment = signing.now(); p = mock.patch.object(signing, 'now', lambda: self.moment); p.start(); self.addCleanup(p.stop)

    def later(self, **how):
        self.moment += timedelta(**how)

    def name(self, b):
        return b.get('/me')[1].get('name')

    def test_as_it_was(self):
        self.assertEqual(self.r.get(AT), (200, {'who': 30, 'password': 15}))
        me = self.r.get('/me')[1]; self.assertEqual((me['idle'], me['again']), (30, 15)); self.assertEqual(self.n.get('/me')[1]['again'], 15); child = self.tablet().get('/me')[1]; self.assertEqual((child['idle'], 'again' in child), (30, False))

    def test_who_is_watching(self):
        self.assertEqual(self.r.put(AT, {'who': 120}), (200, {'who': 120, 'password': 15}))
        b = self.browser('Noor', 'Robin'); self.later(minutes=119); self.assertEqual(self.name(b), 'Robin'); self.later(minutes=2); self.assertIsNone(self.name(b))

    def test_sooner(self):
        self.r.put(AT, {'who': 5}); b = self.browser('Noor', 'Robin'); self.later(minutes=6); self.assertIsNone(self.name(b))

    def test_never(self):
        self.r.put(AT, {'who': 0}); b = self.browser('Noor', 'Robin'); self.later(hours=11); self.assertEqual(self.name(b), 'Robin')

    def test_whoever_comes_by_itself_proved_nothing(self):
        """The password can count longer than it takes until the device is somebody else's."""
        self.r.put(AT, {'who': 5, 'password': 240}); self.r.put('/door/always', {'person': self.finn}); self.later(minutes=6)
        self.assertEqual(self.name(self.r), 'Finn'); self.r.post('/kids/leave', {'pin': '2580'}); self.r.post('/door/open', {'person': self.robin, 'pin': '2580'})
        self.assertEqual(self.r.get('/admin/people')[1].get('ask'), 'password')

    def test_the_password_later(self):
        self.r.put(AT, {'password': 60}); self.later(minutes=59); self.assertEqual(self.r.get('/admin/people')[0], 200); self.later(minutes=2)
        self.assertEqual(self.r.get('/admin/people')[1].get('ask'), 'password'); self.r.post('/door/prove', {'password': ROBIN}); self.assertEqual(self.r.get('/admin/people')[0], 200)

    def test_the_password_never(self):
        b = self.browser('Noor', 'Robin'); self.r.put(AT, {'password': 0, 'who': 0}); self.assertEqual(b.get('/me')[1]['again'], 0)
        b.post('/door/leave'); b.post('/door/open', {'person': self.robin, 'pin': '2580'}); self.assertEqual([b.get(p)[0] for p in ('/admin/people', '/admin/storage', AT)], [200] * 3)
        # One's own password is something else: whoever knows only the PIN would take it over.
        self.assertEqual([b.put('/me/password', {'password': 'another password'})[1].get('ask'), b.put('/me/pin', {'pin': '1234'})[1].get('ask')], ['password'] * 2)
        b.post('/door/prove', {'password': ROBIN}); self.assertEqual(b.put('/me/pin', {'pin': '1234'})[0], 200); self.later(minutes=16); self.assertEqual(b.put('/me/pin', {'pin': '2580'})[1].get('ask'), 'password')

    def test_only_with_the_password_it_is_never_asked_again(self):
        self.later(minutes=16); self.assertEqual(self.r.put(AT, {'password': 0})[1].get('ask'), 'password'); self.r.post('/door/prove', {'password': ROBIN}); self.assertEqual(self.r.put(AT, {'password': 0})[0], 200)

    def test_only_for_admins(self):
        self.assertEqual([self.n.get(AT)[0], self.n.put(AT, {'who': 0})[0]], [403, 403]); self.r.put(AT, {'password': 0}); self.assertEqual(self.n.get('/admin/people')[0], 403)

    def test_what_is_refused(self):
        for wrong in ({'who': -1}, {'who': '30'}, {'who': True}, {'who': 2.5}, {'password': None}, {'password': 7}, {'who': 1}, {'who': 100000}):
            self.assertEqual(self.r.put(AT, wrong)[0], 400, wrong)
        self.assertEqual(self.r.get(AT)[1], {'who': 30, 'password': 15})

    def test_a_damaged_line_is_as_it_was(self):
        for text in ('{', '[]', '{"who": "x", "password": -3}'):
            self.conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('idle', ?)", (text,)); self.conn.commit(); self.assertEqual(self.r.get(AT)[1], {'who': 30, 'password': 15})

    def test_forgotten_when_nobody_signs_in_any_more(self):
        self.r.put(AT, {'who': 0, 'password': 0}); access.turn(self.conn, False); self.assertEqual(signing.idle_minutes(self.conn), {'who': 30, 'password': 15})

    def test_a_page_that_knows_it_hears_of_it(self):
        was = self.n.get('/me')[1]; self.r.put(AT, {'who': 60}); self.assertNotEqual(self.n.get('/me')[1], was)


del Several
if __name__ == '__main__':
    unittest.main()
