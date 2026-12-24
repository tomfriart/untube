import contextlib
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import kit
import library
from kit import backend
import watching


def make_clip(path, seconds=3, comment='abc123'):
    """A small real mp4 (video + audio) with an embedded comment tag."""
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
         '-f', 'lavfi', '-i', f'testsrc2=size=320x240:rate=25:duration={seconds}',
         '-f', 'lavfi', '-i', f'sine=duration={seconds}',
         '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
         '-metadata', f'comment={comment}', str(path)],
        check=True)
    return path


def make_jpeg(path, color='red'):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
         '-f', 'lavfi', '-i', f'color=c={color}:size=640x360', '-frames:v', '1',
         '-pix_fmt', 'yuvj420p', str(path)], check=True)
    return path


def probe(path):
    import json
    out = subprocess.run(['ffprobe', '-v', 'error', '-print_format', 'json',
                          '-show_format', '-show_streams', str(path)],
                         capture_output=True, check=True).stdout
    return json.loads(out)


def is_jpeg(path):
    return Path(path).read_bytes()[:3] == b'\xff\xd8\xff'


class ThumbTestBase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for d in (backend.DATA_DIR, backend.DOWNLOADS_DIR):
            d.mkdir(parents=True, exist_ok=True)
        backend.init_db()
        if not kit.channel('thumb-channel'):
            kit.follow({'id': 'thumb-channel', 'name': 'Thumb Channel',
                                 'url': 'https://www.youtube.com/@thumb'})

    def video(self, vid, media=True, **kw):
        rel = ''
        if media:
            rel = f'Thumb Channel/2026-12/Clip [{vid}].mp4'
            make_clip(backend.DOWNLOADS_DIR / rel)
        kit.video(backend._get_conn(), vid, state='removed' if kw.pop('ghost', False) else 'active', file=False, **{
            'title': vid, 'channel_id': 'thumb-channel', 'channel_name': 'Thumb Channel', 'duration': 3, 'file_path': rel,
            'thumbnail': f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg', 'downloaded_at': kit.ago(), **kw})
        self.addCleanup(self.forget, vid)
        return kit.get_video(vid)

    def forget(self, vid):
        kit.forget(vid)
        p = backend.THUMBS_DIR / f'{vid}.jpg'
        if p.exists():
            p.unlink()


class LocalThumbTests(ThumbTestBase):
    def test_frame_from_video_when_youtube_has_nothing(self):
        v = self.video('thFrame1')
        with mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError('offline')):
            p = backend.ensure_thumbnail(v)
        self.assertEqual(p, backend.THUMBS_DIR / 'thFrame1.jpg')
        self.assertTrue(is_jpeg(p))

    def test_uses_the_thumbnail_cache_first(self):
        import hashlib
        v = self.video('thCache1', media=False)
        backend.THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cached = backend.THUMB_CACHE_DIR / f"{hashlib.md5(v['thumbnail'].encode()).hexdigest()}.jpg"
        make_jpeg(cached)
        self.addCleanup(cached.unlink)
        with mock.patch.object(backend, '_fetch_remote_image') as fetch:
            p = backend.ensure_thumbnail(v)
        fetch.assert_not_called()
        self.assertTrue(is_jpeg(p))

    def test_downloads_from_youtube(self):
        v = self.video('thNet1', media=False)
        img = make_jpeg(Path(tempfile.mkdtemp()) / 'x.jpg', 'blue').read_bytes()
        with mock.patch.object(backend, '_fetch_remote_image', return_value=(img, 'image/jpeg')) as fetch:
            p = backend.ensure_thumbnail(v)
        self.assertEqual(fetch.call_args.args[0], v['thumbnail'])
        self.assertTrue(is_jpeg(p))

    def test_existing_thumbnail_is_kept(self):
        v = self.video('thKeep1', media=False)
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        dest = backend.THUMBS_DIR / 'thKeep1.jpg'
        dest.write_bytes(b'\xff\xd8\xffkeep')
        with mock.patch.object(backend, '_fetch_remote_image') as fetch:
            self.assertEqual(backend.ensure_thumbnail(v), dest)
        fetch.assert_not_called()
        self.assertEqual(dest.read_bytes(), b'\xff\xd8\xffkeep')

    def test_nothing_available(self):
        v = self.video('thNone1', media=False)
        with mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError('offline')):
            self.assertIsNone(backend.ensure_thumbnail(v))
        self.assertFalse((backend.THUMBS_DIR / 'thNone1.jpg').exists())

    def test_bad_ids_are_refused(self):
        self.assertIsNone(backend.ensure_thumbnail({'id': '../../etc/passwd'}))

    def test_route(self):
        client = backend.app.test_client()
        v = self.video('thRoute1', media=False)
        r = client.get('/api/videos/thRoute1/thumb')
        self.assertEqual(r.status_code, 302)
        self.assertIn('/api/thumb?url=', r.headers['Location'])
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        make_jpeg(backend.THUMBS_DIR / 'thRoute1.jpg')
        r = client.get('/api/videos/thRoute1/thumb')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.mimetype, 'image/jpeg')
        r.close()
        self.assertEqual(client.get('/api/videos/unknown1/thumb').status_code, 404)
        self.assertIsNotNone(v)

    def test_remove_for_good_deletes_it(self):
        self.video('thGone1', media=False, ghost=True)
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        make_jpeg(backend.THUMBS_DIR / 'thGone1.jpg')
        r = backend.app.test_client().post('/api/videos/thGone1/remove', headers={'X-API-Key': 'testkey'})
        self.assertEqual(r.status_code, 200)
        self.assertFalse((backend.THUMBS_DIR / 'thGone1.jpg').exists())


