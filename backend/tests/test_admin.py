"""The admin pages: who there is, and adding somebody."""
import json
import logging
import re
import unittest
from unittest import mock

import access
import downloads
import faces
import filmkids
import following
import kit
import library
import people
import signing
import watching
from test_door import NOOR, PHONE, ROBIN, Browser, DoorCase

backend = kit.backend
SAM = {'name': 'Sam', 'role': 'member', 'asks': True, 'space_gb': 25}


class PeopleTests(DoorCase):
    """Robin turned it on and is alone."""

    def setUp(self):
        super().setUp()
        self.robin = Browser()
        self.robin.post('/several', {'name': 'Robin', 'password': ROBIN, 'device': PHONE})

    def add(self, **what):
        return self.robin.post('/admin/people', {**SAM, **what})

    def rows(self):
        return {p['name']: p for p in self.robin.get('/admin/people')[1]}

    def test_adding_somebody(self):
        with self.assertLogs(level=logging.DEBUG) as log:
            logging.getLogger().debug('something')
            status, sam = self.add(name='  Sam ')
        self.assertEqual((status, sorted(sam), sam['person'], sam['name']), (200, ['name', 'ok', 'password', 'person'], 2, 'Sam'))
        self.assertRegex(sam['password'], r'^[a-z]+-[a-z]+-\d\d-[a-z]+$')
        phone = Browser()
        self.assertEqual(phone.sign_in('sam', sam['password'])[0], 200)
        self.assertEqual((phone.get('/me')[1]['asks'], phone.get('/feed')[1]['total'], [c['id'] for c in phone.get('/channels')[1]], phone.get('/settings')[1]['skin']), (True, 0, [], 'expressive'))
        # The password was there once.
        self.assertNotIn(sam['password'], '\n'.join(log.output) + str(self.robin.get('/admin/people')) + ''.join(self.conn.iterdump()))

    def test_the_list(self):
        sam = self.add()[1]
        rows = self.rows()
        self.assertEqual(rows['Robin'], {'id': 1, 'name': 'Robin', 'role': 'admin', 'shape': '', 'tint': 0, 'photo': 0, 'space': {'used': 0, 'most': 0}, 'only': 0, 'quality': '', 'asks': False, 'last_here': rows['Robin']['last_here'], 'devices': 1, 'password': True, 'pin': False, 'may_look': False, 'cinema': False, 'cared': [], 'first': True})
        self.assertTrue(rows['Robin']['last_here'])
        self.assertEqual({**rows['Sam'], 'last_here': ''}, {'id': 2, 'name': 'Sam', 'role': 'member', 'shape': '', 'tint': 0, 'photo': 0, 'space': {'used': 0, 'most': 25}, 'only': 0, 'quality': '', 'asks': True, 'last_here': '', 'devices': 0, 'password': True, 'pin': False, 'may_look': False, 'cinema': False, 'cared': [], 'first': False})
        for vid, who in (('a' * 11, (1,)), ('b' * 11, (1, 2))):
            for person in who:
                kit.video(self.conn, vid, person, size=1000)
        phone = Browser(); phone.sign_in('Sam', sam['password']); signing.set_pin(self.conn, 2, '1234')
        rows = self.rows()
        self.assertEqual([(p['space']['used'], p['devices'], p['pin']) for p in rows.values()], [(1500, 1, False), (500, 1, True)])

    def test_what_is_refused(self):
        self.add()
        for what, words in (({'name': 'SAM'}, 'There is somebody with this name already.'), ({'name': ' '}, 'Choose a name of 1 to 40 characters.'), ({'name': None}, 'Choose a name of 1 to 40 characters.'),
                            ({'name': 'Lou', 'role': 'child'}, 'UnTube speaks English and Dutch to children.'), ({'name': 'Lou', 'role': ['admin']}, 'Choose member or admin.'),
                            *(({'name': 'Lou', 'space_gb': n}, 'The most space is a number of GB, or 0 for no limit.') for n in (-1, '25', True, None, float('nan'), float('inf'), 10 ** 9))):
            with self.subTest(what=what):
                self.assertEqual(self.add(**what), (400, {'error': words}))
        self.assertEqual(list(self.rows()), ['Robin', 'Sam'])

    def test_only_when_people_sign_in(self):
        self.robin.ask('DELETE', '/several')
        self.assertEqual(self.add(), (409, {'error': 'Nobody signs in here.'}))
        self.assertEqual(people.everyone(self.conn), [1])

    def test_only_an_admin_who_typed_the_password(self):
        sam = self.add()[1]
        phone = Browser(); phone.sign_in('Sam', sam['password'])
        self.assertEqual([phone.get('/admin/people')[0], phone.post('/admin/people', {**SAM, 'name': 'Lou'})[0]], [403, 403])
        self.later(minutes=16)
        self.assertEqual(self.robin.get('/admin/people')[1].get('ask'), 'password')

    def test_another_admin(self):
        noor = self.add(name='Noor', role='admin')[1]
        phone = Browser(); phone.sign_in('Noor', noor['password'])
        self.assertEqual((phone.get('/admin/people')[0], people.first_admin(self.conn)), (200, 1))


