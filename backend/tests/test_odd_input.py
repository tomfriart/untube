"""What no page of UnTube sends, such as a number where a text belongs. It is refused with a reason, and is never a fault of the server."""
import io
import json
import unittest
from unittest import mock

import access
import following
import kit
import playlists
import rules

HUGE, HALF, LONG = 10 ** 30, '\ud800', 'a' * 400


class OddInputTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)
        following.follow(self.conn, 1, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a', 'download_mode': 'latest'})
        self.list = playlists.make(self.conn, 1, 'For Sunday')['id']
        self.rule = rules.make_rule(self.conn, 1, name='Loud', pattern='loud', match_type='contains', field='title', action='reject')
        patch = mock.patch.object(kit.backend, 'fetch_video_stub', lambda vid, url=None: {'id': vid, 'title': vid, 'url': '', 'duration': 0, 'thumbnail': ''})
        patch.start(); self.addCleanup(patch.stop)

    def refused(self, client, method, path, *bodies):
        for body in bodies or (None,):
            with self.subTest(f'{method} {path[:60]} {str(body)[:40]!a}'):
                answer = client.open(path, method=method, **({} if body is None else {'json': body}))
                self.assertIn(answer.status_code, (400, 404))
                self.assertTrue(answer.status_code == 404 or answer.get_json()['error'])
                self.assertFalse(self.conn.in_transaction)

    def test_something_else_than_an_object(self):
        robin = kit.client('Robin', proved=True)
        for method, path in (('POST', '/api/downloads/oneoff'), ('PUT', '/api/channels/UCa'), ('PUT', '/api/channels/UCa/speed'), ('POST', '/api/library/reconcile'), ('POST', '/api/storage/cleanup'),
                             ('POST', '/api/playlists'), ('PUT', f'/api/playlists/{self.list}'), ('POST', f'/api/playlists/{self.list}/videos'), ('PUT', f'/api/playlists/{self.list}/reorder'),
                             ('POST', '/api/playlists/import'), ('POST', '/api/rules'), ('PUT', f'/api/rules/{self.rule}'), ('POST', '/api/tags'), ('PUT', '/api/admin/films')):
            self.refused(robin, method, path, 7, 'text', [1])
        self.assertEqual(following.channel(self.conn, 1, 'UCa')['playback_speed'], 1.0)

    def test_a_restore_without_a_backup(self):
        self.refused(kit.client('Robin', proved=True), 'POST', '/api/backups/restore', 7, [1], {'name': ['x']})

    def test_something_else_where_a_text_belongs(self):
        robin = kit.client('Robin', proved=True)
        self.refused(robin, 'POST', '/api/downloads/oneoff', {'url': 5}, {'url': ['x']})
        self.refused(robin, 'POST', '/api/playlists', {'name': [{}]}, {'name': 'A', 'description': {}}, {'name': HALF})
        self.refused(robin, 'PUT', f'/api/playlists/{self.list}', {'name': 5}, {'name': 'B', 'description': ['x']})
        self.refused(robin, 'POST', '/api/rules', {'name': 5, 'pattern': 'x'}, {'name': 'A', 'pattern': ['x']}, {'name': 'A', 'pattern': 'x', 'tag_id': HUGE})
        self.refused(robin, 'PUT', f'/api/rules/{self.rule}', {'name': {}}, {'pattern': 7})
        self.refused(robin, 'PUT', '/api/channels/UCa/speed', {'speed': 'fast'}, {'speed': []})
        self.refused(robin, 'POST', '/api/feed/watched', {'channel_id': [None]}, {'channel_id': HUGE})
        self.assertEqual([p['name'] for p in playlists.all_of(self.conn, 1, False)], ['For Sunday'])

    def test_something_else_where_a_row_of_videos_belongs(self):
        robin = kit.client('Robin', proved=True)
        self.refused(robin, 'POST', f'/api/playlists/{self.list}/videos', {'video_ids': 3}, {'video_ids': 'abc'}, {'video_ids': [{}]}, {'video_ids': [HALF]})
        self.refused(robin, 'PUT', f'/api/playlists/{self.list}/reorder', {'order': True}, {'order': [HUGE]}, {'order': [['x']]})
        self.refused(robin, 'POST', '/api/videos/download', {'video_ids': [1.5]}, {'video_ids': [HALF]}, {'video_ids': 'abc'})

    def test_numbers_and_names_that_can_not_be(self):
        robin = kit.client('Robin', proved=True)
        for path in (f'/api/children/{HUGE}', f'/api/people/{HUGE}/face', f'/api/films/title/{HUGE}', f'/api/videos/{LONG}/storyboard.jpg', f'/api/videos/{LONG}/thumb'):
            self.refused(robin, 'GET', path)
        self.refused(robin, 'DELETE', f'/api/admin/people/{HUGE}')
        self.refused(robin, 'PUT', f'/api/children/{self.who["Finn"]}/own/{HUGE}', {'name': 'Boats'})
        self.refused(kit.client('Finn'), 'POST', '/api/kids/playing', {'video': {}}, {'video': HUGE})

    def test_a_file_that_is_no_export(self):
        """Somebody picks another file than the one UnTube made."""
        robin, send = kit.client('Robin', proved=True), lambda what: robin.post('/api/import', data={'file': (io.BytesIO(json.dumps(what).encode()), 'x.json')})
        for what in ([1], 7, 'text', None, {'version': 1, 'channels': 5}, {'version': 1, 'channels': ['x']}, {'version': 1, 'watch_progress': [1]}, {'version': 1, 'watch_progress': {'a': 'b'}}):
            with self.subTest(what):
                said = send(what); self.assertEqual((said.status_code, bool(said.get_json()['error'])), (400, True))
        self.assertEqual(send({'version': 1, 'channels': None, 'watch_progress': {'a': 12.5}}).get_json(), {'ok': True, 'imported_channels': 0, 'imported_watch_progress': 1})

    def test_a_fault_of_untube_itself_stays_one(self):
        """Only what was sent is refused; the log must still say what is wrong with UnTube."""
        import sqlite3
        with mock.patch.object(access, 'person', side_effect=sqlite3.ProgrammingError('Cannot operate on a closed database.')), self.assertLogs(kit.backend.app.logger, 'ERROR'):
            kit.backend.app.testing = False
            self.assertEqual(kit.client('Robin').get('/api/tags').status_code, 500)


if __name__ == '__main__':
    unittest.main()
