"""Pictures in the size they are shown, one out of every episode, and how sharp a film is."""
import json
import os
import shutil
import subprocess
import tempfile
import time
import unittest

from pathlib import Path
from unittest import mock

import filmcare
import filmdb
import filmnames
import filmpics
import films
from tests import clips, kit, tmdb
from tests.test_films import Case

backend = kit.backend


def jpeg(wide, high):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', f'testsrc=size={wide}x{high}', '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', '-'], capture_output=True, check=True).stdout


def size(data):
    with tempfile.NamedTemporaryFile(suffix='.webp') as f:
        f.write(data); f.flush()
        return tuple(map(int, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f.name], capture_output=True, text=True, check=True).stdout.strip(',\n').split(',')))


class Pictures(Case):
    def setUp(self):
        super().setUp()
        self.there = tmdb.Standin(); self.addCleanup(self.there.close); self.conn = backend._get_conn()
        for name, value in (('HOST', self.there.host + '/3'), ('PICTURES', self.there.host + '/t/p')):
            p = mock.patch.object(filmdb, name, value); p.start(); self.addCleanup(p.stop)
        self.folder = films.pictures(); shutil.rmtree(self.folder, True); self.folder.mkdir(parents=True); self.addCleanup(shutil.rmtree, self.folder, True)
        self.ids = self.look()

    def id(self, name):
        return next(i for stem, i in self.ids.items() if name in stem)

    def still(self, name, code=200):
        return self.get(f"stills/{self.id(name)}.{self.conn.execute('SELECT changed FROM film_videos WHERE id = ?', (self.id(name),)).fetchone()[0]}", code)


class SmallTests(Pictures):
    def test_as_wide_as_it_is_shown(self):
        for name, data, wide in (('w500-a.jpg', jpeg(500, 750), (342, 514)), ('w1280-b.jpg', jpeg(1280, 720), (640, 360)), ('own-c.jpg', jpeg(200, 300), (200, 300))):
            (self.folder / name).write_bytes(data)
            with self.get(f'pictures/small/{name}') as r:
                self.assertEqual((r.mimetype, r.headers['Cache-Control'], size(r.data)), ('image/webp', 'private, max-age=31536000, immutable', wide))
        with mock.patch.object(filmpics, '_webp', side_effect=AssertionError):  # it is made once
            self.get('pictures/small/w500-a.jpg').close()

    def test_the_large_one_when_it_can_not_be_made(self):
        (self.folder / 'w500-no.jpg').write_bytes(tmdb.JPEG)
        with self.get('pictures/small/w500-no.jpg') as r: self.assertEqual((r.data, 'immutable' in r.headers['Cache-Control']), (tmdb.JPEG, False))
        for name in ('w500-gone.jpg', '..%2fsecret.jpg', 'small', 'x.webp'): self.get(f'pictures/small/{name}', 404)

    def test_the_large_one_when_it_is_busy(self):
        (self.folder / 'w500-a.jpg').write_bytes(jpeg(500, 750))
        with mock.patch.object(filmpics, 'PATIENCE', .05), filmpics._slots, filmpics._slots, filmpics._slots:
            with self.get('pictures/small/w500-a.jpg') as r: self.assertEqual(r.mimetype, 'image/jpeg')
            self.still('Kelp', 503)


class StillTests(Pictures):
    def test_out_of_the_file(self):
        with self.still('Kelp') as r:
            self.assertEqual((r.mimetype, r.headers['Cache-Control'], size(r.data)[0]), ('image/webp', 'private, max-age=31536000, immutable', 320))
        with mock.patch.object(filmpics, '_webp', side_effect=AssertionError): self.still('Kelp').close()
        self.assertEqual(self.there.asked, [])

    def test_from_there_when_it_has_one(self):
        filmcare.save(self.conn, key=tmdb.KEY)
        with self.conn: self.conn.execute('UPDATE film_videos SET says = ? WHERE id = ?', (json.dumps({'still': '/s1e2.jpg'}), self.id('Kelp')))
        self.there.answers['/s1e2.jpg'] = (200, jpeg(1920, 1080), {})
        with self.still('Kelp') as r: self.assertEqual(size(r.data), (640, 360))
        self.assertEqual([p for p, _ in self.there.asked], ['/t/p/original/s1e2.jpg'])

    def test_out_of_the_file_when_there_is_no_answer(self):
        filmcare.save(self.conn, key=tmdb.KEY)
        with self.conn: self.conn.execute('UPDATE film_videos SET says = ? WHERE id = ?', (json.dumps({'still': '/s1e2.jpg'}), self.id('Kelp')))
        self.there.stuck = (500, b'', {})
        with self.still('Kelp') as r: self.assertEqual(size(r.data)[0], 320)

    def test_none_is_tried_once(self):
        (self.media / 'children/Boat/bootje 1.avi').write_bytes(b'no film'); self.ids = self.look(); self.still('bootje', 404)
        with mock.patch.object(filmpics, '_webp', side_effect=AssertionError): self.still('bootje', 404)

    def test_only_of_what_is_there(self):
        for name in ('f000.1', f"{self.id('Kelp')}.1", 'x', '..%2f..%2fdb.1'): self.get(f'stills/{name}', 404)


