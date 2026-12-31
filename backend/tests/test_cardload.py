"""How busy the graphics card is: all of it, and what UnTube takes of it."""
import os
import shutil
import subprocess
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

import cardload
import cards
from tests import kit

backend = kit.backend
AT = '0000:00:02.0'
SMI = """
==============NVSMI LOG==============

Timestamp                                 : Thu Dec 31 11:00:00 2026
Attached GPUs                             : 1
GPU 00000000:01:00.0
    Utilization
        Gpu                               : 12 %
        Memory                            : 3 %
        Encoder                           : 41 %
        Decoder                           : 28 %
        JPEG                              : 0 %
    GPU Utilization Samples
        Duration                          : 16.48 sec
        Max                               : 97 %
"""


class Server(unittest.TestCase):
    """A made-up server, and a clock that goes when the test says so."""

    def setUp(self):
        top = Path(tempfile.mkdtemp(prefix='untube-load-')); self.addCleanup(shutil.rmtree, top, True); self.pci, self.proc = top / 'pci', top / 'proc'
        (self.pci / AT / 'drm' / 'card0' / 'gt' / 'gt0').mkdir(parents=True); self.proc.mkdir()
        for module, name, value in ((cards, 'PCI', self.pci), (cardload, 'PROC', self.proc)):
            p = mock.patch.object(module, name, value); p.start(); self.addCleanup(p.stop)
        self.card = {'maker': 'intel', 'name': 'Intel', 'node': '/dev/dri/renderD128', 'at': AT}

    def asleep(self, ms, gt='gt0'):
        path = self.pci / AT / 'drm' / 'card0' / 'gt' / gt; path.mkdir(exist_ok=True); (path / 'rc6_residency_ms').write_text(f'{ms}\n')

    def works(self, pid, parent=None, name='ffmpeg', **clients):
        """A program and what it says of the card. `clients`: number of a client: its lines."""
        d = self.proc / str(pid); (d / 'fdinfo').mkdir(parents=True, exist_ok=True); (d / 'stat').write_text(f'{pid} ({name}) S {os.getpid() if parent is None else parent} 1 1 0')
        for n, (client, lines) in enumerate(clients.items()):
            for fd in (2 * n + 5, 2 * n + 6):  # the same client is open more than once
                (d / 'fdinfo' / str(fd)).write_text(f'pos:\t0\nflags:\t02\ndrm-driver:\ti915\ndrm-client-id:\t{client[1:]}\ndrm-pdev:\t{AT}\n' + lines)

    def engines(self, **ms):
        return ''.join(f'drm-engine-{name.replace("_", "-")}:\t{n * 1_000_000} ns\n' for name, n in ms.items()) + 'drm-engine-capacity-video:\t2\n'


