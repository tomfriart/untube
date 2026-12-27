"""Finding what sounds the same in the episodes of a season."""
import array
import math
import random
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path

import filmsame
from filmsame import STEP


def noise(seed, seconds):
    r = random.Random(seed)
    return array.array('I', (r.getrandbits(32) for _ in range(round(seconds / STEP))))


def worn(piece, seed, bits=3):
    """The same sound out of another file: a few bits of each number differ."""
    r = random.Random(seed)
    return array.array('I', (x ^ sum(1 << b for b in r.sample(range(32), r.randint(0, bits))) for x in piece))


def episode(seed, *parts, length=600):
    """`parts`: (where in seconds, sound)."""
    all_ = noise(seed, length)
    for at, piece in parts:
        n = round(at / STEP)
        all_[n:n + len(piece)] = worn(piece, seed)
    return all_


TUNE, OTHER = noise('tune', 45), noise('other', 40)
SILENCE = array.array('I', [627964279]) * round(30 / STEP)


class Same(unittest.TestCase):
    def near(self, got, want, by=1.0):
        self.assertIsNotNone(got)
        for g, w in zip(got, want):
            self.assertAlmostEqual(g, w, delta=by)

    def test_the_same_part_at_another_moment(self):
        a, b, shift = filmsame.common(episode(1, (30, TUNE)), episode(2, (200, TUNE)))
        self.near((a, b), (30, 75))
        self.assertAlmostEqual(shift, -170, delta=1)

    def test_nothing_is_the_same(self):
        self.assertIsNone(filmsame.common(episode(1), episode(2)))

    def test_silence_is_no_intro(self):
        self.assertIsNone(filmsame.common(episode(1, (30, SILENCE)), episode(2, (90, SILENCE))))

    def test_too_short_to_be_one(self):
        self.assertIsNone(filmsame.common(episode(1, (30, TUNE[:round(6 / STEP)])), episode(2, (90, TUNE[:round(6 / STEP)]))))

    def test_somebody_speaks_through_it(self):
        broken = array.array('I', TUNE)
        n = round(20 / STEP)
        broken[n:n + 10] = noise('voice', 10 * STEP)[:10]
        self.near(filmsame.common(episode(1, (30, TUNE)), episode(2, (60, broken)))[:2], (30, 75))

    def test_what_is_alike_by_chance_does_not_make_it_longer(self):
        """Rain or a crowd before and after it sounds a little alike: a number now and then."""
        a, b = episode(1, (100, TUNE)), episode(2, (100, TUNE))
        for i in range(0, len(a), 5):
            b[i] = a[i]
        self.near(filmsame.common(a, b)[:2], (100, 145))

    def test_nothing_to_compare(self):
        self.assertIsNone(filmsame.common(array.array('I'), episode(2)))


class Season(unittest.TestCase):
    def test_each_episode_has_its_own_moment(self):
        at = (0, 95, 210, 40)
        got = filmsame.parts([episode(i, (t, TUNE)) for i, t in enumerate(at)])
        for g, t in zip(got, at):
            self.assertAlmostEqual(g[0], t, delta=1)
            self.assertAlmostEqual(g[1], t + 45, delta=1)

    def test_one_episode_has_none(self):
        got = filmsame.parts([episode(1, (10, TUNE)), episode(2), episode(3, (20, TUNE)), episode(4, (30, TUNE))])
        self.assertIsNone(got[1])
        self.assertEqual([bool(g) for g in got], [True, False, True, True])

    def test_only_two_of_many_share_something(self):
        """A piece of music in two episodes, or what happened before: no intro."""
        self.assertEqual(filmsame.parts([episode(1, (10, TUNE)), episode(2, (90, TUNE)), episode(3), episode(4)]), [None] * 4)

    def test_a_season_of_two(self):
        got = filmsame.parts([episode(1, (10, TUNE)), episode(2, (90, TUNE))])
        self.assertAlmostEqual(got[1][0], 90, delta=1)

    def test_the_same_episode_twice(self):
        """Somebody has it in two sizes: all of it is the same, and that is no intro."""
        got = filmsame.parts([episode(1, (10, TUNE)), episode(1, (10, TUNE)), episode(3, (20, TUNE)), episode(4, (30, TUNE))], 180)
        self.assertEqual([bool(g) for g in got], [True] * 4)
        self.assertAlmostEqual(got[0][1], 55, delta=1)

    def test_one_alone_and_none(self):
        self.assertEqual(filmsame.parts([episode(1, (10, TUNE))]), [None])
        self.assertEqual(filmsame.parts([]), [])

    def test_a_file_without_sound_among_them(self):
        got = filmsame.parts([episode(1, (10, TUNE)), array.array('I'), episode(3, (20, TUNE)), episode(4, (30, TUNE))])
        self.assertEqual([bool(g) for g in got], [True, False, True, True])

    def test_another_tune_halfway_the_season(self):
        got = filmsame.parts([episode(i, (10 * i, TUNE if i < 3 else OTHER)) for i in range(6)])
        self.assertAlmostEqual(got[1][1] - got[1][0], 45, delta=1)
        self.assertAlmostEqual(got[4][1] - got[4][0], 40, delta=1)


class Sound(unittest.TestCase):
    """Through ffmpeg, as with a film."""
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def film(self, name, before, seed):
        """A tune of its own, one of 20 seconds that always goes the same, and again one of its own."""
        def tune(long, seed):
            r = random.Random(seed)
            for _ in range(long * 4):
                notes = [2 * math.pi * r.choice([262, 294, 330, 370, 415, 466, 523, 587, 659, 740, 831, 932]) / 11025 for _ in range(2)]
                yield from (round(9000 * sum(math.sin(n * i) for n in notes)) for i in range(11025 // 4))
        path = self.folder / name
        with wave.open(str(path) + '.wav', 'wb') as w:
            w.setparams((1, 2, 11025, 0, 'NONE', ''))
            w.writeframes(array.array('h', [*tune(before, seed), *tune(20, 'intro'), *tune(40, seed + 50)]).tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(path) + '.wav', '-c:a', 'aac', str(path)], check=True)
        return path

    def test_the_intro_of_real_files(self):
        got = filmsame.parts([filmsame.prints(self.film(f'{n}.mkv', n, n), 0, 120) for n in (8, 15, 24)])
        for g, at in zip(got, (8, 15, 24)):
            self.assertAlmostEqual(g[0], at, delta=2.5)
            self.assertAlmostEqual(g[1], at + 20, delta=2.5)

    def test_from_a_moment_on(self):
        path = self.film('a.mkv', 10, 1)
        self.assertAlmostEqual(len(filmsame.prints(path, 30, 20)) * STEP, 18, delta=3)

    def test_no_sound_or_no_film(self):
        quiet = self.folder / 'quiet.mkv'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=s=32x32:d=1', str(quiet)], check=True)
        self.assertEqual(len(filmsame.prints(quiet, 0, 60)), 0)
        with self.assertRaises(OSError):
            filmsame.prints(self.folder / 'gone.mkv', 0, 60)


if __name__ == '__main__':
    unittest.main()