class TheSecondTests(DoorCase):
    """What changes for everybody once there are two."""

    def second(self, name='Noor'):
        return people.create(self.conn, name, 'member', asks=False, space_gb=50)

    def server(self):
        s = people.server_settings(self.conn)
        return s['highest_quality'], s['bin_days']

    def channels(self, *qualities):
        for i, quality in enumerate(qualities):
            kit.follow({'id': f'UC{i}', 'name': f'Channel {i}'}); kit.change_channel(f'UC{i}', {'quality': quality})

    def test_the_best_that_robin_has(self):
        for own, channels, highest in (('720', (), '720'), ('720', (None, '1080', '480'), '1080'), ('1440', ('1080',), '1440'), ('480', ('best',), 'best')):
            with self.subTest(own=own, channels=channels):
                self.conn = kit.empty_library(self)
                kit.save_settings({**kit.settings(), 'quality': own}); self.channels(*channels)
                self.second()
                self.assertEqual(self.server(), (highest, 7))

    def test_what_was_chosen_stays(self):
        kit.save_settings({**kit.settings(), 'highest_quality': '480', 'bin_days': 3})
        self.second()
        self.assertEqual(self.server(), ('480', 3))

    def test_only_the_second(self):
        self.second()
        people.save_settings(self.conn, 1, {**people.settings(self.conn, 1), 'highest_quality': '', 'bin_days': 0})
        self.second('Sam')
        self.assertEqual(self.server(), ('', 0))


ALWAYS = (409, {'error': 'There is always an admin who can sign in. Make somebody else an admin first.'})
FIRST = (409, {'error': 'You are the first admin, so you cannot make yourself a member.'})


class OneOfThem(DoorCase):
    """Robin looks after Noor (2) and Sam (3), and Finn (4)."""

    def setUp(self):
        super().setUp()
        self.family()
        self.robin, self.noor = Browser(), Browser()
        self.robin.sign_in('Robin', ROBIN); self.noor.sign_in('Noor', NOOR)

    def change(self, person, **what):
        return self.robin.put(f'/admin/people/{person}', what)

    def delete(self, what, by=None):
        return (by or self.robin).ask('DELETE', f'/admin/people/{what}')

    def row(self, person):
        return next((p for p in self.robin.get('/admin/people')[1] if p['id'] == person), None)


