"""Pictures of videos in the size they are shown, whole or not at all."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import kit
import pictures
from kit import backend
from test_thumbs import ThumbTestBase, make_jpeg, probe


def wide(data):
    """How wide a picture is."""
    f = Path(tempfile.mkdtemp()) / 'x'
    f.write_bytes(data)
    return probe(f)['streams'][0]['width']


def make_large(path):
    """As YouTube gives them: 1280 wide, with a lot in it."""
    import subprocess
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720', '-frames:v', '1', '-pix_fmt', 'yuvj420p', '-q:v', '3', str(path)], check=True)
    return path


class SmallTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.one = make_large(self.dir / 'one.jpg')

    def test_as_wide_as_asked_and_much_lighter(self):
        for w in pictures.WIDTHS:
            p = pictures.small(self.one, w)
            self.assertEqual((p, p.read_bytes()[:4], wide(p.read_bytes())), (self.dir / 'small' / f'one.{w}.webp', b'RIFF', w))
        self.assertLess(pictures.small(self.one, 720).stat().st_size, self.one.stat().st_size / 2)
        self.assertEqual([p.name for p in (self.dir / 'small').iterdir() if p.suffix != '.webp'], [])

    def test_never_wider_than_it_was(self):
        self.assertEqual(wide(pictures.small(make_jpeg(self.dir / 'low.jpg'), 720).read_bytes()), 640)

    def test_one_that_is_light_already_stays_as_it_is(self):
        light = make_jpeg(self.dir / 'light.jpg')
        with mock.patch.object(pictures.subprocess, 'run', return_value=mock.Mock(stdout=b'RIFF' + b'x' * 10 ** 6)):
            self.assertEqual(pictures.small(light, 720).read_bytes(), light.read_bytes())

    def test_made_once_and_anew_for_another_picture(self):
        p = pictures.small(self.one, 360)
        with mock.patch.object(pictures.subprocess, 'run') as run:
            self.assertEqual(pictures.small(self.one, 360), p)
        run.assert_not_called()
        was = p.read_bytes()
        make_jpeg(self.one)
        os.utime(self.one, ns=(p.stat().st_mtime_ns + 10 ** 9,) * 2)
        self.assertNotEqual(pictures.small(self.one, 360).read_bytes(), was)

    def test_what_is_no_picture_and_a_server_that_is_busy_give_the_one_that_is_there(self):
        self.one.write_bytes(b'nothing')
        self.assertEqual(pictures.small(self.one, 360), self.one)
        with mock.patch.object(pictures, 'PATIENCE', .01), mock.patch.object(pictures, '_slots', pictures.threading.BoundedSemaphore(1)):
            pictures._slots.acquire()
            self.assertEqual(pictures.small(make_large(self.dir / 'two.jpg'), 360), self.dir / 'two.jpg')

    def test_beforehand_all_that_is_missing_and_no_more(self):
        make_jpeg(self.dir / 'two.jpg')
        pictures.small(self.one, 360)
        self.assertEqual(pictures.make_all(self.dir), 3)
        self.assertEqual(pictures.make_all(self.dir), 0)
        self.assertEqual(sorted(p.name for p in (self.dir / 'small').iterdir()), ['one.360.webp', 'one.720.webp', 'two.360.webp', 'two.720.webp'])
        self.assertEqual(pictures.make_all(self.dir / 'nowhere'), 0)

    def test_stops_with_the_server(self):
        self.assertEqual(pictures.make_all(self.dir, lambda: True), 0)

    def test_old_ones_go(self):
        old, new = pictures.small(self.one, 360), pictures.small(self.one, 720)
        os.utime(old, (1, 1))
        pictures.tidy(self.dir, 30)
        self.assertEqual((old.exists(), new.exists()), (False, True))

    def test_nobody_gets_the_half_of_one_that_is_being_written(self):
        seen = []
        real = Path.write_bytes
        with mock.patch.object(Path, 'write_bytes', lambda p, data: (seen.append((p.name, (self.dir / 'x.jpg').exists())), real(p, data))[1]):
            pictures.keep(self.dir / 'x.jpg', b'whole')
        self.assertEqual([(name != 'x.jpg', there) for name, there in seen], [(True, False)])
        self.assertEqual((self.dir / 'x.jpg').read_bytes(), b'whole')


class RouteTests(ThumbTestBase):
    def get(self, address):
        r = backend.app.test_client().get(address)
        self.addCleanup(r.close)
        return r

    def test_the_picture_of_a_video_in_the_size_that_is_asked(self):
        self.video('piWide1', media=False)
        make_large(backend.THUMBS_DIR / 'piWide1.jpg')
        self.addCleanup(lambda: backend._files().forget('piWide1'))
        for w in ('360', '720', '1080'):
            r = self.get(f'/api/videos/piWide1/thumb?w={w}')
            self.assertEqual((r.status_code, r.mimetype, wide(r.data)), (200, 'image/webp', int(w)))
            self.assertEqual(r.cache_control.max_age, 7 * 86400)
        for w in ('', '5000', '-1', '360.0', 'x'):
            r = self.get(f'/api/videos/piWide1/thumb?w={w}')
            self.assertEqual((r.status_code, r.mimetype, wide(r.data)), (200, 'image/jpeg', 1280), w)

    def test_one_that_could_not_be_made_small_is_soon_asked_for_again(self):
        self.video('piBroken1', media=False)
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        (backend.THUMBS_DIR / 'piBroken1.jpg').write_bytes(b'\xff\xd8\xffno')
        r = self.get('/api/videos/piBroken1/thumb?w=360')
        self.assertEqual((r.status_code, r.data, r.cache_control.max_age), (200, b'\xff\xd8\xffno', 3600))

    def test_one_of_youtube_as_well_and_the_way_there_keeps_the_size(self):
        self.video('piFar1', media=False)
        r = self.get('/api/videos/piFar1/thumb?w=360')
        self.assertEqual(r.status_code, 302)
        self.assertRegex(r.headers['Location'], r'[?&]w=360(&|$)')
        data = make_large(Path(tempfile.mkdtemp()) / 'x.jpg').read_bytes()
        for f in (backend.THUMB_CACHE_DIR, backend.THUMB_CACHE_DIR / 'small'):
            for p in f.glob('*.*'):
                p.unlink()
        with mock.patch.object(backend, '_fetch_remote_image', return_value=(data, 'image/jpeg')) as fetch:
            r = self.get(r.headers['Location'])
            self.assertEqual((r.status_code, r.mimetype, wide(r.data), r.cache_control.max_age), (200, 'image/webp', 360, 7 * 86400))
            r = self.get('/api/thumb?url=https://i.ytimg.com/vi/piFar1/maxresdefault.jpg')
            self.assertEqual((r.status_code, r.mimetype, r.data), (200, 'image/jpeg', data))
        fetch.assert_called_once()

    def test_goes_with_the_video(self):
        self.video('piGone1', media=False, ghost=True)
        small = pictures.small(make_large(backend.THUMBS_DIR / 'piGone1.jpg'), 360)
        self.assertTrue(small.exists())
        self.assertEqual(backend.app.test_client().post('/api/videos/piGone1/remove', headers={'X-API-Key': 'testkey'}).status_code, 200)
        self.assertFalse(small.exists())

    def test_a_new_video_has_them_at_once(self):
        v = self.video('piNew1', media=False)
        data = make_large(Path(tempfile.mkdtemp()) / 'x.jpg').read_bytes()
        self.addCleanup(lambda: backend._files().forget('piNew1'))
        with mock.patch.object(backend, '_fetch_remote_image', return_value=(data, 'image/jpeg')):
            backend.ensure_thumbnail(v)
        self.assertEqual(sorted(p.name for p in (backend.THUMBS_DIR / 'small').glob('piNew1.*')), ['piNew1.360.webp', 'piNew1.720.webp'])


class AllowedTests(unittest.TestCase):
    """In another size nobody gets more than they had."""

    def test_the_same_questions_are_asked(self):
        conn = kit.empty_library(self)
        kit.family(conn)
        kit.video(conn, 'a1')
        make_large(backend.THUMBS_DIR / 'a1.jpg')
        for w in ('', '?w=360'):
            for name, status in (('Robin', 200), ('Noor', 404), ('Finn', 403), (None, 401)):
                r = kit.client(name).get(f'/api/videos/a1/thumb{w}')
                self.assertEqual(r.status_code, status, (name, w))
                if status == 200:
                    self.assertTrue(r.cache_control.private and not r.cache_control.public)
                r.close()


if __name__ == '__main__':
    unittest.main()
