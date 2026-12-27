"""The picture and the sound of YouTube, in files of their own, become the pieces of one film."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path

import joining
from boxes import find, inside, number
from tests import youtube
from tests.youtube import box


def read(data, which):
    """What ffprobe reads of a track: when each of its packets is decoded and shown, and what is in it."""
    with tempfile.NamedTemporaryFile(suffix='.mp4') as f:
        f.write(data); f.flush()
        said = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', which, '-show_entries', 'packet=pts_time,dts_time,size,data_hash', '-show_data_hash', 'md5', '-of', 'json', f.name], capture_output=True, text=True, check=True)
    assert not said.stderr, said.stderr
    return [(float(p['pts_time']), float(p['dts_time']), int(p['size']), p['data_hash']) for p in json.loads(said.stdout).get('packets', [])]


def plays(data):
    """What ffmpeg has to say when it plays this: nothing, when all is well."""
    with tempfile.NamedTemporaryFile(suffix='.mp4') as f:
        f.write(data); f.flush()
        return subprocess.run(['ffmpeg', '-v', 'warning', '-i', f.name, '-map', '0', '-f', 'null', '-'], capture_output=True, text=True).stderr


class Film:
    """Both files, and what becomes of them."""
    def __init__(self, picture, sound=None):
        self.files, self.picture, self.sound = (picture, sound), joining.index(picture), joining.index(sound) if sound else None
        self.begin, self.many = joining.beginning(self.picture, self.sound), len(self.picture.places)

    def goes_with(self, n):
        return joining.goes_with(self.picture, self.sound, n)

    def piece(self, n):
        cut = lambda track, data, m: data[slice(*track.places[m])]  # noqa: E731
        heard = [cut(self.sound, self.files[1], m) for m in self.goes_with(n)] if self.sound else []
        return joining.piece(n, self.picture, cut(self.picture, self.files[0], n), self.sound, heard)

    def whole(self):
        return self.begin + b''.join(self.piece(n) for n in range(self.many))


class IndexTests(unittest.TestCase):
    def test_where_the_pieces_are(self):
        data = youtube.picture(); got = joining.index(data)
        self.assertEqual([round(t / got.scale, 3) for t in got.starts], [0, 5.2, 10.4, 14.8, 20, 23]); self.assertEqual(got.places[-1][1], len(data))
        for a, z in got.places:
            self.assertEqual([kind for kind, _, _ in inside(data[a:z], 0, z - a)], [b'moof', b'mdat'])
        self.assertEqual([kind for kind, _, _ in inside(got.head, 0, len(got.head))], [b'ftyp', b'moov']); self.assertEqual(got.head, data[:len(got.head)])

    def test_the_long_form_says_the_same(self):
        short, long = joining.index(youtube.picture()), joining.index(youtube.long_form()); self.assertEqual((short.starts, short.scale), (long.starts, long.scale))
        moved = long.places[0][0] - short.places[0][0]; self.assertEqual([(a + moved, z + moved) for a, z in short.places], list(long.places))

    def test_how_much_of_it_is_needed(self):
        data, had, asked = youtube.sound(), 4, 0
        while isinstance(got := joining.index(data[:had]), int):
            self.assertGreater(got, had); had, asked = got, asked + 1
        self.assertEqual(got, joining.index(data)); self.assertLessEqual(had, got.places[0][0]); self.assertLess(asked, 8)

    def test_pieces_that_do_not_follow_at_once(self):
        """Between the index and the first piece there can be something else, and the first one need not begin at zero."""
        front = b''.join(youtube.picture()[:0] for _ in range(0)) + joining.index(youtube.picture()).head
        refs, body = [(100, 50), (60, 25)], bytes(4) + (1).to_bytes(4, 'big') + (10).to_bytes(4, 'big') + (30).to_bytes(4, 'big') + (7).to_bytes(4, 'big') + bytes(2) + (2).to_bytes(2, 'big')
        data = front + box(b'sidx', body, *(size.to_bytes(4, 'big') + lasts.to_bytes(4, 'big') + bytes(4) for size, lasts in refs)); got = joining.index(data)
        self.assertEqual((got.starts, got.places), ((30, 80, 105), ((len(data) + 7, len(data) + 107), (len(data) + 107, len(data) + 167))))

    def test_what_is_no_such_file(self):
        data = youtube.picture(); head = joining.index(data).head
        for wrong in (b'<!doctype html><p>Not now</p>' * 9, head + data[joining.index(data).places[0][0]:], head + youtube.index(1000, 0, [(500, 1000)], kind=1), head + youtube.index(1000, 0, []), head + youtube.index(0, 0, [(500, 1000)]), youtube.index(1000, 0, [(500, 1000)])):
            with self.assertRaises(ValueError):
                joining.index(wrong)


class JoinedTests(unittest.TestCase):
    def film(self, *files):
        return Film(*files or (youtube.picture(), youtube.sound()))

    def test_everything_is_in_it_once(self):
        for files in ((youtube.picture(), youtube.sound()), (youtube.long_form(), youtube.long_form(tone=300))):
            film = self.film(*files).whole(); self.assertEqual(read(film, 'v:0'), read(files[0], 'v:0')); self.assertEqual(read(film, 'a:0'), read(files[1], 'a:0')); self.assertGreater(len(read(film, 'a:0')), 900)

    def test_it_plays(self):
        film = self.film(); self.assertEqual(plays(film.whole()), ''); self.assertEqual(plays(film.begin + film.piece(2) + film.piece(3)), '')

    def test_the_sound_of_a_piece_is_as_long_as_its_picture(self):
        film = self.film(); starts = [t / film.picture.scale for t in film.picture.starts]
        for n in range(film.many):
            heard = [t for t, *_ in read(film.begin + film.piece(n), 'a:0')]; self.assertLess(abs(heard[0] - starts[n]), .024); self.assertLess(abs(heard[-1] - starts[n + 1]), .047); self.assertTrue(n == 0 or heard[0] >= starts[n])

    def test_both_are_in_one_fragment(self):
        """As ffmpeg makes films, which play everywhere."""
        film = self.film(); piece = film.piece(1); self.assertEqual([kind for kind, _, _ in inside(piece, 0, len(piece))], [b'moof', b'mdat'])
        self.assertEqual([number(piece, a + 4, 4) for a, _ in find(piece, 0, len(piece), b'moof', b'traf', b'tfhd')], [1, 2]); self.assertEqual([number(film.piece(n), next(find(film.piece(n), 0, 99, b'moof', b'mfhd'))[0] + 4, 4) for n in range(3)], [1, 2, 3])

    def test_which_sound_goes_with_it(self):
        film = self.film(); self.assertEqual([film.goes_with(n) for n in range(film.many)], [[0], [0, 1], [1], [1], [1, 2]])

    def test_what_stands_in_the_beginning(self):
        film = self.film(); data = film.begin; self.assertEqual([kind for kind, _, _ in inside(data, 0, len(data))], [b'ftyp', b'moov'])
        a, z = next(find(data, 0, len(data), b'moov')); self.assertEqual([kind for kind, _, _ in inside(data, a, z)], [b'mvhd', b'trak', b'trak', b'mvex'])
        self.assertEqual([number(data, b + 12, 4) for b, _ in find(data, a, z, b'trak', b'tkhd')], [1, 2]); self.assertEqual([number(data, b + 4, 4) for b, _ in find(data, a, z, b'mvex', b'trex')], [1, 2])
        b, e = next(find(data, a, z, b'mvhd')); self.assertEqual(number(data, e - 4, 4), 3); long = [number(data, b + 20, 4) / number(data, next(find(data, a, z, b'mvhd'))[0] + 12, 4) for b, _ in find(data, a, z, b'trak', b'tkhd')]
        self.assertEqual([round(t, 1) for t in long], [23, 23])

    def test_how_long_the_sound_is_in_the_parts_of_the_picture(self):
        """The front of either file counts in parts of a second of its own."""
        sound = bytearray(youtube.sound()); at = next(find(sound, 0, len(sound), b'moov', b'mvhd'))[0]; sound[at + 12:at + 20] = (44100).to_bytes(4, 'big') + (23 * 44100).to_bytes(4, 'big')
        at = next(find(sound, 0, len(sound), b'moov', b'trak', b'tkhd'))[0]; sound[at + 20:at + 24] = (23 * 44100).to_bytes(4, 'big'); data = self.film(youtube.picture(), bytes(sound)).begin
        self.assertEqual([number(data, a + 20, 4) for a, _ in find(data, 0, len(data), b'moov', b'trak', b'tkhd')], [23000, 23000])

    def test_a_sound_that_begins_with_a_piece(self):
        """It goes with that piece, and not with the one before it as well."""
        film = self.film(); film.picture = film.picture._replace(scale=44100, starts=tuple(n * 1024 for n in (0, 200, 400, 600, 800, 990))); self.assertEqual(read(film.whole(), 'a:0'), read(youtube.sound(), 'a:0')); self.assertEqual([len(read(film.begin + film.piece(n), 'a:0')) for n in range(4)], [200] * 4)

    def test_without_sound(self):
        film = self.film(youtube.picture()); self.assertEqual(read(film.whole(), 'v:0'), read(youtube.picture(), 'v:0')); self.assertEqual((read(film.whole(), 'a'), plays(film.whole())), ([], '')); self.assertEqual(len(list(find(film.begin, 0, len(film.begin), b'moov', b'mvex', b'trex'))), 1)

    def test_sound_that_stops_earlier(self):
        sound = youtube.sound(seconds=12); film = self.film(youtube.picture(), sound); self.assertEqual(read(film.whole(), 'a:0'), read(sound, 'a:0')); self.assertEqual([film.goes_with(n) for n in range(film.many)], [[0], [0, 1], [1], [], []]); self.assertEqual(plays(film.whole()), '')

    def test_sound_that_goes_on(self):
        sound = youtube.sound(seconds=34); film = self.film(youtube.picture(), sound); self.assertEqual(read(film.whole(), 'a:0'), read(sound, 'a:0')); self.assertEqual(film.goes_with(film.many - 1), [1, 2, 3])

    def test_more_fragments_in_one_piece(self):
        """The index may take several of them together."""
        data = youtube.picture(); was = joining.index(data); parts = [(z - a, long - short) for (a, z), short, long in zip(was.places, was.starts, was.starts[1:])]; two = [(parts[0][0] + parts[1][0], parts[0][1] + parts[1][1]), *parts[2:]]
        film = self.film(was.head + youtube.index(was.scale, 0, two) + data[was.places[0][0]:], youtube.sound()); self.assertEqual(film.many, 4); self.assertEqual(read(film.whole(), 'v:0'), read(data, 'v:0')); self.assertEqual(plays(film.whole()), '')

    def test_the_way_youtube_writes_sound(self):
        """Measured in one of its files: how long a sample lasts stands behind the number of its description, and the moment is a short number."""
        n = lambda *values: b''.join(v.to_bytes(4, 'big') for v in values)  # noqa: E731
        head = box(b'tfhd', n(0x0002002a, 1, 1, 1024, 0)) + box(b'tfdt', n(0, 440320)) + box(b'trun', n(0x201, 3, 96, 5, 6, 7)); moof = box(b'moof', box(b'mfhd', n(0, 2)), box(b'traf', head))
        moof = moof.replace(n(0x201, 3, 96), n(0x201, 3, len(moof) + 8)); data = moof + box(b'mdat', b'aaaaabbbbbbccccccc'); self.assertEqual([(t, lasts, data[a:z]) for t, lasts, a, z in joining.samples(data)], [(440320, 1024, b'aaaaa'), (441344, 1024, b'bbbbbb'), (442368, 1024, b'ccccccc')])

    def test_every_way_to_write_a_sample(self):
        """What all of them have in common stands in front, and what one of them has of its own beside it: how long, how big, its flags and how much later it is heard."""
        n = lambda *values: b''.join(v.to_bytes(4, 'big') for v in values)  # noqa: E731
        run = lambda place, usual: box(b'moof', box(b'traf', box(b'tfhd', usual), box(b'tfdt', n(0, 50)), box(b'trun', n(0xf05, 2, place, 9, 30, 3, 9, 9, 10, 2, 9, 9)), box(b'trun', n(0x1, 2, place + 5))))  # noqa: E731
        usual = n(0x020018, 1, 20, 4); data = run(len(run(0, usual)) + 8, usual) + box(b'mdat', b'aaabbccccdddd'); self.assertEqual([(t, lasts, data[a:z]) for t, lasts, a, z in joining.samples(data * 2)][:4], [(50, 30, b'aaa'), (80, 10, b'bb'), (90, 20, b'cccc'), (110, 20, b'dddd')])
        self.assertEqual([(a, z) for _, _, a, z in joining.samples(data * 2)][4:], [(a + len(data), z + len(data)) for _, _, a, z in joining.samples(data)])

    def test_a_piece_that_is_not_whole(self):
        film = self.film(); a, z = film.picture.places[1]
        for data in (film.files[0][a:z - 9], film.files[0][a:a + 6], b'<!doctype html>' * 9, b''):
            with self.assertRaises(ValueError):
                joining.piece(1, film.picture, data, None, [])


if __name__ == '__main__':
    unittest.main()
