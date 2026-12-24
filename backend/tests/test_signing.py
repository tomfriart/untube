"""Names, passwords, PINs, wrong tries, devices and passes for a TV."""
import unicodedata
import unittest
import unittest.mock
from datetime import datetime, timedelta, timezone

import kit
import people
import signing

NOW = datetime(2026, 12, 24, 9, 0, tzinfo=timezone.utc)
later = lambda **t: NOW + timedelta(**t)  # noqa: E731


class SigningCase(unittest.TestCase):
    def setUp(self):
        signing.tries.forget()
        self.conn = kit.empty_library(self)
        people.rename(self.conn, 1, 'Robin')
        self.noor, self.sam = (people.add(self.conn, n) for n in ('Noor', 'Sam'))
        self.finn = people.add(self.conn, 'Finn', 'child')
        for who, password in ((1, 'robins password'), (self.noor, 'noors password')):
            signing.set_password(self.conn, who, password, NOW)

    def enter(self, person, token=None, now=NOW, stays=True):
        return signing.enter(self.conn, token, person, stays=stays, name='iPhone', kind='phone', now=now)

    def find(self, token, now=NOW, idle=0):
        return signing.find(self.conn, token, now, idle)

    def wrong(self, *args, **kw):
        with self.assertRaises(signing.Wrong) as e:
            args[0](*args[1:], **kw)
        return e.exception.left, e.exception.wait


class NameTests(SigningCase):
    def test_names_that_are_the_same(self):
        zoe = people.add(self.conn, people.name_of('  Zoë  van   Dam '))
        self.assertEqual(people.card(self.conn, zoe), {'id': zoe, 'name': 'Zoë van Dam', 'role': 'member', 'shape': '', 'tint': 0, 'photo': 0})
        for spelled in ('zoë van dam', 'ZOË VAN DAM ', unicodedata.normalize('NFD', 'Zoë van Dam'), 'Ｚoë van Dam'):
            self.assertEqual(people.by_name(self.conn, spelled), zoe, spelled)
            with self.assertRaisesRegex(ValueError, 'There is somebody with this name already.'):
                people.rename(self.conn, self.sam, spelled)
        people.rename(self.conn, zoe, 'ZOË van Dam')  # one's own name in other letters
        self.assertIsNone(people.by_name(self.conn, 'Zoe van Dam'))
        self.assertIsNone(people.by_name(self.conn, ''))

    def test_what_a_name_can_be(self):
        for no in ('', '   ', '\n', 'x' * 41, None, 7, '\u200b'):
            with self.subTest(no), self.assertRaisesRegex(ValueError, '1 to 40'):
                people.name_of(no)
        self.assertEqual(people.name_of('a\nb\x00c'), 'a bc')
        self.assertEqual(people.name_of('👩‍🚀'), '👩‍🚀')