class StorageTests(OneOfThem):
    """Robin (1), Noor (2), Sam (3) and Finn (4)."""

    def setUp(self):
        super().setUp()
        for vid, size, who in (('all', 900, (1, 2, 3)), ('two', 101, (2, 3)), ('noor', 500, (2,)), ('robin', 40, (1,))):
            for person in who:
                kit.video(self.conn, vid, person, size=size)
        self.server(bin_days=7)

    def server(self, **what):
        self.assertEqual(self.robin.put('/admin/settings', what)[0], 200)

    def drop(self, person, *vids):
        library.remove(self.conn, person, vids); library.settle(self.conn)

    def inside(self):
        return [v['id'] for v in self.robin.get('/admin/bin')[1]]

    def test_the_numbers(self):
        self.drop(2, 'noor')
        got = self.robin.get('/admin/storage')[1]
        self.assertEqual({p['name']: p['bytes'] for p in got['people']}, {'Robin': 340, 'Noor': 351, 'Sam': 350, 'Finn': 0})
        self.assertEqual((sum(p['bytes'] for p in got['people']), got['bin'], got['saved']), (900 + 101 + 40, {'bytes': 500, 'videos': 1}, 1800 + 101))
        self.assertTrue(0 < got['free'] <= got['total'])
        self.assertEqual(set(got), {'free', 'total', 'days_until_full', 'people', 'bin', 'saved', 'several'})

    def test_no_name_next_to_a_title(self):
        self.drop(2, 'noor')
        got = self.robin.get('/admin/storage')[1]
        self.assertEqual([(v['id'], v['people']) for v in got['several']], [('all', 3), ('two', 2)])
        for video in (*got['several'], *self.robin.get('/admin/bin')[1]):
            self.assertLessEqual(set(video), {'id', 'title', 'channel', 'size', 'people', 'goes'})
            self.assertFalse(re.search('Robin|Noor|Sam|Finn', json.dumps(video)))

    def test_only_admins(self):
        self.drop(2, 'noor')
        self.assertEqual([self.noor.get('/admin/storage')[0], self.noor.get('/admin/bin')[0], self.noor.post('/admin/bin/noor')[0], self.noor.ask('DELETE', '/admin/bin')[0], self.noor.get('/admin/videos/noor/thumb')[0]], [403] * 5)
        self.assertEqual(self.inside(), ['noor'])

    def test_taking_it_out(self):
        self.drop(2, 'noor')
        self.assertEqual(self.robin.post('/admin/bin/noor')[0], 200)
        self.assertEqual((library.line(self.conn, 1, 'noor')['state'], library.line(self.conn, 1, 'noor')['channel'], library.line(self.conn, 2, 'noor')['state'], self.inside()), ('active', 'uncategorized', 'removed', []))
        for vid in ('noor', 'two', 'nothing'):  # not in the bin: as if it was not there, whoever has it
            with self.subTest(vid):
                self.assertEqual(self.robin.post(f'/admin/bin/{vid}'), (404, {'error': 'This video is not in the bin any more.'}))
        self.assertIsNone(library.line(self.conn, 1, 'two'))
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM downloads').fetchone()[0], 0)
        # Under its channel, for whoever follows that.
        kit.follow({'id': 'UCa', 'name': 'Channel A'}); self.drop(1, 'robin'); self.robin.post('/admin/bin/robin')
        self.assertEqual(library.line(self.conn, 1, 'robin')['channel'], 'UCa')

    def test_deleting_now_leaves_what_is_being_watched(self):
        self.drop(2, 'noor'); self.drop(1, 'robin')
        with mock.patch.object(backend, '_in_use', lambda vid: vid == 'robin'):
            self.assertEqual(self.robin.ask('DELETE', '/admin/bin/robin'), (200, {'ok': True, 'deleted': 0, 'left': 2}))
            self.assertEqual(self.robin.ask('DELETE', '/admin/bin'), (200, {'ok': True, 'deleted': 1, 'left': 1}))
        self.assertEqual(self.inside(), ['robin'])
        self.assertEqual(self.robin.ask('DELETE', '/admin/bin/robin')[1], {'ok': True, 'deleted': 1, 'left': 0})
        self.assertEqual([self.robin.ask('DELETE', f'/admin/bin/{vid}')[0] for vid in ('robin', 'two')], [404, 404])
        self.assertEqual([self.conn.execute('SELECT file_path FROM videos WHERE id = ?', (v,)).fetchone()[0] != '' for v in ('robin', 'noor', 'two', 'all')], [False, False, True, True])

    def test_pictures_only_of_what_the_page_shows(self):
        self.drop(2, 'noor')
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        kit.video(self.conn, 'sam', 3)
        for vid in ('all', 'noor', 'sam'):
            (backend.THUMBS_DIR / f'{vid}.jpg').write_bytes(b'picture')
        look = lambda vid: self.robin.get(f'/admin/videos/{vid}/thumb')[0]  # noqa: E731
        self.assertEqual([look(vid) for vid in ('all', 'noor', 'sam', 'nothing')], [200, 200, 404, 404])


