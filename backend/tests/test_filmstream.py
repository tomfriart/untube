"""A film that is repacked or converted while somebody watches."""
import os
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import filmcut
import filmfile
import filmstream as s
from tests import clips

CHIP = os.path.exists('/dev/dri/renderD128')
INTEL, NVIDIA = {'maker': 'intel', 'name': 'Intel', 'node': '/dev/dri/renderD128'}, {'maker': 'nvidia', 'name': 'NVIDIA', 'node': ''}


def film(path, **more):
    info = filmfile.probe(path)
    return s.Film(path.stem, path, {**info, **more}, filmfile.keyframes(path))


def until(what, seconds=15):
    end = time.time() + seconds
    while time.time() < end:
        if what():
            return True
        time.sleep(.02)
    return False


class Case(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix='untube-stream-'))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.addCleanup(s.stop_all)
        s.works.clear()
        self.film = film(clips.plain())

    def no(self, code, what, *args):
        with self.assertRaises(s.No) as e:
            what(*args)
        self.assertEqual(e.exception.code, code)

    def moment(self, key, film, how, n):
        return filmcut.moment(s.beginning(self.root, key, film, how, n).read_bytes(), s.piece(self.root, key, film, how, n).read_bytes())


class RepackTests(Case):
    how = (0, 0)

    def test_the_pieces_begin_at_keyframes(self):
        self.assertEqual([round(x, 1) for x in s.starts(self.film, 0)], [0, 4.7, 9.9, 18.3, 26])
        for n in (0, 1, 4, 2):
            self.assertAlmostEqual(self.moment('1-a', self.film, self.how, n), s.starts(self.film, 0)[n], delta=.01)

    def test_a_film_without_a_list_can_not_be_repacked(self):
        self.no(415, s.piece, self.root, '1-a', film(clips.old()), self.how, 0)

    def test_no_such_piece(self):
        self.no(404, s.piece, self.root, '1-a', self.film, self.how, 5)

    def test_the_file_is_gone(self):
        gone = self.film._replace(path=clips.HOME / 'gone.mkv')
        self.no(404, s.piece, self.root, '1-a', gone, self.how, 0)

    def test_after_a_jump_it_begins_the_same(self):
        first = s.beginning(self.root, '1-a', self.film, self.how, 0).read_bytes()
        s.stop('1-a')
        self.assertEqual(s.beginning(self.root, '1-a', self.film, self.how, 3).read_bytes(), first)

    def test_the_sound_that_was_chosen(self):
        rich = film(clips.rich())
        for n, copied in ((0, True), (1, False)):
            with self.subTest(n), mock.patch.object(s.subprocess, 'Popen', wraps=s.subprocess.Popen) as run:
                s.piece(self.root, f'1-{n}', rich, (0, n), 0)
                cmd = run.call_args[0][0]
                self.assertIn(f'0:a:{n}', cmd)
                self.assertEqual(cmd[cmd.index('-c:a') + 1], 'copy' if copied else 'aac')

    def test_without_sound(self):
        silent = film(clips.clip('silent.mkv', 6, '-map', '0:v', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 50, '-pix_fmt', 'yuv420p'))
        self.assertGreater(s.piece(self.root, '1-a', silent, self.how, 0).stat().st_size, 1000)