class BeforehandTests(Pictures):
    def care(self):
        filmpics.prepare(self.conn, self.folder, self.media, None, lambda done, of: None)

    def small(self):
        return sorted(p.name for p in (self.folder / 'small').iterdir())

    def test_at_night(self):
        self.conn.execute("UPDATE film_folders SET kind = 'each', chosen = 1 WHERE name = 'children'"); self.conn.commit(); self.ids = self.look()
        (self.folder / 'w500-a.jpg').write_bytes(jpeg(500, 750)); self.care(); self.assertEqual(self.small(), ['w500-a.webp']); self.assertEqual(len(list((self.folder / 'stills').iterdir())), 1)
        with mock.patch.object(filmpics, '_webp', side_effect=AssertionError): self.care()

    def test_what_is_not_needed_any_more(self):
        (self.folder / 'w500-a.jpg').write_bytes(jpeg(500, 750)); self.care(); self.still('Kelp').close(); stills = self.folder / 'stills'; kept = next(stills.iterdir()); (self.folder / 'w500-a.jpg').unlink()
        (stills / 'f000.1.webp').write_bytes(b'x'); none = stills / f"{self.id('bootje')}.{self.conn.execute('SELECT changed FROM film_videos WHERE id = ?', (self.id('bootje'),)).fetchone()[0]}.webp"; none.write_bytes(b''); self.care()
        self.assertEqual((self.small(), list(stills.iterdir())), ([], [kept])); old = time.time() - 181 * 86400; os.utime(kept, (old, old)); self.care(); self.assertEqual(list(stills.iterdir()), [])

    def test_with_all_the_rest(self):
        self.robin = kit.client('Robin', proved=True)
        (self.media / 'films/The night train (2019)/poster.jpg').write_bytes(jpeg(500, 750)); self.robin.post('/api/admin/films/look'); self.done()
        poster = self.conn.execute("SELECT poster FROM films WHERE name = 'The night train'").fetchone()[0]; self.assertTrue((self.folder / 'small' / f"{poster.rpartition('.')[0]}.webp").exists())
        self.assertEqual({t['title']: t['quality'] for t in self.get('titles').get_json()}, {'The night train': 480, 'A walnut moon': 480, 'Boat': 480})


class QualityTests(Pictures):
    def test_what_a_name_says(self):
        for name, is_ in (('A (2001) 2160p.mkv', 2160), ('A.2001.4K.mkv', 2160), ('A [Bluray-1080p]/A.mkv', 1080), ('A.1080i.HDTV.mkv', 1080), ('A 720p.mkv', 720), ('A.DVDRip.XviD.avi', 480), ('A 576p.mkv', 480), ('A (1080).mkv', 0), ('The UHDs 1984.mkv', 0)):
            self.assertEqual(filmnames.quality(name), is_, name)

    def of(self):
        filmpics.qualities(self.conn, self.media, lambda done, of: None)
        return {Path(os.fsdecode(r['path'])).stem: r['quality'] for r in self.conn.execute('SELECT path, quality FROM film_videos')}

    def test_the_name_or_else_the_film(self):
        shutil.copyfile(clips.plain(), self.media / 'films/Low 1080p.mkv'); (self.media / 'films/Broken.mkv').write_bytes(b'x'); self.ids = self.look()
        got = self.of(); self.assertEqual((got['Low 1080p'], got['A walnut moon (2021)'], got['Broken'], got['Tidewatch - S01E02 - Kelp & co']), (1080, 480, -1, 0))
        with mock.patch.object(filmpics.filmfile, 'probe', side_effect=AssertionError): self.of()

    def test_again_when_the_file_is_another(self):
        self.of(); path = self.media / 'films/A walnut moon (2021)/A walnut moon (2021).mp4'; os.utime(path, (time.time() + 9, time.time() + 9)); self.look()
        self.assertEqual(self.conn.execute('SELECT quality FROM film_videos WHERE id = ?', (self.id('walnut'),)).fetchone()[0], 0)

    def test_by_its_picture(self):
        self.assertEqual([filmpics.sharpness({'width': w, 'height': h}) for w, h in ((3840, 1608), (1920, 804), (1440, 1080), (1280, 536), (960, 720), (720, 576), (640, 272))], [2160, 1080, 1080, 720, 720, 480, 480])


del Pictures, Case
if __name__ == '__main__':
    unittest.main()
