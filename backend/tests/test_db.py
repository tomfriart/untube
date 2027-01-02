import contextlib
import io
import json
import os
import shutil
import time
import unittest
from pathlib import Path
from unittest import mock

import downloads
import following
import kit
import library
import people
import schema
from kit import BASE, backend


class DatabaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        backend.init_db()
        kit.follow({
            'id': 'test-channel', 'name': 'Test Channel',
            'url': 'https://www.youtube.com/@test', 'download_mode': 'latest',
        })

    def test_schema_has_current_columns(self):
        conn = backend._get_conn()
        self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], schema.VERSION)
        self.assertEqual(
            conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table' "
                         "AND name='activity_log'").fetchone()[0], 1)
        skipped = {r[1] for r in conn.execute('PRAGMA table_info(skipped_ids)')}
        retries = {r[1] for r in conn.execute('PRAGMA table_info(downloads)')}
        channels = {r[1] for r in conn.execute('PRAGMA table_info(channels)')}
        self.assertTrue({'reason', 'channel_id', 'created_at'} <= skipped)
        self.assertTrue({'state', 'started_at', 'priority'} <= retries)
        self.assertTrue({'last_checked', 'last_error', 'error_count', 'rate_limit_kbps', 'paused'} <= channels)

    def test_skipped_reason_roundtrip(self):
        self._skip('skip-test-1', 'longer than 90 min', 'test-channel')
        self.assertEqual(kit.skipped()['skip-test-1']['reason'], 'longer than 90 min')
        backend.app.test_client().delete('/api/skipped/skip-test-1', headers=self.H)
        self.assertNotIn('skip-test-1', kit.skipped())

    def test_channel_max_duration_roundtrip(self):
        try:
            for value, stored in ((30, 30), (0, 0), (-5, 0), (None, None), ('', None)):
                kit.change_channel('test-channel', {'max_video_duration': value})
                self.assertEqual(kit.channel('test-channel')['max_video_duration'], stored)
        finally:
            kit.change_channel('test-channel', {'max_video_duration': None})

    @staticmethod
    def _long_stub(vid, minutes):
        return {'id': vid, 'title': 'Long video', 'duration': minutes * 60,
                'url': f'https://www.youtube.com/watch?v={vid}'}

    def test_worker_skips_videos_longer_than_the_channel_limit(self):
        saved = kit.settings()
        kit.save_settings(dict(saved, max_video_duration=60, min_free_gb=0))
        kit.change_channel('test-channel', {'max_video_duration': 30})
        try:
            result = backend._download(kit.job(self._long_stub('durlimit001', 45), 'test-channel'))
            self.assertIsNone(result)
            row = kit.skipped()['durlimit001']
            self.assertEqual(row['reason'], 'longer than 30 min (45 min)')
            self.assertEqual(row['channel_id'], 'test-channel')
        finally:
            kit.change_channel('test-channel', {'max_video_duration': None})
            kit.forget('durlimit001')
            kit.save_settings(saved)

    def test_worker_allows_any_length_when_the_channel_has_no_limit(self):
        made = kit.youtube(self)
        saved = kit.settings()
        kit.save_settings(dict(saved, max_video_duration=10, min_free_gb=0))
        kit.change_channel('test-channel', {'max_video_duration': 0})
        try:
            backend._download(kit.job(self._long_stub('durlimit002', 45), 'test-channel'))
            self.assertEqual([vid for vid, _ in made], ['durlimit002'])
            self.assertNotIn('durlimit002', kit.skipped())
        finally:
            kit.change_channel('test-channel', {'max_video_duration': None})
            kit.forget('durlimit002')
            kit.save_settings(saved)

    def test_raising_a_channel_limit_unskips_only_that_channels_long_videos(self):
        kit.follow({'id': 'dur-other', 'name': 'Other',
                             'url': 'https://www.youtube.com/@durother'})
        client = backend.app.test_client()
        key = {'X-API-Key': 'testkey'}
        try:
            r = client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 30})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.get_json()['max_video_duration'], 30)
            self._skip('durskip0001', 'longer than 30 min (45 min)', 'test-channel')
            self._skip('durskip0002', 'longer than 60 min (90 min)', 'dur-other')
            downloads.skip(backend._get_conn(), 'durskip0003', 'members-only', 'test-channel')
            # A lower limit keeps the skips.
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 20})
            self.assertIn('durskip0001', kit.skipped())
            # No limit for this channel re-allows its long videos, and only those.
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 0})
            skipped = kit.skipped()
            self.assertNotIn('durskip0001', skipped)
            self.assertIn('durskip0002', skipped)
            self.assertIn('durskip0003', skipped)
        finally:
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': None})
            kit.forget('durskip0001', 'durskip0002', 'durskip0003')
            kit.remove_channel('dur-other')

    def test_invalid_channel_duration_is_rejected(self):
        r = backend.app.test_client().put('/api/channels/test-channel', headers={'X-API-Key': 'testkey'},
                                          json={'max_video_duration': 'long'})
        self.assertEqual(r.status_code, 400)
        self.assertIsNone(kit.channel('test-channel').get('max_video_duration'))

    def test_removing_the_global_limit_unskips_channels_without_their_own_limit(self):
        kit.follow({'id': 'dur-own', 'name': 'Own limit',
                             'url': 'https://www.youtube.com/@durown'})
        kit.change_channel('dur-own', {'max_video_duration': 30})
        client = backend.app.test_client()
        key = {'X-API-Key': 'testkey'}
        saved = kit.settings().get('max_video_duration', 60)
        try:
            client.put('/api/settings', headers=key, json={'max_video_duration': 60})
            self._skip('durskip0004', 'longer than 60 min (90 min)', 'test-channel')
            self._skip('durskip0005', 'longer than 30 min (45 min)', 'dur-own')
            client.put('/api/settings', headers=key, json={'max_video_duration': 0})
            skipped = kit.skipped()
            self.assertNotIn('durskip0004', skipped)  # 0 = no limit, so the global limit was raised
            self.assertIn('durskip0005', skipped)     # this channel's own limit did not change
        finally:
            client.put('/api/settings', headers=key, json={'max_video_duration': saved})
            kit.forget('durskip0004', 'durskip0005')
            kit.remove_channel('dur-own')

    def test_queue_priority_and_pause_controls(self):
        kit.want({'id': 'priority-test', 'title': 'Priority', 'url': 'u'}, 'test-channel', 100)
        self.assertEqual(kit.waiting('priority-test')['priority'], 100)
        client = backend.app.test_client()
        r = client.put('/api/downloads/queue/priority-test/priority',
                       headers={'X-API-Key': 'testkey'}, json={'priority': 50})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(kit.waiting('priority-test')['priority'], 50)
        self.assertEqual(client.post('/api/downloads/queue/priority-test/run', headers={'X-API-Key': 'testkey'}).status_code, 200)
        r = client.post('/api/downloads/pause', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(client.get('/api/downloads/queue').get_json()['paused'])
        r = client.post('/api/downloads/resume', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        self.assertFalse(client.get('/api/downloads/queue').get_json()['paused'])
        kit.forget('priority-test')

    def test_subtitle_upload_converts_srt(self):
        rel = 'Test/subtitle-test.mp4'
        path = backend.DOWNLOADS_DIR / rel
        kit.video(backend._get_conn(), 'subtest1234', channel_id='test-channel', channel_name='Test Channel', file_path=rel)
        srt = b'1\n00:00:01,000 --> 00:00:02,500\nHello\n\n'
        client = backend.app.test_client()
        r = client.post('/api/videos/subtest1234/subtitles',
                        headers={'X-API-Key': 'testkey'},
                        data={'file': (io.BytesIO(srt), 'test.srt'), 'lang': 'en'},
                        content_type='multipart/form-data')
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        v = kit.get_video('subtest1234')
        self.assertTrue(v['subtitle_path'].endswith('.en.vtt'))
        vtt = (backend.DOWNLOADS_DIR / v['subtitle_path']).read_text()
        self.assertTrue(vtt.startswith('WEBVTT'))
        self.assertIn('00:00:01.000 --> 00:00:02.500', vtt)
        kit.forget('subtest1234')
        path.unlink(missing_ok=True)
        (backend.DOWNLOADS_DIR / v['subtitle_path']).unlink(missing_ok=True)

    def test_subtitles_of_every_kind_by_hand(self):
        rel, client = 'Test/Kinds [kinds123456].mp4', backend.app.test_client()
        path = backend.DOWNLOADS_DIR / rel; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(b'0'); made = path.with_name('Kinds [kinds123456].nl.vtt')
        self.addCleanup(path.unlink, missing_ok=True); self.addCleanup(made.unlink, missing_ok=True)
        kit.video(backend._get_conn(), 'kinds123456', channel_id='test-channel', channel_name='Test Channel', file_path=rel); self.addCleanup(kit.forget, 'kinds123456')

        def send(data, name='x.srt'):
            made.unlink(missing_ok=True)
            r = client.post('/api/videos/kinds123456/subtitles', headers={'X-API-Key': 'testkey'}, data={'file': (io.BytesIO(data), name), 'lang': 'nl'}, content_type='multipart/form-data')
            return r.status_code, made.read_text(encoding='utf-8') if made.exists() else r.get_json()['error']
        said = '1\n00:00:01,000 --> 00:00:02,500\nCafé, één\n'; good = (200, 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nCafé, één\n')
        for how in ('utf-8', 'utf-8-sig', 'cp1252', 'utf-16'):
            with self.subTest(how):
                self.assertEqual(send(said.encode(how)), good); self.assertEqual(send(good[1].encode(how), 'x.vtt'), (200, good[1].strip()))
        for times in ('00:01,000 --> 00:02,500', '0:00:01,0 --> 0:00:02,5', '00:00:01.000 --> 00:00:02.500'):
            with self.subTest(times): self.assertEqual(send(said.replace('00:00:01,000 --> 00:00:02,500', times).encode()), good)
        self.assertEqual(send(b'00:01.000 --> 00:02.500 line:0\nhello', 'x.vtt'), (200, 'WEBVTT\n\n00:01.000 --> 00:02.500 line:0\nhello'))
        for nothing in (b'only words', said.encode('utf-16-le')[2:]): self.assertEqual(send(nothing), (400, 'There are no subtitles in this file'))
        self.assertEqual(send(b' \n'), (400, 'Subtitle file is empty'))

    def test_subtitle_tracks_list_and_serve(self):
        rel = 'Tracks/Track test [trk12345].mp4'
        path = backend.DOWNLOADS_DIR / rel
        stem = path.with_suffix('').name
        kit.video(backend._get_conn(), 'trk12345', channel_id='test-channel', channel_name='Test Channel', file_path=rel, subtitle_path=f'Tracks/{stem}.nl.vtt')
        (path.parent / f'{stem}.en.vtt').write_text('WEBVTT\n\nenglish')
        (path.parent / f'{stem}.nl.vtt').write_text('WEBVTT\n\ndutch')
        (path.parent / 'Other [zzz].fr.vtt').write_text('WEBVTT\n\nother')
        try:
            client = backend.app.test_client()
            r = client.get('/api/videos/trk12345/subtitles')
            self.assertEqual(r.status_code, 200)
            tracks = r.get_json()
            self.assertEqual([t['lang'] for t in tracks], ['nl', 'en'])
            self.assertTrue(tracks[0]['default'])
            r = client.get('/api/videos/trk12345/subtitles/en')
            self.assertEqual(r.status_code, 200)
            self.assertIn('english', r.get_data(as_text=True))
            r.close()
            self.assertEqual(client.get('/api/videos/trk12345/subtitles/fr').status_code, 404)
            self.assertEqual(client.get('/api/videos/nope/subtitles').get_json(), [])
        finally:
            kit.forget('trk12345')
            shutil.rmtree(path.parent, ignore_errors=True)

    def test_library_reconcile_and_retention(self):
        root = backend.DOWNLOADS_DIR / 'TestReconcile'
        root.mkdir(parents=True, exist_ok=True)
        self._video('missingtest', file_path='TestReconcile/missing.mp4')
        self._video('dupetest001', file_path='TestReconcile/dupe [dupetest001].mp4')
        original = root / 'dupe [dupetest001].mp4'
        copy = root / 'copy [dupetest001].mp4'
        original.write_bytes(b'x' * 100)
        copy.write_bytes(b'x' * 100)
        missing, untracked, duplicates = backend._scan_library_reconcile()
        self.assertTrue(any(m['id'] == 'missingtest' for m in missing))
        self.assertTrue(any(d['video_id'] == 'dupetest001' for d in duplicates))
        self.assertTrue(any(u['path'].endswith('copy [dupetest001].mp4') for u in untracked))

        client = backend.app.test_client()
        r = client.post('/api/library/reconcile', headers={'X-API-Key': 'testkey'},
                        json={'action': 'mark_missing_ghost'})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(kit.get_video('missingtest')['ghost'])
        r = client.post('/api/library/reconcile', headers={'X-API-Key': 'testkey'},
                        json={'action': 'delete_duplicates'})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(original.exists())
        self.assertFalse(copy.exists())

        old = root / 'old.mp4'
        new = root / 'new.mp4'
        old.write_bytes(b'x' * 100)
        new.write_bytes(b'x' * 100)
        if not kit.channel('retention-channel'):
            kit.follow({'id': 'retention-channel', 'name': 'Retention',
                                 'url': 'https://www.youtube.com/@retention',
                                 'download_mode': 'all'})
        self._video('retold00001', channel_id='retention-channel', file_path='TestReconcile/old.mp4', upload_date='20260101')
        self._video('retnew00002', channel_id='retention-channel', file_path='TestReconcile/new.mp4', upload_date='20260201')
        kit.change_channel('retention-channel', {'keep_last_n': 1})
        backend._enforce_channel_retention()
        self.assertFalse(old.exists())
        self.assertTrue(new.exists())
        self.assertTrue(kit.get_video('retold00001')['ghost'])
        self.assertFalse(kit.get_video('retnew00002')['ghost'])
        kit.change_channel('retention-channel', {'keep_last_n': 0})
        kit.remove_channel('retention-channel')
        kit.forget('missingtest', 'dupetest001', 'retold00001', 'retnew00002')
        shutil.rmtree(root, ignore_errors=True)

    def test_uncategorized_is_not_checked_as_channel(self):
        kit.follow({'id': 'uncategorized', 'name': 'Uncategorized', 'url': '',
                             'download_mode': 'all', 'enabled': 1})
        backend._record_channel_result('uncategorized', 'should be ignored')
        row = kit.channel('uncategorized')
        self.assertEqual(row['last_error'], '')
        self.assertEqual(row['error_count'], 0)
        client = backend.app.test_client()
        r = client.post('/api/channels/uncategorized/check',
                        headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 400)
        r = client.get('/api/channels/uncategorized/health')
        self.assertEqual(r.status_code, 400)

    def test_queue_and_playlist_helpers(self):
        self.assertEqual(backend.settings.clock('9:5'), '09:05')
        self.assertEqual(backend.settings.clock('bad', '07:00'), '07:00')
        self.assertTrue(backend._youtube_host_ok('https://youtu.be/abc'))
        self.assertFalse(backend._youtube_host_ok('https://example.com/watch?v=abc'))
        stub = backend._playlist_stub({
            'id': 'abcdefghijk', 'title': 'Test', 'url': 'abcdefghijk',
            'duration': 60,
        })
        self.assertTrue(stub['url'].startswith('https://www.youtube.com/watch?v='))
        self.assertEqual(stub['priority'], 10)
        row = {'state': 'queued', 'next_attempt': '', 'priority': 0, 'channel_on': 1, 'turn': ''}
        self.assertEqual(backend._waiting_reason(row, backend._why_all_wait({'downloads_paused': True}), ''), 'Downloads paused')

    def test_backup_validation(self):
        self.assertEqual(backend._validate_backup_db(backend.DB_PATH), '')
        bad = os.path.join(BASE, 'not-a-db.sqlite')
        with open(bad, 'wb') as f:
            f.write(b'not sqlite')
        self.assertTrue(backend._validate_backup_db(backend.Path(bad)))

    def test_permanent_error_is_not_queued(self):
        job = kit.job({'id': 'queue-test-2', 'title': 'Paid', 'url': 'u'}, 'test-channel')
        backend._try_later(job, kit.channel('test-channel'), 'members-only video')
        self.assertIsNone(kit.waiting('queue-test-2'))
        self.assertIn('queue-test-2', kit.skipped())

    def test_cookie_upload_is_private(self):
        client = backend.app.test_client()
        status = client.get('/api/settings/cookies').get_json()
        self.assertFalse(status['present'])
        data = {
            'file': (io.BytesIO(b'# Netscape HTTP Cookie File\n'
                                b'.youtube.com\tTRUE\t/\tTRUE\t0\tX\ty\n'),
                     'cookies.txt'),
        }
        r = client.post('/api/settings/cookies', headers={'X-API-Key': 'testkey'},
                        data=data, content_type='multipart/form-data')
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(backend._cookie_path().exists())
        self.assertEqual(oct(backend._cookie_path().stat().st_mode)[-3:], '600')
        r = client.delete('/api/settings/cookies', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)

    def test_health_endpoint(self):
        r = backend.app.test_client().get('/healthz')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.get_json()['ok'])

    def test_storage_status_route(self):
        r = backend.app.test_client().get('/api/storage/status')
        self.assertEqual(r.status_code, 200)
        body = r.get_json()
        self.assertIn('free_gb', body)
        self.assertIn('min_free_gb', body)

    def test_queue_and_skipped_routes(self):
        client = backend.app.test_client()
        self.assertEqual(client.get('/api/downloads/queue').status_code, 200)
        skipped = client.get('/api/skipped/details').get_json()
        self.assertTrue(isinstance(skipped, list))

    def test_addresses_of_version_1_are_gone(self):
        self._video('v1gone')
        client, H = backend.app.test_client(), {'X-API-Key': 'testkey'}
        for method, path in [('GET', p) for p in (
                '/api/videos', '/api/videos/v1gone', '/api/videos/rejected', '/api/videos/search?q=x', '/api/videos/v1gone/subtitle',
                '/api/videos/v1gone/tags', '/api/tags/1/videos', '/api/downloads', '/api/downloads/control', '/api/progress', '/api/progress/v1gone',
                '/api/continue', '/api/seen', '/api/new-counts', '/api/deleted', '/api/skipped', '/api/watch-later', '/api/playlists/p1/videos',
                '/api/channels/test-channel/speed')] + [('POST', '/api/videos/v1gone/tags'), ('DELETE', '/api/videos/v1gone/tags/1'), ('POST', '/api/watch-later/clear')]:
            with self.subTest(f'{method} {path}'):
                self.assertIn(client.open(path, method=method, headers=H, json={'tag_id': 1} if method == 'POST' else None).status_code, (404, 405))
        for method, path, body in (('PUT', '/api/progress/v1gone', {'time': 5}), ('POST', '/api/seen', {'video_id': 'v1gone'}),
                                   ('POST', '/api/watch-later', {'video_id': 'v1gone'}), ('DELETE', '/api/videos/v1gone', None)):
            with self.subTest(f'{method} {path}'):
                self.assertEqual(client.open(path, method=method, headers=H, json=body).status_code, 200)
        kit.forget('v1gone')

    def test_backup_route(self):
        client = backend.app.test_client()
        r = client.post('/api/backups', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        backups = client.get('/api/backups').get_json()
        self.assertTrue(any(b['name'] == r.get_json()['name'] for b in backups))

    def test_the_oldest_backup_can_be_put_back(self):
        conn = kit.empty_library(self)
        kit.save_settings({**kit.settings(), 'backup_keep': 2})
        kit.follow({'id': 'UCa', 'name': 'A'}); kit.video(conn, 'then', 1, channel_id='UCa')
        oldest = backend._backup_db('manual'); os.utime(oldest, (1, 1)); backend._backup_db('daily')
        kit.video(conn, 'now', 1, channel_id='UCa'); conn.commit()
        with mock.patch.object(backend.threading, 'Thread'), mock.patch.object(backend.scheduler, 'pause'):  # no restart here
            answer = backend.app.test_client().post('/api/backups/restore', headers=self.H, json={'name': oldest.name})
        self.assertEqual(answer.status_code, 200, answer.get_json())
        self.assertEqual([r[0] for r in backend.sqlite3.connect(str(backend.DB_PATH)).execute('SELECT id FROM videos')], ['then'])
        left = sorted(p.name for p in (backend.DATA_DIR / 'backups').glob('db-*.sqlite'))
        self.assertIn(oldest.name, left); self.assertIn(answer.get_json()['safety_backup'], left)

    def test_storage_cleanup_and_orphans(self):
        import time as _time
        root = backend.DOWNLOADS_DIR / 'TestCleanup'
        root.mkdir(parents=True, exist_ok=True)
        stale = root / 'old.part'
        stale.write_bytes(b'x' * 32)
        old = _time.time() - 30 * 86400
        os.utime(stale, (old, old))
        orphan = root / 'Unknown [aaaaaaaaaaa].mp4'
        orphan.write_bytes(b'x' * 32)

        client = backend.app.test_client()
        preview = client.get('/api/storage/cleanup').get_json()
        paths = {p['path'] for p in preview['parts']}
        self.assertIn('TestCleanup/old.part', paths)
        self.assertTrue(any(o['video_id'] == 'aaaaaaaaaaa' for o in preview['orphans']))

        r = client.post('/api/storage/cleanup', headers={'X-API-Key': 'testkey'},
                        json={'parts': True})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertFalse(stale.exists())
        self.assertTrue(orphan.exists())

        r = client.post('/api/storage/cleanup', headers={'X-API-Key': 'testkey'},
                        json={'orphans': True, 'confirm': True})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertFalse(orphan.exists())

    def test_view_mode_settings_roundtrip(self):
        client = backend.app.test_client()
        r = client.put('/api/settings', headers={'X-API-Key': 'testkey'},
                       json={'view_mode': 'list', 'thumbnail_size': 'small'})
        self.assertEqual(r.status_code, 200)
        s = client.get('/api/settings').get_json()
        self.assertEqual(s['view_mode'], 'list')
        self.assertEqual(s['thumbnail_size'], 'small')
        client.put('/api/settings', headers={'X-API-Key': 'testkey'},
                   json={'view_mode': 'grid', 'thumbnail_size': 'medium'})

    def test_player_settings_roundtrip(self):
        client = backend.app.test_client()
        original = client.get('/api/settings').get_json()
        try:
            r = client.put('/api/settings', headers={'X-API-Key': 'testkey'}, json={
                'show_subtitles': True,
                'playback_rate': 1.25,
                'sponsorblock_enabled': True,
                'sponsorblock_categories': ['sponsor', ' sponsor ', '', 'intro'],
            })
            self.assertEqual(r.status_code, 200)
            s = client.get('/api/settings').get_json()
            self.assertTrue(s['show_subtitles'])
            self.assertAlmostEqual(s['playback_rate'], 1.25)
            self.assertTrue(s['sponsorblock_enabled'])
            self.assertEqual(s['sponsorblock_categories'], 'sponsor,intro')
            self.assertEqual(s['sponsor_categories'], ['sponsor', 'intro'])
            self.assertTrue(s['skip_sponsors'])

            # Legacy keys still work and are mirrored to the canonical keys.
            r = client.put('/api/settings', headers={'X-API-Key': 'testkey'}, json={
                'skip_sponsors': False,
                'sponsor_categories': 'sponsor,selfpromo',
                'playback_rate': 99,
            })
            self.assertEqual(r.status_code, 200)
            s = client.get('/api/settings').get_json()
            self.assertFalse(s['sponsorblock_enabled'])
            self.assertFalse(s['skip_sponsors'])
            self.assertEqual(s['sponsorblock_categories'], 'sponsor,selfpromo')
            self.assertEqual(s['playback_rate'], 3.0)
        finally:
            client.put('/api/settings', headers={'X-API-Key': 'testkey'}, json={
                'show_subtitles': original.get('show_subtitles', False),
                'playback_rate': original.get('playback_rate', 1.0),
                'sponsorblock_enabled': original.get('sponsorblock_enabled', False),
                'sponsorblock_categories': original.get('sponsorblock_categories', 'sponsor,selfpromo,interaction'),
            })

    def test_status_and_activity_routes(self):
        backend.log_activity(None, 'success', 'test', 'Activity test', {'ok': True})
        client = backend.app.test_client()
        status = client.get('/api/status')
        self.assertEqual(status.status_code, 200)
        body = status.get_json()
        self.assertTrue(body['ok'])
        self.assertIn('channels', body)
        self.assertIn('downloads', body)
        self.assertIn('storage', body)
        self.assertIn('ytdlp', body)

        kit.follow({
            'id': 'paused-status-test', 'name': 'Paused Status Test',
            'url': 'https://www.youtube.com/@pausedstatus', 'enabled': 0,
        })
        try:
            status_body = client.get('/api/status').get_json()
            actual = [c for c in client.get('/api/channels').get_json()
                      if c['id'] != 'uncategorized']
            self.assertEqual(status_body['channels']['total'], len(actual))
            self.assertEqual(status_body['channels']['enabled'],
                             sum(1 for c in actual if c['enabled']))
            self.assertEqual(status_body['channels']['paused'],
                             sum(1 for c in actual if not c['enabled']))
            self.assertGreaterEqual(status_body['channels']['paused'], 1)
        finally:
            with backend._get_conn() as conn:
                conn.execute('DELETE FROM channels WHERE id = ?', ('paused-status-test',))

        version = client.get('/api/version')
        self.assertEqual(version.status_code, 200)
        self.assertIn('app', version.get_json())
        self.assertEqual(client.get('/metrics').status_code, 404)

        activity = client.get('/api/activity?limit=10&category=test')
        self.assertEqual(activity.status_code, 200)
        rows = activity.get_json()
        self.assertTrue(any(r['message'] == 'Activity test' for r in rows))
        self.assertEqual(next(r for r in rows if r['message'] == 'Activity test')['meta']['ok'], True)

    def test_failed_channel_check_schedules_retry(self):
        channel = kit.channel('test-channel')
        with mock.patch.object(backend.following, 'to_check', return_value=[{**channel, 'followers': [{'person': 1, 'wish': channel}]}]), \
             mock.patch.object(backend, 'fetch_channel_videos',
                               return_value=([], 'YouTube returned no channel data')), \
             mock.patch.object(backend, '_record_channel_result') as record, \
             mock.patch.object(backend, '_schedule_channel_retry') as schedule:
            backend.check_for_new_videos()
        record.assert_called_once()
        schedule.assert_called_once()
        ids, attempt = schedule.call_args.args
        self.assertEqual(ids, ['test-channel'])
        self.assertEqual(attempt, 1)

    def test_schedule_channel_retry_adds_job(self):
        fake_scheduler = mock.Mock()
        fake_scheduler.running = True
        fake_scheduler.get_job.return_value = None
        with mock.patch.object(backend, 'scheduler', fake_scheduler), \
             mock.patch.object(backend, 'log_activity'):
            backend._shutting_down.clear()
            backend._schedule_channel_retry(['b-channel', 'a-channel', 'b-channel'], 1)
        fake_scheduler.add_job.assert_called_once()
        kwargs = fake_scheduler.add_job.call_args.kwargs
        self.assertEqual(kwargs['args'], [None, ['a-channel', 'b-channel'], 1])
        self.assertEqual(kwargs['id'], 'chk-retry')

    def test_a_second_retry_takes_the_first_along(self):
        """Two checks with channels that failed: both lists have their turn, at the moment of the first."""
        from apscheduler.schedulers.background import BackgroundScheduler
        real = BackgroundScheduler(); real.start(paused=True); self.addCleanup(real.shutdown, wait=False)
        with mock.patch.object(backend, 'scheduler', real), mock.patch.object(backend, 'log_activity'):
            backend._shutting_down.clear()
            backend._schedule_channel_retry(['a', 'b'], 1); first = real.get_job('chk-retry').next_run_time
            backend._schedule_channel_retry(['c', 'b'], 2); [job] = real.get_jobs()
            self.assertEqual((list(job.args), job.next_run_time), ([None, ['a', 'b', 'c'], 1], first))
            real.remove_all_jobs(); backend._schedule_channel_retry(['z'], 2); backend._schedule_channel_retry(['y'], 1); [job] = real.get_jobs()
            self.assertEqual(list(job.args), [None, ['y', 'z'], 1]); self.assertLess(job.next_run_time - backend.datetime.now(backend.timezone.utc), backend.timedelta(minutes=16))

    def test_subtitle_seed_for_existing_videos(self):
        conn = backend._get_conn()
        self._video('seedtest123', file_path='Test/seedtest123.mp4')
        seeded = backend.seed_subtitle_jobs(limit=50)
        self.assertGreaterEqual(seeded, 1)
        job = conn.execute('SELECT * FROM subtitle_jobs WHERE video_id = ?',
                           ('seedtest123',)).fetchone()
        self.assertIsNotNone(job)
        self.assertIn('seedtest123', job['url'])
        with conn:
            conn.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', ('seedtest123',))
        kit.forget('seedtest123')


    # ── bug-fix pass 2026-12-06 ─────────────────────────────────────────
    def _video(self, vid, ghost=False, **kw):
        kit.video(backend._get_conn(), vid, state='removed' if ghost else 'active', file=False, **{
            'title': vid, 'channel_id': 'test-channel', 'channel_name': 'Test Channel', 'duration': 100, 'downloaded_at': kit.ago(), **kw})

    def _skip(self, vid, reason, cid):
        library.skip(backend._get_conn(), 1, vid, cid, reason)

    def test_an_answer_without_numbers_keeps_the_known_ones(self):
        self._video('meta-known', view_count=1200, like_count=30, description='All about trains')
        backend.update_video_metadata_fields('meta-known', 0, 0, '')
        kept = library.facts(backend._get_conn(), 'meta-known'); self.assertEqual((kept['view_count'], kept['like_count'], kept['description'], kept['metadata_updates']), (1200, 30, 'All about trains', 1))
        backend.update_video_metadata_fields('meta-known', 1300, 31, 'More about trains')
        now = library.facts(backend._get_conn(), 'meta-known'); self.assertEqual((now['view_count'], now['like_count'], now['description'], now['metadata_updates']), (1300, 31, 'More about trains', 2))

    def test_a_video_that_comes_back_keeps_its_links(self):
        self._video('upsert1', ghost=True)
        conn = backend._get_conn()
        with conn:
            conn.execute("INSERT INTO watch_later (person, video_id, bucket) VALUES (1, 'upsert1', 'today')")
        kit.want(self._stub('upsert1'), 'test-channel')
        downloads.arrive(conn, {'id': 'upsert1', 'title': 'renamed', 'channel_id': 'test-channel', 'file_path': 'x/upsert1.mp4', 'downloaded_at': kit.ago()})
        self.assertEqual(conn.execute(
            "SELECT COUNT(*) FROM watch_later WHERE video_id='upsert1'").fetchone()[0], 1)
        self.assertEqual((kit.get_video('upsert1')['title'], kit.get_video('upsert1')['ghost']), ('renamed', False))
        kit.forget('upsert1')

    def test_rejected_at_and_rejected_retention(self):
        self._video('rej1')
        conn = backend._get_conn()
        library.reject(conn, 1, ['rej1'])
        self.assertEqual(kit.get_video('rej1')['status'], 'rejected')
        self.assertAlmostEqual(kit.age(kit.line('rej1')['since']), 0, delta=5)
        # Just rejected: retention (1 day) must not delete it yet.
        s = kit.settings(); s['rejected_retention_days'] = 1; kit.save_settings(s)
        backend._auto_delete_rejected()
        self.assertEqual(kit.get_video('rej1')['ghost'], False)
        old = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=2)).isoformat()
        with conn:
            conn.execute("UPDATE library SET since=? WHERE video='rej1'", (old,))
        backend._auto_delete_rejected()
        self.assertTrue(kit.get_video('rej1')['ghost'])
        # Deleted ones leave the Rejected list.
        client = backend.app.test_client()
        ids = [v['id'] for v in client.get('/api/feed?list=rejected').get_json()['videos']]
        self.assertNotIn('rej1', ids)
        s['rejected_retention_days'] = 0; kit.save_settings(s)
        kit.forget('rej1')

    def test_smart_retention_uses_watched_and_protects_saved(self):
        conn = backend._get_conn()
        old = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=10)).isoformat()
        for vid in ('sr-watched', 'sr-saved', 'sr-unwatched'):
            self._video(vid)
        with conn:
            for vid in ('sr-watched', 'sr-saved'):
                conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (1,?,?,?)', (vid, 99, old))
            conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (1,?,?,?)', ('sr-unwatched', 20, old))
            conn.execute("INSERT INTO watch_later (person, video_id, bucket) VALUES (1, 'sr-saved', 'today')")
        s = kit.settings(); s['smart_retention_days'] = 5; kit.save_settings(s)
        with mock.patch.object(backend, 'log_activity'):
            backend._smart_retention()
        self.assertEqual({v: kit.state(v) for v in ('sr-watched', 'sr-saved', 'sr-unwatched')}, {'sr-watched': 'rejected', 'sr-saved': 'active', 'sr-unwatched': 'active'})
        s['smart_retention_days'] = 0; kit.save_settings(s)
        with conn:
            conn.execute("DELETE FROM watch_progress WHERE video_id LIKE 'sr-%'")
        kit.forget('sr-watched', 'sr-saved', 'sr-unwatched')

    def test_restore_route_is_safe(self):
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        self.assertEqual(client.post('/api/videos/nope/restore').status_code, 401)
        # Orphan ghost: 404, and the record must survive.
        self._video('orph1', channel_id='gone-channel', ghost=True)
        r = client.post('/api/videos/orph1/restore', headers=H)
        self.assertEqual(r.status_code, 404)
        self.assertIsNotNone(kit.get_video('orph1'))
        kit.forget('orph1')
        # Not deleted: no re-download.
        self._video('present1', file_path='x/present1.mp4')
        r = client.post('/api/videos/present1/restore', headers=H)
        self.assertTrue(r.get_json().get('already_downloaded'))
        self.assertIsNone(kit.waiting('present1'))
        kit.forget('present1')

    def test_restore_redownloads_download_url_videos(self):
        # Videos added with "Download URL" live in the Uncategorized channel.
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        with backend._get_conn() as conn:
            conn.execute("DELETE FROM channels WHERE id = 'uncategorized'")
        self._video('oneoff1', channel_id='uncategorized', channel_name='Some Uploader', ghost=True)
        try:
            r = client.post('/api/videos/oneoff1/restore', headers=H)
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.get_json().get('ok'))
            row = kit.waiting('oneoff1')
            self.assertEqual((row['channel_id'], row['channel_name'], row['priority']), ('uncategorized', 'Some Uploader', 10))
            self.assertEqual([d['channel_name'] for d in backend._on_the_way(1)[0] if d['id'] == 'oneoff1'], ['Some Uploader'])
            self.assertTrue(kit.channel('uncategorized'))
        finally:
            kit.forget('oneoff1')
            with backend._get_conn() as conn:
                conn.execute("DELETE FROM channels WHERE id = 'uncategorized'")

    def test_remove_route(self):
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        self.assertEqual(client.post('/api/videos/nope/remove').status_code, 401)
        self.assertEqual(client.post('/api/videos/nope/remove', headers=H).status_code, 404)
        # A video still in the library cannot be removed this way.
        self._video('keep1', file_path='x/keep1.mp4')
        self.assertEqual(client.post('/api/videos/keep1/remove', headers=H).status_code, 409)
        self.assertIsNotNone(kit.get_video('keep1'))
        kit.forget('keep1')
        # A deleted video goes, with its links, but does not come back by itself.
        self._video('gone1', ghost=True)
        conn = backend._get_conn()
        with conn:
            conn.execute("INSERT INTO playlists (id, person, name) VALUES ('pl-rm', 1, 'Rm')")
            conn.execute("INSERT INTO playlist_videos (playlist_id, video_id, position) VALUES ('pl-rm', 'gone1', 0)")
            conn.execute("INSERT INTO watch_later (person, video_id, bucket) VALUES (1, 'gone1', 'today')")
            conn.execute("INSERT INTO watch_progress (person, video_id, time) VALUES (1, 'gone1', 12)")
        try:
            r = client.post('/api/videos/gone1/remove', headers=H)
            self.assertEqual(r.status_code, 200)
            self.assertIsNone(kit.get_video('gone1'))
            for table in ('playlist_videos', 'watch_later', 'watch_progress'):
                n = conn.execute(f"SELECT COUNT(*) FROM {table} WHERE video_id = 'gone1'").fetchone()[0]
                self.assertEqual(n, 0, table)
            self.assertEqual(kit.state('gone1'), 'gone')
        finally:
            with conn:
                conn.execute("DELETE FROM playlists WHERE id = 'pl-rm'")
            kit.forget('gone1')

    def test_settings_hide_secrets_without_key(self):
        client = backend.app.test_client()
        s = kit.settings(); s['ntfy_url'] = 'https://ntfy.sh/secret'; kit.save_settings(s)
        anon = client.get('/api/settings').get_json()
        self.assertEqual(anon['ntfy_url'], '')
        self.assertTrue(anon['secrets_hidden'])
        keyed = client.get('/api/settings', headers={'X-API-Key': 'testkey'}).get_json()
        self.assertEqual(keyed['ntfy_url'], 'https://ntfy.sh/secret')
        self.assertEqual(client.get('/api/export').status_code, 401)
        # A masked object sent back must not wipe the real value.
        anon['card_density'] = 'compact'
        client.put('/api/settings', headers={'X-API-Key': 'testkey'}, json=anon)
        self.assertEqual(kit.settings()['ntfy_url'], 'https://ntfy.sh/secret')
        self.assertNotIn('secrets_hidden', kit.settings())
        s = kit.settings(); s['ntfy_url'] = ''; kit.save_settings(s)

    def test_import_validates_settings(self):
        import io as _io, json as _json
        client = backend.app.test_client()
        data = {'version': 1, 'channels': [], 'settings': {'cookie_file': '/etc/passwd', 'quality': 'evil'}}
        r = client.post('/api/import', headers={'X-API-Key': 'testkey'},
                        data={'file': (_io.BytesIO(_json.dumps(data).encode()), 'b.json')})
        self.assertEqual(r.status_code, 200)
        s = kit.settings()
        self.assertEqual(s['cookie_file'], 'passwd')
        self.assertNotEqual(s['quality'], 'evil')

    def test_bad_input_is_not_a_500(self):
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        self.assertEqual(client.get('/api/feed?page=abc').status_code, 200)
        self.assertEqual(client.put('/api/progress/x', headers=H, json={'time': 'abc'}).status_code, 400)
        self.assertEqual(client.post('/api/channels', headers=H, json=None,
                                     content_type='application/json', data='null').status_code, 400)

    def test_check_queued_while_running(self):
        backend._pending_checks.clear()
        self.assertTrue(backend.check_running.acquire(blocking=False))
        try:
            backend.check_for_new_videos('test-channel', person=1)
            self.assertIn(('test-channel', 1, None), backend._pending_checks)
        finally:
            backend.check_running.release()
        with mock.patch.object(backend.threading, 'Thread') as T:
            backend._run_pending_checks()
        T.assert_called_once()
        self.assertEqual(backend._pending_checks, set())

    def _after_a_check(self, *waits, looked_at=()):
        asked = []
        for w in waits: backend._queue_pending_check(*w)
        with mock.patch.object(backend, 'check_for_new_videos', lambda cid=None, **how: asked.append((cid, how.get('person'), how.get('of')))), \
             mock.patch.object(backend.threading, 'Thread', lambda target, **_: mock.Mock(start=target)), \
             mock.patch.object(backend.following, 'to_check', return_value=[{'id': cid, 'followers': [{'person': p} for p in who]} for cid, who in looked_at]):
            backend._run_pending_checks()
        return asked

    def test_a_check_of_everything_leaves_out_what_is_paused(self):
        """Who asks for a paused channel by hand gets that too, and what was looked at already is not looked at twice."""
        everything, paused, by_another = (None, None, None), ('UCpaused', 1, None), ('UCa', 2, None)
        self.assertEqual(self._after_a_check(everything, paused, by_another, ('UCa', 1, None), (None, None, 1), looked_at=[('UCa', [1])])[0], everything)
        self.assertEqual(set(self._after_a_check(everything, paused, by_another, ('UCa', 1, None), (None, None, 1), looked_at=[('UCa', [1])])[1:]), {paused, by_another})
        self.assertEqual(self._after_a_check(paused), [paused])


    # ── fixes pass 2026-12-09 ───────────────────────────────────────────
    H = {'X-API-Key': 'testkey'}

    def _video_with_files(self, vid, channel_id='test-channel', folder='Test Channel', **kw):
        """A downloaded video with everything it can own on disk: the media
        file, two subtitle languages and a storyboard. Returns those paths."""
        month = backend.DOWNLOADS_DIR / folder / '2026-12'
        month.mkdir(parents=True, exist_ok=True)
        media = month / f'Clip [{vid}].mp4'
        subs = [month / f'Clip [{vid}].en.vtt', month / f'Clip [{vid}].fr.vtt']
        backend.STORYBOARD_DIR.mkdir(parents=True, exist_ok=True)
        boards = [backend.STORYBOARD_DIR / f'{vid}.jpg', backend.STORYBOARD_DIR / f'{vid}.json']
        for p in (media, *subs, *boards):
            p.write_bytes(b'x')
        rel = lambda p: str(p.relative_to(backend.DOWNLOADS_DIR))  # noqa: E731
        self._video(vid, channel_id=channel_id, file_path=rel(media),
                    subtitle_path=rel(subs[0]), **kw)
        return [media, *subs, *boards]

    @staticmethod
    def _stub(vid):
        return {'id': vid, 'title': vid, 'duration': 600, 'thumbnail': '',
                'url': f'https://www.youtube.com/watch?v={vid}'}

    @staticmethod
    def _fake_youtube(members_only=()):
        """Stand-in for yt-dlp's metadata lookup: members-only videos fail the
        way YouTube makes them fail, every other video was uploaded today.
        Downloads are never started."""
        today = backend.datetime.now(backend.timezone.utc).strftime('%Y%m%d')

        class FakeYDL:
            def __init__(self, opts):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def extract_info(self, url, download=False):
                vid = url.rsplit('v=', 1)[-1]
                if vid in members_only:
                    raise backend.yt_dlp.utils.DownloadError(
                        f'ERROR: [youtube] {vid}: Join this channel to get access to '
                        'members-only content like this video, and other exclusive perks.')
                return {'id': vid, 'title': vid, 'upload_date': today, 'duration': 600}

        stack = contextlib.ExitStack()
        stack.enter_context(mock.patch.object(backend.yt_dlp, 'YoutubeDL', FakeYDL))
        stack.enter_context(mock.patch.object(backend, '_rate_limit'))
        stack.enter_context(mock.patch.object(backend.time, 'sleep'))
        return stack

    def test_caught_up_all_mode_channel_switches_to_latest(self):
        # 'all' mode with an age limit moves to 'latest' once nothing is
        # missing. That branch used to crash and end the whole check.
        kit.follow({'id': 'caught-up', 'name': 'Caught Up', 'download_mode': 'all',
                             'url': 'https://www.youtube.com/@caughtup', 'max_days_old': 7})
        self._video('cu-have-001', channel_id='caught-up')
        try:
            with mock.patch.object(backend, 'fetch_channel_videos',
                                   return_value=([self._stub('cu-have-001')], None)):
                backend.check_for_new_videos('caught-up', person=1)
            self.assertEqual(kit.channel('caught-up')['download_mode'], 'latest')
        finally:
            kit.remove_channel('caught-up')
            kit.forget('cu-have-001')

    def test_members_only_uploads_are_skipped_and_do_not_hide_a_public_one(self):
        kit.follow({'id': 'mo-latest', 'name': 'Members Latest', 'download_mode': 'latest',
                             'url': 'https://www.youtube.com/@memberslatest'})
        members = ('mo-member-1', 'mo-member-2', 'mo-member-3')
        stubs = [self._stub(v) for v in (*members, 'mo-public-1')]  # newest first
        s = kit.settings()
        hours_before = s.get('latest_recover_hours')
        s['latest_recover_hours'] = 72
        kit.save_settings(s)
        try:
            with self._fake_youtube(members_only=members), \
                 mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, None)):
                backend.check_for_new_videos('mo-latest', person=1)
            skipped = kit.skipped()
            for vid in members:
                self.assertIn(vid, skipped)
                self.assertIn('members-only', skipped[vid]['reason'])
                self.assertEqual(skipped[vid]['channel_id'], 'mo-latest')
            self.assertEqual(kit.waiting('mo-public-1')['channel_id'], 'mo-latest')
        finally:
            s = kit.settings()
            s['latest_recover_hours'] = hours_before
            kit.save_settings(s)
            kit.remove_channel('mo-latest')
            kit.forget(*members, 'mo-public-1')

    def test_members_only_upload_found_by_the_age_precheck_is_skipped(self):
        kit.follow({'id': 'mo-all', 'name': 'Members All', 'download_mode': 'all',
                             'url': 'https://www.youtube.com/@membersall', 'max_days_old': 30})
        stubs = [self._stub('mo-allmem-1'), self._stub('mo-allpub-1')]
        try:
            with self._fake_youtube(members_only=('mo-allmem-1',)), \
                 mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, None)):
                backend.check_for_new_videos('mo-all', person=1)
            self.assertIn('mo-allmem-1', kit.skipped())
            self.assertEqual(kit.waiting('mo-allpub-1')['priority'], 0)
            self.assertEqual(kit.channel('mo-all')['download_mode'], 'latest')  # they are on the list, so the latest are enough now
        finally:
            kit.remove_channel('mo-all')
            kit.forget('mo-allmem-1', 'mo-allpub-1')

    def _channel_with_files(self):
        """A channel with a video that is there, a deleted one and one on its way; and a tag."""
        kit.empty_library(self)
        kit.follow({'id': 'rm-ch', 'name': 'Removed Channel', 'url': 'https://www.youtube.com/@removed', 'keep_last_n': 9})
        self._video('rm-vid-0003', ghost=True, channel_id='rm-ch', channel_name='Removed Channel')
        kit.want(self._stub('rm-vid-0002'), 'rm-ch')
        conn = backend._get_conn()
        conn.execute("INSERT INTO channel_tags (channel_id, tag_id) VALUES ('rm-ch', ?)", (conn.execute("INSERT INTO tags (person, name) VALUES (1, 'rm-tag')").lastrowid,))
        conn.commit()
        return self._video_with_files('rm-vid-0001', channel_id='rm-ch', folder='Removed Channel', channel_name='Removed Channel')

    def _feed(self):
        return {v['id']: v for v in backend.app.test_client().get('/api/feed').get_json()['videos']}

    def test_removing_a_channel_deletes_its_downloads(self):
        files = self._channel_with_files()
        self.assertEqual(backend.app.test_client().delete('/api/channels/rm-ch', headers=self.H).status_code, 200)
        self.assertIsNone(kit.channel('rm-ch'))
        self.assertEqual(self._feed(), {})
        self.assertIsNone(kit.waiting('rm-vid-0002'))
        conn = backend._get_conn()
        for table in ('channel_tags', 'channels', 'videos'):
            self.assertEqual(conn.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0], 0, table)
        self.assertEqual(library.states(conn, 1), {'rm-vid-0003': 'gone'})  # deleted before, so it never comes back by itself
        self.assertEqual([p.name for p in files if p.exists()], [])
        self.assertFalse((backend.DOWNLOADS_DIR / 'Removed Channel').exists())

    def test_keeping_the_videos_of_a_removed_channel(self):
        files = self._channel_with_files()
        client = backend.app.test_client()
        self.assertEqual(client.delete('/api/channels/rm-ch?keep_files=1', headers=self.H).status_code, 200)
        self.assertNotIn('rm-ch', [c['id'] for c in client.get('/api/channels').get_json()])
        kept = self._feed()
        self.assertEqual([(v['id'], v['channel_id'], v['channel_name'], v['ghost']) for v in kept.values()], [('rm-vid-0001', 'uncategorized', 'Removed Channel', False)])
        self.assertEqual([p.exists() for p in files], [True] * 5)
        self.assertIsNone(kit.waiting('rm-vid-0002'))
        self.assertEqual(client.delete('/api/videos/rm-vid-0001', headers=self.H).status_code, 200)  # and it can be deleted like any other
        self.assertEqual([p.name for p in files if p.exists()], [])

    def test_emptying_the_single_videos(self):
        kit.empty_library(self)
        following.singles(backend._get_conn(), 1)
        for keep in (True, False):
            self._video('single', channel_id='uncategorized') if keep else None
            backend.app.test_client().delete('/api/channels/uncategorized' + '?keep_files=1' * keep, headers=self.H)
            self.assertEqual((list(self._feed()), bool(kit.channel('uncategorized'))), (['single'], True) if keep else ([], False))

    def test_a_channel_added_again_brings_its_videos_back(self):
        """What went with the channel is new again; what was deleted before is not, and neither is what was kept."""
        for keep in (False, True):
            with self.subTest(keep=keep):
                self._channel_with_files()
                backend.app.test_client().delete('/api/channels/rm-ch' + '?keep_files=1' * keep, headers=self.H)
                kit.follow({'id': 'rm-ch', 'name': 'Removed Channel', 'url': 'https://www.youtube.com/@removed', 'download_mode': 'all'})
                with self._fake_youtube(), mock.patch.object(backend, 'fetch_channel_videos', return_value=([self._stub(f'rm-vid-000{n}') for n in (1, 2, 3)], None)):
                    backend.check_for_new_videos('rm-ch', person=1)
                self.assertEqual([r['video_id'] for r in downloads.rows(backend._get_conn())], ['rm-vid-0002'] if keep else ['rm-vid-0001', 'rm-vid-0002'])

    def test_every_deletion_path_removes_all_files_and_keeps_a_ghost(self):
        client = backend.app.test_client()
        conn = backend._get_conn()
        long_ago = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=30)).isoformat()
        for cid in ('del-keep', 'del-age'):
            kit.follow({'id': cid, 'name': cid, 'url': f'https://www.youtube.com/@{cid}'})
        with conn:
            conn.execute("INSERT INTO playlists (id, person, name) VALUES ('pl-del', 1, 'Deletion test')")

        def deleted_in_the_ui(vid):
            r = client.delete(f'/api/videos/{vid}', headers=self.H)
            self.assertEqual(r.status_code, 200)

        def rejected_retention(vid):
            library.reject(conn, 1, [vid])
            with conn:
                conn.execute('UPDATE library SET since = ? WHERE video = ?', (long_ago, vid))
            s = kit.settings(); s['rejected_retention_days'] = 1; kit.save_settings(s)
            try:
                backend._auto_delete_rejected()
            finally:
                s['rejected_retention_days'] = 0; kit.save_settings(s)

        def keep_last_n_retention(vid):
            self._video(f'{vid}-n', channel_id='del-keep', upload_date='20991231')
            kit.change_channel('del-keep', {'keep_last_n': 1})
            try:
                backend._enforce_channel_retention()
            finally:
                kit.change_channel('del-keep', {'keep_last_n': 0})

        def age_auto_delete(vid):
            with conn:
                conn.execute('UPDATE library SET added = ? WHERE video = ?', (long_ago, vid))
            kit.change_channel('del-age', {'auto_delete_days': 7})
            try:
                backend._auto_delete_old_videos()
            finally:
                kit.change_channel('del-age', {'auto_delete_days': None})

        def missing_file_reconciled(vid):
            (backend.DOWNLOADS_DIR / kit.get_video(vid)['file_path']).unlink()
            r = client.post('/api/library/reconcile', headers=self.H,
                            json={'action': 'mark_missing_ghost'})
            self.assertEqual(r.status_code, 200, r.get_data(as_text=True))

        cases = [('del-ui-0001', 'test-channel', deleted_in_the_ui),
                 ('del-rej-0001', 'test-channel', rejected_retention),
                 ('del-keep-001', 'del-keep', keep_last_n_retention),
                 ('del-age-0001', 'del-age', age_auto_delete),
                 ('del-miss-001', 'test-channel', missing_file_reconciled)]
        try:
            for vid, cid, trigger in cases:
                with self.subTest(trigger.__name__):
                    files = self._video_with_files(vid, channel_id=cid, upload_date='20200101')
                    with conn:
                        conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (1,?,?,?)',
                                     (vid, 30, long_ago))
                        conn.execute("INSERT INTO playlist_videos (playlist_id, video_id, position) "
                                     "VALUES ('pl-del', ?, 0)", (vid,))
                    trigger(vid)
                    self.assertEqual([p.name for p in files if p.exists()], [])
                    row = kit.get_video(vid)
                    self.assertIsNotNone(row, 'the row is kept as a ghost')
                    self.assertTrue(row['ghost'])
                    self.assertEqual(row['file_path'], '')
                    self.assertEqual(kit.state(vid), 'removed')
                    self.assertIsNone(conn.execute(
                        'SELECT 1 FROM watch_progress WHERE video_id = ?', (vid,)).fetchone())
                    self.assertIsNotNone(conn.execute(
                        "SELECT 1 FROM playlist_videos WHERE playlist_id = 'pl-del' AND video_id = ?",
                        (vid,)).fetchone(), 'the video stays in its playlists')
        finally:
            with conn:
                conn.execute("DELETE FROM playlists WHERE id = 'pl-del'")
                conn.execute("DELETE FROM channels WHERE id IN ('del-keep', 'del-age')")
            kit.forget(*[c[0] for c in cases], 'del-keep-001-n')
            shutil.rmtree(backend.DOWNLOADS_DIR / 'Test Channel' / '2026-12', ignore_errors=True)

    def test_startup_scan_does_not_probe_files_it_already_knows(self):
        month = backend.DOWNLOADS_DIR / 'Test Channel' / '2026-11'
        month.mkdir(parents=True, exist_ok=True)
        known = month / 'Known [scanknown01].mp4'
        new = month / 'New [scannew0001].mp4'
        for p in (known, new):
            p.write_bytes(b'x')
        self._video('scanknown01', file_path=str(known.relative_to(backend.DOWNLOADS_DIR)))
        probed = []

        def read_tags(path):
            probed.append(Path(path).name)
            return {}
        try:
            with mock.patch.object(backend, '_read_mp4_tags', side_effect=read_tags), \
                 mock.patch.object(backend, '_enrich_scan_videos'):
                backend._scan_downloads()
            self.assertNotIn(known.name, probed)
            self.assertIn(new.name, probed)
            self.assertIsNotNone(kit.get_video('scannew0001'))
        finally:
            kit.forget('scanknown01', 'scannew0001')
            shutil.rmtree(month, ignore_errors=True)

    def _file(self, folder, name):
        path = backend.DOWNLOADS_DIR / folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b'x')

    def _scan(self):
        """What the scan at the start registers; no file may be gone afterwards."""
        conn, before = backend._get_conn(), sorted(backend.DOWNLOADS_DIR.rglob('*'))
        known = {r[0] for r in conn.execute('SELECT id FROM videos')}
        with mock.patch.object(backend, '_read_mp4_tags', return_value={}), mock.patch.object(backend, '_enrich_scan_videos'):
            backend._scan_downloads()
        backend._tidy()
        self.assertEqual(sorted(backend.DOWNLOADS_DIR.rglob('*')), before)
        return sorted(r[0] for r in conn.execute('SELECT id FROM videos') if r[0] not in known)

    def test_the_scan_never_deletes(self):
        conn = kit.empty_library(self)
        noor = people.add(conn, 'Noor')
        kit.follow({'id': 'UCmine', 'name': 'Mine'})
        for who in (1, noor): following.follow(conn, who, {'id': 'UCboth', 'name': 'Both'})
        following.follow(conn, noor, {'id': 'UChers', 'name': 'Hers'})
        kit.video(conn, 'left', 1, channel_id='uncategorized', channel_name='Left', file_path='Left/left.mp4')
        conn.execute("INSERT INTO channels (id, name) VALUES ('UCleft', 'Left')"); conn.execute("UPDATE videos SET channel_id = 'UCleft'"); conn.commit()  # a channel I removed, and one video I kept
        for folder in ('Mine', 'Both', 'Hers', 'Left'): self._file(folder, f'Found [new{folder}].mp4')
        self._file('Nobody', 'Unknown [unknown].mp4')
        for vid, who in (('goneMine', [1]), ('goneBoth', [1]), ('goneAll', [1, noor])):
            self._file('Mine' if vid == 'goneMine' else 'Both', f'Old [{vid}].mp4')
            for person in who: kit.fill(conn, 'library', {'person': person, 'video': vid, 'state': 'gone'})
        kit.want({'id': 'waits', 'title': 'Waits'}, 'UCmine'); self._file('Mine', 'Waits [waits].mp4')
        kit.want({'id': 'runs'}, 'UCmine', 99); self._file('Mine', 'Runs [runs].mp4')
        self.assertEqual(downloads.take(conn)['video_id'], 'runs')
        kit.fill(conn, 'leftovers', {'video': 'half', 'file_path': 'Mine/Half [half].mp4'}); self._file('Mine', 'Half [half].mp4')
        with mock.patch.object(backend.wastebin.Files, 'delete', return_value=False):  # the disk does not let go of it yet
            found = self._scan()
        self.assertEqual(found, ['goneBoth', 'newBoth', 'newHers', 'newLeft', 'newMine', 'waits'])
        lists = lambda who: {v: r[0] for v, s in library.states(conn, who).items() if s == 'active' for r in [conn.execute('SELECT channel FROM library WHERE person = ? AND video = ?', (who, v)).fetchone()]}  # noqa: E731
        self.assertEqual(lists(1), {'left': 'uncategorized', 'newMine': 'UCmine', 'newBoth': 'UCboth', 'newLeft': 'uncategorized', 'waits': 'UCmine'})
        self.assertEqual(lists(noor), {'newBoth': 'UCboth', 'newHers': 'UChers', 'goneBoth': 'UCboth'})
        self.assertEqual([kit.state(v) for v in ('goneMine', 'goneBoth', 'goneAll', 'runs')], ['gone', 'gone', 'gone', 'wanted'])
        self.assertIsNone(kit.waiting('waits'))

    def test_the_scan_leaves_files_that_are_not_finished(self):
        kit.empty_library(self); kit.follow({'id': 'UCmine', 'name': 'Mine'})
        for name in ('Half [aaaaaaaaaaa].f137.mp4', 'Half [aaaaaaaaaaa].temp.mp4', 'Half [bbbbbbbbbbb].f299-sr.mp4', 'ccccccccccc.f137.mp4', 'Whole [ddddddddddd].mp4', 'Vol.2 f1 [eeeeeeeeeee].mp4', 'My film.f1.mp4'):
            self._file('Mine', name)
        self.assertEqual(self._scan(), ['My film.f1', 'ddddddddddd', 'eeeeeeeeeee'])

    def test_new_feed_filter_is_saved(self):
        client = backend.app.test_client()
        before = kit.settings().get('feed_filter', 'All')
        try:
            r = client.put('/api/settings', headers=self.H, json={'feed_filter': 'New'})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(client.get('/api/settings').get_json()['feed_filter'], 'New')
        finally:
            client.put('/api/settings', headers=self.H, json={'feed_filter': before})

    def _capture_notifications(self, send):
        sent = []
        with mock.patch('urllib.request.OpenerDirector.open',
                        side_effect=lambda req, *a, **kw: sent.append(req) or mock.Mock()), \
                mock.patch.object(backend.messages, '_soon', lambda send, *what: send(*what)):
            send()
        return sent

    def test_new_video_notifications_link_to_the_video(self):
        client = backend.app.test_client()
        before = {k: kit.settings().get(k, '') for k in ('app_url', 'ntfy_url', 'webhook_url')}
        video = {'id': 'linkvid0001', 'title': 'A video', 'thumbnail': ''}
        channel = {'id': 'test-channel', 'name': 'Test Channel'}
        discord = 'https://discord.com/api/webhooks/1/token'
        generic = 'https://hooks.example/untube'

        def send(webhook_url, app_url):
            r = client.put('/api/settings', headers=self.H, json={
                'app_url': app_url, 'ntfy_url': 'https://ntfy.example/untube',
                'webhook_url': webhook_url})
            self.assertEqual(r.status_code, 200)
            sent = self._capture_notifications(lambda: backend.messages.new_video(backend._get_conn(), 1, video, channel))
            ntfy = next(q for q in sent if q.full_url == 'https://ntfy.example/untube')
            hook = next(q for q in sent if q.full_url == webhook_url)
            return ntfy, json.loads(hook.data)

        cases = [('https://tube.example.com/', 'https://tube.example.com/#watch/linkvid0001'),
                 ('http://192.168.1.5:3987', 'http://192.168.1.5:3987/#watch/linkvid0001'),
                 ('192.168.1.5:3987', 'http://192.168.1.5:3987/#watch/linkvid0001'),
                 ('https://example.com/untube/', 'https://example.com/untube/#watch/linkvid0001'),
                 # Copied from the address bar while UnTube was open.
                 ('http://192.168.1.5:3987/#feed', 'http://192.168.1.5:3987/#watch/linkvid0001'),
                 ('', None)]
        try:
            for app_url, want in cases:
                with self.subTest(app_url=app_url):
                    ntfy, body = send(discord, app_url)
                    self.assertEqual(ntfy.get_header('Click'), want)
                    embed = body['embeds'][0]
                    self.assertEqual(embed.get('title'), 'A video')
                    self.assertEqual(embed.get('url'), want)
                    _, body = send(generic, app_url)
                    self.assertEqual(body.get('url'), want or '')
        finally:
            client.put('/api/settings', headers=self.H, json=before)

    def test_discord_failure_notification_includes_the_message(self):
        before = kit.settings()
        s = dict(before, ntfy_url='', webhook_url='https://discord.com/api/webhooks/1/token')
        kit.save_settings(s)
        try:
            sent = self._capture_notifications(lambda: backend.messages.about_server(
                backend._get_conn(), 'channel_error', 'Channel check failing', 'Some Channel: HTTP Error 404'))
            embed = json.loads(sent[0].data)['embeds'][0]
            self.assertEqual(embed['title'], 'Channel check failing')
            self.assertEqual(embed['description'], 'Some Channel: HTTP Error 404')
        finally:
            kit.save_settings(before)

    def test_test_notification_links_to_the_app(self):
        client = backend.app.test_client()
        before = {k: kit.settings().get(k, '') for k in ('app_url', 'ntfy_url', 'webhook_url')}
        try:
            client.put('/api/settings', headers=self.H, json={
                'app_url': 'https://tube.example.com/', 'ntfy_url': 'https://ntfy.example/untube',
                'webhook_url': ''})
            sent = self._capture_notifications(
                lambda: client.post('/api/notifications/test', headers=self.H))
            self.assertEqual([q.get_header('Click') for q in sent], ['https://tube.example.com/'])
        finally:
            client.put('/api/settings', headers=self.H, json=before)