class PasswordTests(SigningCase):
    def ok(self, name, password, where='192.168.1.5', now=NOW):
        return signing.password_ok(self.conn, name, password, where, now)

    def test_a_password_is_at_least_8(self):
        for no in ('', '1234567', None, 12345678):
            with self.subTest(no), self.assertRaisesRegex(ValueError, 'at least 8 characters'):
                signing.set_password(self.conn, self.sam, no, NOW)
        signing.set_password(self.conn, self.sam, unicodedata.normalize('NFD', 'één, twéé'), NOW)
        self.assertEqual(self.ok('sam', 'één, twéé'), self.sam)

    def test_only_a_hash_is_kept(self):
        token = self.enter(self.noor)
        signing.set_pin(self.conn, self.noor, '493817')
        self.conn.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        kept = kit.backend.DB_PATH.read_bytes()
        self.assertEqual(kit.REAL_METHOD, 'scrypt:32768:8:1')
        self.assertIn(b'scrypt:', kept)
        for secret in ('noors password', '493817', token):
            self.assertNotIn(secret.encode(), kept)

    def test_five_wrong_tries_then_waiting(self):
        self.assertEqual([self.wrong(self.ok, 'Noor', 'wrong password') for _ in range(5)], [(4, 0), (3, 0), (2, 0), (1, 0), (0, 30)])
        self.assertEqual(self.wrong(self.ok, 'Noor', 'noors password', now=later(seconds=12)), (0, 18))  # the right one has to wait too
        self.assertEqual(self.ok('Noor', 'noors password', where='10.0.0.9'), self.noor)  # somewhere else
        self.assertEqual(self.ok('Robin', 'robins password'), 1)
        at, waits = NOW, []
        for _ in range(7):
            at += timedelta(seconds=waits[-1] if waits else 30)
            waits.append(self.wrong(self.ok, 'NOOR ', 'wrong password', now=at)[1])
        self.assertEqual(waits, [60, 120, 240, 480, 900, 900, 900])
        self.assertEqual(self.ok('Noor', 'noors password', now=at + timedelta(minutes=15)), self.noor)
        self.assertEqual(self.wrong(self.ok, 'Noor', 'wrong password', now=at + timedelta(minutes=15)), (4, 0))  # it starts anew

    def test_tries_are_forgotten_after_a_day(self):
        for _ in range(4):
            self.wrong(self.ok, 'Noor', 'wrong password')
        self.assertEqual(self.wrong(self.ok, 'Noor', 'wrong password', now=later(days=1, minutes=1)), (4, 0))

    def test_tries_do_not_fill_the_memory(self):
        for n in range(signing.Tries.MOST + 50):
            with self.assertRaises(signing.Wrong):
                with signing.tries.one((f'name {n}', 'x'), NOW):
                    raise signing.Wrong
        self.assertLessEqual(len(signing.tries.seen), signing.Tries.MOST)

    def test_many_at_the_same_moment_are_no_way_round(self):
        inside = [signing.tries.one(('noor', 'x'), NOW) for _ in range(5)]
        for one in inside:
            one.__enter__()  # five answers are still being worked out
        self.assertEqual(self.wrong(signing.tries.one(('noor', 'x'), NOW).__enter__), (0, 30))

    def test_a_name_that_is_not_there_answers_the_same(self):
        for name in ('Nobody', 'Sam', 'Finn', '', None):  # Sam has no password yet, Finn never gets one
            with self.subTest(name):
                self.assertEqual(self.wrong(self.ok, name, 'some password', where=f'for {name}'), (4, 0))
                self.assertEqual(self.wrong(self.ok, name, '', where=f'for {name}'), (3, 0))
        checked = []
        real = signing.check_password_hash
        with unittest.mock.patch.object(signing, 'check_password_hash', side_effect=lambda h, p: checked.append(h.split('$')[0]) or real(h, p)):
            for name in ('Nobody', 'Robin'):
                self.wrong(self.ok, name, 'some password', where='elsewhere')
        self.assertEqual(checked[0], checked[1])  # as much work for both

    def test_a_made_up_password(self):
        words = signing.words()
        self.assertEqual((len(words), len(set(words))), (512, 512))
        self.assertTrue(all(w.isascii() and w.isalpha() and w.islower() and 3 <= len(w) <= 8 for w in words))
        made = {signing.made_up() for _ in range(50)}
        self.assertEqual(len(made), 50)
        for one in made:
            self.assertRegex(one, r'^[a-z]+-[a-z]+-[1-9]\d-[a-z]+$')


class PinTests(SigningCase):
    def setUp(self):
        super().setUp()
        signing.set_pin(self.conn, self.noor, '4938'); signing.set_pin(self.conn, 1, '112233')
        self.device = self.find(self.enter(self.noor))

    def pin(self, person, digits, device=None, now=NOW):
        return signing.pin_ok(self.conn, device or self.device, person, digits, now)

    def test_a_pin(self):
        self.pin(self.noor, '4938')
        self.assertEqual(self.conn.execute('SELECT pin_digits FROM people ORDER BY id').fetchall()[0][0], 6)
        for no in ('123', '1234567', 'abcd', '12 4', '١٢٣٤', None, 1234):
            with self.subTest(no), self.assertRaisesRegex(ValueError, '4 to 6 digits'):
                signing.set_pin(self.conn, self.noor, no)
        self.assertEqual([self.wrong(self.pin, self.noor, '0000') for _ in range(5)], [(4, 0), (3, 0), (2, 0), (1, 0), (0, 30)])
        signing.set_pin(self.conn, self.noor, '')
        self.assertEqual(self.conn.execute('SELECT pin, pin_digits FROM people WHERE id = ?', (self.noor,)).fetchone()[:], ('', 0))
        self.wrong(self.pin, self.noor, '', now=later(hours=1))

    def test_no_pin_for_a_child(self):
        with self.assertRaisesRegex(ValueError, 'A Kids profile has no PIN.'):
            signing.set_pin(self.conn, self.finn, '1234')

    def test_pin_only_where_that_person_signed_in(self):
        with self.assertRaises(LookupError):
            self.pin(1, '112233')

    def test_pin_of_another_profile(self):
        self.device = self.find(self.enter(1, self.enter(self.noor)))
        self.assertEqual(self.wrong(self.pin, 1, '4938'), (4, 0))
        self.assertEqual(self.wrong(self.pin, self.noor, '112233'), (4, 0))  # each profile has tries of its own
        self.pin(self.noor, '4938')