class EverybodysDownloadsTests(OneOfThem):
    """What waits, for everybody: how many want it, and never who."""

    def setUp(self):
        super().setUp()
        self.addCleanup(backend.active_downloads.clear); self.addCleanup(backend.cancelled_downloads.clear)
        for person in (2, 3):
            following.follow(self.conn, person, {'id': 'UCa', 'name': 'Channel A'})
        for person, vids in ((2, ('ours', 'hers')), (3, ('ours',)), (1, ('mine',))):
            for vid in vids:
                downloads.want(self.conn, person, {'id': vid, 'title': f'Video {vid}', 'duration': 60}, following.singles(self.conn, person)['id'])

    def list(self, who=None):
        return {r['video_id']: r for r in (who or self.robin).get('/admin/downloads')[1]['queue']}

    def wanted(self, vid):
        return library.wanted_by(self.conn, vid)

    def do(self, vid, **what):
        return self.robin.put(f'/admin/downloads/{vid}', what)[0]

    def test_all_of_it_without_names(self):
        self.assertEqual({vid: r['people'] for vid, r in self.list().items()}, {'ours': 2, 'hers': 1, 'mine': 1})
        said = json.dumps(self.robin.get('/admin/downloads')[1])
        self.assertFalse(re.search('Robin|Noor|Sam|Finn|"person"', said))
        self.assertEqual((self.robin.get('/admin/downloads')[1]['max_attempts'], self.list()['ours']['waiting_reason']), (downloads.TRIES, 'Queued'))

    def test_a_member_does_not_hear_that_others_want_it(self):
        self.robin.put('/admin/settings', {'downloads_paused': True})
        rows = self.noor.get('/downloads/queue')[1]['queue']
        self.assertEqual(({r['video_id'] for r in rows}, [r for r in rows if 'people' in r]), ({'ours', 'hers'}, []))

    def test_what_runs_stands_there_too(self):
        job = backend._next_download()
        self.assertEqual((job['video_id'], self.list()['ours']['state'], self.list()['ours']['waiting_reason']), ('ours', 'downloading', 'Downloading now'))

    def test_one_stops_and_the_other_still_gets_it(self):
        backend._next_download()
        self.noor.ask('DELETE', '/downloads/queue/ours')
        self.assertEqual((self.wanted('ours'), self.list()['ours']['people'], backend.cancelled_downloads), ([3], 1, {}))

    def test_an_admin_stops_it_for_everybody(self):
        backend._next_download()
        self.assertEqual(self.robin.ask('DELETE', '/admin/downloads/ours'), (200, {'ok': True}))
        self.assertEqual((self.wanted('ours'), list(backend.cancelled_downloads), set(self.list())), ([], ['ours'], {'hers', 'mine'}))
        self.assertEqual(self.robin.ask('DELETE', '/admin/downloads/hers')[0], 200)
        self.assertEqual((list(backend.cancelled_downloads), set(self.list())), (['ours'], {'mine'}))
        self.assertEqual([self.robin.ask('DELETE', f'/admin/downloads/{vid}')[0] for vid in ('ours', 'nothing')], [404, 404])

    def test_a_card_that_was_deleted_is_one_again(self):
        kit.video(self.conn, 'old', 2); library.remove(self.conn, 2, ['old']); library.settle(self.conn)
        library.remove_for_all(self.conn, 'old'); self.conn.execute("UPDATE videos SET file_path = '' WHERE id = 'old'"); self.conn.commit()
        downloads.want(self.conn, 2, {'id': 'old', 'title': 'Old'}, 'uncategorized')
        self.assertEqual(self.wanted('old'), [2])
        self.robin.ask('DELETE', '/admin/downloads/old')
        self.assertEqual(library.line(self.conn, 2, 'old')['state'], 'removed')

    def test_first_again_and_how_urgent(self):
        downloads.put_off(self.conn, 'hers', 'HTTP Error 429')
        self.assertEqual(self.do('hers', do='first'), 200)
        self.assertEqual((downloads.due(self.conn)['video_id'], self.list()['hers']['attempts']), ('hers', 1))
        self.assertEqual((self.do('hers', do='again'), self.list()['hers']['attempts']), (200, 0))
        self.assertEqual((self.do('ours', priority=100), downloads.due(self.conn)['video_id'], self.do('ours', priority=5000), self.list()['ours']['priority']), (200, 'ours', 200, 100))
        self.assertEqual((self.do('hers'), self.do('hers', do='dance'), self.do('hers', priority='high'), self.do('nothing', do='first')), (400, 400, 400, 404))
        backend._next_download()
        self.assertEqual(self.robin.put('/admin/downloads/ours', {'do': 'first'}), (409, {'error': 'This is being downloaded already.'}))

    def test_all_again(self):
        for vid in ('ours', 'hers', 'mine'):
            downloads.put_off(self.conn, vid, 'HTTP Error 429')
        self.assertEqual(self.robin.put('/admin/downloads', {'do': 'again'}), (200, {'ok': True, 'queued': 3}))
        self.assertEqual({r['attempts'] for r in self.list().values()}, {0})

    def test_nobody_has_room(self):
        kit.video(self.conn, 'big', 2, size=2 * 1024 ** 3)
        self.change(2, space_gb=1)
        self.assertEqual((self.list()['hers']['waiting_reason'], self.list()['ours']['waiting_reason']), ('Nobody has room', 'Queued'))

    def test_only_admins(self):
        self.assertEqual([self.noor.get('/admin/downloads')[0], self.noor.put('/admin/downloads', {'do': 'again'})[0], self.noor.put('/admin/downloads/ours', {'do': 'first'})[0], self.noor.ask('DELETE', '/admin/downloads/ours')[0]], [403] * 4)
        self.assertEqual(self.wanted('ours'), [2, 3])