class EmbedCoverTests(ThumbTestBase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(dir=backend.DOWNLOADS_DIR))
        self.media = make_clip(self.dir / 'Clip [cov1].mp4')
        self.jpg = make_jpeg(self.dir / 'cover.jpg')
        os.utime(self.media, (1_700_000_000, 1_700_000_000))
        self.before = self.media.read_bytes()

    def leftovers(self):
        return [p.name for p in self.dir.iterdir() if 'tmp' in p.name]

    def test_embeds_and_keeps_everything(self):
        old = probe(self.media)
        self.assertEqual(backend.embed_cover(self.media, self.jpg), 'embedded')
        new = probe(self.media)
        covers = [s for s in new['streams'] if s.get('disposition', {}).get('attached_pic')]
        self.assertEqual(len(covers), 1)
        self.assertEqual([s['codec_name'] for s in new['streams'] if s not in covers],
                         [s['codec_name'] for s in old['streams']])
        self.assertAlmostEqual(float(new['format']['duration']), float(old['format']['duration']), delta=0.1)
        self.assertEqual(new['format']['tags'].get('comment'), 'abc123')
        self.assertEqual(int(self.media.stat().st_mtime), 1_700_000_000)
        self.assertEqual(self.leftovers(), [])

    def test_already_has_a_cover(self):
        self.assertEqual(backend.embed_cover(self.media, self.jpg), 'embedded')
        after = self.media.read_bytes()
        self.assertEqual(backend.embed_cover(self.media, self.jpg), 'already')
        self.assertEqual(self.media.read_bytes(), after)

    def test_not_enough_space(self):
        import collections
        usage = collections.namedtuple('usage', 'total used free')(10**12, 10**12, 10)
        with mock.patch.object(backend.shutil, 'disk_usage', return_value=usage):
            self.assertEqual(backend.embed_cover(self.media, self.jpg), 'skipped:space')
        self.assertEqual(self.media.read_bytes(), self.before)

    def test_broken_image_leaves_the_original(self):
        self.jpg.write_bytes(b'not an image')
        self.assertTrue(backend.embed_cover(self.media, self.jpg).startswith('failed:'))
        self.assertEqual(self.media.read_bytes(), self.before)
        self.assertEqual(self.leftovers(), [])

    def test_failed_check_leaves_the_original(self):
        with mock.patch.object(backend, '_cover_copy_problem', return_value='duration'):
            self.assertEqual(backend.embed_cover(self.media, self.jpg), 'failed:duration')
        self.assertEqual(self.media.read_bytes(), self.before)
        self.assertEqual(self.leftovers(), [])

    def test_video_deleted_during_the_rewrite_stays_deleted(self):
        def delete_then_pass(old, new):
            self.media.unlink()
            return None
        with mock.patch.object(backend, '_cover_copy_problem', side_effect=delete_then_pass):
            self.assertEqual(backend.embed_cover(self.media, self.jpg), 'failed:gone')
        self.assertFalse(self.media.exists())
        self.assertEqual(self.leftovers(), [])

    def test_started_playing_during_the_rewrite(self):
        self.assertEqual(backend.embed_cover(self.media, self.jpg, may_replace=lambda: False),
                         'skipped:in-use')
        self.assertEqual(self.media.read_bytes(), self.before)
        self.assertEqual(self.leftovers(), [])

    def test_missing_files(self):
        self.assertEqual(backend.embed_cover(self.dir / 'nope.mp4', self.jpg), 'failed:missing')
        self.assertEqual(backend.embed_cover(self.media, self.dir / 'nope.jpg'), 'failed:missing')


