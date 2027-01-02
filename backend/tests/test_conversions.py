"""A smaller size, made while a video plays."""
import os
import re
import subprocess
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import conversions as c
import filmfile
from tests import clips

CHIP = os.path.exists('/dev/dri/renderD128')
INTEL, NVIDIA = {'maker': 'intel', 'name': 'Intel', 'node': '/dev/dri/renderD129'}, {'maker': 'nvidia', 'name': 'NVIDIA', 'node': ''}
PLAIN, HDR = ({'codec': codec, 'depth': depth, 'hdr': hdr, 'width': 1920, 'height': 1080, 'shape': 16 / 9} for codec, depth, hdr in (('h264', 8, False), ('vp9', 10, True)))


class Fake:
    """An ffmpeg that makes only the pieces it is told to."""

    def __init__(self, cmd, **_):
        self.cmd, self.over, self.code = cmd, threading.Event(), 0
        self.first, self.folder = int(cmd[cmd.index('-start_number') + 1]), Path(cmd[-1]).parent
        self.stderr = self

    def __iter__(self):  # its messages end when it ends
        self.over.wait(20)
        return iter([b'planted message\n', b'\n'])

    def poll(self):
        return self.code if self.over.is_set() else None

    def fail(self):
        self.code = 1; self.over.set()

    def kill(self):
        if not self.over.is_set(): self.code = -9
        self.over.set()

    def wait(self, timeout=None):
        self.over.wait(timeout or 20)
        return self.code

    def make(self, *pieces):
        for n in pieces:
            (self.folder / f'seg_{n:05d}.ts').write_bytes(b'piece %d' % n)


class ConversionTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup)
        self.root = Path(folder.name) / 'hls'
        self.source = Path(folder.name) / 'x.mp4'; self.source.write_bytes(b'video')
        self.made, self.asks = [], []
        patches = (mock.patch.object(c.subprocess, 'Popen', lambda cmd, **kw: self.made.append(Fake(cmd, **kw)) or self.made[-1]), mock.patch.object(c, 'slots', threading.Semaphore(2)),
                   mock.patch.object(c, 'WAIT', 5), mock.patch.object(c, 'looks', lambda source: self.picture), mock.patch.object(c.filmstream, 'chip', lambda: self.card), mock.patch.dict(c.works, clear=True))
        self.picture, self.card = PLAIN, None
        for p in patches: p.start(); self.addCleanup(p.stop)
        self.addCleanup(self.end)

    def end(self):
        c.stop_all()
        for f in self.made: f.over.set()
        # Each gives its place back, before the next test counts them.
        until = time.time() + 10
        while c.slots._value < 2 and time.time() < until: time.sleep(0.01)
        self.assertEqual(c.slots._value, 2)
        # What they still have to say does not land in the log of the next test.
        for t in [*self.asks, *(t for t in threading.enumerate() if t.name == 'conversion')]: t.join(8)

    def ask(self, n, vid='x', size=480, person=1):
        """Asks for a piece in the background. Returns a function that waits for the answer: its bytes, or the code."""
        got = []

        def go():
            try:
                got.append(c.piece(self.root, vid, size, person, self.source, n).read_bytes())
            except c.No as e:
                got.append(e.code)
        t = threading.Thread(target=go); t.start(); self.asks.append(t)

        def answer():
            t.join(8)
            return got[0] if got else 'nothing'
        time.sleep(0.1)
        return answer

    def test_starts_where_it_is_asked_for(self):
        first = self.ask(150)
        self.assertEqual(self.made[0].cmd[4:7], ['-ss', '600', '-i'])
        self.assertIn('scale=-2:min(480\\,ih),format=yuv420p', self.made[0].cmd)
        self.made[0].make(150)
        self.assertEqual(first(), b'piece 150')
        self.ask(0, vid='y')
        self.assertNotIn('-ss', self.made[1].cmd)

    def test_how_good(self):
        said = {}
        for size in c.SIZES:
            self.ask(0, vid=str(size), size=size); cmd = self.made[-1].cmd; c.stop(str(size), size, 1); time.sleep(0.05)
            said[size] = cmd[cmd.index('-crf') + 1], cmd[cmd.index('-b:a') + 1]
        self.assertEqual(said, {360: ('28', '96k'), 480: ('28', '96k'), 720: ('23', '128k'), 1080: ('23', '128k')})

    def told(self, size=720, **more):
        self.ask(0, vid='told', size=size, **more); c.stop('told', size, 1); time.sleep(0.05)
        return ' '.join(self.made[-1].cmd)

    def test_the_graphics_card_makes_it(self):
        for self.card, reads, change, by in ((INTEL, '-hwaccel vaapi', 'scale_vaapi=w=1280:h=720:format=nv12', 'h264_vaapi'), (NVIDIA, '-hwaccel cuda', 'scale_cuda=w=1280:h=720:format=nv12', 'h264_nvenc')):
            with self.subTest(by):
                told = self.told()
                for part in (reads, change, by, '-bf 0', 'expr:gte(t,n_forced*4)', '-b:v 3M', '-b:a 128k', '-hls_time 4', '-start_number 0'):
                    self.assertIn(part, told)
                self.assertNotIn('libx264', told); self.assertEqual('vaapi=va:/dev/dri/renderD129' in told, by == 'h264_vaapi')
        self.assertIn('-ss 40 -i', ' '.join((self.ask(10, vid='far'), self.made[-1])[1].cmd))

    def test_never_larger_than_it_is_and_in_its_own_shape(self):
        self.card = INTEL
        for picture, size, wide, high in (({**PLAIN, 'width': 608, 'height': 1080, 'shape': 608 / 1080}, 480, 270, 480), ({**PLAIN, 'width': 640, 'height': 360}, 720, 640, 360), ({**PLAIN, 'width': 2560, 'height': 1080, 'shape': 64 / 27}, 360, 854, 360)):
            self.picture = picture; self.assertIn(f'scale_vaapi=w={wide}:h={high}:', self.told(size))

    def test_goes_on_with_something_else_when_the_card_can_not(self):
        self.card, tried = INTEL, lambda: ['h264_vaapi' in ' '.join(f.cmd) and ('-hwaccel' in f.cmd and 'chip' or 'half') or 'processor' for f in self.made]
        with self.assertLogs('app', 'WARNING') as log:
            first = self.ask(3); self.made[0].fail(); time.sleep(0.3); self.assertEqual(tried(), ['chip', 'half'])
            self.made[1].fail(); time.sleep(0.3); self.assertEqual(tried(), ['chip', 'half', 'processor'])
            self.assertEqual([f.first for f in self.made], [3, 3, 3]); self.made[2].make(3); self.assertEqual(first(), b'piece 3')
        self.assertIn('HLS [x_480]: the graphics card could not make it (chip)', '\n'.join(log.output))
        self.ask(90); self.assertEqual(tried()[3:], ['processor'])  # it remembers
        self.ask(0, vid='y'); self.assertEqual(tried()[4:], ['chip'])  # of this video
        c.begin_anew(); self.ask(150); self.assertEqual(tried()[5:], ['chip'])

    def test_the_log_says_what_converts(self):
        with self.assertLogs('app', 'INFO') as log:
            self.ask(0); self.card = INTEL; self.ask(3, vid='y')
        self.assertEqual([r.getMessage() for r in log.records], ['HLS [x_480]: starts at 0:00, by the processor', 'HLS [y_480]: starts at 0:12, by the graphics card'])

    def test_the_log_says_how_fast_it_went(self):
        with self.assertLogs('app', 'INFO') as log:
            self.ask(0); self.made[0].make(0, 1, 2); c.running['x_480_1']['started'] -= 3; self.made[0].over.set(); time.sleep(.2)
            self.ask(20); self.made[1].make(20, 21); c.running['x_480_1']['started'] -= 2; self.ask(90); c.stop('x', 480, 1); time.sleep(.2)
        said = [re.sub(r'(?<= in \d)\.\d', '', r.getMessage()) for r in log.records if r.levelname == 'INFO']; self.assertEqual(said, ['HLS [x_480]: starts at 0:00, by the processor', 'HLS [x_480]: ready, 12 s of video in 3 s (4x)', 'HLS [x_480]: starts at 1:20, by the processor', 'HLS [x_480]: stopped, 8 s of video in 2 s (4x)', 'HLS [x_480]: starts at 6:00, by the processor', 'HLS [x_480]: stopped'])

    def test_the_log_says_why_the_card_could_not(self):
        self.card = INTEL
        with self.assertLogs('app', 'ERROR') as log:
            self.ask(0); self.made[0].fail(); time.sleep(.3); self.made[1].fail(); time.sleep(.3)
        self.assertEqual([r.getMessage() for r in log.records], ['HLS [x_480]: the graphics card could not make it (chip): planted message. Now the processor reads it, and the card still writes', 'HLS [x_480]: the graphics card could not make it (half): planted message. Now the processor does it'])

    def test_the_log_says_that_it_broke_off(self):
        with self.assertLogs('app', 'ERROR') as log:
            self.ask(0); self.made[0].make(0, 1); c.running['x_480_1']['started'] -= 1; self.ask(4); self.made[0].fail(); time.sleep(.3)
        self.assertEqual([r.getMessage() for r in log.records], ['HLS [x_480]: broke off at 0:08: planted message'])

    def test_the_log_says_once_that_it_could_not_be_made(self):
        """A player asks for two pieces at the same time, and both wait for the same conversion."""
        with self.assertLogs('app', 'ERROR') as log:
            self.ask(0); self.ask(1); self.made[0].fail(); time.sleep(.3)
        self.assertEqual([r.getMessage() for r in log.records], ['HLS [x_480]: could not be made: planted message'])

    def test_where_a_video_lies_stays_out_of_the_log(self):
        with mock.patch.object(Fake, '__iter__', lambda f: iter([f'Error opening input file {self.source}.\n'.encode()] if f.over.wait(20) else [])), self.assertLogs('app', 'WARNING') as log:
            self.ask(0); self.made[0].fail(); time.sleep(.3)
        said = ' '.join(r.getMessage() for r in log.records); self.assertNotIn(str(self.source), said); self.assertIn('the video', said)

    def test_one_that_takes_hours_is_stopped_and_did_not_break_off(self):
        with self.assertLogs('app', 'INFO') as log, mock.patch.object(c, 'LONGEST', 60):
            self.ask(0); self.made[0].make(0, 1); c.running['x_480_1']['started'] -= 80; os.utime(self.root / 'x_480_1'); c.clean(self.root); time.sleep(.2)
        self.assertEqual([(r.levelname, re.sub(r' in .*', '', r.getMessage())) for r in log.records if 'planted' not in r.getMessage()], [('INFO', 'HLS [x_480]: starts at 0:00, by the processor'), ('INFO', 'HLS [x_480]: stopped, 8 s of video')]); self.assertEqual(c.running, {})

    def test_who_leaves_is_no_error(self):
        with self.assertNoLogs('app', 'ERROR'):
            answer = self.ask(0); c.stop('x', 480, 1); self.assertEqual(answer(), 404)
            answer = self.ask(0, vid='y'); self.ask(300, vid='y'); self.assertEqual(answer(), 409)

    def test_what_was_there_before_does_not_count(self):
        """After a jump back the pieces further on are still there."""
        with self.assertLogs('app', 'INFO') as log:
            self.ask(2); self.made[0].make(2, 3); old = time.time() - 60; [os.utime(f, (old, old)) for f in (self.root / 'x_480_1').glob('seg_*')]
            self.ask(0); self.made[1].make(0, 1); c.running['x_480_1']['started'] -= 2; c.stop('x', 480, 1); time.sleep(.2)
        self.assertEqual([re.sub(r'(?<= in \d)\.\d', '', r.getMessage()) for r in log.records if 'stopped' in r.getMessage()], ['HLS [x_480]: stopped', 'HLS [x_480]: stopped, 8 s of video in 2 s (4x)'])

    def test_a_card_that_refused_gets_another_chance(self):
        """It can be full for a moment, with what other apps ask of it. That says nothing about the video."""
        self.card, tried, clock = INTEL, lambda: ['processor' if 'libx264' in f.cmd else 'chip' if '-hwaccel' in f.cmd else 'half' for f in self.made], [1000]
        with mock.patch.object(c.filmstream, '_clock', lambda: clock[0]), self.assertLogs('app', 'WARNING'):
            first = self.ask(0); self.made[0].fail(); time.sleep(0.3); self.made[1].fail(); time.sleep(0.3); self.made[2].make(0); self.assertEqual((first(), tried()), (b'piece 0', ['chip', 'half', 'processor'])); c.stop('x', 480, 1)
            clock[0] += 50; self.ask(0, size=720); self.assertEqual(tried()[3:], ['processor']); c.stop('x', 720, 1)  # not at every jump
            clock[0] += 20; self.ask(0, size=360); self.assertEqual(tried()[4:], ['chip'])
            self.assertEqual([c.by_chip('x', size, 1) for size in (720, 360)], [False, True])  # what made it, and not what would make it now

    def test_what_a_card_can_not_read_stays_so_for_longer(self):
        """The card still writes it, so there is no hurry, and trying costs a moment at every jump."""
        self.card, tried, clock = INTEL, lambda: ['chip' if '-hwaccel' in f.cmd else 'half' for f in self.made], [1000]
        with mock.patch.object(c.filmstream, '_clock', lambda: clock[0]), self.assertLogs('app', 'WARNING'):
            self.ask(0); self.made[0].fail(); time.sleep(0.3); self.made[1].make(0); c.stop('x', 480, 1); clock[0] += 600; self.ask(0, size=720); self.assertEqual(tried(), ['chip', 'half', 'half']); c.stop('x', 720, 1)
            clock[0] += 3600; self.ask(0, size=360); self.assertEqual(tried()[3:], ['chip'])

    def test_what_made_it_is_known_when_it_is_over(self):
        self.card = INTEL; first = self.ask(0); self.made[0].make(0); first(); self.made[0].over.set(); c.clean(self.root); self.assertEqual(c.running, {})
        with mock.patch.object(c.filmstream, 'chip', lambda: None): self.assertTrue(c.by_chip('x', 480, 1))

    def test_what_converts_now(self):
        self.assertEqual(c.converting(), set()); self.ask(0); self.assertEqual(c.converting(), {'processor'}); self.card = INTEL; self.ask(0, vid='y'); self.assertEqual(c.converting(), {'processor', 'chip'})
        self.made[1].over.set(); self.assertEqual(c.converting(), {'processor'})

    def test_a_card_that_stops_halfway_is_not_blamed(self):
        self.card = INTEL
        first = self.ask(0); self.made[0].make(0, 1); self.assertEqual(first(), b'piece 0')
        later = self.ask(5); self.made[0].fail(); self.assertEqual((later(), c.works), (404, {}))

    def test_nothing_after_the_end_is_not_the_fault_of_the_card(self):
        self.card = INTEL; late = self.ask(900); self.made[0].over.set(); self.assertEqual((late(), len(self.made), c.works), (404, 1, {}))

    def test_what_can_not_be_read_is_for_the_processor(self):
        self.card, self.picture = INTEL, None
        self.assertIn('libx264', self.told())

    def test_colours_of_hdr(self):
        """As it is they would be grey, and in ten bits hardly any tablet plays it."""
        self.picture = HDR
        self.assertRegex(self.told(), r'zscale=w=1280:h=720.*tonemap.*format=yuv420p.*libx264')
        self.picture = PLAIN; self.assertIn('scale=-2:min(720\\,ih),format=yuv420p', self.told())

    def test_whether_something_runs(self):
        self.assertFalse(c.converts()); first = self.ask(0); self.assertTrue(c.converts()); self.made[0].make(0); first(); self.made[0].over.set(); self.assertFalse(c.converts())

    def test_waits_for_what_comes_soon_and_jumps_to_the_rest(self):
        self.ask(0); self.made[0].make(0, 1, 2)
        soon = self.ask(2 + c.AHEAD)
        self.assertEqual(len(self.made), 1)
        self.made[0].make(*range(3, 3 + c.AHEAD))
        self.assertEqual(soon(), b'piece 14')
        far = self.ask(15 + c.AHEAD)
        self.assertEqual(([f.first for f in self.made], [f.poll() for f in self.made]), ([0, 27], [-9, None]))
        self.made[1].make(27)
        self.assertEqual((far(), self.ask(5)()), (b'piece 27', b'piece 5'))  # what is there needs no conversion
        self.ask(20)  # in front of where it began
        self.assertEqual([f.first for f in self.made], [0, 27, 20])

    def test_nobody_waits_for_a_piece_that_was_jumped_over(self):
        old, near = self.ask(8), self.ask(10)
        self.ask(100)
        self.assertEqual((old(), near()), (409, 409))
        back = self.ask(9); self.made[2].make(9)
        self.assertEqual(back(), b'piece 9')

    def test_goes_on_waiting_when_the_new_conversion_comes_by(self):
        late = self.ask(10)
        self.ask(8)
        self.assertEqual([f.first for f in self.made], [10, 8])
        self.made[1].make(8, 9, 10)
        self.assertEqual(late(), b'piece 10')

    def test_ffmpeg_stops(self):
        with self.assertLogs('app', 'WARNING') as log:
            dies = self.ask(0); self.made[0].over.set()
            self.assertEqual(dies(), 404)
            for _ in range(500):  # what ffmpeg says is written down by a thread of its own
                if any('planted message' in line for line in log.output):
                    break
                time.sleep(0.01)
        self.assertIn('HLS [x_480] planted message', '\n'.join(log.output))
        last = self.ask(3); self.made[1].make(3); self.made[1].over.set()
        self.assertEqual(last(), b'piece 3')
        self.source.unlink()
        self.assertEqual((self.ask(4)(), self.ask(3)(), len(self.made)), (404, b'piece 3', 2))

    def test_a_piece_that_is_being_written(self):
        waits = self.ask(0)
        (self.made[0].folder / 'seg_00000.ts.tmp').write_bytes(b'pi'); self.made[0].make(0); time.sleep(0.2)
        (self.made[0].folder / 'seg_00000.ts').write_bytes(b'whole'); (self.made[0].folder / 'seg_00000.ts.tmp').unlink()
        self.assertEqual(waits(), b'whole')
        empty = self.ask(1); (self.made[0].folder / 'seg_00001.ts').touch(); time.sleep(0.1); self.made[0].make(1)
        self.assertEqual(empty(), b'piece 1')

    def test_too_long(self):
        with mock.patch.object(c, 'WAIT', 0.2):
            self.assertEqual(self.ask(0)(), 504)

    def test_too_many_at_once(self):
        with mock.patch.object(c.slots, 'acquire', side_effect=lambda timeout: c.slots._value > 0 and threading.Semaphore.acquire(c.slots, timeout=0)):
            self.ask(0, vid='a'); self.ask(0, vid='b')
            self.assertEqual((self.ask(0, vid='c')(), len(self.made)), (503, 2))
            c.stop('a', 480, 1); time.sleep(0.1)
            self.ask(0, vid='c')
            self.assertEqual(len(self.made), 3)
        with mock.patch.object(c.subprocess, 'Popen', side_effect=OSError('planted')):
            c.stop('b', 480, 1); time.sleep(0.1)
            self.assertEqual((self.ask(0, vid='d')(), c.slots._value), (500, 1))  # and gives its place back

    def test_each_their_own(self):
        self.ask(0, person=1); self.ask(0, person=12)
        self.assertEqual(len(self.made), 2)
        self.assertEqual([c.busy_with(v) for v in ('x', 'x_480', 'y', '')], [True, False, False, False])
        c.stop('x', 480, 1); c.stop('x', 720, 12); c.stop('x', 480, 1)
        self.assertEqual([f.poll() for f in self.made], [-9, None])
        c.stop('x', 480, 12)
        self.assertEqual((self.made[1].poll(), c.busy_with('x')), (-9, False))

    def test_cleaning(self):
        c.clean(self.root)  # there is nothing yet
        for vid in ('ended', 'runs'): self.ask(0, vid=vid); self.made[-1].make(0)
        self.made[0].over.set()
        old, kept = self.root / 'old_480_1', self.root / 'kept_480_1'
        for d, hours in ((old, 3.1), (kept, 2.9), (self.root / 'runs_480_1', 9)):
            d.mkdir(exist_ok=True); os.utime(d, (time.time() - hours * 3600,) * 2)
        (self.root / 'a file').write_text('x'); os.utime(self.root / 'a file', (0, 0))
        c.clean(self.root)
        self.assertEqual((sorted(c.running), sorted(p.name for p in self.root.iterdir())), (['runs_480_1'], ['a file', 'ended_480_1', 'kept_480_1', 'runs_480_1']))
        c.running['runs_480_1']['started'] -= 4 * 3600 + 1
        c.clean(self.root)
        self.assertEqual((c.running, self.made[1].poll()), ({}, -9))

    def test_the_end(self):
        self.ask(0); self.ask(0, vid='y')
        c.stop_all()
        self.assertEqual((c.running, [f.poll() for f in self.made], list(self.root.iterdir())), ({}, [-9, -9], []))

    def test_playlist(self):
        self.assertEqual(c.playlist(9.5, '?pass=x'), '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n'
                         '#EXTINF:4.000,\nseg_00000.ts?pass=x\n#EXTINF:4.000,\nseg_00001.ts?pass=x\n#EXTINF:1.500,\nseg_00002.ts?pass=x\n#EXT-X-ENDLIST\n')
        self.assertEqual(c.playlist(8).count('seg_'), 2)


