"""Cutting a film into pieces while ffmpeg makes it."""
import subprocess
import unittest

import filmcut as c
import filmfile
from tests import clips


def made(path, begin=0, more=('-c:v', 'copy')):
    """What ffmpeg writes from `begin` on."""
    return subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', *c.BEFORE, *(['-ss', str(begin)] if begin else []), '-i', str(path), '-map', '0:V:0', '-map', '0:a:0', *more, '-c:a', 'aac', '-ac', '2', *c.AFTER, '-'],
                          capture_output=True, check=True).stdout


def cut(data, starts, first=0, single=False, step=None):
    init, pieces = [], {}
    cutter = c.Cutter(starts, first, single, init.append, lambda n, parts: pieces.__setitem__(n, b''.join(parts)))
    for at in range(0, len(data), step or max(1, len(data))):
        cutter.feed(data[at:at + (step or len(data))])
    cutter.end()
    return init, pieces


class PlaceTests(unittest.TestCase):
    def test_no_piece_is_too_short(self):
        self.assertEqual(c.by_keyframes([0, 1, 2, 5, 6, 11, 12], 14), [0, 5, 11])
        self.assertEqual(c.by_keyframes([0, 1, 2, 5, 6, 11, 12], 11.5), [0, 5])  # what is left at the end goes with the one before it
        self.assertEqual(c.by_keyframes([.005, 9, 18], 30), [0, 9, 18])
        self.assertEqual(c.by_keyframes([], 30), [])

    def test_pieces_of_the_same_length(self):
        self.assertEqual(c.every(10, 4), [0, 4, 8])
        self.assertEqual(c.every(8.5, 4), [0, 4])
        self.assertEqual(c.every(1, 4), [0])

    def test_the_list(self):
        said = c.playlist([0, 5, 11], 14.25, '?from=3')
        self.assertIn('#EXT-X-TARGETDURATION:6\n', said)
        self.assertIn('#EXT-X-MAP:URI="begin.mp4?from=3"\n', said)
        self.assertIn('#EXTINF:5.000,\n0.m4s?from=3\n#EXTINF:6.000,\n1.m4s?from=3\n#EXTINF:3.250,\n2.m4s?from=3\n#EXT-X-ENDLIST', said)
        self.assertIn('#EXT-X-PLAYLIST-TYPE:VOD', said)

    def test_the_longest_piece_is_rounded_up(self):
        self.assertIn('#EXT-X-TARGETDURATION:12\n', c.playlist([0, 11.6], 13, ''))

    def test_which_piece_a_moment_is_in(self):
        self.assertEqual([c.at([0, 5, 11], t) for t in (-1, 0, 4.9, 5, 10, 11, 999)], [0, 0, 0, 1, 1, 2, 2])


class CutterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.path = clips.plain()
        cls.starts = c.by_keyframes(filmfile.keyframes(cls.path), 30)
        cls.whole = made(cls.path)

    def test_every_piece_begins_where_the_list_says(self):
        self.assertEqual([round(s, 1) for s in self.starts], [0, 4.7, 9.9, 18.3, 26.0])
        init, pieces = cut(self.whole, self.starts)
        self.assertEqual((len(init), sorted(pieces)), (1, [0, 1, 2, 3, 4]))
        self.assertTrue(init[0][4:8] == b'ftyp' and b'moov' in init[0])
        for n, data in pieces.items():
            self.assertAlmostEqual(c.moment(init[0], data), self.starts[n], delta=.01, msg=n)

    def test_in_small_bits(self):
        self.assertEqual(cut(self.whole, self.starts, step=997), cut(self.whole, self.starts))
        self.assertEqual(cut(self.whole[:90_000], self.starts, step=1), cut(self.whole[:90_000], self.starts))

    def test_after_a_jump(self):
        init, pieces = cut(made(self.path, self.starts[2]), self.starts, first=2)
        before, all_ = cut(self.whole, self.starts)
        self.assertEqual(init, before)  # so the pieces of one go with those of the other
        self.assertEqual(sorted(pieces), [2, 3, 4])
        for n in pieces:
            self.assertAlmostEqual(c.moment(init[0], pieces[n]), c.moment(before[0], all_[n]), delta=.002)

    def test_put_together_it_is_a_film(self):
        init, pieces = cut(self.whole, self.starts)
        path = clips.HOME / 'together.mp4'
        path.write_bytes(init[0] + b''.join(pieces[n] for n in sorted(pieces)))
        got = filmfile.probe(path)
        self.assertEqual((got['picture']['codec'], got['sounds'][0]['codec']), ('h264', 'aac'))
        frames = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', str(path)], capture_output=True, text=True).stdout.strip()
        self.assertAlmostEqual(int(frames), 30 * 24000 / 1001, delta=2)

    def test_a_piece_with_one_keyframe_is_there_at_once(self):
        starts, seen = c.every(12, 4), []
        data = made(clips.ten(), more=('-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '1000', '-sc_threshold', '0', '-force_key_frames', 'expr:gte(t,0+n_forced*4)'))
        cutter = c.Cutter(starts, 0, True, lambda _: None, lambda n, _: seen.append(n))
        third = [i for i in range(len(data)) if data.startswith(b'moof', i)][2] - 4
        cutter.feed(data[:third])
        self.assertEqual(seen, [0, 1])

    def test_what_comes_after_the_end(self):
        """An old avi is a frame longer than it says, and that frame gets a keyframe of its own."""
        starts, seen = c.every(8, 4), []
        data = made(clips.ten(), more=('-t', '8.3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '1000', '-sc_threshold', '0', '-force_key_frames', 'expr:gte(t,0+n_forced*4)'))
        cutter = c.Cutter(starts, 0, True, lambda _: None, lambda n, _: seen.append(n))
        cutter.feed(data)
        cutter.end()
        self.assertEqual(seen, [0, 1])

    def test_what_makes_no_sense(self):
        with self.assertRaises(ValueError):
            cut(b'this is no film at all, not even close', [0])


if __name__ == '__main__':
    unittest.main()