class WindowTests(Case):
    """Not more is made than somebody needs soon, and what was watched goes away."""
    how = (0, 0)

    def setUp(self):
        super().setUp()
        self.long = film(clips.clip('long.mkv', 240, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 48, '-b:v', '3M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', 2))
        for name, value in (('AHEAD', 40), ('BEHIND', 20), ('SOON', 20)):
            p = mock.patch.object(s, name, value)
            p.start()
            self.addCleanup(p.stop)

    def there(self, key='1-a'):
        return sorted(int(p.stem) for p in (self.root / key).glob('*.m4s'))

    def test_it_waits_when_it_is_far_enough(self):
        s.piece(self.root, '1-a', self.long, self.how, 0)
        self.assertTrue(until(lambda: len(self.there()) >= 9))
        time.sleep(.5)
        last = self.there()[-1]
        self.assertLessEqual(s.starts(self.long, 0)[last], 40 + 2 * 4.1)
        self.assertTrue(s.streams['1-a'].runs())  # it waits, and goes on when somebody watches on
        s.piece(self.root, '1-a', self.long, self.how, 6)
        self.assertTrue(until(lambda: self.there()[-1] >= last + 5))

    def test_what_was_watched_goes(self):
        for n in range(0, 14):
            s.piece(self.root, '1-a', self.long, self.how, n)
        self.assertGreaterEqual(self.there()[0], 13 - 20 // 4 - 1)
        self.assertLessEqual(self.there()[0], 13 - 3)

    def test_a_jump_leaves_nothing_behind(self):
        s.piece(self.root, '1-a', self.long, self.how, 0)
        started = time.time()
        s.piece(self.root, '1-a', self.long, self.how, 50)
        self.assertLess(time.time() - started, 4)
        self.assertTrue(all(n >= 45 for n in self.there()))
        s.piece(self.root, '1-a', self.long, self.how, 2)
        self.assertEqual(self.there()[0], 2)

    def test_going_on_nearby_starts_nothing_new(self):
        with mock.patch.object(s.subprocess, 'Popen', wraps=s.subprocess.Popen) as run:
            for n in (0, 1, 3, 2, 5):
                s.piece(self.root, '1-a', self.long, self.how, n)
            self.assertEqual(run.call_count, 1)

    def test_not_more_than_there_is_room_for(self):
        with mock.patch.object(s, 'BYTES', 3_000_000):
            s.piece(self.root, '1-a', self.long, self.how, 0)
            time.sleep(1)
            self.assertLess(sum(p.stat().st_size for p in (self.root / '1-a').iterdir()), 6_000_000)
            s.piece(self.root, '1-a', self.long, self.how, 1)  # but what is asked for always comes
            s.piece(self.root, '1-a', self.long, self.how, 4)

    def test_a_jump_ends_the_wait_for_an_earlier_piece(self):
        """Somebody drags along the bar: what they no longer want keeps nobody busy."""
        said = []
        with mock.patch.object(s.Stream, '_there', lambda *_: False):
            def wait():
                try:
                    s.piece(self.root, '1-a', self.long, self.how, 10)
                except s.No as e:
                    said.append(e.code)
            t = threading.Thread(target=wait)
            t.start()
            self.assertTrue(until(lambda: '1-a' in s.streams and s.streams['1-a'].runs()))
            u = threading.Thread(target=lambda: self.assertRaises(s.No, s.piece, self.root, '1-a', self.long, self.how, 50))
            u.start()
            t.join(5)
            self.assertEqual(said, [409])
            s.stop('1-a')
            u.join(5)
            self.assertFalse(u.is_alive())


class ViewerTests(Case):
    how = (0, 0)

    def test_one_stream_for_a_screen(self):
        s.piece(self.root, '1-a', self.film, self.how, 0)
        first = s.streams['1-a']
        s.piece(self.root, '1-a', film(clips.rich()), self.how, 0)
        self.assertFalse(first.runs())
        self.assertEqual(list(s.streams), ['1-a'])

    def test_two_screens_leave_each_other_alone(self):
        s.piece(self.root, '1-a', self.film, self.how, 0)
        s.piece(self.root, '1-b', self.film, self.how, 3)
        self.assertEqual(sorted(s.streams), ['1-a', '1-b'])
        s.stop('1-b')
        self.assertFalse((self.root / '1-b').exists())
        self.assertTrue((self.root / '1-a' / '0.m4s').exists())

    def test_nothing_is_written_after_the_end(self):
        real = s._write
        def slow(path, *parts):
            time.sleep(.15)
            path.parent.mkdir(exist_ok=True)
            return real(path, *parts)
        with mock.patch.object(s, '_write', slow):
            s.piece(self.root, '1-a', self.film, self.how, 0)
            time.sleep(.05)
            s.stop('1-a')
            time.sleep(.5)
        self.assertFalse((self.root / '1-a').exists())

    def test_who_stands_still_for_long(self):
        with mock.patch.object(s, 'AHEAD', 5):
            s.piece(self.root, '1-a', self.film, self.how, 0)
            stream = s.streams['1-a']
            s.sweep(time.time() + s.IDLE - 5)
            self.assertTrue(stream.runs())
            s.sweep(time.time() + s.IDLE + 5)
            self.assertFalse(stream.runs())
            self.assertTrue((self.root / '1-a').exists())
            s.piece(self.root, '1-a', self.film, self.how, 4)  # and goes on when they come back
            s.sweep(time.time() + s.GONE + 5)
            self.assertEqual((list(s.streams), (self.root / '1-a').exists()), ([], False))
            s.piece(self.root, '1-a', self.film, self.how, 4)

    def test_what_a_crash_left_behind(self):
        (self.root / '1-old').mkdir()
        (self.root / '1-old' / '3.m4s').write_text('')
        s.clear(self.root)
        self.assertEqual(list(self.root.iterdir()), [])
        s.clear(self.root / 'not there')


class ManyTests(Case):
    """Several watch one stream, not all at the same moment."""
    def test_more_stays_for_who_is_behind(self):
        f = film(clips.plain(30))
        for many, left in ((False, 1), (True, 3)):
            with mock.patch.object(s, 'BEHIND', 5):
                s.piece(self.root, 'a', f, (0, 0), 0, many=many); stream = s.streams['a']; stream.sizes = dict.fromkeys(range(len(stream.starts)), 1); stream.asked = max(n for n, at in enumerate(stream.starts) if at <= 18.5)
                with s.changed: stream._tidy()
                self.assertEqual(min(stream.starts[n] for n in stream.sizes) >= stream.starts[stream.asked] - (15 if many else 5), True); self.assertEqual(min(stream.starts[n] for n in stream.sizes) < stream.starts[stream.asked] - 5, many); s.stop('a')

    def test_who_watches_the_same(self):
        f = film(clips.plain(30)); s.piece(self.root, '1-tab', f, (0, 0), 0); s.piece(self.root, '12-tab', f, (0, 0), 0)
        self.assertEqual((s.shared('1-', f.id, (0, 0)), s.shared('12-', f.id, (0, 0)), s.shared('1-', f.id, (480, 0)), s.shared('2-', f.id, (0, 0)), s.shared('1-', 'other', (0, 0))), ('1-tab', '12-tab', None, None, None))


class ConvertTests(Case):
    def setUp(self):
        super().setUp()
        if not CHIP:
            p = mock.patch.object(s, 'chip', lambda: None)
            p.start()
            self.addCleanup(p.stop)

    def made(self, how, film=None):
        film = film or self.film
        path = self.root / 'made.mp4'
        path.write_bytes(s.beginning(self.root, '1-a', film, how, 0).read_bytes() + s.piece(self.root, '1-a', film, how, 0).read_bytes())
        return filmfile.probe(path)

    def test_pieces_of_four_seconds(self):
        self.assertEqual(s.starts(self.film, 720), [0, 4, 8, 12, 16, 20, 24, 28])
        for n in (0, 1, 5, 2):
            self.assertAlmostEqual(self.moment('1-a', self.film, (720, 0), n), n * 4, delta=.043)

    def test_back_to_what_was_cleared_away(self):
        """The same run made it, and it is gone: it does not come by itself."""
        long = film(clips.clip('hour.mkv', 240, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 48, '-pix_fmt', 'yuv420p', '-c:a', 'aac'))
        with mock.patch.object(s, 'BEHIND', 12), mock.patch.object(s, 'AHEAD', 24), mock.patch.object(s, 'WAIT', 8):
            for n in range(12):
                s.piece(self.root, '1-a', long, (480, 0), n)
            self.assertTrue(s.streams['1-a'].runs())
            self.assertFalse((self.root / '1-a' / '3.m4s').exists())
            self.assertAlmostEqual(self.moment('1-a', long, (480, 0), 3), 12, delta=.043)

    def test_pictures_with_their_times_in_the_wrong_order(self):
        """Making them anew puts them right: all are there, each a little after the one before."""
        f = film(clips.shuffled())
        for n in (0, 3, 4):
            path = self.root / 'one.mp4'
            path.write_bytes(s.beginning(self.root, '1-a', f, (720, 0), n).read_bytes() + s.piece(self.root, '1-a', f, (720, 0), n).read_bytes())
            said = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True).stdout.split()
            times = [float(t.strip(',')) for t in said]
            self.assertAlmostEqual(len(times), 4 * 24000 / 1001, delta=3)
            steps = [b - a for a, b in zip(times, times[1:])]
            self.assertLess(max(steps[1:]), .05)
            self.assertLess(steps[0], .13 if n == 0 else .05)  # ffmpeg notices it after three pictures: a tenth of a second at the very beginning

    def test_a_little_ahead(self):
        """Converting can go only twice as fast as watching: for more than two pieces it is quicker to begin there."""
        with mock.patch.object(s, 'AHEAD', 1):
            for key, ahead, again in (('1-a', 2, False), ('1-b', 5, True)):
                s.piece(self.root, key, self.film, (480, 0), 0)
                stream = s.streams[key]
                with s.changed:
                    run, made = stream.run, stream.made
                s.piece(self.root, key, self.film, (480, 0), made + ahead)
                self.assertEqual(stream.run != run, again)
                s.stop(key)

    def test_picture_and_sound_begin_together(self):
        """Sound that is copied begins where the file was opened, which can be seconds before the picture; a browser then shifts all of it."""
        for kind, how in (('aac', ('-c:a', 'aac', '-ac', 2)), ('ac3', ('-c:a', 'ac3', '-ac', 6))):
            f = film(clips.clip(f'far-{kind}.mkv', 30, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 900, '-force_key_frames', '0,9.5,21', '-pix_fmt', 'yuv420p', *how))
            for most, n in ((480, 4), (480, 7), (0, 1)):
                with self.subTest(kind, most=most, n=n):
                    path = self.root / 'one.mp4'
                    path.write_bytes(s.beginning(self.root, '1-a', f, (most, 0), n).read_bytes() + s.piece(self.root, '1-a', f, (most, 0), n).read_bytes())
                    picture, sound = clips.begins(path)
                    self.assertAlmostEqual(picture, s.starts(f, most)[n] + filmcut.SHIFT, delta=.05)
                    self.assertAlmostEqual(picture, sound, delta=.1)
            s.stop('1-a')

    def test_playing_on_after_a_jump(self):
        """Every piece after it is there too, and is as long as it says."""
        for f in (self.film, film(clips.ten())):
            for way in s.ways(f, s.chip()):
                with self.subTest(f.id, way=way), mock.patch.dict(s.works, {f.id: way}, clear=True):
                    last = len(s.starts(f, 720)) - 1
                    for n in range(min(4, last), last + 1):
                        self.assertAlmostEqual(self.moment(f'1-{way}', f, (720, 0), n), n * 4, delta=.043)
                        path = self.root / 'one.mp4'
                        path.write_bytes(s.beginning(self.root, f'1-{way}', f, (720, 0), n).read_bytes() + s.piece(self.root, f'1-{way}', f, (720, 0), n).read_bytes())
                        self.assertAlmostEqual(clips.frames(path), (f.info['duration'] - n * 4 if n == last else 4) * 24000 / 1001, delta=2)
                    s.stop(f'1-{way}')

    def test_what_comes_out_is_what_every_browser_plays(self):
        for name, f in (('an old avi', clips.old()), ('ten bits', clips.ten()), ('plain', clips.plain())):
            with self.subTest(name):
                got = self.made((1080, 0), film(f))
                self.assertEqual((got['picture']['codec'], got['picture']['depth'], got['picture']['hdr'], got['picture']['height']), ('h264', 8, False, 180))  # never larger than it is
                self.assertEqual((got['sounds'][0]['codec'], got['sounds'][0]['channels']), ('aac', 2))

    def test_the_size(self):
        for width, height, shape, most, want in ((3840, 1608, 2.388, 1080, (1920, 804)), (1920, 1080, 16 / 9, 720, (1280, 720)), (720, 576, 16 / 9, 1080, (1024, 576)), (1440, 1080, 4 / 3, 480, (640, 480)), (1280, 534, 2.397, 720, (1280, 534)), (1080, 1920, .5625, 720, (404, 720))):
            with self.subTest((width, height, most)):
                self.assertEqual(s.size({'width': width, 'height': height, 'shape': shape}, most), want)

    def test_at_most_three_at_once(self):
        long = film(clips.clip('hour.mkv', 240, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 48, '-pix_fmt', 'yuv420p', '-c:a', 'aac'))
        with mock.patch.object(s, 'AHEAD', 8):
            for key in ('1-a', '1-b', '2-a'):
                s.piece(self.root, key, long, (480, 0), 0)
            self.no(503, s.piece, self.root, '3-a', long, (480, 0), 0)
            s.piece(self.root, '3-a', long, (0, 0), 0)  # repacking is hardly any work
            s.streams['1-b'].touched -= s.STILL + 1  # somebody paused, and gives way
            s.piece(self.root, '4-a', long, (480, 0), 0)
            self.assertEqual([s.streams[k].runs() for k in ('1-a', '1-b', '2-a', '4-a')], [True, False, True, True])
            s.stop('1-a')
            s.piece(self.root, '1-b', long, (480, 0), 5)

    def test_when_the_chip_can_not(self):
        """It falls back by itself, and remembers it for this film."""
        tried, real = [], s.command
        def command(film, how, n, starts, way, card):
            tried.append(way)
            return real(film, how, n, starts, 'processor') if way == 'processor' or not how[0] else ['ffmpeg', '-v', 'error', '-i', '/not there', '-f', 'mp4', '-']
        with mock.patch.object(s, 'chip', lambda: INTEL), mock.patch.object(s, 'command', command):
            s.piece(self.root, '1-a', self.film, (480, 0), 0)
            self.assertEqual(tried, ['chip', 'half', 'processor'])
            s.piece(self.root, '1-b', self.film, (480, 0), 2)
            self.assertEqual(tried[3:], ['processor'])

    def test_the_reason_without_what_ffmpeg_adds_to_it(self):
        self.assertEqual(s.why(['[h264 @ 0x55aa] mmco: unref short failure', '[h264_nvenc @ 0x5581] OpenEncodeSessionEx failed: out of memory (10): (no details)', '[vost#0:0/h264_nvenc @ 0x5582] Error while opening encoder - maybe incorrect parameters such as bit_rate, rate, width or height.',
                                '[vf#0:0 @ 0x55] Error reinitializing filters!', '[vost#0:0/h264_nvenc @ 0x5582] Task finished with error code: -22 (Invalid argument)', '[vost#0:0/h264_nvenc @ 0x5582] Terminating thread with return code -22 (Invalid argument)', '',
                                '[out#0/hls @ 0x55] Nothing was written into output file, because at least one of its streams received no packets.']), '[h264_nvenc] OpenEncodeSessionEx failed: out of memory (10): (no details)')
        self.assertEqual(s.why(['[in#0 @ 0x1] Error opening input: Invalid data found when processing input', 'Error opening input file the video.', 'Error opening input files: Invalid data found when processing input']), '[in#0] Error opening input: Invalid data found when processing input')
        self.assertEqual((s.why(['Conversion failed!']), s.why([])), ('Conversion failed!', 'no reason given'))

    def test_the_log_says_what_converts_and_what_went_wrong(self):
        real = s.command; command = lambda film, how, n, starts, way, card: real(film, how, n, starts, 'processor') if way == 'processor' or not how[0] else ['ffmpeg', '-v', 'error', '-i', '/not there', '-f', 'mp4', '-']
        with mock.patch.object(s, 'chip', lambda: INTEL), mock.patch.object(s, 'command', command), self.assertLogs('app', 'INFO') as log:
            s.piece(self.root, '1-a', self.film, (480, 0), 2); s.piece(self.root, '1-b', self.film, (0, 0), 0)
        said = [(r.levelname, r.getMessage().splitlines()[0]) for r in log.records]; f = self.film.id
        self.assertEqual([x for x in said if x[0] == 'INFO'], [('INFO', f'Film {f} [480p]: starts at 0:08, by the graphics card'), ('INFO', f'Film {f} [480p]: starts at 0:08, by the graphics card'), ('INFO', f'Film {f} [480p]: starts at 0:08, by the processor')])
        self.assertEqual([x[1][:len(f) + 55] for x in said if x[0] == 'ERROR'], [f'Film {f} [480p]: the graphics card could not make it (chip)'[:len(f) + 55], f'Film {f} [480p]: the graphics card could not make it (half)'[:len(f) + 55]])
        self.assertTrue(log.records[-2].getMessage().endswith('Now the processor does it'))

    def test_a_chip_that_refused_gets_another_chance(self):
        """It can be full for a moment. Who looks on meanwhile does not put that off."""
        tried, real, clock, full = [], s.command, [1000], [True]
        def command(film, how, n, starts, way, card):
            tried.append(way)
            return ['ffmpeg', '-v', 'error', '-i', '/not there', '-f', 'mp4', '-'] if full[0] and way != 'processor' else real(film, how, n, starts, 'processor')
        with mock.patch.object(s, 'chip', lambda: INTEL), mock.patch.object(s, 'command', command), mock.patch.object(s, '_clock', lambda: clock[0]):
            s.piece(self.root, '1-a', self.film, (480, 0), 0); self.assertEqual(tried, ['chip', 'half', 'processor']); self.assertEqual((s.by_chip(1, self.film.id), s.by_chip(2, self.film.id)), (False, False)); full[0] = False
            clock[0] += 50; s.piece(self.root, '1-a', self.film, (480, 0), 1); s.piece(self.root, '1-a', self.film, (720, 0), 0); self.assertEqual(tried[3:], ['processor'])
            clock[0] += 20; s.piece(self.root, '1-a', self.film, (480, 0), 0); self.assertEqual(tried[4:], ['chip']); self.assertEqual((s.by_chip(1, self.film.id), s.by_chip(2, self.film.id)), (True, True))

    def test_a_chip_that_refuses_at_a_jump(self):
        """The pieces from before say nothing about it: somebody else can have taken the chip meanwhile."""
        tried, real, full = [], s.command, [False]
        def command(film, how, n, starts, way, card):
            tried.append(way)
            return ['ffmpeg', '-v', 'error', '-i', '/not there', '-f', 'mp4', '-'] if full[0] and way != 'processor' else real(film, how, n, starts, 'processor')
        with mock.patch.object(s, 'chip', lambda: INTEL), mock.patch.object(s, 'command', command):
            s.piece(self.root, '1-a', self.film, (480, 0), 5); full[0] = True; self.assertGreater(s.piece(self.root, '1-a', self.film, (480, 0), 0).stat().st_size, 100); self.assertEqual(tried, ['chip', 'chip', 'half', 'processor'])

    def test_the_same_size_goes_back_to_the_chip_after_a_jump(self):
        tried, real, clock, full = [], s.command, [1000], [True]
        def command(film, how, n, starts, way, card):
            tried.append(way)
            return ['ffmpeg', '-v', 'error', '-i', '/not there', '-f', 'mp4', '-'] if full[0] and way != 'processor' else real(film, how, n, starts, 'processor')
        with mock.patch.object(s, 'chip', lambda: INTEL), mock.patch.object(s, 'command', command), mock.patch.object(s, '_clock', lambda: clock[0]):
            s.piece(self.root, '1-a', self.film, (480, 0), 5); full[0] = False; clock[0] += 70; s.piece(self.root, '1-a', self.film, (480, 0), 0); self.assertEqual(tried[3:], ['chip'])

    def test_what_converts_now(self):
        """Who is far enough ahead waits, and that is most of the time."""
        long = film(clips.clip('long.mkv', 240, '-c:v', 'libx264', '-preset', 'ultrafast', '-g', 48, '-b:v', '3M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', 2)); self.assertEqual(s.converting(), set())
        with mock.patch.object(s, 'AHEAD', 8), mock.patch.object(s, 'chip', lambda: None):
            s.piece(self.root, '1-b', long, (0, 0), 0); self.assertEqual(s.converting(), set()); s.piece(self.root, '1-a', long, (480, 0), 0); stream = s.streams['1-a']
            self.assertTrue(until(lambda: stream._enough())); self.assertEqual((stream.runs(), s.converting()), (True, set())); stream.asked = stream.made; self.assertEqual(s.converting(), {'processor'})

    def test_when_nothing_can(self):
        broken = clips.HOME / 'cut off.mkv'
        broken.write_bytes(b'\x1a\x45\xdf\xa3' + b'nothing' * 400)
        with self.assertLogs('app', 'WARNING') as log:
            self.no(500, s.piece, self.root, '1-a', self.film._replace(path=broken), (480, 0), 0)
        self.assertNotIn('cut off', ' '.join(log.output))  # the name of a film says what somebody watches
        self.assertEqual(s.streams['1-a'].runs(), False)

    def test_which_way(self):
        ten, plain = film(clips.ten()), film(clips.plain())
        for can, wide in ((True, ['chip', 'mixed', 'half', 'processor']), (False, ['mixed', 'half', 'processor'])):
            with mock.patch.object(s, '_hdr', lambda node: can):
                self.assertEqual((s.ways(ten, INTEL), s.ways(plain, INTEL)), (wide, ['chip', 'half', 'processor']))
                self.assertEqual((s.ways(ten, NVIDIA), s.ways(plain, NVIDIA)), (['mixed', 'half', 'processor'], ['chip', 'half', 'processor']))
        self.assertEqual((s.ways(ten, None), s.ways(plain, None)), (['processor'], ['processor']))

    def told(self, f, way, card):
        return ' '.join(s.command(f, (720, 0), 1, s.starts(f, 720), way, card))

    def test_what_nvidia_is_told(self):
        ten, plain = film(clips.ten()), film(clips.plain())
        for f, way, reads, change in ((plain, 'chip', True, 'scale_cuda=w=320:h=180:format=nv12,setsar=1'), (plain, 'half', False, 'scale=320:180,format=nv12,setsar=1'),
                                      (ten, 'mixed', True, f'scale_cuda=w=320:h=180:format=p010le,hwdownload,format=p010le,zscale={s.BY_HAND},setsar=1,format=nv12'),
                                      (ten, 'half', False, f'zscale=w=320:h=180:{s.BY_HAND},setsar=1,format=nv12')):
            with self.subTest(way, hdr=f is ten):
                told = self.told(f, way, NVIDIA)
                self.assertIn(f'-vf {change} -c:v h264_nvenc', told); self.assertIn('-forced-idr 1', told); self.assertIn('-force_key_frames expr:gte(t,n_forced*4)', told)
                self.assertEqual('-hwaccel cuda -hwaccel_output_format cuda' in told, reads); self.assertNotIn('vaapi', told)

    def test_ffmpeg_knows_every_word_for_nvidia(self):
        """There is no such card here, so it ends there and at nothing else."""
        plain = film(clips.plain())
        for way in ('chip', 'half'):
            ran = subprocess.run(s.command(plain, (720, 0), 1, s.starts(plain, 720), way, NVIDIA), capture_output=True, timeout=30)
            with self.subTest(way):
                self.assertIn(b'Cannot load libcuda', ran.stderr); self.assertNotRegex(ran.stderr.decode(), 'Unrecognized|not found|No such filter')

    def test_a_second_card_is_the_one_that_is_asked(self):
        told = self.told(film(clips.plain()), 'chip', {**INTEL, 'node': '/dev/dri/renderD129'}); self.assertIn('vaapi=va:/dev/dri/renderD129', told); self.assertNotIn('renderD128', told)

    def test_a_chip_that_makes_hdr_black_is_not_asked(self):
        for says, want in ((b'\x10' * 4096, False), (b'\x60' * 4096, True), (b'', False)):
            s._hdr.cache_clear()
            with mock.patch.object(s, '_try_hdr', lambda card, says=says: says):
                self.assertEqual(s.hdr(INTEL), want)
        s._hdr.cache_clear()

    @unittest.skipUnless(CHIP, 'no graphics chip here')
    def test_every_way_shows_the_picture(self):
        """The free driver made HDR black, and nothing complained."""
        self.assertTrue(s.hdr(s.chip()))
        for name, f in (('plain', film(clips.plain())), ('HDR', film(clips.ten())), ('dim', film(clips.dim()))):
            light = {}
            for way in s.ways(f, s.chip()):
                with mock.patch.dict(s.works, {f.id: way}, clear=True):
                    key = f'1-{name}-{way}'
                    path = self.root / 'made.mp4'
                    path.write_bytes(s.beginning(self.root, key, f, (720, 0), 0).read_bytes() + s.piece(self.root, key, f, (720, 0), 0).read_bytes())
                    self.assertEqual(s.works[f.id], way)
                    light[way] = clips.light(path)
                    s.stop(key)
            with self.subTest(name, light=light):
                self.assertGreater(min(light.values()), 40)
                self.assertLess(max(light.values()) - min(light.values()), 12 if name == 'dim' else 30)  # the chip by itself makes an evening far too dark

    @unittest.skipUnless(CHIP, 'no graphics chip here')
    def test_with_the_chip(self):
        self.assertTrue(s.chip())
        for name, f in (('plain', clips.plain()), ('ten bits with HDR', clips.ten()), ('an old avi', clips.old())):
            with self.subTest(name):
                self.made((720, 0), film(f))
                self.assertIn(s.works[film(f).id], ('chip', 'half'))


if __name__ == '__main__':
    unittest.main()
