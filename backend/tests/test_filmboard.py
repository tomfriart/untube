"""The small pictures of a whole film, for who drags along its line."""
import shutil
import subprocess
import time
import unittest
from collections import Counter
from pathlib import Path
from unittest import mock

import filmboard
import filmpics
import films
import filmstream
from tests import clips, kit
from tests.test_films import Case

backend = kit.backend


def film(seconds, wide=1920, high=1080, hdr=False, shape=None):
    return filmstream.Film('x', Path('/not/there.mkv'), {'duration': seconds, 'picture': {'width': wide, 'height': high, 'shape': shape or wide / high, 'hdr': hdr, 'codec': 'h264', 'depth': 8}}, [])


def brighter():
    """Every second a little lighter: from 16 to 226 in half a minute."""
    return clips.clip('brighter.mkv', 29.5, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 12, '-pix_fmt', 'yuv420p', '-c:a', 'aac', picture="color=black:s=320x180:r=12,geq=lum='16+7*T':cb=128:cr=128")


def tiles(path, meta):
    """How bright each picture is."""
    w, h, rows = meta['cols'] * meta['tile_w'], meta['tile_h'], -(-meta['count'] // meta['cols'])
    data = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vf', f'scale={w}:{rows * h}', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], capture_output=True, check=True).stdout
    assert len(data) == w * h * rows, (len(data), w, h, rows)
    middle = lambda n: (n // meta['cols'] * h + h // 2) * w + n % meta['cols'] * meta['tile_w'] + meta['tile_w'] // 2
    return [data[middle(n)] for n in range(meta['count'])]


class PlanTests(unittest.TestCase):
    def test_enough_to_find_a_scene_and_never_too_many(self):
        say = lambda f: tuple(filmboard.plan(f)[k] for k in ('interval', 'count', 'tile_w', 'tile_h', 'cols'))
        self.assertEqual(say(film(7200, 1920, 800)), (24, 300, 160, 66, 10))
        self.assertEqual(say(film(1500)), (10, 150, 160, 90, 10))
        self.assertEqual(say(film(7)), (10, 1, 160, 90, 10))
        self.assertEqual(say(film(1501, 720, 576, shape=16 / 9)), (10, 151, 160, 90, 10))
        self.assertEqual(say(film(100, 1080, 1920)), (10, 10, 90, 160, 10))

    def test_the_rough_ones_are_spread_over_all_of_it(self):
        self.assertEqual(filmboard.order(14), [0, 12, 3, 6, 9, 1, 2, 4, 5, 7, 8, 10, 11, 13])


class BoardTests(Case):
    def setUp(self):
        super().setUp()
        shutil.copyfile(brighter(), self.media / 'films/The night train (2019)/The night train (2019).mkv')
        p = mock.patch.object(filmboard, 'LEAST', 1); p.start(); self.addCleanup(p.stop)
        shutil.rmtree(films.pictures(), True); self.addCleanup(shutil.rmtree, films.pictures(), True); self.addCleanup(filmboard.stop)
        self.id = next(i for name, i in self.look().items() if 'night train' in name)

    def until(self, test, who=None, seconds=20):
        end = time.time() + seconds
        while time.time() < end:
            got = self.get(f'{self.id}/board', who=who).get_json()
            if test(got):
                return got
            time.sleep(.05)
        self.fail(f'waited in vain, the last answer was {got}')

    def picture(self, got, code=200):
        return self.get(got['url'].removeprefix('/api/films/'), code)

    def file(self, r):
        path = self.media / 'sheet.webp'; path.write_bytes(r.data); r.close()
        return path

    def test_every_picture_is_of_its_own_moment(self):
        self.assertEqual(self.get(f'{self.id}/board').get_json(), {'more': True})
        got = self.until(lambda g: not g['more'])
        self.assertEqual({k: x for k, x in got.items() if k != 'url'}, {'more': False, 'cols': 10, 'rows': 3, 'tile_w': 160, 'tile_h': 90, 'interval': 1, 'count': 30})
        with self.picture(got) as r:
            self.assertEqual((r.mimetype, r.headers['Cache-Control']), ('image/webp', films.FOREVER))
            for n, light in enumerate(tiles(self.file(r), got)):
                moment = light / 7 / 255 * 219  # the keyframe before it, and there is one every second
                self.assertTrue(n - 1.2 < moment < n + .8, f'picture {n} is of second {moment:.1f}')

    def test_sharper_than_the_place_it_is_shown_in(self):
        self.until(lambda g: not g['more']); sheet = next((films.pictures() / 'boards').glob('*.webp'))
        says = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(sheet)], capture_output=True, text=True).stdout.strip()
        self.assertEqual(says, '2400,408')  # 240 x 136 each, in three rows of ten

    def test_a_few_come_first(self):
        real, let = filmboard._one, []
        self.addCleanup(let.append, 1)
        def slow(f, at, w, h):
            while len(let) == 0 and at not in (.5, 12.5, 24.5): time.sleep(.02)
            return real(f, at, w, h)
        with mock.patch.object(filmboard, '_one', slow):
            rough = self.until(lambda g: 'url' in g)
            self.assertEqual((rough['more'], rough['count'], rough['interval']), (True, 3, 12))
            with self.picture(rough) as r:
                lights = tiles(self.file(r), rough)
            self.assertEqual(lights, sorted(lights)); self.assertLess(lights[0], 20); self.assertGreater(lights[-1], 170)
            let.append(1); whole = self.until(lambda g: not g['more'])
        self.assertNotEqual(whole['url'], rough['url']); self.assertEqual(whole['count'], 30)
        self.assertEqual(len(list((films.pictures() / 'boards').iterdir())), 1)

    def test_made_once_for_everybody(self):
        self.until(lambda g: not g['more'])
        with mock.patch.object(filmboard, '_one', side_effect=AssertionError):
            self.assertFalse(self.get(f'{self.id}/board').get_json()['more'])

    def test_no_further_when_nobody_watches_any_more(self):
        asked, real = Counter(), filmboard._one
        def count(f, at, w, h): asked[at] += 1; time.sleep(.02); return real(f, at, w, h)
        with mock.patch.object(filmboard, '_one', count), mock.patch.object(filmboard, 'PATIENCE', .3):
            self.get(f'{self.id}/board'); time.sleep(1.5); had = sum(asked.values()); time.sleep(.5)
            self.assertEqual(sum(asked.values()), had); self.assertLess(had, 30); self.assertGreater(had, 0)
        self.assertFalse(self.until(lambda g: not g['more'])['more'])  # and goes on when somebody comes back

    def test_who_comes_later_does_not_wait_for_a_whole_film(self):
        other = next(i for name, i in self.look().items() if 'walnut' in name); order = []
        real = filmboard._one
        def note(f, at, w, h): order.append(f.id); time.sleep(.02); return real(f, at, w, h)
        with mock.patch.object(filmboard, '_one', note):
            self.get(f'{self.id}/board')
            while order.count(self.id) < 6: time.sleep(.01)
            self.get(f'{other}/board'); self.until(lambda g: not g['more'])
        self.assertLess(order.index(other), 10)

    def test_what_can_not_be_read_is_not_tried_for_ever(self):
        with mock.patch.object(filmboard, '_one', return_value=None) as one:
            got = self.until(lambda g: not g['more']); self.assertEqual(got, {'more': False}); tried = one.call_count
            self.get(f'{self.id}/board'); time.sleep(.2); self.assertEqual(one.call_count, tried); self.assertLess(tried, 12)

    def test_a_full_disk_does_not_keep_it_busy(self):
        real = filmboard._one
        with mock.patch.object(filmboard, '_keep', side_effect=OSError(28, 'No space left on device')), mock.patch.object(filmboard, '_one', side_effect=real) as one, self.assertLogs('app', 'WARNING'):
            self.assertEqual(self.until(lambda g: not g['more'], seconds=8), {'more': False}); tried = one.call_count
            for _ in range(5): self.get(f'{self.id}/board'); time.sleep(.1)
            self.assertEqual(one.call_count, tried)

    def test_one_that_does_not_come_shows_the_one_before(self):
        real = filmboard._one
        with mock.patch.object(filmboard, '_one', lambda f, at, w, h: None if at in (12.5, 0.5) else real(f, at, w, h)):
            got = self.until(lambda g: not g['more'])
        with self.picture(got) as r:
            lights = tiles(self.file(r), got)
        self.assertAlmostEqual(lights[12], lights[11], delta=3); self.assertAlmostEqual(lights[0], lights[1], delta=3)

    def test_hdr_is_not_grey_or_black(self):
        shutil.copyfile(clips.ten(), self.media / 'films/The night train (2019)/The night train (2019).mkv'); films._read.cache_clear()
        got = self.until(lambda g: not g['more'])
        with self.picture(got) as r:
            light = clips.light(self.file(r))
        self.assertTrue(50 < light < 190, light)

    def test_only_who_may_see_the_film(self):
        self.get(f'{self.id}/board', 404, who=kit.client('Finn')); self.get(f'{self.id}/board.webp', 404, who=kit.client('Finn')); self.get('nobody/board', 404)
        self.get(f'{self.id}/board.webp', 404)  # nothing there yet

    def test_what_belongs_to_nothing_goes_at_night(self):
        self.until(lambda g: not g['more']); folder = films.pictures() / 'boards'; (folder / 'gone.1.webp').write_bytes(b'x'); (folder / 'gone.1.12.webp').write_bytes(b'x')
        filmpics._tidy(backend._get_conn(), films.pictures())
        self.assertEqual([p.name.split('.')[0] for p in folder.iterdir()], [self.id])


if __name__ == '__main__':
    unittest.main()