class ReadTests(Server):
    def test_the_time_that_an_intel_card_does_not_sleep(self):
        m = cardload.Meter(self.card); self.asleep(1000); m.read(10); self.asleep(2500); self.assertEqual(m.read(12), (25, 0)); self.asleep(4500); self.assertEqual(m.read(14), (0, 0))

    def test_the_busiest_half_of_a_card_with_two(self):
        m = cardload.Meter(self.card); self.asleep(0); self.asleep(0, 'gt1'); m.read(10); self.asleep(2000); self.asleep(600, 'gt1'); self.assertEqual(m.read(12), (70, 0))

    def test_an_older_kernel_keeps_it_elsewhere(self):
        path = self.pci / AT / 'drm' / 'card0' / 'power'; path.mkdir(); m = cardload.Meter(self.card); (path / 'rc6_residency_ms').write_text('0'); m.read(0); (path / 'rc6_residency_ms').write_text('1000'); self.assertEqual(m.read(2), (50, 0))

    def test_the_newer_driver_of_intel(self):
        path = self.pci / AT / 'tile0' / 'gt0' / 'gtidle'; path.mkdir(parents=True); m = cardload.Meter(self.card); (path / 'idle_residency_ms').write_text('500'); m.read(0); (path / 'idle_residency_ms').write_text('1300'); self.assertEqual(m.read(1), (20, 0))
        lines = lambda used, all_: f'drm-cycles-vcs:\t{used}\ndrm-total-cycles-vcs:\t{all_}\n'
        self.works(70, c1=lines(100, 1000)); (path / 'idle_residency_ms').write_text('1300'); m.read(2); self.works(70, c1=lines(500, 2000)); (path / 'idle_residency_ms').write_text('1700'); self.assertEqual(m.read(3), (60, 40))

    def test_amd_says_it_itself(self):
        self.card['maker'] = 'amd'; (self.pci / AT / 'gpu_busy_percent').write_text('31\n'); m = cardload.Meter(self.card); m.read(0); self.assertEqual(m.read(2), (31, 0))
        (self.pci / AT / 'vcn_busy_percent').write_text('64\n'); self.assertEqual(m.read(4), (64, 0))

    def test_nvidia_says_it_with_a_program_and_not_whose_it_is(self):
        self.card['maker'] = 'nvidia'
        with mock.patch.object(cardload.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, SMI, '')) as run:
            m = cardload.Meter(self.card); m.read(0); self.assertEqual(m.read(2), (41, None)); self.assertIn(AT, run.call_args[0][0])
        with mock.patch.object(cardload.subprocess, 'run', side_effect=FileNotFoundError):
            self.assertEqual(m.read(4), (None, None))

    def test_what_untube_takes_of_it(self):
        """Of the part that has most to do, once for each client, and of all that UnTube started together."""
        self.asleep(0); m = cardload.Meter(self.card); self.works(70, c1=self.engines(render=100, video=100)); m.read(10)
        self.works(70, c1=self.engines(render=500, video=1300)); self.works(71, c2=self.engines(render=600)); self.works(72, parent=99999, name='other', c3=self.engines(render=2000)); self.asleep(200)
        self.assertEqual(m.read(12), (90, 50))  # render 400 + 600 of 2000 ms; video 1200 of 2 × 2000

    def test_what_came_and_went_between_two_points_counts_too(self):
        self.asleep(0); m = cardload.Meter(self.card); m.read(10); self.works(70, c1=self.engines(render=300)); m.glance(10.5); self.works(70, c1=self.engines(render=500)); m.glance(11); shutil.rmtree(self.proc / '70')
        self.works(71, c2=self.engines(render=100)); m.glance(11.5); self.assertEqual(m.read(12), (100, 30)); self.assertEqual(m.read(14)[1], 0)

    def test_of_a_program_with_a_strange_name(self):
        self.asleep(0); m = cardload.Meter(self.card); m.read(0); self.works(70, name='a) b (c', c1=self.engines(render=200)); self.assertEqual(m.read(2)[1], 10)

    def test_never_less_than_untube_takes_and_never_above_all(self):
        self.asleep(0); m = cardload.Meter(self.card); self.works(70, c1=self.engines(render=0)); m.read(0); self.works(70, c1=self.engines(render=1000)); self.asleep(1800); self.assertEqual(m.read(2), (50, 50))
        self.works(70, c1=self.engines(render=9000)); self.assertEqual(m.read(4), (100, 100))

    def test_another_card_is_not_counted(self):
        self.asleep(0); m = cardload.Meter({**self.card, 'at': '0000:03:00.0'}); m.read(0); self.works(70, c1=self.engines(render=1000)); self.assertEqual(m.read(2), (None, 0))

    def test_nothing_to_read(self):
        shutil.rmtree(self.proc); m = cardload.Meter(self.card); m.read(0); self.assertEqual(m.read(2), (None, 0))


class WatchTests(Server):
    def setUp(self):
        super().setUp(); self.addCleanup(cardload.stop); cardload.stop()
        for name, value in (('EVERY', .05), ('PATIENCE', .4)):
            p = mock.patch.object(cardload, name, value); p.start(); self.addCleanup(p.stop)
        self.asleep(0)

    def until(self, test):
        end = time.time() + 5
        while time.time() < end:
            got = cardload.of(self.card)
            if test(got): return got
            time.sleep(.02)
        self.fail(f'waited in vain: {got}')

    def test_it_is_read_while_somebody_looks_and_no_longer(self):
        self.assertEqual(cardload.of(self.card)['points'], []); self.until(lambda g: len(g['points']) >= 3)
        time.sleep(1); reads = cardload.Meter.read
        with mock.patch.object(cardload.Meter, 'read', side_effect=reads, autospec=True) as read:
            time.sleep(.3); self.assertEqual(read.call_count, 0)
        self.assertEqual(cardload.of(self.card)['points'], [])  # what was before the gap is not shown as if it were now

    def test_no_more_than_the_last_minutes(self):
        with mock.patch.object(cardload, 'KEPT', 5):
            self.until(lambda g: g['n'] >= 9); self.assertEqual(len(cardload.of(self.card)['points']), 5)

    def test_another_card_begins_anew(self):
        self.until(lambda g: len(g['points']) >= 2); other = {**self.card, 'at': '0000:03:00.0'}; self.assertEqual(cardload.of(other)['points'], [])


class AddressTests(unittest.TestCase):
    def setUp(self):
        backend.init_db(); self.who = kit.family(backend._get_conn()); self.addCleanup(lambda: kit.alone(backend._get_conn())); self.addCleanup(cardload.stop)

    def test_for_an_admin(self):
        with mock.patch('filmstream.chip', return_value={'maker': 'intel', 'name': 'Intel', 'node': 'x', 'at': AT}):
            got = kit.client('Robin').get('/api/now/card').get_json(); self.assertEqual((got['name'], got['points'], got['every']), ('Intel', [], 2))
            for who in ('Sam', 'Finn'): self.assertEqual(kit.client(who).get('/api/now/card').status_code, 403)

    def test_no_card(self):
        with mock.patch('filmstream.chip', return_value=None):
            self.assertEqual(kit.client('Robin').get('/api/now/card').get_json(), {'name': None, 'every': 2, 'n': 0, 'points': []})


if __name__ == '__main__':
    unittest.main()
