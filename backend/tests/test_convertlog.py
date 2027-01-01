"""The last lines about converting, for an admin who looks on."""
import unittest
from unittest import mock

import conversions
import convertlog
import filmstream

from tests import kit


class LogTests(unittest.TestCase):
    def setUp(self):
        convertlog.forget(); self.addCleanup(convertlog.forget); kit.backend.init_db(); kit.family(kit.backend._get_conn()); self.addCleanup(lambda: kit.alone(kit.backend._get_conn()))

    def read(self, who='Robin'):
        return kit.client(who).get('/api/now/converting').get_json()

    def test_only_what_is_about_converting(self):
        conversions.logger.info('not from there'); conversions.logger.handle(self.record('conversions', 20, 'HLS [x_480]: starts at 0:00, by the processor')); conversions.logger.handle(self.record('filmstream', 40, 'Film f1: broken'))
        got = self.read(); self.assertEqual([(l['text'], l['bad'], l['times']) for l in got], [('HLS [x_480]: starts at 0:00, by the processor', False, 1), ('Film f1: broken', True, 1)]); self.assertRegex(got[0]['at'], r'^\d\d:\d\d:\d\d$'); self.assertLess(got[0]['i'], got[1]['i'])

    def record(self, module, level, text):
        import logging
        return logging.LogRecord('app', level, f'/app/{module}.py', 1, text, (), None)

    def say(self, level, text):
        conversions.logger.handle(self.record('conversions', level, text))

    def test_a_remark_that_comes_again_is_counted(self):
        """ffmpeg can say the same about a file fifty times, and then nothing else would be left to read."""
        for n in range(50): self.say(30, f'HLS [x_480] [h264 @ 0x55b9{n:04x}] mmco: unref short failure'); self.say(30, 'HLS [x_480]     Last message repeated 3 times')
        self.say(20, 'HLS [x_480]: starts at 0:00, by the processor'); self.say(20, 'HLS [x_480]: starts at 0:00, by the processor'); self.say(40, 'bad'); self.say(40, 'bad')
        self.assertEqual([(l['text'], l['times']) for l in self.read()], [('HLS [x_480] [h264] mmco: unref short failure', 50), *[('HLS [x_480]: starts at 0:00, by the processor', 1)] * 2, *[('bad', 1)] * 2])

    def test_what_ffmpeg_adds_to_the_reason_stays_out(self):
        for text in ('HLS [x_480] [vost#0:0/h264_nvenc @ 0x1] Task finished with error code: -22 (Invalid argument)', 'HLS [x_480] [h264_nvenc @ 0x1] out of memory'): self.say(30, text)
        self.assertEqual([l['text'] for l in self.read()], ['HLS [x_480] [h264_nvenc] out of memory'])

    def test_not_more_than_the_last_ones(self):
        for n in range(200): self.say(20, f'line {n}')
        got = self.read(); self.assertEqual((len(got), got[-1]['text']), (convertlog.KEPT, 'line 199'))

    def test_only_for_admins(self):
        for who in ('Sam', 'Finn'): self.assertEqual(kit.client(who).get('/api/now/converting').status_code, 403)