class DeviceTests(SigningCase):
    def test_a_cookie(self):
        token = self.enter(self.noor)
        self.assertGreater(len(token), 40)
        d = self.find(token)
        self.assertEqual((d['person'], d['name'], d['kind'], d['shared'], d['proved']), (self.noor, 'iPhone', 'phone', 0, True))
        for no in (None, '', 'x', token + 'x', token[:-1]):
            self.assertIsNone(self.find(no))
        again = self.enter(self.noor, token)
        late = self.find(token)  # every sign-in gives another one, which may never arrive
        self.assertEqual((late['id'], late['person'], late['proved']), (d['id'], None, False))
        self.assertEqual((self.find(again)['id'], self.find(again)['person']), (d['id'], self.noor))
        self.assertIsNone(self.find(token))  # it did
        self.assertEqual(self.conn.execute('SELECT last_here FROM people WHERE id = ?', (self.noor,)).fetchone()[0], NOW.isoformat())

    def test_90_days(self):
        token = self.enter(self.noor)
        self.assertTrue(self.find(token, later(days=89)))
        self.assertTrue(self.find(token, later(days=178)))  # after the last use
        self.assertIsNone(self.find(token, later(days=269)))
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM devices').fetchone()[0], 0)

    def test_12_hours(self):
        token = self.enter(self.noor, stays=False)
        for hours in (3, 6, 9, 11.9):
            self.assertTrue(self.find(token, later(hours=hours)))
        self.assertIsNone(self.find(token, later(hours=12.1)))  # used all day, and over all the same

    def test_a_second_grown_up_makes_it_shared(self):
        token = self.enter(self.noor)
        self.assertEqual(self.find(token)['shared'], 0)
        token = self.enter(1, token)
        d = self.find(token)
        self.assertEqual((d['shared'], d['person']), (1, 1))
        self.assertEqual({p: len(signing.devices(self.conn, p)) for p in (1, self.noor, self.sam)}, {1: 1, self.noor: 1, self.sam: 0})
        self.assertFalse(signing.sign_out(self.conn, d, 1))
        d = self.find(token)
        self.assertEqual((d['shared'], d['person']), (0, None))  # one person's again
        self.assertTrue(signing.sign_out(self.conn, d, self.noor))
        self.assertIsNone(self.find(token))

    def test_30_minutes_only_when_shared(self):
        alone, shared = self.enter(self.noor), self.enter(1, self.enter(self.noor))
        for token, person in ((alone, self.noor), (shared, None)):
            self.assertEqual(self.find(token, later(minutes=31))['person'], person)
        self.assertEqual(self.find(shared, later(minutes=32))['person'], None)

    def test_idle_counts_not_the_questions(self):
        token = self.enter(1, self.enter(self.noor))
        for minute in range(1, 30):  # the page asks what changed, nobody touches it
            self.assertEqual(self.find(token, later(minutes=minute), idle=minute * 60)['person'], 1, minute)
        self.assertIsNone(self.find(token, later(minutes=30, seconds=1), idle=1801)['person'])
        token = self.enter(1, token, now=later(hours=1))
        for quarter in range(1, 13):  # a film of three hours: the page says it is playing
            for minute in range(15):
                self.assertEqual(self.find(token, later(hours=1, minutes=quarter * 15 + minute - 15), idle=5)['person'], 1)
        self.assertEqual(self.find(token, later(hours=4), idle=None)['person'], 1)  # a piece of the video says nothing
        self.assertIsNone(self.find(token, later(hours=4, minutes=31), idle=None)['person'])

    def test_waking_up_is_no_use(self):
        """A tablet that slept: the page starts and says 0 seconds."""
        token = self.enter(1, self.enter(self.noor))
        self.assertIsNone(self.find(token, later(hours=2), idle=0)['person'])

    def test_a_clock_that_is_wrong(self):
        token = self.enter(self.noor)
        for idle in (-50, 10 ** 12, 'x', float('nan')):
            self.assertTrue(self.find(token, later(minutes=1), idle=idle))
        used = lambda: self.conn.execute('SELECT used FROM devices').fetchone()[0]  # noqa: E731
        self.find(token, later(minutes=5), idle=0); was = used()
        self.find(token, later(minutes=5), idle=3000)
        self.assertEqual(used(), was)  # it never goes back

    def test_15_minutes_and_a_change_of_person_end_the_proof(self):
        token = self.enter(1)
        self.assertTrue(self.find(token, later(minutes=10))['proved'])
        self.assertTrue(self.find(token, later(minutes=20))['proved'])  # used in between
        for _ in range(2):  # that it is used again does not bring it back
            self.assertFalse(self.find(token, later(minutes=36))['proved'])
        d = self.find(token, later(minutes=36))
        signing.prove(self.conn, d, later(minutes=36))
        self.assertTrue(self.find(token, later(minutes=37))['proved'])
        token = self.enter(self.noor, token, now=later(minutes=38))
        d = self.find(token, later(minutes=38))
        signing.open_as(self.conn, d, 1, later(minutes=38))
        d = self.find(token, later(minutes=38))
        self.assertEqual((d['person'], d['proved']), (1, False))  # with a PIN, that is
        signing.prove(self.conn, d, later(minutes=38)); signing.leave(self.conn, d)
        d = self.find(token, later(minutes=38))
        self.assertEqual((d['person'], d['proved']), (None, False))

    def test_open_only_who_signed_in(self):
        d = self.find(self.enter(1))
        with self.assertRaises(LookupError):
            signing.open_as(self.conn, d, self.noor, NOW)

    def test_a_new_password_signs_out_the_others(self):
        phone, laptop, shared = self.enter(self.noor), self.enter(self.noor), self.enter(self.noor, self.enter(1))
        mine = self.find(phone)
        signing.set_password(self.conn, self.noor, 'another password', NOW, but=mine)
        self.assertEqual(self.find(phone)['person'], self.noor)
        self.assertIsNone(self.find(laptop))
        d = self.find(shared)  # of a shared one only that person
        self.assertIsNone(d['person'])
        self.assertEqual([len(signing.devices(self.conn, p)) for p in (1, self.noor)], [1, 1])
        signing.sign_out_everywhere(self.conn, self.noor)
        self.assertIsNone(self.find(phone))

    def test_devices_of_someone(self):
        self.enter(self.noor)
        token = signing.enter(self.conn, None, self.noor, stays=True, name='x' * 500, kind='toaster', now=later(minutes=5))
        d = signing.devices(self.conn, self.noor)
        self.assertEqual([(x['name'], x['kind'], x['used'], x['shared']) for x in d], [('x' * 60, 'computer', later(minutes=5).isoformat(), 0), ('iPhone', 'phone', NOW.isoformat(), 0)])
        self.assertNotIn(token, str(d))
        self.assertFalse({'hash', 'key'} & d[0].keys())


