"""Whether somebody is at home or on the way, as far as an address says it."""
import unittest
from ipaddress import ip_address
from unittest import mock

import kit
import library
import network
import people

AWAY, OTHER = '8.8.8.8', '1.1.1.1'


class AddressTests(unittest.TestCase):
    def test_the_first_proxy_saw_who_it_is(self):
        for forwarded, direct, whose in ((None, '192.168.1.9', '192.168.1.9'), ('', '192.168.1.9', '192.168.1.9'), (AWAY, '172.17.0.2', AWAY), (f'{AWAY}, 10.0.0.4, 172.17.0.1', '172.17.0.2', AWAY),
                                         (f' {AWAY}:4711 ', '172.17.0.2', AWAY), ('[2a02:1:2:3::9]:4711', '172.17.0.2', '2a02:1:2:3::9'), ('2a02:1:2:3::9', '172.17.0.2', '2a02:1:2:3::9'), ('::ffff:8.8.8.8', '172.17.0.2', AWAY),
                                         ('unknown', '172.17.0.2', '172.17.0.2'), ('_hidden, 8.8.8.8', '172.17.0.2', '172.17.0.2'), (None, None, None), (None, 'nonsense', None)):
            self.assertEqual(network.whose(forwarded, direct), whose and ip_address(whose), (forwarded, direct))


class NetworkTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.create(self.conn, 'Noor', 'member'); self.conn.commit()

    def of(self, address, person=1):
        return network.of(self.conn, person, address and ip_address(address))

    def test_at_home_or_not(self):
        for address in ('192.168.1.9', '10.1.2.3', '172.17.0.2', '127.0.0.1', 'fd12::1', 'fe80::1', None):
            self.assertEqual(self.of(address), 'home', address)
        for address in (AWAY, '100.64.3.2', '2a02:1:2:3::9'):  # also one that a provider shares out among its phones
            self.assertEqual(self.of(address), 'away', address)

    def test_a_network_that_somebody_calls_wifi(self):
        network.call(self.conn, 1, ip_address(AWAY), True)
        self.assertEqual([self.of(AWAY), self.of(OTHER), self.of(AWAY, self.noor)], ['known', 'away', 'away'])
        self.assertNotIn(AWAY, str(people.settings(self.conn, 1)))  # where somebody is can not be read there
        network.call(self.conn, 1, ip_address(AWAY), True)
        self.assertEqual(len(people.settings(self.conn, 1)['wifi_networks']), 1)
        network.call(self.conn, 1, ip_address(AWAY), False)
        self.assertEqual(self.of(AWAY), 'away')

    def test_every_device_in_a_house_has_an_address_of_its_own(self):
        network.call(self.conn, 1, ip_address('2a02:1:2:3::9'), True)
        self.assertEqual([self.of('2a02:1:2:3:aaaa::1'), self.of('2a02:1:2:4::9')], ['known', 'away'])

    def test_the_oldest_makes_room(self):
        for n in range(network.MOST + 1):
            network.call(self.conn, 1, ip_address(f'8.8.4.{n}'), True)
        self.assertEqual([self.of('8.8.4.0'), self.of('8.8.4.1'), len(people.settings(self.conn, 1)['wifi_networks'])], ['away', 'known', network.MOST])

    def test_other_settings_stay(self):
        people.save_settings(self.conn, 1, {'accent': 'teal'}, server=False)
        network.call(self.conn, 1, ip_address(AWAY), True)
        self.assertEqual(people.settings(self.conn, 1)['accent'], 'teal')


class AskedTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self); kit.family(self.conn)

    def test_every_answer_says_it(self):
        noor = kit.client('Noor')
        said = lambda path='/api/settings', **more: noor.get(path, headers=more).headers.get('X-Network')  # noqa: E731
        self.assertEqual([said(), said(**{'X-Came-By': AWAY}), said('/api/me', **{'X-Came-By': AWAY})], ['home', 'away', 'away'])
        self.assertIsNone(kit.client().get('/api/door').headers.get('X-Network'))

    def test_calling_it_wifi(self):
        noor, there = kit.client('Noor'), {'X-Came-By': AWAY}
        r = noor.put('/api/me/network', json={'wifi': True}, headers=there)
        self.assertEqual([r.status_code, r.headers['X-Network'], noor.get('/api/settings', headers=there).headers['X-Network']], [200, 'known', 'known'])
        self.assertEqual(noor.put('/api/me/network', json={'wifi': False}, headers=there).headers['X-Network'], 'away')
        self.assertEqual([noor.put('/api/me/network', json=sent, headers=there).status_code for sent in ({}, {'wifi': 'yes'}, [])], [400, 400, 400])

    def test_the_quality_on_the_way(self):
        noor = kit.client('Noor'); kept = lambda: noor.get('/api/settings').get_json()['playback_quality_mobile']  # noqa: E731
        self.assertEqual(kept(), '')
        for said, then in (('480', '480'), ('1', '480'), (None, '480'), ('original', 'original'), (360, '360'), ('', '')):
            noor.put('/api/settings', json={'playback_quality_mobile': said}); self.assertEqual(kept(), then, said)

    def test_only_by_hand(self):
        noor = kit.client('Noor'); kept = lambda: noor.get('/api/settings').get_json()['auto_quality']  # noqa: E731
        self.assertIs(kept(), True); noor.put('/api/settings', json={'auto_quality': False}); self.assertIs(kept(), False)

    def test_settings_of_another_server_bring_no_networks(self):
        noor = kit.client('Noor'); noor.put('/api/settings', json={'wifi_networks': ['x']})
        self.assertEqual(noor.get('/api/settings').get_json()['wifi_networks'], [])


class EverybodyTests(unittest.TestCase):
    def test_somebody_comes_while_an_admin_looks(self):
        """The list is made of several questions, and a new one can be there between them."""
        conn = kit.empty_library(self); kit.family(conn); real = library.only
        def later(conn):
            got = real(conn); people.create(conn, 'Somebody new', 'member'); conn.commit(); return got
        with mock.patch.object(library, 'only', later):
            r = kit.client('Robin', proved=True).get('/api/admin/people')
        self.assertEqual(r.status_code, 200); self.assertEqual([p['only'] for p in r.get_json() if p['name'] == 'Somebody new'], [0])
