"""Loose subtitles are made for one version of a film; what is inside a film shows whether that is this one."""
import random
import subprocess
import unittest

import filmfile
import filmfit
from tests import clips


def said(seed=4, n=700, long=6000):
    """When something is said in a film, in no order that repeats itself."""
    r = random.Random(seed)
    return sorted(r.uniform(5, long) for _ in range(n))


def other(times, seed=9, lost=.25, off=.12):
    """The same in another language: not every line, and not to the hair at the same moment."""
    r = random.Random(seed)
    return sorted([t + r.gauss(0, off) for t in times if r.random() > lost] + [r.uniform(5, times[-1]) for _ in range(len(times) // 8)])


class FitTests(unittest.TestCase):
    def test_what_fits_is_left_alone(self):
        inside = said()
        self.assertIsNone(filmfit.fit(other(inside), inside))
        self.assertIsNone(filmfit.fit([t + .3 for t in inside], inside))  # nobody sees that

    def test_too_early_or_too_late(self):
        inside = said()
        for shift in (-61.4, -2.5, -.7, 3.1, 224):
            with self.subTest(shift):
                speed, by = filmfit.fit([t - shift for t in other(inside) if t > shift], inside)
                self.assertEqual(speed, 1)
                self.assertAlmostEqual(by, shift, delta=.15)

    def test_another_speed(self):
        """Television plays 25 pictures a second, a cinema 24."""
        inside = said()
        for speed in filmfit.SPEEDS[1:]:
            for shift in (0, 6.75, -16):
                with self.subTest(speed=speed, shift=shift):
                    got = filmfit.fit([(t - shift) / speed for t in other(inside)], inside)
                    self.assertAlmostEqual(got[0], speed, places=9)
                    self.assertAlmostEqual(got[1], shift, delta=.2)

    def test_what_belongs_to_another_film_is_left_alone(self):
        for a in range(12):
            with self.subTest(a):
                self.assertIsNone(filmfit.fit(said(a, 500 + 80 * a), said(100 + a, 1500 - 80 * a)))

    def test_too_little_to_say(self):
        self.assertIsNone(filmfit.fit([1, 2, 3], said()))
        self.assertIsNone(filmfit.fit(said(), []))


class FileTests(unittest.TestCase):
    def test_from_a_real_file(self):
        """The times come from the list at the end of the film, so nobody has to read all of it."""
        times = said(n=160, long=290)
        times = [b for a, b in zip([0, *times], times) if b - a > .4]
        srt = lambda ts: ''.join(f'{n}\n{clips.stamp(t)} --> {clips.stamp(t + .3)}\nLine {n}\n\n' for n, t in enumerate(ts, 1))  # noqa: E731
        (clips.HOME / 'inside.srt').write_text(srt(times))
        path = clips.HOME / 'spoken.mkv'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=s=64x36:r=5', '-i', str(clips.HOME / 'inside.srt'), '-t', '300', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:s', 'srt', str(path)], check=True)
        (inside,) = filmfile.spoken(path)
        self.assertEqual(len(inside), len(times))
        self.assertAlmostEqual(inside[7], times[7], delta=.01)
        loose = srt([(t - 4) * 25 / 24 for t in times if t > 4]).encode()
        text = filmfit.fitted(path, loose)
        begins = [filmfit.seconds(x) for x in text.split('\n') if '-->' in x]
        self.assertAlmostEqual(begins[20], [t for t in times if t > 4][20], delta=.2)
        self.assertTrue(text.startswith('WEBVTT'))
        self.assertEqual(filmfit.fitted(path, srt(times).encode()), filmfile.vtt(srt(times).encode()))

    def test_a_film_with_nothing_inside(self):
        self.assertEqual(filmfile.spoken(clips.plain()), [])
        self.assertEqual(filmfit.fitted(clips.plain(), clips.NL.encode()), filmfile.vtt(clips.NL.encode()))
        self.assertEqual(filmfile.spoken(clips.old()), [])


if __name__ == '__main__':
    unittest.main()