class OneOfThemTests(OneOfThem):
    def test_what_an_admin_decides(self):
        status, noor = self.change(2, space_gb=25, quality='1080', asks=True)
        self.assertEqual((status, noor), (200, self.row(2)))
        self.assertEqual((noor['space']['most'], noor['quality'], noor['asks'], noor['role']), (25, '1080', True, 'member'))
        self.change(2, quality='')
        self.assertEqual((self.row(2)['quality'], self.row(2)['space']['most']), ('', 25))
        for what in ({'role': 'child'}, {'role': None}, {'space_gb': -1}, {'space_gb': '5'}, {'quality': 'best'}, {'quality': None}):
            with self.subTest(what):
                self.assertEqual(self.change(2, **what)[0], 400)
        self.assertEqual(self.robin.put('/admin/people/2', ['x'])[0], 400)
        self.assertEqual([self.change(9, asks=True)[0], self.delete('9')[0], self.delete('9/pin')[0], self.delete('9/devices')[0], self.robin.post('/admin/people/9/password')[0]], [404] * 5)
        self.assertEqual((self.row(2)['quality'], self.row(2)['space']['most'], self.row(2)['asks']), ('', 25, True))

    def test_what_is_waiting_starts_when_there_is_room(self):
        with mock.patch.object(backend, '_wake') as wake:
            self.change(2, space_gb=0)
        wake.assert_called()

    def test_noor_hears_of_a_lower_quality(self):
        topics = lambda: self.noor.get('/changes')[1]['topics']  # noqa: E731
        before = topics(); self.change(2, quality='480')
        self.assertNotEqual(topics()['settings'], before['settings'])
        self.assertEqual(self.noor.get('/settings')[1]['highest_quality'], '480')
        self.change(1, quality='1080')
        self.assertEqual((self.robin.get('/settings')[1]['highest_quality'], self.robin.get('/admin/settings')[1]['highest_quality']), ('1080', ''))

    def test_another_admin_page_hears_of_the_settings_of_the_server(self):
        self.change(1, quality='1080')
        settings_of = lambda: self.robin.get('/changes')[1]['topics']['settings']  # noqa: E731
        for change in ({'check_interval': 45}, {'highest_quality': '1440'}):  # the second one changes nothing for Robin
            with self.subTest(change):
                before = settings_of(); self.robin.put('/admin/settings', change)
                self.assertNotEqual(settings_of(), before)

    def test_the_last_admin_stays(self):
        # Another one who has no password can not take over.
        self.change(3, role='admin'); self.conn.execute("UPDATE people SET password = '' WHERE id = 3"); self.conn.commit()
        with self.assertRaises(people.LastAdmin):
            people.change(self.conn, 1, role='member')
        self.assertEqual((self.row(1)['role'], people.can_sign_in_admins(self.conn)), ('admin', 1))
        self.change(2, role='admin')
        self.assertEqual((people.can_sign_in_admins(self.conn), self.noor.put('/admin/people/1', {'role': 'member'})[0], people.first_admin(self.conn)), (2, 200, 3))
        self.assertEqual(self.robin.get('/admin/people'), (403, {'error': 'This is for admins.'}))
        self.assertEqual((self.noor.put('/admin/people/2', {'role': 'member'}), people.card(self.conn, 2)['role']), (ALWAYS, 'admin'))

    def test_the_first_admin_does_not_make_themselves_a_member(self):
        self.assertEqual((self.change(1, role='member'), self.row(1)['role']), (FIRST, 'admin'))
        self.change(2, role='admin')  # another one changes nothing about it
        self.assertEqual((self.change(1, role='member', space_gb=5), self.row(1)['role'], self.row(1)['space']['most']), (FIRST, 'admin', 0))
        self.assertEqual((self.change(1, role='admin', space_gb=5)[0], self.row(1)['space']['most']), (200, 5))
        self.assertEqual([p['id'] for p in self.robin.get('/admin/people')[1] if p['first']], [1])
        self.assertEqual((self.noor.put('/admin/people/2', {'role': 'member'})[0], self.row(2)['role']), (200, 'member'))  # who came later may

    def test_who_is_an_admin_for_the_longest_time(self):
        self.change(2, role='admin'); self.change(3, role='admin'); self.change(2, role='admin')
        self.noor.put('/admin/people/1', {'role': 'member'})
        self.assertEqual(people.first_admin(self.conn), 2)
        self.noor.put('/admin/people/1', {'role': 'admin'}); self.robin.put('/admin/people/2', {'role': 'member'})
        self.assertEqual(people.first_admin(self.conn), 3)

    def test_nothing_of_this_for_oneself(self):
        self.change(2, role='admin')
        for ask in (self.delete('1'), self.delete('1/pin'), self.delete('1/devices'), self.robin.post('/admin/people/1/password')):
            self.assertEqual(ask, (409, {'error': 'This is for other people. Yours is under Settings, You.'}))
        self.assertEqual((self.robin.get('/me')[0], self.row(1)['devices']), (200, 1))

    def test_the_role_is_gone_at_once(self):
        self.change(2, role='admin')
        self.assertEqual((self.noor.get('/admin/people')[0], self.noor.get('/me')[1]['role']), (200, 'admin'))
        before = self.noor.get('/changes')[1]['topics']['me']
        self.change(2, role='member')
        self.assertEqual([self.noor.get('/admin/people')[0], self.noor.put('/admin/settings', {'max_concurrent': 3})[0], self.noor.get('/feed')[0]], [403, 403, 200])
        self.assertNotEqual(self.noor.get('/changes')[1]['topics']['me'], before)
        self.assertEqual([self.noor.put('/admin/people/2', {'role': 'admin'})[0], self.delete('3', self.noor)[0]], [403, 403])

    def test_a_new_password_ends_the_old_devices(self):
        with self.assertLogs(level=logging.DEBUG) as log:
            logging.getLogger().debug('something')
            status, new = self.robin.post('/admin/people/2/password')
        self.assertEqual((status, sorted(new), new['person'], new['name']), (200, ['name', 'ok', 'password', 'person'], 2, 'Noor'))
        self.assertRegex(new['password'], r'^[a-z]+-[a-z]+-\d\d-[a-z]+$')
        self.assertEqual((self.noor.get('/feed')[0], self.noor.door()['at'], self.row(2)['devices']), (401, 'sign-in', 0))
        self.assertEqual([self.noor.sign_in('Noor', NOOR)[0], self.noor.sign_in('Noor', new['password'])[0]], [403, 200])
        self.assertNotIn(new['password'], '\n'.join(log.output) + str(self.robin.get('/admin/people')) + ''.join(self.conn.iterdump()))

    def test_taking_the_pin_away_and_signing_out(self):
        signing.set_pin(self.conn, 2, '1234')
        self.assertEqual((self.row(2)['pin'], self.delete('2/pin'), self.row(2)['pin'], self.noor.get('/me')[1]['pin']), (True, (200, {'ok': True}), False, 0))
        # Robin's own sign-in on the tablet that both of them use stays.
        self.noor.sign_in('Robin', ROBIN)
        self.assertEqual((self.delete('2/devices'), self.row(2)['devices'], self.row(1)['devices']), ((200, {'ok': True}), 0, 2))
        self.assertEqual((self.noor.get('/me')[1]['name'], self.noor.door()['shared']), ('Robin', False))


