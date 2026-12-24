"""What only an admin decides: how long a video may be, whether Shorts come, and checking for new videos by hand."""
import json
import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import following
import kit
import library
import people
import schema
from test_admin import OneOfThem
from test_door import Browser

backend = kit.backend


class ForAdminsTests(OneOfThem):
    def setUp(self):
        super().setUp()
        self.id = people.by_name(self.conn, 'Noor')

    def test_one_choice_for_everybody(self):
        self.assertEqual(self.robin.put('/admin/settings', {'max_video_duration': 90, 'skip_shorts': False})[0], 200)
        for person in (1, self.id):
            s = people.settings(self.conn, person); self.assertEqual((s['max_video_duration'], s['skip_shorts']), (90, False))
        self.assertEqual(self.noor.put('/settings', {'max_video_duration': 0, 'skip_shorts': True, 'autoplay': False})[1]['autoplay'], False); self.assertEqual(people.settings(self.conn, self.id)['max_video_duration'], 90)
        self.assertEqual((self.noor.get('/settings')[1]['max_video_duration'], self.noor.put('/admin/settings', {'max_video_duration': 0})[0]), (90, 403))

    def test_more_minutes_count_for_everybody(self):
        for person, vid in ((1, 'mine'), (self.id, 'hers')):
            library.skip(self.conn, person, vid, 'UCa', 'longer than 60 min (90 min)')
        self.conn.commit(); self.robin.put('/admin/settings', {'max_video_duration': 0}); self.assertEqual([library.skipped(self.conn, p) for p in (1, self.id)], [[], []])

    def test_the_limit_of_a_channel(self):
        for person in (1, self.id): following.follow(self.conn, person, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/channel/UCa'})
        self.assertEqual(self.noor.put('/channels/UCa', {'max_video_duration': 10}), (403, {'error': 'This is for admins.'})); self.assertEqual(self.noor.put('/channels/UCa', {'max_video_duration': None, 'keep_last_n': 3})[0], 200)
        self.assertEqual(self.robin.put('/channels/UCa', {'max_video_duration': 10})[0], 200); self.assertEqual([following.channel(self.conn, p, 'UCa')['max_video_duration'] for p in (1, self.id)], [10, None])

    def test_checking_by_hand(self):
        following.follow(self.conn, self.id, {'id': 'UCa', 'name': 'Channel A'}); following.follow(self.conn, 1, {'id': 'UCa'})
        with mock.patch.object(backend, 'check_for_new_videos'), mock.patch.object(backend, '_start_check') as start:
            self.assertEqual([self.noor.post(p)[0] for p in ('/check-now', '/channels/UCa/check')], [403, 403]); self.assertEqual([self.robin.post(p)[0] for p in ('/check-now', '/channels/UCa/check')], [200, 200])
            self.assertEqual(start.call_count, 1)


class AllVideosTests(OneOfThem):
    """Only an admin can have all videos of a channel fetched."""

    def setUp(self):
        super().setUp()
        self.id = people.by_name(self.conn, 'Noor')
        for name, fake in (('get_channel_info', lambda url: {'id': 'UC' + url[-5:], 'name': url[-5:], 'url': url}), ('_start_check', mock.Mock())):
            patch = mock.patch.object(backend, name, fake); patch.start(); self.addCleanup(patch.stop)

    def mode(self, person, cid):
        c = following.channel(self.conn, person, cid)
        return c['download_mode'], c['max_days_old']

    def test_when_a_channel_is_added(self):
        for who, person, sent, mode in ((self.robin, 1, {}, 'latest'), (self.robin, 1, {'download_mode': 'all', 'max_days_old': 30}, 'all'), (self.noor, self.id, {}, 'latest'), (self.noor, self.id, {'download_mode': 'all'}, 'latest')):
            with self.subTest(person=person, sent=sent):
                status, got = who.post('/channels', {'url': '@slowrails', **sent})
                self.assertEqual((status, got['download_mode']), (201, mode)); self.assertEqual(self.mode(person, 'UCrails'), (mode, sent.get('max_days_old', 0)))
                following.unfollow(self.conn, person, 'UCrails')

    def test_the_older_ones_of_one_that_is_here(self):
        following.follow(self.conn, 1, {'id': 'UCrails', 'name': 'Slow Rails'}); kit.video(self.conn, 'a1', channel_id='UCrails'); self.conn.commit()
        self.assertEqual(self.noor.post('/channels', {'url': '@slowrails', 'take': 'older'})[0], 201); self.assertEqual(self.mode(self.id, 'UCrails'), ('latest', 0))

    def test_afterwards(self):
        for person in (1, self.id): following.follow(self.conn, person, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/channel/UCa', 'download_mode': 'latest'})
        for wish in ({'download_mode': 'all'}, {'download_mode': 'all', 'max_days_old': 30}):
            self.assertEqual(self.noor.put('/channels/UCa', wish), (403, {'error': 'Only an admin can have all videos of a channel.'}))
        self.assertEqual((self.mode(self.id, 'UCa'), self.robin.put('/channels/UCa', {'download_mode': 'all'})[0], self.mode(1, 'UCa')), (('latest', 0), 200, ('all', 0)))

    def test_who_has_them_keeps_them(self):
        following.follow(self.conn, self.id, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/channel/UCa', 'download_mode': 'all', 'max_days_old': 30})
        self.assertEqual(self.noor.put('/channels/UCa', {'download_mode': 'all', 'max_days_old': 30, 'keep_last_n': 5})[0], 200); self.assertEqual(self.noor.put('/channels/UCa', {'max_days_old': 60})[0], 403)
        self.assertEqual((self.noor.put('/channels/UCa', {'max_days_old': 14})[0], self.mode(self.id, 'UCa')), (200, ('all', 14))); self.assertEqual((self.noor.put('/channels/UCa', {'download_mode': 'latest'})[0], self.noor.put('/channels/UCa', {'download_mode': 'all'})[0]), (200, 403))


class LoginScreenTests(OneOfThem):
    """A look for the page on which one signs in, the same on every device."""

    def look(self):
        return [Browser().get('/door')[1].get('look'), self.noor.get('/door')[1].get('look')]

    def test_the_theme_of_the_device_unless_an_admin_chooses(self):
        self.assertEqual(self.look(), [None, None])
        self.assertEqual(self.robin.put('/admin/settings', {'door_skin': 'expressive', 'door_theme': 'dark', 'door_accent': 'teal'})[0], 200)
        self.assertEqual(self.look(), [{'skin': 'expressive', 'theme': 'dark', 'accent': 'teal'}] * 2)
        self.robin.put('/admin/settings', {'door_skin': ''}); self.assertEqual(self.look(), [None, None])

    def test_only_what_there_is(self):
        self.robin.put('/admin/settings', {'door_skin': 'glass', 'door_theme': 'purple', 'door_accent': 'custom'}); self.assertEqual(self.look()[0], {'skin': 'glass', 'theme': 'auto', 'accent': 'violet'})
        self.robin.put('/admin/settings', {'door_skin': 'windows'}); self.assertEqual(self.look()[0]['skin'], 'glass')

    def test_not_for_a_member(self):
        self.assertEqual(self.noor.put('/admin/settings', {'door_skin': 'dot'})[0], 403); self.noor.put('/settings', {'door_skin': 'dot'}); self.assertEqual(self.look(), [None, None])


class MovingTests(unittest.TestCase):
    """From a library in which everybody had their own."""

    def move(self, of_the_server=None, **own):
        at = Path(tempfile.mkdtemp(prefix='untube-move11-')); self.addCleanup(shutil.rmtree, at, ignore_errors=True); path = kit.library_10(at / 'db.sqlite'); conn = sqlite3.connect(str(path), isolation_level=None); self.addCleanup(conn.close); conn.row_factory = sqlite3.Row
        for (person,) in conn.execute('SELECT id FROM people').fetchall(): conn.execute('UPDATE people SET settings = ? WHERE id = ?', (json.dumps({'autoplay': False, **own.get(f'p{person}', {})}), person))
        if of_the_server is not None: conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('settings', ?)", (of_the_server,))
        with schema.step(conn): schema.add(conn, 10)
        return conn

    def test_what_the_first_admin_had(self):
        conn = self.move('{"check_interval": 60}', p1={'skip_shorts': False, 'max_video_duration': 0}, p2={'skip_shorts': True, 'max_video_duration': 15})
        for person in (1, 2):
            s = people.settings(conn, person); self.assertEqual((s['skip_shorts'], s['max_video_duration'], s['check_interval'], s['autoplay']), (False, 0, 60, False))
        self.assertNotIn('max_video_duration', conn.execute('SELECT settings FROM people WHERE id = 2').fetchone()[0])

    def test_never_chosen(self):
        s = people.settings(self.move('{"max_video_duration": 45}'), 1); self.assertEqual((s['skip_shorts'], s['max_video_duration']), (True, 45))

    def test_settings_that_can_not_be_read(self):
        self.assertEqual(people.settings(self.move('{broken', p1={'max_video_duration': 20}), 1)['max_video_duration'], 20)


if __name__ == '__main__':
    unittest.main()