class RealTests(unittest.TestCase):
    def test_ffmpeg_makes_the_pieces(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / 'x.mp4'
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10:duration=14', '-f', 'lavfi', '-i', 'sine=duration=14', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', str(source)], check=True)
            self.addCleanup(c.stop_all)
            for n, size, height, person in ((0, 360, 240, 1), (2, 360, 240, 2)):  # never larger than it was
                piece = c.piece(Path(folder) / 'hls', 'x', size, person, source, n)
                said = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=height,start_time', '-of', 'csv=p=0', str(piece)], capture_output=True, text=True, check=True).stdout.split()[0].split(',')
                self.assertEqual(int(said[0]), height)
                self.assertAlmostEqual(float(said[1]), 1.4 + n * 4, delta=0.3)  # 1.4 seconds is what this kind of file always begins with


    def test_every_way_on_this_server(self):
        """The picture is what every screen plays, and begins at the right moment."""
        card = c.filmstream.chip() if CHIP else None
        for name, source in (('plain', clips.plain()), ('hdr', clips.ten())):
            for way in c.ways('x', c.looks(source), card):
                with self.subTest(name, way=way), tempfile.TemporaryDirectory() as folder, mock.patch.dict(c.works, {'x': way}, clear=True), mock.patch.object(c.filmstream, 'chip', lambda: card):
                    self.addCleanup(c.stop_all)
                    for n in (1, 2, 0):
                        piece = c.piece(Path(folder), 'x', 480, 1, source, n); got = filmfile.probe(piece)['picture']; picture, sound = clips.begins(piece)
                        self.assertEqual((got['codec'], got['depth'], got['hdr'], c.works), ('h264', 8, False, {'x': way}))
                        self.assertAlmostEqual(picture, 1.4 + n * 4, delta=.1); self.assertAlmostEqual(picture, sound, delta=.1)
                    c.stop_all()


if __name__ == '__main__':
    unittest.main()