class CoverBackfillTests(ThumbTestBase):
    def flag(self, vid):
        return backend._get_conn().execute(
            'SELECT cover_embedded FROM videos WHERE id = ?', (vid,)).fetchone()[0]

    def run_backfill(self):
        with mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError('offline')):
            backend.run_cover_backfill()

    def test_embeds_and_marks_done(self):
        self.video('bfTodo1')
        self.run_backfill()
        self.assertEqual(self.flag('bfTodo1'), 1)
        self.assertTrue((backend.THUMBS_DIR / 'bfTodo1.jpg').is_file())
        media = backend.DOWNLOADS_DIR / kit.get_video('bfTodo1')['file_path']
        self.assertTrue(any(s.get('disposition', {}).get('attached_pic') for s in probe(media)['streams']))

    def test_done_ghost_and_recently_watched_are_skipped(self):
        self.video('bfDone1')
        with backend._get_conn() as conn:
            conn.execute("UPDATE videos SET cover_embedded = 1 WHERE id = 'bfDone1'")
        self.video('bfGhost1', media=False, ghost=True)
        self.video('bfWatch1')
        watching.set_time(backend._get_conn(), 1, 'bfWatch1', 30)
        self.addCleanup(watching.set_time, backend._get_conn(), 1, 'bfWatch1', 0)
        with mock.patch.object(backend, 'embed_cover', return_value='embedded') as embed:
            self.run_backfill()
        embed.assert_not_called()
        self.assertEqual(self.flag('bfWatch1'), 0)

    def test_stale_temp_files_are_cleaned_fresh_ones_kept(self):
        folder = backend.DOWNLOADS_DIR / 'Thumb Channel' / 'tmpcheck'
        folder.mkdir(parents=True, exist_ok=True)
        stale, fresh = folder / '.Old [a1].cover.tmp', folder / '.New [b1].cover.tmp'
        for p in (stale, fresh):
            p.write_bytes(b'x')
        os.utime(stale, (1_700_000_000, 1_700_000_000))
        self.run_backfill()
        self.assertFalse(stale.exists())
        self.assertTrue(fresh.exists())
        fresh.unlink()

    def test_rows_changed_since_the_run_started_are_rechecked(self):
        self.video('bfLate1')
        with backend._get_conn() as conn:
            conn.execute("UPDATE videos SET file_path = '' WHERE id = 'bfLate1'")
        # The run read its list before the delete happened.
        with mock.patch.object(backend, '_cover_todo', return_value=[{'id': 'bfLate1'}]), \
             mock.patch.object(backend, 'embed_cover') as embed:
            self.run_backfill()
        embed.assert_not_called()

    def test_failures_stay_to_do(self):
        self.video('bfFail1')
        with mock.patch.object(backend, 'embed_cover', return_value='failed:ffmpeg'):
            self.run_backfill()
        self.assertEqual(self.flag('bfFail1'), 0)

    def test_new_download_gets_a_cover(self):
        v = self.video('bfNew1')
        with mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError('offline')):
            self.assertEqual(backend._thumbnail_and_cover(v), 'embedded')
        self.assertEqual(self.flag('bfNew1'), 1)
        # A re-download replaces the file, so the old mark must not stick.
        with mock.patch.object(backend, 'embed_cover', return_value='failed:ffmpeg'):
            self.assertEqual(backend._thumbnail_and_cover(v), 'failed:ffmpeg')
        self.assertEqual(self.flag('bfNew1'), 0)


