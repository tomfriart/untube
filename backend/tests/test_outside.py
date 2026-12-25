"""Who somebody is in authentik, which group gives which role, and what is kept of the service."""
import unittest

import kit
import outside
import people
import schema
import signing

ISSUER = 'https://auth.example.com/application/o/untube/'


def who(subject='s-noor', username='noor', name='Noor', issuer=ISSUER):
    return {'issuer': issuer, 'subject': subject, 'username': username, 'name': name}


class OutsideCase(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)
        self.now = signing.now()

    def role(self, person):
        return people.card(self.conn, person)['role']


class TheServiceTests(OutsideCase):
    def test_at_first(self):
        self.assertEqual(outside.conf(self.conn), {'on': False, 'address': '', 'issuer': '', 'client': '', 'secret': '', 'name': 'authentik', 'others': '', 'new': True, 'only': 0,
                                                   'groups': [{'name': 'untube-admins', 'role': 'admin'}, {'name': 'untube-members', 'role': 'member'}]})

    def test_what_is_kept(self):
        outside.save(self.conn, {'issuer': f' {ISSUER}.well-known/openid-configuration ', 'client': ' untube ', 'secret': ' s3cret ', 'name': ' Our  house '})
        outside.save(self.conn, {'on': True, 'groups': [{'name': ' family ', 'role': 'member'}, {'name': '', 'role': 'admin'}, {'name': 'family', 'role': 'admin'}], 'others': 'member', 'new': False, 'unknown': 1})
        self.assertEqual(outside.conf(self.conn), {'on': True, 'address': '', 'issuer': ISSUER, 'client': 'untube', 'secret': 's3cret', 'name': 'Our house', 'others': 'member', 'new': False, 'only': 0, 'groups': [{'name': 'family', 'role': 'admin'}]})

    def test_an_empty_secret_changes_nothing(self):
        outside.save(self.conn, {'secret': 's3cret'}); outside.save(self.conn, {'secret': '', 'client': 'x'})
        self.assertEqual(outside.conf(self.conn)['secret'], 's3cret')

    def test_the_secret_is_not_shown(self):
        self.assertIs(outside.shown(outside.conf(self.conn))['secret'], False)
        outside.save(self.conn, {'secret': 's3cret'})
        self.assertIs(outside.shown(outside.conf(self.conn))['secret'], True)
        self.assertNotIn('s3cret', str(people.server_settings(self.conn)) + str(people.settings(self.conn, 1)))

    def test_another_service_does_not_get_the_secret(self):
        outside.save(self.conn, {'issuer': ISSUER, 'client': 'untube', 'secret': 's3cret'})
        outside.save(self.conn, {'issuer': ISSUER[:-1], 'client': 'untube-2'}); self.assertEqual(outside.conf(self.conn)['secret'], 's3cret')
        outside.save(self.conn, {'issuer': 'https://elsewhere.example.com/'}); self.assertEqual(outside.conf(self.conn)['secret'], '')
        outside.save(self.conn, {'issuer': 'https://third.example.com/', 'secret': 'new'}); self.assertEqual(outside.conf(self.conn)['secret'], 'new')

    def test_what_can_not_be(self):
        for wrong in ({'issuer': 'auth.example.com'}, {'issuer': 'ftp://auth.example.com'}, {'issuer': 'https://robin:pw@auth.example.com/'}, {'issuer': 'https://auth.example.com/?a=1'}, {'issuer': 5}, {'issuer': 'https://[x/'},
                      {'others': 'admin'}, {'others': 'child'}, {'groups': [{'name': 'family', 'role': 'child'}]}, {'groups': 'family'}, {'groups': ['family']}, {'name': ''}, {'name': 'x' * 41}, {'on': True}, {'on': True, 'issuer': ISSUER}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                outside.save(self.conn, wrong)
        self.assertFalse(outside.conf(self.conn)['on'])

    def test_without_a_service_it_goes_off(self):
        outside.save(self.conn, {'issuer': ISSUER, 'client': 'untube', 'on': True})
        with self.assertRaises(ValueError): outside.save(self.conn, {'client': ''})
        outside.save(self.conn, {'client': '', 'on': False}); self.assertFalse(outside.conf(self.conn)['on'])


class RolesTests(OutsideCase):
    def test_which_group_gives_what(self):
        c = {**outside.conf(self.conn), 'groups': [{'name': 'family', 'role': 'member'}, {'name': 'boss', 'role': 'admin'}]}
        self.assertEqual([outside.role_of(c, g) for g in ([], ['family'], ['boss'], ['family', 'boss'], ['Family'], ['x'])], ['', 'member', 'admin', 'admin', '', ''])
        self.assertEqual([outside.role_of({**c, 'others': 'member'}, g) for g in ([], ['boss'])], ['member', 'admin'])

    def test_the_role_follows(self):
        noor = self.who['Noor']
        outside.keep_role(self.conn, noor, 'admin'); self.assertEqual(self.role(noor), 'admin')
        outside.keep_role(self.conn, noor, 'member'); self.assertEqual(self.role(noor), 'member')

    def test_the_first_admin_stays_one(self):
        outside.keep_role(self.conn, self.who['Noor'], 'admin'); outside.keep_role(self.conn, 1, 'member')
        self.assertEqual(self.role(1), 'admin')

    def test_the_last_who_can_sign_in_stays_one(self):
        noor = self.who['Noor']; outside.keep_role(self.conn, noor, 'admin')
        self.conn.execute("UPDATE people SET password = '' WHERE id = 1"); self.conn.commit()
        outside.keep_role(self.conn, noor, 'member'); self.assertEqual(self.role(noor), 'admin')

    def test_who_looks_after_a_child_goes_on(self):
        import kids
        noor, finn = self.who['Noor'], self.who['Finn']; outside.keep_role(self.conn, noor, 'admin'); kids.looked_after_by(self.conn, finn, {noor})
        outside.keep_role(self.conn, noor, 'member'); self.assertEqual((self.role(noor), kids.guardians(self.conn, finn)), ('member', [noor]))


class WhoIsWhoTests(OutsideCase):
    def test_connecting(self):
        noor = self.who['Noor']; self.assertIsNone(outside.person_of(self.conn, ISSUER, 's-noor'))
        outside.connect(self.conn, who(), noor, self.now)
        self.assertEqual((outside.person_of(self.conn, ISSUER, 's-noor'), outside.person_of(self.conn, 'https://elsewhere.example.com/', 's-noor')), (noor, None))
        self.assertEqual(outside.account(self.conn, noor), {'name': 'noor', 'since': self.now.isoformat()}); self.assertIsNone(outside.account(self.conn, 1))

    def test_never_a_child(self):
        with self.assertRaises(ValueError): outside.connect(self.conn, who(), self.who['Finn'], self.now)

    def test_one_account_and_one_person(self):
        outside.connect(self.conn, who(), self.who['Noor'], self.now)
        with self.assertRaises(ValueError): outside.connect(self.conn, who('s-other', 'other'), self.who['Noor'], self.now)
        with self.assertRaises(ValueError): outside.connect(self.conn, who(), self.who['Sam'], self.now)
        outside.connect(self.conn, who(username='noor-2'), self.who['Noor'], self.now)  # twice is no mistake
        self.assertEqual(outside.account(self.conn, self.who['Noor'])['name'], 'noor-2')

    def test_removing_someone_frees_the_account(self):
        outside.connect(self.conn, who(), self.who['Noor'], self.now); people.remove(self.conn, self.who['Noor'])
        self.assertIsNone(outside.person_of(self.conn, ISSUER, 's-noor')); outside.connect(self.conn, who(), self.who['Sam'], self.now)

    def test_somebody_new(self):
        people.save_server(self.conn, {'space_new': 20})
        tess = outside.make(self.conn, who('s-tess', 'tess', 'Tess'), 'member', self.now)
        self.assertEqual((people.card(self.conn, tess)['name'], self.role(tess), outside.person_of(self.conn, ISSUER, 's-tess')), ('Tess', 'member', tess))
        self.assertEqual(self.conn.execute('SELECT space_gb, password, asks FROM people WHERE id = ?', (tess,)).fetchone()[:], (20, '', 0))

    def test_a_name_that_is_there_already(self):
        """It becomes somebody else, never the one who has that name."""
        made = [people.card(self.conn, outside.make(self.conn, who(s, u, n), 'member', self.now))['name'] for s, u, n in (('1', 'noor.b', 'Noor'), ('2', 'NOOR', 'noor'), ('3', '', 'Noor'), ('4', '', ''), ('5', '', '\u200b'), ('6', 'x' * 60, ''))]
        self.assertEqual(made, ['noor.b', 'noor 2', 'Noor 3', 'Somebody', 'Somebody 2', 'x' * 40])

    def test_all_or_nothing(self):
        outside.connect(self.conn, who(), self.who['Noor'], self.now); before = len(people.everyone(self.conn))
        with self.assertRaises(ValueError): outside.make(self.conn, who(), 'member', self.now)
        self.assertEqual(len(people.everyone(self.conn)), before)


class TablesTests(unittest.TestCase):
    def test_one_person_has_one_account(self):
        conn = kit.empty_library(self); self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], schema.VERSION); self.assertGreaterEqual(schema.VERSION, 17)
        self.assertGreaterEqual(schema.VERSION, 19); self.assertEqual(conn.execute('SELECT via FROM accounts').fetchall(), []); self.assertEqual(conn.execute("SELECT session FROM signins").fetchall(), [])


if __name__ == '__main__':
    unittest.main()