class FinishingUpTests(unittest.TestCase):
    """The card says "Finishing up" only once yt-dlp starts post-processing."""

    def setUp(self):
        backend.set_dl('v1', {'id': 'v1', 'status': 'downloading', 'progress': 50})

    def tearDown(self):
        backend.remove_dl('v1')

    def test_stream_finished_keeps_downloading(self):
        # yt-dlp reports "finished" after the video stream and again after the
        # audio stream, so this alone must not switch to "processing".
        backend.make_progress_hook('v1')({'status': 'finished'})
        dl = backend.get_all_dl()['v1']
        self.assertEqual(dl['status'], 'downloading')
        self.assertEqual(dl['progress'], 100)

    def test_video_and_audio_are_one_figure(self):
        now, shown = [100.0], []
        hook = backend.make_progress_hook('v1', backend.stream_sizes({'requested_formats': [
            {'format_id': '137', 'filesize': 900}, {'format_id': '140', 'filesize_approx': 100}]}))
        def say(stream, status, done, total):
            hook({'status': status, 'info_dict': {'format_id': stream}, 'downloaded_bytes': done, 'total_bytes': total, 'speed': 5})
            dl = backend.get_all_dl()['v1']
            shown.append((dl['progress'], dl['status'], dl['speed'], dl['eta']))
        with mock.patch.object(backend.time, 'monotonic', lambda: now[0]):
            say('137', 'downloading', 450, 900)
            now[0] += 1
            say('137', 'downloading', 600, 900)
            say('137', 'finished', 900, 900)
            now[0] += 1
            say('140', 'downloading', 50, 100)
            say('140', 'finished', 100, 100)
        self.assertEqual([s[0] for s in shown], [45.0, 60.0, 90.0, 95.0, 100])
        self.assertEqual({s[1] for s in shown}, {'downloading'})
        self.assertEqual(shown[1][2:], (150, 3))  # 150 bytes in the last second, 400 to go
        self.assertEqual(shown[2][2:], (0, 0))

    def test_progress_never_goes_back(self):
        # Sizes of pieces are estimates that grow, and without sizes audio starts again.
        hook, shown = backend.make_progress_hook('v1'), []
        for stream, status, done, total in [('a', 'downloading', 50, 100), ('a', 'downloading', 60, 200), ('a', 'finished', 200, 200), ('b', 'downloading', 1, 50), ('b', 'finished', 50, 50)]:
            hook({'status': status, 'info_dict': {'format_id': stream}, 'downloaded_bytes': done, 'total_bytes_estimate': total})
            shown.append(backend.get_all_dl()['v1']['progress'])
        self.assertEqual(shown, sorted(shown))
        self.assertEqual(shown[-1], 100)

    def test_postprocessing_start_marks_processing(self):
        backend.make_progress_hook('v1')({'status': 'finished'})
        backend.make_postprocessor_hook('v1')({'status': 'started', 'postprocessor': 'Merger'})
        self.assertEqual(backend.get_all_dl()['v1']['status'], 'processing')

    def test_preprocess_start_does_not_mark_processing(self):
        # yt-dlp also reports "started" for pre_process postprocessors, which
        # run before anything is downloaded.
        backend.make_postprocessor_hook('v1')({'status': 'started', 'postprocessor': 'MetadataParser'})
        self.assertEqual(backend.get_all_dl()['v1']['status'], 'downloading')

    def test_postprocessor_hook_respects_cancel(self):
        backend.cancelled_downloads['v1'] = 1
        with self.assertRaises(backend.yt_dlp.utils.DownloadCancelled):
            backend.make_postprocessor_hook('v1')({'status': 'started', 'postprocessor': 'Merger'})


if __name__ == '__main__':
    unittest.main()