class DownloadGetsCoverTests(ThumbTestBase):
    def test_cancelled_at_the_last_moment(self):
        """The file is there already when the last one does not want it any more."""
        clip = []
        with self.youtube('dlLate1', lambda path: (clip.append(path), backend._cancel(1, {'dlLate1'}))):
            kit.want({'id': 'dlLate1', 'title': 'Clip'}, 'thumb-channel', 1000)
            self.assertIsNone(backend._download(backend._next_download()))
        self.assertEqual((clip[0].exists(), kit.state('dlLate1'), kit.waiting('dlLate1'), kit.get_video('dlLate1')), (False, None, None, None))
        self.assertIsNone(library.facts(backend._get_conn(), 'dlLate1'))
        self.assertEqual((backend.active_downloads, backend.cancelled_downloads), ({}, {}))

    def test_an_earlier_file_is_not_in_the_way(self):
        """Deleted, but the disk did not let go of it; then the video is downloaded again."""
        rel = 'Thumb Channel/2020-01/Earlier [dlAgain1].mp4'
        old = backend.DOWNLOADS_DIR / rel
        make_clip(old)
        kit.fill(backend._get_conn(), 'leftovers', {'video': 'dlAgain1', 'file_path': rel}); backend._get_conn().commit()
        with self.youtube('dlAgain1'):
            kit.want({'id': 'dlAgain1', 'title': 'Clip'}, 'thumb-channel', 1000)
            entry = backend._download(backend._next_download())
        self.assertEqual((old.exists(), os.path.basename(entry['file_path']), (backend.DOWNLOADS_DIR / entry['file_path']).exists()), (False, 'Clip [dlAgain1].mp4', True))

    def youtube(self, vid, came=lambda path: None):
        """yt-dlp that makes a real small video, and then calls `came` with where it is."""
        self.addCleanup(self.forget, vid)
        self.addCleanup(kit.save_settings, kit.settings())
        kit.save_settings({**kit.settings(), 'skip_shorts': False})  # it takes 3 seconds
        month = backend.datetime.now().strftime('%Y-%m')

        class FakeYDL:
            def __init__(self, opts):
                self.pps = []
            def __enter__(self):
                return self
            def __exit__(self, *a):
                return False
            def add_post_processor(self, pp, when=None):
                self.pps.append(pp)
            def download(self, urls):
                dest = backend.DOWNLOADS_DIR / 'Thumb Channel' / month / f'Clip [{vid}].mp4'
                make_clip(dest)
                info = {'id': vid, 'title': 'Clip', 'duration': 3,
                        'thumbnail': f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg',
                        'upload_date': month.replace('-', '') + '01'}
                for pp in self.pps:
                    pp.run(info)
                came(dest)

        stack = contextlib.ExitStack()
        for patch in (mock.patch.object(backend.yt_dlp, 'YoutubeDL', FakeYDL), mock.patch.object(backend, '_rate_limit'), mock.patch.object(backend, '_fetch_remote_image', side_effect=OSError('offline'))):
            stack.enter_context(patch)
        return stack

    def test_full_download(self):
        vid = 'dlCover1'
        stub = {'id': vid, 'url': f'https://www.youtube.com/watch?v={vid}', 'title': 'Clip',
                'duration': 3, 'thumbnail': f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg'}
        with self.youtube(vid), mock.patch.object(backend, '_fetch_auto_subtitles', return_value=None):
            entry = backend._download(kit.job(stub, 'thumb-channel'))
        self.assertIsNotNone(entry)
        v = kit.get_video(vid)
        self.assertEqual(backend._get_conn().execute(
            'SELECT cover_embedded FROM videos WHERE id = ?', (vid,)).fetchone()[0], 1)
        self.assertTrue((backend.THUMBS_DIR / f'{vid}.jpg').is_file())
        streams = probe(backend.DOWNLOADS_DIR / v['file_path'])['streams']
        self.assertTrue(any(s.get('disposition', {}).get('attached_pic') for s in streams))


class ThumbProxyTests(ThumbTestBase):
    def test_proxy(self):
        import urllib.error
        client = backend.app.test_client()
        self.assertEqual(client.get('/api/thumb?url=ftp://x').status_code, 400)
        self.assertEqual(client.get('/api/thumb?url=https://evil.example/a.jpg').status_code, 403)
        self.assertEqual(client.get('/api/thumb?url=https://i.ytimg.com.evil.example/a.jpg').status_code, 403)
        url = 'https://i.ytimg.com/vi/proxy1/hqdefault.jpg'
        cache = backend._thumb_cache_file(url)
        self.addCleanup(lambda: cache.exists() and cache.unlink())
        with mock.patch.object(backend, '_fetch_remote_image', return_value=(b'\xff\xd8\xffimg', 'image/jpeg')):
            r = client.get('/api/thumb', query_string={'url': url})
        self.assertEqual((r.status_code, r.data), (200, b'\xff\xd8\xffimg'))
        self.assertEqual(cache.read_bytes(), b'\xff\xd8\xffimg')
        with mock.patch.object(backend, '_fetch_remote_image') as fetch:
            r = client.get('/api/thumb', query_string={'url': url})
            self.assertEqual(r.status_code, 200)
            r.close()
        fetch.assert_not_called()
        other = 'https://i.ytimg.com/vi/proxy2/hqdefault.jpg'
        for err, code in ((urllib.error.HTTPError(other, 404, 'nf', {}, None), 404),
                          (ValueError('not an image'), 415), (ValueError('too large'), 413),
                          (OSError('down'), 502)):
            with mock.patch.object(backend, '_fetch_remote_image', side_effect=err):
                self.assertEqual(client.get('/api/thumb', query_string={'url': other}).status_code, code)

    def test_fetch_refuses_other_hosts(self):
        with self.assertRaises(ValueError):
            backend._fetch_remote_image('https://evil.example/a.jpg')


if __name__ == '__main__':
    unittest.main()