class PassTests(SigningCase):
    def setUp(self):
        super().setUp()
        self.token = self.enter(self.noor)
        self.device = self.find(self.token)
        self.made = signing.make_pass(self.device, self.noor, 'boat', NOW)

    def read(self, text=None, vid='boat', now=NOW):
        return signing.read_pass(self.conn, text or self.made, vid, now)

    def test_passes(self):
        self.assertEqual(self.read(), self.noor)
        self.assertRegex(self.made, r'^[\w.-]+$')
        self.assertEqual(signing.make_pass(self.device, self.noor, 'boat', later(hours=2)), self.made)  # the same all morning
        self.assertEqual(self.read(now=later(hours=12)), self.noor)
        self.assertIsNone(self.read(now=later(hours=24)))
        self.assertIsNone(self.read(vid='train'))
        parts = self.made.split('.')
        for changed in ('', '.', 'x.y.z.w', '...', '.'.join([parts[0], parts[1], '1', parts[3]]), '.'.join([parts[0], str(int(parts[1]) + 1), *parts[2:]]), self.made[:-1], self.made + 'A', '٣.' + self.made[2:], '9' * 5000):
            self.assertIsNone(signing.read_pass(self.conn, changed, 'boat', NOW), changed[:60])

    def test_another_device_and_signing_out(self):
        other = self.find(self.enter(1))
        self.assertIsNone(self.read(signing.make_pass({**other, 'id': self.device['id']}, self.noor, 'boat', NOW)))
        self.assertIsNone(self.read(signing.make_pass(other, self.noor, 'boat', NOW)))  # Noor never signed in there
        signing.leave(self.conn, self.device)
        self.assertEqual(self.read(), self.noor)  # the TV goes on
        signing.sign_out(self.conn, self.device, self.noor)
        self.assertIsNone(self.read())


if __name__ == '__main__':
    unittest.main()
