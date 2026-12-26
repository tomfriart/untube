"""What is in a file with a film."""
import subprocess
import unittest

import filmfile as f
from tests import clips


def keys(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True)
    return sorted(float(x) for x in r.stdout.replace(',', ' ').split())


class ProbeTests(unittest.TestCase):
    def test_an_ordinary_film(self):
        got = f.probe(clips.plain())
        self.assertAlmostEqual(got['duration'], 30, delta=.2)
        self.assertEqual(got['box'], 'mkv')
        picture = got['picture']
        self.assertEqual({k: picture[k] for k in ('codec', 'width', 'height', 'depth', 'hdr', 'dolby')}, {'codec': 'h264', 'width': 320, 'height': 180, 'depth': 8, 'hdr': False, 'dolby': 0})
        self.assertRegex(picture['says'], r'^avc1\.6400[0-9A-F]{2}$')
        self.assertEqual([(s['n'], s['codec'], s['channels'], s['says']) for s in got['sounds']], [(0, 'ac3', 6, '')])
        self.assertEqual((got['inside'], got['chapters']), ([], []))

    def test_pictures_with_their_times_in_the_wrong_order(self):
        """A browser shows them as the times say, and it looks like stuttering; so no browser may get it as it is."""
        self.assertEqual((f.probe(clips.shuffled())['picture']['says'], f.probe(clips.shuffled())['shuffled']), ('', True))
        for good in (clips.plain(), clips.ten(), clips.old(), clips.simple()):
            self.assertFalse(f.probe(good)['shuffled'], good.name)

    def test_ten_bits_and_hdr(self):
        picture = f.probe(clips.ten())['picture']
        self.assertEqual((picture['codec'], picture['depth'], picture['hdr']), ('hevc', 10, True))
        self.assertRegex(picture['says'], r'^hvc1\.2\.4\.L\d+\.B0$')

    def test_sounds_subtitles_and_chapters(self):
        got = f.probe(clips.rich())
        self.assertEqual([(s['n'], s['codec'], s['lang'], s['title'], s['says']) for s in got['sounds']], [(0, 'aac', 'nl', '', 'mp4a.40.2'), (1, 'dts', 'en', 'The captain speaks', '')])
        self.assertEqual([(s['n'], s['lang'], s['text'], s['forced']) for s in got['inside']], [(0, 'nl', True, False), (1, 'en', True, True)])
        self.assertEqual(got['chapters'], [{'time': 0.0, 'label': 'Cast off'}, {'time': 5.0, 'label': 'Chapter 2'}])

    def test_a_picture_that_is_no_square(self):
        """An old film on a disc has pixels that are wider than high."""
        path = clips.clip('wide.mkv', 2, '-c:v', 'libx264', '-preset', 'ultrafast', '-vf', 'setsar=64/45', picture='testsrc2=s=720x576:r=25')
        self.assertAlmostEqual(f.probe(path)['picture']['shape'], 16 / 9, places=2)

    def test_what_is_no_film(self):
        text = clips.HOME / 'no.mkv'
        text.write_bytes(b'this is no film' * 50)
        self.assertIsNone(f.probe(text))
        self.assertIsNone(f.probe(clips.HOME / 'not there.mkv'))
        sound = clips.clip('sound.mkv', 2, '-map', '1:a', '-c:a', 'aac')
        self.assertIsNone(f.probe(sound))


class KeyframeTests(unittest.TestCase):
    def test_the_same_as_ffmpeg_finds(self):
        for path in (clips.plain(), clips.ten(), clips.rich()):
            with self.subTest(path.name):
                found, there = f.keyframes(path), keys(path)
                self.assertEqual(len(found), len(there))
                for a, b in zip(found, there):
                    self.assertAlmostEqual(a, b, delta=.002)

    def test_a_list_at_the_front(self):
        front = clips.HOME / 'front-30.mkv'
        clips.ffmpeg('-i', clips.plain(), '-c', 'copy', '-cues_to_front', 1, front)
        # Without the table of contents, which also says where the list is.
        data = front.read_bytes()
        at = data.index(b'\x11\x4d\x9b\x74')
        front.write_bytes(data[:at] + b'\x11\x4d\x9b\x75' + data[at + 4:])
        found = f.keyframes(front)
        self.assertEqual(len(found), 7)
        for a, b in zip(found, keys(front)):
            self.assertAlmostEqual(a, b, delta=.002)

    def test_other_files_have_none(self):
        for path in (clips.old(), clips.simple(), clips.HOME / 'not there.mkv'):
            self.assertEqual(f.keyframes(path), [])

    def test_a_broken_file_is_no_trouble(self):
        whole = clips.plain().read_bytes()
        for n, part in enumerate((whole[:len(whole) // 2], whole[:300], whole[:5], b'', whole[:200] + b'\xff' * 400 + whole[600:], b'\x1a\x45\xdf\xa3' + b'\x01' * 90)):
            broken = clips.HOME / f'broken-{n}.mkv'
            broken.write_bytes(part)
            with self.subTest(n):
                self.assertIsInstance(f.keyframes(broken), list)


class SubtitleTests(unittest.TestCase):
    def test_what_lies_beside_it(self):
        home = clips.HOME / 'beside'
        home.mkdir()
        for name in ('Low Tide (2021).mkv', 'Low Tide (2021).nl.srt', 'Low Tide (2021).en.hi.srt', 'Low Tide (2021).srt', 'Low Tide (2021).dut.forced.srt', 'Low Tide (2021) - Extra.en.srt', 'Low Tide (2021).txt', 'low tide (2021).DE.SRT', 'Other.fr.srt'):
            (home / name).write_text('')
        self.assertEqual(f.beside(home / 'Low Tide (2021).mkv'), [
            {'name': 'Low Tide (2021).srt', 'lang': '', 'kind': ''}, {'name': 'low tide (2021).DE.SRT', 'lang': 'de', 'kind': ''},
            {'name': 'Low Tide (2021).en.hi.srt', 'lang': 'en', 'kind': 'hi'}, {'name': 'Low Tide (2021).nl.srt', 'lang': 'nl', 'kind': ''}, {'name': 'Low Tide (2021).dut.forced.srt', 'lang': 'nl', 'kind': 'forced'}])

    def test_made_into_what_a_browser_reads(self):
        said = f.vtt(clips.NL.encode())
        self.assertTrue(said.startswith('WEBVTT\n\n'))
        self.assertIn('00:00:01.000 --> 00:00:03.500\nEr is nog iemand aan boord.\n', said)
        self.assertIn('<i>Wie?</i>', said)

    def test_character_sets(self):
        line = '1\r\n00:00:01,000 --> 00:00:02,000\r\nÉén café, “ja”\r\n'
        for name, data in (('utf-8', line.encode()), ('with a mark', line.encode('utf-8-sig')), ('of Windows', line.encode('cp1252')), ('utf-16', line.encode('utf-16'))):
            with self.subTest(name):
                self.assertIn('00:00:01.000 --> 00:00:02.000\nÉén café, “ja”\n', f.vtt(data))

    def test_only_the_times_get_a_dot(self):
        self.assertIn('1,000 euro', f.vtt(b'1\n00:00:01,000 --> 00:00:02,000\n1,000 euro\n'))

    def test_a_short_way_to_write_the_time(self):
        self.assertIn('00:01:02.500 --> 00:01:04.000', f.vtt(b'1\n0:01:02,5 --> 0:01:04\nHello\n'))
        self.assertEqual(f.vtt(b'nothing at all'), 'WEBVTT\n\n')
