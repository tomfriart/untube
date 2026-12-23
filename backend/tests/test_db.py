import contextlib
import io
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

BASE = tempfile.mkdtemp(prefix='untube-test-')
os.environ['DATA_DIR'] = os.path.join(BASE, 'data')
os.environ['DOWNLOADS_DIR'] = os.path.join(BASE, 'downloads')
os.environ['UNTube_API_KEY'] = 'testkey'
os.environ['PUID'] = '0'
os.environ['PGID'] = '0'

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as backend  # noqa: E402


class DatabaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        backend.init_db()
        backend.add_channel({
            'id': 'test-channel', 'name': 'Test Channel',
            'url': 'https://www.youtube.com/@test', 'download_mode': 'latest',
        })

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(BASE, ignore_errors=True)

    def test_schema_has_current_columns(self):
        conn = backend._get_conn()
        self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], 6)
        self.assertEqual(
            conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table' "
                         "AND name='activity_log'").fetchone()[0], 1)
        skipped = {r[1] for r in conn.execute('PRAGMA table_info(skipped_ids)')}
        retries = {r[1] for r in conn.execute('PRAGMA table_info(download_retries)')}
        channels = {r[1] for r in conn.execute('PRAGMA table_info(channels)')}
        self.assertTrue({'reason', 'channel_id', 'created_at'} <= skipped)
        self.assertTrue({'state', 'started_at', 'priority'} <= retries)
        self.assertTrue({'last_checked', 'last_error', 'error_count', 'rate_limit_kbps',
                         'keep_last_n', 'max_storage_gb', 'max_video_duration'} <= channels)

    def test_skipped_reason_roundtrip(self):
        backend.add_skipped_id('skip-test-1', 'longer than 90 min', 'test-channel')
        row = next(s for s in backend.get_skipped() if s['video_id'] == 'skip-test-1')
        self.assertEqual(row['reason'], 'longer than 90 min')
        backend.unskip_id('skip-test-1')
        self.assertNotIn('skip-test-1', backend.get_skipped_ids())

    def test_channel_max_duration_roundtrip(self):
        try:
            for value, stored in ((30, 30), (0, 0), (-5, 0), (None, None), ('', None)):
                backend.update_channel('test-channel', {'max_video_duration': value})
                self.assertEqual(backend.get_channel('test-channel')['max_video_duration'], stored)
        finally:
            backend.update_channel('test-channel', {'max_video_duration': None})

    @staticmethod
    def _long_stub(vid, minutes):
        return {'id': vid, 'title': 'Long video', 'duration': minutes * 60,
                'url': f'https://www.youtube.com/watch?v={vid}'}

    def test_worker_skips_videos_longer_than_the_channel_limit(self):
        saved = backend.get_settings()
        backend.save_settings(dict(saved, max_video_duration=60, min_free_gb=0))
        backend.update_channel('test-channel', {'max_video_duration': 30})
        try:
            result = backend._worker(self._long_stub('durlimit001', 45),
                                     backend.get_channel('test-channel'), '720', False, 0)
            self.assertIsNone(result)
            row = next(r for r in backend.get_skipped() if r['video_id'] == 'durlimit001')
            self.assertEqual(row['reason'], 'longer than 30 min (45 min)')
            self.assertEqual(row['channel_id'], 'test-channel')
        finally:
            backend.update_channel('test-channel', {'max_video_duration': None})
            backend.unskip_id('durlimit001')
            backend.save_settings(saved)

    def test_worker_allows_any_length_when_the_channel_has_no_limit(self):
        class Stop(Exception):
            pass

        limits = []

        def capture(skip_shorts, max_dur_mins):
            limits.append(max_dur_mins)
            raise Stop()  # stop before yt-dlp would download anything

        saved = backend.get_settings()
        backend.save_settings(dict(saved, max_video_duration=10, min_free_gb=0))
        backend.update_channel('test-channel', {'max_video_duration': 0})
        try:
            with mock.patch.object(backend, '_rate_limit'), \
                    mock.patch.object(backend, '_make_match_filter', side_effect=capture):
                with self.assertRaises(Stop):
                    backend._worker(self._long_stub('durlimit002', 45),
                                    backend.get_channel('test-channel'), '720', False, 0)
            self.assertEqual(limits, [0])
            self.assertNotIn('durlimit002', backend.get_skipped_ids())
        finally:
            backend.update_channel('test-channel', {'max_video_duration': None})
            backend.clear_download_retry('durlimit002')
            backend.remove_dl('durlimit002')
            backend.save_settings(saved)

    def test_raising_a_channel_limit_unskips_only_that_channels_long_videos(self):
        backend.add_channel({'id': 'dur-other', 'name': 'Other',
                             'url': 'https://www.youtube.com/@durother'})
        client = backend.app.test_client()
        key = {'X-API-Key': 'testkey'}
        try:
            r = client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 30})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.get_json()['max_video_duration'], 30)
            backend.add_skipped_id('durskip0001', 'longer than 30 min (45 min)', 'test-channel')
            backend.add_skipped_id('durskip0002', 'longer than 60 min (90 min)', 'dur-other')
            backend.add_skipped_id('durskip0003', 'members-only', 'test-channel')
            # A lower limit keeps the skips.
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 20})
            self.assertIn('durskip0001', backend.get_skipped_ids())
            # No limit for this channel re-allows its long videos, and only those.
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': 0})
            skipped = backend.get_skipped_ids()
            self.assertNotIn('durskip0001', skipped)
            self.assertIn('durskip0002', skipped)
            self.assertIn('durskip0003', skipped)
        finally:
            client.put('/api/channels/test-channel', headers=key, json={'max_video_duration': None})
            for vid in ('durskip0001', 'durskip0002', 'durskip0003'):
                backend.unskip_id(vid)
            backend.delete_channel('dur-other')

    def test_invalid_channel_duration_is_rejected(self):
        r = backend.app.test_client().put('/api/channels/test-channel', headers={'X-API-Key': 'testkey'},
                                          json={'max_video_duration': 'long'})
        self.assertEqual(r.status_code, 400)
        self.assertIsNone(backend.get_channel('test-channel').get('max_video_duration'))

    def test_removing_the_global_limit_unskips_channels_without_their_own_limit(self):
        backend.add_channel({'id': 'dur-own', 'name': 'Own limit',
                             'url': 'https://www.youtube.com/@durown'})
        backend.update_channel('dur-own', {'max_video_duration': 30})
        client = backend.app.test_client()
        key = {'X-API-Key': 'testkey'}
        saved = backend.get_settings().get('max_video_duration', 60)
        try:
            client.put('/api/settings', headers=key, json={'max_video_duration': 60})
            backend.add_skipped_id('durskip0004', 'longer than 60 min (90 min)', 'test-channel')
            backend.add_skipped_id('durskip0005', 'longer than 30 min (45 min)', 'dur-own')
            client.put('/api/settings', headers=key, json={'max_video_duration': 0})
            skipped = backend.get_skipped_ids()
            self.assertNotIn('durskip0004', skipped)  # 0 = no limit, so the global limit was raised
            self.assertIn('durskip0005', skipped)     # this channel's own limit did not change
        finally:
            client.put('/api/settings', headers=key, json={'max_video_duration': saved})
            for vid in ('durskip0004', 'durskip0005'):
                backend.unskip_id(vid)
            backend.delete_channel('dur-own')

    def test_claim_and_requeue_queue_job(self):
        channel = backend.get_channel('test-channel')
        stub = {'id': 'queue-test-1', 'title': 'Queue test',
                'url': 'https://www.youtube.com/watch?v=queue-test-1'}
        backend.claim_download('queue-test-1', channel, stub)
        row = next(q for q in backend.get_download_queue()
                   if q['video_id'] == 'queue-test-1')
        self.assertEqual(row['state'], 'downloading')
        self.assertEqual(row['attempts'], 0)

        backend.queue_download_retry('queue-test-1', channel, stub, 'HTTP Error 429')
        row = next(q for q in backend.get_download_queue()
                   if q['video_id'] == 'queue-test-1')
        self.assertEqual(row['state'], 'queued')
        self.assertEqual(row['attempts'], 1)
        self.assertIn('429', row['last_error'])

        backend.defer_download_retry('queue-test-1', 60)
        backend.clear_download_retry('queue-test-1')
        self.assertFalse(any(q['video_id'] == 'queue-test-1'
                             for q in backend.get_download_queue()))

    def test_queue_priority_and_pause_controls(self):
        channel = backend.get_channel('test-channel')
        stub = {'id': 'priority-test', 'title': 'Priority', 'url': 'u', 'priority': 100}
        backend.claim_download('priority-test', channel, stub, priority=100)
        row = next(q for q in backend.get_download_queue()
                   if q['video_id'] == 'priority-test')
        self.assertEqual(row['priority'], 100)
        client = backend.app.test_client()
        r = client.put('/api/downloads/queue/priority-test/priority',
                       headers={'X-API-Key': 'testkey'}, json={'priority': 50})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(next(q for q in backend.get_download_queue()
                             if q['video_id'] == 'priority-test')['priority'], 50)
        self.assertTrue(backend.run_download_now('priority-test'))
        r = client.post('/api/downloads/pause', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        control = client.get('/api/downloads/control').get_json()
        self.assertTrue(control['paused'])
        r = client.post('/api/downloads/resume', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        self.assertFalse(client.get('/api/downloads/control').get_json()['paused'])
        backend.clear_download_retry('priority-test')

    def test_subtitle_upload_converts_srt(self):
        rel = 'Test/subtitle-test.mp4'
        path = backend.DOWNLOADS_DIR / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b'not a real video')
        with backend._get_conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "downloaded_at,ghost) VALUES (?,?,?,?,?,?,0)",
                ('subtest1234', 'Subtitle test', 'test-channel', 'Test Channel',
                 rel, backend.datetime.now(backend.timezone.utc).isoformat()))
        srt = b'1\n00:00:01,000 --> 00:00:02,500\nHello\n\n'
        client = backend.app.test_client()
        r = client.post('/api/videos/subtest1234/subtitles',
                        headers={'X-API-Key': 'testkey'},
                        data={'file': (io.BytesIO(srt), 'test.srt'), 'lang': 'en'},
                        content_type='multipart/form-data')
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        v = backend.get_video('subtest1234')
        self.assertTrue(v['subtitle_path'].endswith('.en.vtt'))
        vtt = (backend.DOWNLOADS_DIR / v['subtitle_path']).read_text()
        self.assertTrue(vtt.startswith('WEBVTT'))
        self.assertIn('00:00:01.000 --> 00:00:02.500', vtt)
        with backend._get_conn() as conn:
            conn.execute('DELETE FROM videos WHERE id = ?', ('subtest1234',))
        path.unlink(missing_ok=True)
        (backend.DOWNLOADS_DIR / v['subtitle_path']).unlink(missing_ok=True)

    def test_subtitle_tracks_list_and_serve(self):
        rel = 'Tracks/Track test [trk12345].mp4'
        path = backend.DOWNLOADS_DIR / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b'not a real video')
        stem = path.with_suffix('').name
        (path.parent / f'{stem}.en.vtt').write_text('WEBVTT\n\nenglish')
        (path.parent / f'{stem}.nl.vtt').write_text('WEBVTT\n\ndutch')
        (path.parent / 'Other [zzz].fr.vtt').write_text('WEBVTT\n\nother')
        with backend._get_conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "subtitle_path,downloaded_at,ghost) VALUES (?,?,?,?,?,?,?,0)",
                ('trk12345', 'Track test', 'test-channel', 'Test Channel', rel,
                 f'Tracks/{stem}.nl.vtt',
                 backend.datetime.now(backend.timezone.utc).isoformat()))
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
            with backend._get_conn() as conn:
                conn.execute('DELETE FROM videos WHERE id = ?', ('trk12345',))
            shutil.rmtree(path.parent, ignore_errors=True)

    def test_library_reconcile_and_retention(self):
        root = backend.DOWNLOADS_DIR / 'TestReconcile'
        root.mkdir(parents=True, exist_ok=True)
        now = backend.datetime.now(backend.timezone.utc).isoformat()
        with backend._get_conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "downloaded_at,ghost) VALUES (?,?,?,?,?,?,0)",
                ('missingtest', 'Missing', 'test-channel', 'Test Channel',
                 'TestReconcile/missing.mp4', now))
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "downloaded_at,ghost) VALUES (?,?,?,?,?,?,0)",
                ('dupetest001', 'Duplicate', 'test-channel', 'Test Channel',
                 'TestReconcile/dupe [dupetest001].mp4', now))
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
        self.assertTrue(backend.get_video('missingtest')['ghost'])
        r = client.post('/api/library/reconcile', headers={'X-API-Key': 'testkey'},
                        json={'action': 'delete_duplicates'})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(original.exists())
        self.assertFalse(copy.exists())

        old = root / 'old.mp4'
        new = root / 'new.mp4'
        old.write_bytes(b'x' * 100)
        new.write_bytes(b'x' * 100)
        if not backend.get_channel('retention-channel'):
            backend.add_channel({'id': 'retention-channel', 'name': 'Retention',
                                 'url': 'https://www.youtube.com/@retention',
                                 'download_mode': 'all'})
        with backend._get_conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "upload_date,downloaded_at,ghost) VALUES (?,?,?,?,?,?,?,0)",
                ('retold00001', 'Old', 'retention-channel', 'Retention',
                 'TestReconcile/old.mp4', '20260101', now))
            conn.execute(
                "INSERT OR REPLACE INTO videos (id,title,channel_id,channel_name,file_path,"
                "upload_date,downloaded_at,ghost) VALUES (?,?,?,?,?,?,?,0)",
                ('retnew00002', 'New', 'retention-channel', 'Retention',
                 'TestReconcile/new.mp4', '20260201', now))
        backend.update_channel('retention-channel', {'keep_last_n': 1})
        backend._enforce_channel_retention()
        self.assertFalse(old.exists())
        self.assertTrue(new.exists())
        self.assertTrue(backend.get_video('retold00001')['ghost'])
        self.assertFalse(backend.get_video('retnew00002')['ghost'])
        backend.update_channel('retention-channel', {'keep_last_n': 0})
        backend.delete_channel('retention-channel')
        with backend._get_conn() as conn:
            conn.execute("DELETE FROM videos WHERE id IN ('missingtest','dupetest001')")
            conn.execute("DELETE FROM deleted_ids WHERE video_id IN ('retold00001','missingtest')")
        shutil.rmtree(root, ignore_errors=True)

    def test_uncategorized_is_not_checked_as_channel(self):
        backend.add_channel({'id': 'uncategorized', 'name': 'Uncategorized', 'url': '',
                             'download_mode': 'all', 'enabled': 1})
        backend._record_channel_result('uncategorized', 'should be ignored')
        row = backend.get_channel('uncategorized')
        self.assertEqual(row['last_error'], '')
        self.assertEqual(row['error_count'], 0)
        client = backend.app.test_client()
        r = client.post('/api/channels/uncategorized/check',
                        headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 400)
        r = client.get('/api/channels/uncategorized/health')
        self.assertEqual(r.status_code, 400)

    def test_queue_and_playlist_helpers(self):
        self.assertEqual(backend._normalize_hhmm('9:5'), '09:05')
        self.assertEqual(backend._normalize_hhmm('bad', '07:00'), '07:00')
        self.assertTrue(backend._youtube_host_ok('https://youtu.be/abc'))
        self.assertFalse(backend._youtube_host_ok('https://example.com/watch?v=abc'))
        stub = backend._playlist_stub({
            'id': 'abcdefghijk', 'title': 'Test', 'url': 'abcdefghijk',
            'duration': 60,
        })
        self.assertTrue(stub['url'].startswith('https://www.youtube.com/watch?v='))
        self.assertEqual(stub['priority'], 10)
        reason = backend._queue_waiting_reason(
            {'state': 'queued', 'next_attempt': ''},
            {'downloads_paused': True}, '', 100)
        self.assertEqual(reason, 'Downloads paused')

    def test_backup_validation(self):
        self.assertEqual(backend._validate_backup_db(backend.DB_PATH), '')
        bad = os.path.join(BASE, 'not-a-db.sqlite')
        with open(bad, 'wb') as f:
            f.write(b'not sqlite')
        self.assertTrue(backend._validate_backup_db(backend.Path(bad)))

    def test_permanent_error_is_not_queued(self):
        channel = backend.get_channel('test-channel')
        stub = {'id': 'queue-test-2', 'title': 'Paid', 'url': 'u'}
        backend.claim_download('queue-test-2', channel, stub)
        backend.queue_download_retry('queue-test-2', channel, stub, 'members-only video')
        self.assertFalse(any(q['video_id'] == 'queue-test-2'
                             for q in backend.get_download_queue()))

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
        ids = client.get('/api/skipped').get_json()
        self.assertTrue(isinstance(ids, list))

    def test_backup_route(self):
        client = backend.app.test_client()
        r = client.post('/api/backups', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        backups = client.get('/api/backups').get_json()
        self.assertTrue(any(b['name'] == r.get_json()['name'] for b in backups))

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
        backend.log_activity('success', 'test', 'Activity test', {'ok': True})
        client = backend.app.test_client()
        status = client.get('/api/status')
        self.assertEqual(status.status_code, 200)
        body = status.get_json()
        self.assertTrue(body['ok'])
        self.assertIn('channels', body)
        self.assertIn('downloads', body)
        self.assertIn('storage', body)
        self.assertIn('ytdlp', body)

        backend.add_channel({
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
        channel = backend.get_channel('test-channel')
        with mock.patch.object(backend, 'get_channels', return_value=[channel]), \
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
        with mock.patch.object(backend, 'scheduler', fake_scheduler), \
             mock.patch.object(backend, 'log_activity'):
            backend._shutting_down.clear()
            backend._schedule_channel_retry(['b-channel', 'a-channel', 'b-channel'], 1)
        fake_scheduler.add_job.assert_called_once()
        kwargs = fake_scheduler.add_job.call_args.kwargs
        self.assertEqual(kwargs['args'], [None, ['a-channel', 'b-channel'], 1])
        self.assertEqual(kwargs['id'], 'chk-retry')

    def test_subtitle_seed_for_existing_videos(self):
        conn = backend._get_conn()
        with conn:
            conn.execute(
                "INSERT INTO videos (id, title, channel_id, channel_name, file_path, "
                "downloaded_at, ghost) VALUES (?,?,?,?,?,?,0)",
                ('seedtest123', 'Seed test', 'test-channel', 'Test Channel',
                 'Test/seedtest123.mp4', backend.datetime.now(backend.timezone.utc).isoformat()))
        seeded = backend.seed_subtitle_jobs(limit=50)
        self.assertGreaterEqual(seeded, 1)
        job = conn.execute('SELECT * FROM subtitle_jobs WHERE video_id = ?',
                           ('seedtest123',)).fetchone()
        self.assertIsNotNone(job)
        self.assertIn('seedtest123', job['url'])
        with conn:
            conn.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', ('seedtest123',))
            conn.execute('DELETE FROM videos WHERE id = ?', ('seedtest123',))


    # ── bug-fix pass 2026-12-06 ─────────────────────────────────────────
    def _video(self, vid, **kw):
        v = {'id': vid, 'title': kw.pop('title', vid), 'channel_id': 'test-channel',
             'channel_name': 'Test Channel', 'duration': 100, 'file_path': '',
             'downloaded_at': backend.datetime.now(backend.timezone.utc).isoformat()}
        v.update(kw)
        backend.add_video(v)
        return v

    def test_add_video_upsert_keeps_playlist_links(self):
        self._video('upsert1')
        conn = backend._get_conn()
        with conn:
            conn.execute("INSERT INTO watch_later (video_id, bucket) VALUES ('upsert1', 'today')")
        self._video('upsert1', title='renamed')
        self.assertEqual(conn.execute(
            "SELECT COUNT(*) FROM watch_later WHERE video_id='upsert1'").fetchone()[0], 1)
        self.assertEqual(backend.get_video('upsert1')['title'], 'renamed')
        self._forget('upsert1')

    def test_rejected_at_and_rejected_retention(self):
        self._video('rej1')
        conn = backend._get_conn()
        backend.set_video_status('rej1', 'rejected')
        row = conn.execute("SELECT status, rejected_at FROM videos WHERE id='rej1'").fetchone()
        self.assertEqual(row['status'], 'rejected')
        self.assertTrue(row['rejected_at'])
        # Just rejected: retention (1 day) must not delete it yet.
        s = backend.get_settings(); s['rejected_retention_days'] = 1; backend.save_settings(s)
        backend._auto_delete_rejected()
        self.assertEqual(backend.get_video('rej1')['ghost'], False)
        old = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=2)).isoformat()
        with conn:
            conn.execute("UPDATE videos SET rejected_at=? WHERE id='rej1'", (old,))
        backend._auto_delete_rejected()
        self.assertTrue(backend.get_video('rej1')['ghost'])
        # Deleted ones leave the Rejected list.
        client = backend.app.test_client()
        ids = [v['id'] for v in client.get('/api/videos/rejected').get_json()['videos']]
        self.assertNotIn('rej1', ids)
        s['rejected_retention_days'] = 0; backend.save_settings(s)
        backend.set_video_status('rej1', 'active')
        self.assertEqual(conn.execute("SELECT rejected_at FROM videos WHERE id='rej1'").fetchone()[0], '')
        self._forget('rej1'); backend.remove_deleted_id('rej1')

    def test_smart_retention_uses_watched_and_protects_saved(self):
        conn = backend._get_conn()
        old = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=10)).isoformat()
        for vid in ('sr-watched', 'sr-saved', 'sr-unwatched'):
            self._video(vid)
        with conn:
            for vid in ('sr-watched', 'sr-saved'):
                conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (?,?,?)', (vid, 99, old))
            conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (?,?,?)', ('sr-unwatched', 20, old))
            conn.execute("INSERT INTO watch_later (video_id, bucket) VALUES ('sr-saved', 'today')")
        s = backend.get_settings(); s['smart_retention_days'] = 5; backend.save_settings(s)
        with mock.patch.object(backend, 'log_activity'):
            backend._smart_retention()
        status = {r[0]: r[1] for r in conn.execute(
            "SELECT id, status FROM videos WHERE id LIKE 'sr-%'")}
        self.assertEqual(status, {'sr-watched': 'rejected', 'sr-saved': 'active', 'sr-unwatched': 'active'})
        s['smart_retention_days'] = 0; backend.save_settings(s)
        with conn:
            conn.execute("DELETE FROM watch_progress WHERE video_id LIKE 'sr-%'")
        for vid in ('sr-watched', 'sr-saved', 'sr-unwatched'):
            self._forget(vid)

    def test_restore_route_is_safe(self):
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        self.assertEqual(client.post('/api/videos/nope/restore').status_code, 401)
        # Orphan ghost: 404, and the record must survive.
        self._video('orph1', channel_id='gone-channel', ghost=True)
        r = client.post('/api/videos/orph1/restore', headers=H)
        self.assertEqual(r.status_code, 404)
        self.assertIsNotNone(backend.get_video('orph1'))
        self._forget('orph1')
        # Not deleted: no re-download.
        self._video('present1', file_path='x/present1.mp4')
        with mock.patch.object(backend, 'get_executor') as ex:
            r = client.post('/api/videos/present1/restore', headers=H)
        self.assertTrue(r.get_json().get('already_downloaded'))
        ex.assert_not_called()
        self._forget('present1')

    def test_restore_redownloads_download_url_videos(self):
        # Videos added with "Download URL" live in the Uncategorized channel.
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        with backend._get_conn() as conn:
            conn.execute("DELETE FROM channels WHERE id = 'uncategorized'")
        self._video('oneoff1', channel_id='uncategorized', channel_name='Some Uploader', ghost=True)
        try:
            with mock.patch.object(backend, 'get_executor') as ex:
                r = client.post('/api/videos/oneoff1/restore', headers=H)
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.get_json().get('ok'))
            # submit(_worker, stub, channel, quality, skip_shorts, retries)
            args = ex.return_value.submit.call_args.args
            self.assertEqual(args[2]['id'], 'uncategorized')
            self.assertFalse(args[4])  # skip_shorts: a one-off may be a Short
            self.assertEqual(backend.get_all_dl()['oneoff1']['channel_name'], 'Some Uploader')
            self.assertTrue(backend.channel_exists('uncategorized'))
        finally:
            backend.remove_dl('oneoff1')
            self._forget('oneoff1')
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
        self.assertIsNotNone(backend.get_video('keep1'))
        self._forget('keep1')
        # A deleted video goes, with its links, but stays on the deleted list.
        self._video('gone1', ghost=True)
        conn = backend._get_conn()
        with conn:
            conn.execute("INSERT INTO playlists (id, name) VALUES ('pl-rm', 'Rm')")
            conn.execute("INSERT INTO playlist_videos (playlist_id, video_id, position) VALUES ('pl-rm', 'gone1', 0)")
            conn.execute("INSERT INTO watch_later (video_id, bucket) VALUES ('gone1', 'today')")
            conn.execute("INSERT INTO watch_progress (video_id, time) VALUES ('gone1', 12)")
        try:
            r = client.post('/api/videos/gone1/remove', headers=H)
            self.assertEqual(r.status_code, 200)
            self.assertIsNone(backend.get_video('gone1'))
            for table in ('playlist_videos', 'watch_later', 'watch_progress'):
                n = conn.execute(f"SELECT COUNT(*) FROM {table} WHERE video_id = 'gone1'").fetchone()[0]
                self.assertEqual(n, 0, table)
            self.assertIn('gone1', backend.get_deleted_ids())
        finally:
            with conn:
                conn.execute("DELETE FROM playlists WHERE id = 'pl-rm'")
                conn.execute("DELETE FROM deleted_ids WHERE video_id = 'gone1'")
            self._forget('gone1')

    def test_settings_hide_secrets_without_key(self):
        client = backend.app.test_client()
        s = backend.get_settings(); s['ntfy_url'] = 'https://ntfy.sh/secret'; backend.save_settings(s)
        anon = client.get('/api/settings').get_json()
        self.assertEqual(anon['ntfy_url'], '')
        self.assertTrue(anon['secrets_hidden'])
        keyed = client.get('/api/settings', headers={'X-API-Key': 'testkey'}).get_json()
        self.assertEqual(keyed['ntfy_url'], 'https://ntfy.sh/secret')
        self.assertEqual(client.get('/api/export').status_code, 401)
        # A masked object sent back must not wipe the real value.
        anon['card_density'] = 'compact'
        client.put('/api/settings', headers={'X-API-Key': 'testkey'}, json=anon)
        self.assertEqual(backend.get_settings()['ntfy_url'], 'https://ntfy.sh/secret')
        self.assertNotIn('secrets_hidden', backend.get_settings())
        s = backend.get_settings(); s['ntfy_url'] = ''; backend.save_settings(s)

    def test_import_validates_settings(self):
        import io as _io, json as _json
        client = backend.app.test_client()
        data = {'version': 1, 'channels': [], 'settings': {'cookie_file': '/etc/passwd', 'quality': 'evil'}}
        r = client.post('/api/import', headers={'X-API-Key': 'testkey'},
                        data={'file': (_io.BytesIO(_json.dumps(data).encode()), 'b.json')})
        self.assertEqual(r.status_code, 200)
        s = backend.get_settings()
        self.assertEqual(s['cookie_file'], 'passwd')
        self.assertNotEqual(s['quality'], 'evil')

    def test_bad_input_is_not_a_500(self):
        client = backend.app.test_client()
        H = {'X-API-Key': 'testkey'}
        self.assertEqual(client.get('/api/videos?page=abc').status_code, 200)
        self.assertEqual(client.put('/api/progress/x', headers=H, json={'time': 'abc'}).status_code, 400)
        self.assertEqual(client.post('/api/channels', headers=H, json=None,
                                     content_type='application/json', data='null').status_code, 400)

    def test_check_queued_while_running(self):
        backend._pending_checks.clear()
        self.assertTrue(backend.check_running.acquire(blocking=False))
        try:
            backend.check_for_new_videos('test-channel')
            self.assertIn('test-channel', backend._pending_checks)
        finally:
            backend.check_running.release()
        with mock.patch.object(backend.threading, 'Thread') as T:
            backend._run_pending_checks()
        T.assert_called_once()
        self.assertEqual(backend._pending_checks, set())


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

    def _forget(self, *vids):
        with backend._get_conn() as conn:
            for vid in vids:
                for table, col in (('videos', 'id'), ('deleted_ids', 'video_id'),
                                   ('skipped_ids', 'video_id'), ('watch_progress', 'video_id'),
                                   ('download_retries', 'video_id')):
                    conn.execute(f'DELETE FROM {table} WHERE {col} = ?', (vid,))
        for vid in vids:
            backend.active_downloads.pop(vid, None)
            backend._age_cache.pop(vid, None)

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
        stack.enter_context(mock.patch.object(backend, 'get_executor'))
        return stack

    def test_caught_up_all_mode_channel_switches_to_latest(self):
        # 'all' mode with an age limit moves to 'latest' once nothing is
        # missing. That branch used to crash and end the whole check.
        backend.add_channel({'id': 'caught-up', 'name': 'Caught Up', 'download_mode': 'all',
                             'url': 'https://www.youtube.com/@caughtup', 'max_days_old': 7})
        self._video('cu-have-001', channel_id='caught-up')
        try:
            with mock.patch.object(backend, 'fetch_channel_videos',
                                   return_value=([self._stub('cu-have-001')], None)):
                backend.check_for_new_videos('caught-up')
            deadline = time.time() + 5
            while (backend.get_channel('caught-up')['download_mode'] != 'latest'
                   and time.time() < deadline):
                time.sleep(0.05)
            self.assertEqual(backend.get_channel('caught-up')['download_mode'], 'latest')
        finally:
            backend.delete_channel('caught-up')
            self._forget('cu-have-001')

    def test_members_only_uploads_are_skipped_and_do_not_hide_a_public_one(self):
        backend.add_channel({'id': 'mo-latest', 'name': 'Members Latest', 'download_mode': 'latest',
                             'url': 'https://www.youtube.com/@memberslatest'})
        members = ('mo-member-1', 'mo-member-2', 'mo-member-3')
        stubs = [self._stub(v) for v in (*members, 'mo-public-1')]  # newest first
        s = backend.get_settings()
        hours_before = s.get('latest_recover_hours')
        s['latest_recover_hours'] = 72
        backend.save_settings(s)
        try:
            with self._fake_youtube(members_only=members), \
                 mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, None)):
                backend.check_for_new_videos('mo-latest')
            skipped = {row['video_id']: row for row in backend.get_skipped()}
            for vid in members:
                self.assertIn(vid, skipped)
                self.assertIn('members-only', skipped[vid]['reason'])
                self.assertEqual(skipped[vid]['channel_id'], 'mo-latest')
            self.assertEqual(backend.active_downloads.get('mo-public-1', {}).get('status'), 'queued')
        finally:
            s = backend.get_settings()
            s['latest_recover_hours'] = hours_before
            backend.save_settings(s)
            backend.delete_channel('mo-latest')
            self._forget(*members, 'mo-public-1')

    def test_members_only_upload_found_by_the_age_precheck_is_skipped(self):
        backend.add_channel({'id': 'mo-all', 'name': 'Members All', 'download_mode': 'all',
                             'url': 'https://www.youtube.com/@membersall', 'max_days_old': 30})
        stubs = [self._stub('mo-allmem-1'), self._stub('mo-allpub-1')]
        try:
            with self._fake_youtube(members_only=('mo-allmem-1',)), \
                 mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, None)):
                backend.check_for_new_videos('mo-all')
            self.assertIn('mo-allmem-1', backend.get_skipped_ids())
            self.assertEqual(backend.active_downloads.get('mo-allpub-1', {}).get('status'), 'queued')
        finally:
            backend.delete_channel('mo-all')
            self._forget('mo-allmem-1', 'mo-allpub-1')

    def test_removing_a_channel_deletes_its_downloads(self):
        client = backend.app.test_client()
        for keep_files in (False, True):
            with self.subTest(keep_files=keep_files):
                backend.add_channel({'id': 'rm-ch', 'name': 'Removed Channel',
                                     'url': 'https://www.youtube.com/@removed'})
                files = self._video_with_files('rm-vid-0001', channel_id='rm-ch',
                                               folder='Removed Channel')
                with backend._get_conn() as conn:
                    conn.execute("INSERT INTO download_retries (video_id, channel_id, url) "
                                 "VALUES ('rm-vid-0002', 'rm-ch', 'https://youtu.be/x')")
                    tag_id = conn.execute("INSERT INTO tags (name) VALUES ('rm-tag')").lastrowid
                    conn.execute('INSERT INTO channel_tags (channel_id, tag_id) VALUES (?, ?)',
                                 ('rm-ch', tag_id))
                try:
                    r = client.delete('/api/channels/rm-ch' + ('?keep_files=1' if keep_files else ''),
                                      headers=self.H)
                    self.assertEqual(r.status_code, 200)
                    self.assertIsNone(backend.get_channel('rm-ch'))
                    self.assertIsNone(backend.get_video('rm-vid-0001'))
                    self.assertNotIn('rm-vid-0002', [q['video_id'] for q in backend.get_download_queue()])
                    self.assertIsNone(backend._get_conn().execute(
                        "SELECT 1 FROM channel_tags WHERE channel_id = 'rm-ch'").fetchone())
                    media_and_subs, storyboard = files[:3], files[3:]
                    # Kept files stay where they are; the storyboard is UnTube's own cache.
                    self.assertEqual([p.exists() for p in media_and_subs], [keep_files] * 3)
                    self.assertEqual([p.exists() for p in storyboard], [False, False])
                    if not keep_files:
                        self.assertFalse((backend.DOWNLOADS_DIR / 'Removed Channel').exists())
                finally:
                    with backend._get_conn() as conn:
                        conn.execute("DELETE FROM channels WHERE id = 'rm-ch'")
                        conn.execute("DELETE FROM tags WHERE name = 'rm-tag'")
                    self._forget('rm-vid-0001', 'rm-vid-0002')
                    shutil.rmtree(backend.DOWNLOADS_DIR / 'Removed Channel', ignore_errors=True)
                    for p in files:
                        p.unlink(missing_ok=True)

    def test_every_deletion_path_removes_all_files_and_keeps_a_ghost(self):
        client = backend.app.test_client()
        conn = backend._get_conn()
        long_ago = (backend.datetime.now(backend.timezone.utc) - backend.timedelta(days=30)).isoformat()
        for cid in ('del-keep', 'del-age'):
            backend.add_channel({'id': cid, 'name': cid, 'url': f'https://www.youtube.com/@{cid}'})
        with conn:
            conn.execute("INSERT INTO playlists (id, name) VALUES ('pl-del', 'Deletion test')")

        def deleted_in_the_ui(vid):
            r = client.delete(f'/api/videos/{vid}', headers=self.H)
            self.assertEqual(r.status_code, 200)

        def rejected_retention(vid):
            backend.set_video_status(vid, 'rejected')
            with conn:
                conn.execute('UPDATE videos SET rejected_at = ? WHERE id = ?', (long_ago, vid))
            s = backend.get_settings(); s['rejected_retention_days'] = 1; backend.save_settings(s)
            try:
                backend._auto_delete_rejected()
            finally:
                s['rejected_retention_days'] = 0; backend.save_settings(s)

        def keep_last_n_retention(vid):
            self._video(f'{vid}-n', channel_id='del-keep', upload_date='20991231')
            backend.update_channel('del-keep', {'keep_last_n': 1})
            try:
                backend._enforce_channel_retention()
            finally:
                backend.update_channel('del-keep', {'keep_last_n': 0})

        def age_auto_delete(vid):
            with conn:
                conn.execute('UPDATE videos SET downloaded_at = ? WHERE id = ?', (long_ago, vid))
            backend.update_channel('del-age', {'auto_delete_days': 7})
            try:
                backend._auto_delete_old_videos()
            finally:
                backend.update_channel('del-age', {'auto_delete_days': None})

        def missing_file_reconciled(vid):
            (backend.DOWNLOADS_DIR / backend.get_video(vid)['file_path']).unlink()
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
                        conn.execute('INSERT OR REPLACE INTO watch_progress VALUES (?,?,?)',
                                     (vid, 30, long_ago))
                        conn.execute("INSERT INTO playlist_videos (playlist_id, video_id, position) "
                                     "VALUES ('pl-del', ?, 0)", (vid,))
                    trigger(vid)
                    self.assertEqual([p.name for p in files if p.exists()], [])
                    row = backend.get_video(vid)
                    self.assertIsNotNone(row, 'the row is kept as a ghost')
                    self.assertTrue(row['ghost'])
                    self.assertEqual(row['file_path'], '')
                    self.assertIn(vid, backend.get_deleted_ids())
                    self.assertIsNone(conn.execute(
                        'SELECT 1 FROM watch_progress WHERE video_id = ?', (vid,)).fetchone())
                    self.assertIsNotNone(conn.execute(
                        "SELECT 1 FROM playlist_videos WHERE playlist_id = 'pl-del' AND video_id = ?",
                        (vid,)).fetchone(), 'the video stays in its playlists')
        finally:
            with conn:
                conn.execute("DELETE FROM playlists WHERE id = 'pl-del'")
                conn.execute("DELETE FROM channels WHERE id IN ('del-keep', 'del-age')")
            self._forget(*[c[0] for c in cases], 'del-keep-001-n')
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
            self.assertIsNotNone(backend.get_video('scannew0001'))
        finally:
            self._forget('scanknown01', 'scannew0001')
            shutil.rmtree(month, ignore_errors=True)

    def test_new_feed_filter_is_saved(self):
        client = backend.app.test_client()
        before = backend.get_settings().get('feed_filter', 'All')
        try:
            r = client.put('/api/settings', headers=self.H, json={'feed_filter': 'New'})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(client.get('/api/settings').get_json()['feed_filter'], 'New')
        finally:
            client.put('/api/settings', headers=self.H, json={'feed_filter': before})

    def _capture_notifications(self, send):
        sent = []
        with mock.patch('urllib.request.urlopen',
                        side_effect=lambda req, timeout=None: sent.append(req)):
            send()
        return sent

    def test_new_video_notifications_link_to_the_video(self):
        client = backend.app.test_client()
        before = {k: backend.get_settings().get(k, '') for k in ('app_url', 'ntfy_url', 'webhook_url')}
        video = {'id': 'linkvid0001', 'title': 'A video', 'thumbnail': ''}
        channel = {'id': 'test-channel', 'name': 'Test Channel'}
        discord = 'https://discord.com/api/webhooks/1/token'
        generic = 'https://hooks.example/untube'

        def send(webhook_url, app_url):
            r = client.put('/api/settings', headers=self.H, json={
                'app_url': app_url, 'ntfy_url': 'https://ntfy.example/untube',
                'webhook_url': webhook_url})
            self.assertEqual(r.status_code, 200)
            sent = self._capture_notifications(lambda: backend._send_notifications(video, channel))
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
        before = backend.get_settings()
        s = dict(before, ntfy_url='', webhook_url='https://discord.com/api/webhooks/1/token')
        backend.save_settings(s)
        try:
            sent = self._capture_notifications(lambda: backend._send_event_notification(
                'channel_error', 'Channel check failing', 'Some Channel: HTTP Error 404'))
            embed = json.loads(sent[0].data)['embeds'][0]
            self.assertEqual(embed['title'], 'Channel check failing')
            self.assertEqual(embed['description'], 'Some Channel: HTTP Error 404')
        finally:
            backend.save_settings(before)

    def test_test_notification_links_to_the_app(self):
        client = backend.app.test_client()
        before = {k: backend.get_settings().get(k, '') for k in ('app_url', 'ntfy_url', 'webhook_url')}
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
        backend.cancelled_downloads.add('v1')
        with self.assertRaises(backend.yt_dlp.utils.DownloadCancelled):
            backend.make_postprocessor_hook('v1')({'status': 'started', 'postprocessor': 'Merger'})


if __name__ == '__main__':
    unittest.main()
