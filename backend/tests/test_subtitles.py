"""Automatic subtitles are handed out as calm lines; those that somebody made stay as they are."""
import re
import time
import unittest

from tests import kit
from tests.kit import backend
from subtitles import readable

HEAD = 'WEBVTT\nKind: captions\nLanguage: en\n\n'
PLACE = ' align:start position:0%'
ROLLING = HEAD + f'''00:00:00.160 --> 00:00:02.230{PLACE}
 
welcome<00:00:00.480><c> back</c><00:00:00.880><c> to</c>

00:00:02.230 --> 00:00:02.240{PLACE}
welcome back to
 

00:00:02.240 --> 00:00:04.309{PLACE}
welcome back to
the<00:00:02.480><c> workshop</c>

00:00:04.309 --> 00:00:04.319{PLACE}
the workshop
 

00:00:04.319 --> 00:00:06.500{PLACE}
the workshop
today<00:00:04.600><c> a</c><00:00:04.800><c> boat &amp; oars</c>

00:00:06.500 --> 00:00:06.510{PLACE}
today a boat &amp; oars
 

00:00:09.000 --> 00:00:11.000{PLACE}
today a boat &amp; oars
[Music]

'''


def cues(text):
    return [(m[1], m[2], m[3].strip().split('\n')) for m in re.finditer(r'(\S+) --> (\S+)\n((?:.+\n?)+)', text)]


class ReadableTests(unittest.TestCase):
    def test_every_line_once_and_two_at_a_time(self):
        out = readable(ROLLING)
        self.assertEqual(cues(out), [('00:00:00.160', '00:00:04.319', ['welcome back to', 'the workshop']), ('00:00:04.319', '00:00:06.510', ['today a boat &amp; oars']), ('00:00:09.000', '00:00:11.000', ['[Music]'])])
        self.assertTrue(out.startswith('WEBVTT\nKind: captions\nLanguage: en\n\n')); self.assertNotIn('position', out); self.assertNotIn('<', out)

    def test_nothing_is_on_the_screen_twice_or_at_once(self):
        out = cues(readable(ROLLING))
        self.assertTrue(all(a[1] <= b[0] for a, b in zip(out, out[1:]))); lines = [line for c in out for line in c[2]]; self.assertEqual(len(lines), len(set(lines)))

    def test_translated_ones_overlap_and_come_one_after_the_other(self):
        text = HEAD + ''.join(f'00:00:{i * 2:02d}.000 --> 00:00:{i * 2 + 5:02d}.000\nregel {i}\n\n' for i in range(5))
        self.assertEqual(cues(readable(text)), [('00:00:00.000', '00:00:04.000', ['regel 0', 'regel 1']), ('00:00:04.000', '00:00:08.000', ['regel 2', 'regel 3']), ('00:00:08.000', '00:00:13.000', ['regel 4'])])

    def test_a_word_that_is_really_said_twice_stays(self):
        text = HEAD + '00:00.000 --> 00:02.000\nno\n\n00:02.000 --> 00:04.000\nno\nno\n\n00:04.000 --> 00:06.000\nno\nstop\n\n'
        self.assertEqual([c[2] for c in cues(readable(text))], [['no', 'no'], ['stop']])

    def test_a_short_one_stays_long_enough_to_read(self):
        text = HEAD + '00:00.000 --> 00:00.200\nhey\n\n00:00.200 --> 00:00.210\nhey\n\n00:05.000 --> 00:06.000\nhey\nyou\n\n00:06.000 --> 00:06.010\nyou\n\n'
        self.assertEqual(cues(readable(text))[0][:2], ('00:00:00.000', '00:00:01.000'))

    def test_those_that_somebody_made_stay_as_they_are(self):
        made = HEAD + ''.join(f'00:00:{i * 3:02d}.000 --> 00:00:{i * 3 + 2:02d}.500\n- Line {i}\n- <i>Answer {i}</i>\n\n' for i in range(8))
        self.assertIsNone(readable(made)); self.assertIsNone(readable(made + '00:01:00.000 --> 00:01:02.000\nYes.\n\n00:01:02.000 --> 00:01:04.000\nYes.\n\n'))

    def test_what_is_no_subtitle_is_left_alone(self):
        for text in ('', 'WEBVTT', 'WEBVTT\n\nx --> y\nz\n\n', '\x00\x01', HEAD + '00:00:01.000 --> 00:00:02.000\none\n\n'):
            self.assertIsNone(readable(text))


    def test_a_strange_file_keeps_nobody_waiting(self):
        start = time.monotonic(); readable(HEAD + '00:00:01.000 --> 00:00:02.000\n' + '<' * 40_000 + '\n\n00:00:02.000 --> 00:00:03.000\nx\n\n')
        self.assertLess(time.monotonic() - start, .3)


class AddressTests(unittest.TestCase):
    def setUp(self):
        backend.init_db(); self.addCleanup(kit.forget, 'rolling1234')
        self.folder = backend.DOWNLOADS_DIR / 'Rolling'; self.folder.mkdir(parents=True, exist_ok=True)
        (self.folder / 'boat.mp4').write_bytes(b'x'); (self.folder / 'boat.en.vtt').write_text(ROLLING); (self.folder / 'boat.nl.vtt').write_text('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHallo\n')
        kit.video(backend._get_conn(), 'rolling1234', channel_id='test-channel', channel_name='Test Channel', file_path='Rolling/boat.mp4', subtitle_path='Rolling/boat.en.vtt')
        self.client = backend.app.test_client()

    def test_they_are_handed_out_calm_and_the_file_stays(self):
        r = self.client.get('/api/videos/rolling1234/subtitles/en'); self.assertEqual((r.status_code, r.mimetype), (200, 'text/vtt'))
        self.assertEqual(r.get_data(as_text=True), readable(ROLLING)); self.assertEqual((self.folder / 'boat.en.vtt').read_text(), ROLLING)
        again = self.client.get('/api/videos/rolling1234/subtitles/en', headers={'If-None-Match': r.headers['ETag']}); self.assertEqual(again.status_code, 304)

    def test_others_come_as_they_are(self):
        r = self.client.get('/api/videos/rolling1234/subtitles/nl'); self.assertIn('Hallo', r.get_data(as_text=True)); self.assertEqual(r.mimetype, 'text/vtt'); r.close()


if __name__ == '__main__':
    unittest.main()