class RemovedTests(OneOfThem):
    """Somebody goes, and what only they had with them."""

    def test_nothing_of_a_removed_person_is_left(self):
        c, day = self.conn, kit.ago(days=1)
        with_person = [(t, r['from']) for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall() for r in c.execute(f'PRAGMA foreign_key_list("{t}")') if r['table'] == 'people']
        following.follow(c, 2, {'id': 'UCa', 'name': 'Channel A'}); kit.video(c, 'a' * 11, 2)
        with c:
            c.execute("INSERT INTO tags (id, person, name) VALUES (1, 2, 'Tea')"); c.execute("INSERT INTO rules (person, pattern) VALUES (2, 'tea')")
            c.execute("INSERT INTO playlists (id, person, name) VALUES ('p', 2, 'Tea')"); c.execute("INSERT INTO playlist_videos (playlist_id, video_id) VALUES ('p', ?)", ('a' * 11,))
            c.execute("INSERT INTO requests (person, kind, subject, made, answered_by) VALUES (2, 'channel', 'UCb', ?, 2)", (day,)); c.execute("INSERT INTO activity_log (person, message) VALUES (2, 'x')")
            c.execute('UPDATE library SET sent_by = 2'); c.execute('UPDATE devices SET always = 2'); c.execute('INSERT INTO guardians (child, person) VALUES (2, 2)')
        watching.saw(c, 2, 'a' * 11); kit.film(c, 1, 'a' * 11); filmkids.give(c, 2, 1, True)
        for table, column in with_person:  # the rest: one line each, so none is forgotten here
            if not c.execute(f'SELECT 1 FROM {table} WHERE {column} = 2').fetchone():
                needs = {r['name']: day if 'date' in r['name'] or r['name'].endswith('_at') else ('a' * 11 if 'video' in r['name'] else 1) for r in c.execute(f'PRAGMA table_info({table})') if r['notnull'] and r['dflt_value'] is None and not r['pk'] or r['pk'] and r['type'] == 'TEXT'}
                kit.fill(c, table, {**needs, column: 2}); c.commit()
        (backend.DATA_DIR / 'faces').mkdir(); (backend.DATA_DIR / 'faces/2.jpg').write_bytes(b'photo')
        self.assertEqual([t for t, column in with_person if not c.execute(f'SELECT 1 FROM {t} WHERE {column} = 2').fetchone()], [])
        self.assertEqual(self.delete('2'), (200, {'ok': True}))
        self.assertEqual([t for t, column in with_person if c.execute(f'SELECT 1 FROM {t} WHERE {column} = 2').fetchone()], [])
        self.assertEqual((c.execute('PRAGMA foreign_key_check').fetchall(), self.count('playlist_videos'), self.count('devices'), faces.find(backend.DATA_DIR, 2)), ([], 0, 1, None))
        self.assertEqual((self.noor.get('/feed'), self.noor.sign_in('Noor', NOOR)[0], sorted(p['name'] for p in self.robin.get('/admin/people')[1])), ((401, {'error': 'Sign in first.', 'door': 'sign-in'}), 403, ['Finn', 'Robin', 'Sam']))
        # The number is not given to somebody else, whose page a browser could still show.
        self.assertGreater(self.robin.post('/admin/people', {**SAM, 'name': 'Noor'})[1]['person'], 4)

    def test_what_nobody_else_has_goes_to_the_bin(self):
        people.save_server(self.conn, {'bin_days': 7})
        for vid, who in (('a' * 11, (2,)), ('b' * 11, (2, 3)), ('c' * 11, (2,))):
            for person in who:
                kit.video(self.conn, vid, person, size=1000)
        library.reject(self.conn, 2, ['c' * 11])
        self.assertEqual([self.row(p)['only'] for p in (1, 2, 3)], [0, 2000, 0])
        self.delete('2')
        bin_ = {v: bool(library.facts(self.conn, v)['bin_since']) for v in ('a' * 11, 'b' * 11, 'c' * 11)}
        self.assertEqual(bin_, {'a' * 11: True, 'b' * 11: False, 'c' * 11: True})
        self.assertTrue((backend.DOWNLOADS_DIR / f'Channel A/{"a" * 11}.mp4').exists())
        self.assertEqual([self.row(p)['only'] for p in (1, 3)], [0, 1000])
        self.robin.put('/admin/settings', {'bin_days': 0}); backend._tidy()
        self.assertEqual(sorted(p.stem[0] for p in backend.DOWNLOADS_DIR.rglob('*.mp4')), ['b'])

    def test_removed_while_watching_and_downloading(self):
        for vid in ('a' * 11, 'b' * 11):
            kit.video(self.conn, vid, 2)
        self.noor.put(f'/progress/{"a" * 11}', {'time': 60})
        self.assertEqual(watching.open_now(self.conn, 2), ['a' * 11])
        kit.want({'id': 'd' * 11, 'title': 'D'}, 'uncategorized', 10, person=2)
        for person in (2, 3):
            kit.want({'id': 'e' * 11, 'title': 'E'}, 'uncategorized', 10, person=person)
        kit.want({'id': 'f' * 11, 'title': 'F'}, 'uncategorized', 10, person=2)
        with self.conn:
            self.conn.execute("UPDATE downloads SET state = 'downloading' WHERE video_id IN (?, ?)", ('d' * 11, 'e' * 11))
        running = {v: {'status': 'downloading'} for v in ('d' * 11, 'e' * 11)}
        with mock.patch.dict(backend.active_downloads, running, clear=True), mock.patch.dict(backend.cancelled_downloads, {}, clear=True):
            self.assertEqual(self.delete('2')[0], 200)
            self.assertEqual(list(backend.cancelled_downloads), ['d' * 11])
        self.assertEqual(([r['video_id'] for r in downloads.rows(self.conn)], library.wanted_by(self.conn, 'e' * 11)), (['e' * 11], [3]))
        # What was being watched is left until later, the rest is gone at once: nothing says that the bin keeps it.
        self.assertEqual(sorted(p.stem[0] for p in backend.DOWNLOADS_DIR.rglob('*.mp4')), ['a'])
        self.assertEqual(self.noor.put(f'/progress/{"a" * 11}', {'time': 70})[0], 401)
        backend._tidy()
        self.assertEqual(list(backend.DOWNLOADS_DIR.rglob('*.mp4')), [])

    def test_removed_during_a_check(self):
        """YouTube takes seconds to answer. The others still get what it says."""
        for person in (2, 3):
            following.follow(self.conn, person, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/channel/UCa', 'download_mode': 'all'})
        looks = mock.Mock()

        def answer(url, most):
            self.assertEqual(self.delete('2')[0], 200)
            return [{'id': 'a' * 11, 'title': 'A', 'duration': 300, 'url': '', 'thumbnail': '', 'upload_date': '20261201'}], ''
        ch = following.to_check(self.conn, 'UCa')[0]
        with mock.patch.object(backend, 'fetch_channel_videos', answer), mock.patch.object(backend.checking, 'choose', lambda wish, mine, *_: mock.Mock(take=mine, never=[], done=False)):
            self.assertEqual(backend._check_channel(ch, {}, looks), 'new')
        self.assertEqual((library.wanted_by(self.conn, 'a' * 11), self.count('people')), ([3], 3))

    def test_back_to_one_and_off(self):
        """As it was before: nothing waits in a bin that no page shows, and no limit stays that nobody can change."""
        people.save_server(self.conn, {'bin_days': 7, 'highest_quality': '720', 'take_turns': False})
        self.change(1, space_gb=5, quality='720')
        kit.video(self.conn, 'a' * 11, 2)
        for person in (2, 3, 4):
            self.assertEqual(self.delete(str(person))[0], 200)
        self.assertTrue(library.facts(self.conn, 'a' * 11)['bin_since'])
        self.assertEqual(self.robin.ask('DELETE', '/several')[0], 200)
        s = people.server_settings(self.conn)
        self.assertEqual((s['bin_days'], s['highest_quality'], s['take_turns'], access.on(self.conn)), (0, '', False, False))
        self.assertEqual((library.room(self.conn, 1)['most'], people.highest(self.conn, 1)), (0, ''))
        backend._tidy()
        self.assertEqual((library.facts(self.conn, 'a' * 11), Browser().get('/feed')[0]), (None, 200))


if __name__ == '__main__':
    unittest.main()
