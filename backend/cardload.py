"""How busy the graphics card is that converts: all of it, and what UnTube takes of it.

Only read while somebody looks. Linux tells no card's use in one way: Intel counts how long it slept,
AMD gives a percentage, and NVIDIA has a program for it. What UnTube takes stands with each program
that uses the card, for Intel and AMD. https://docs.kernel.org/gpu/drm-usage-stats.html
"""
import os
import re
import subprocess
import threading
import time
from pathlib import Path

import cards

PROC = Path('/proc')
EVERY, KEPT, PATIENCE = 2, 64, 20  # seconds between two; how many are kept; seconds after the last question that it goes on
GLANCES = 20  # between two points it is looked at so many times what UnTube uses: a conversion can come and go in a second
_change = threading.Condition()
_watch = None


def _number(path):
    try:
        return int(path.read_text())
    except (OSError, ValueError):
        return None


class Meter:
    """Reads one card, each time from the last time on."""

    def __init__(self, card):
        self.card, self.pci = card, cards.PCI / card['at']
        self.at, self.slept = None, {}
        self.seen, self.used, self.took = None, {}, {}  # took: seconds of each part of the card since the last point

    def read(self, now):
        """(percent that all of it is used, percent that UnTube uses), None for what can not be read."""
        long, self.at = now - self.at if self.at is not None else 0, now
        self.glance(now)
        own = None if self.card['maker'] == 'nvidia' else max(self.took.values(), default=0) / long * 100 if long else 0  # of the part that has most to do
        self.took = {}
        whole = {'nvidia': self._nvidia, 'amd': self._amd}.get(self.card['maker'], lambda: self._awake(long))()
        if whole is not None:
            whole = max(whole, own or 0)
        return tuple(None if x is None else min(100, max(0, round(x))) for x in (whole, own))

    def _awake(self, long):
        """Of the part that slept least."""
        had, self.slept = self.slept, {}
        for where in ('drm/card*/gt/gt*/rc6_residency_ms', 'tile*/gt*/gtidle/idle_residency_ms', 'drm/card*/power/rc6_residency_ms'):
            self.slept = {p: n for p in self.pci.glob(where) if (n := _number(p)) is not None}
            if self.slept:
                break
        return max((100 - (n - had[p]) / long / 10 for p, n in self.slept.items() if p in had), default=None) if long else None

    def _amd(self):
        return max((n for name in ('gpu_busy_percent', 'vcn_busy_percent') if (n := _number(self.pci / name)) is not None), default=None)

    def _nvidia(self):
        try:
            said = subprocess.run(['nvidia-smi', '-q', '-d', 'UTILIZATION', '-i', self.card['at']], capture_output=True, text=True, timeout=5).stdout
        except (OSError, subprocess.SubprocessError):
            return None
        return max(map(int, re.findall(r'^\s*(?:Gpu|GPU|Encoder|Decoder)\s*:\s*(\d+) %', said, re.M)), default=None)

    def glance(self, now):
        """Adds what the programs that UnTube started took since the last glance."""
        if self.card['maker'] == 'nvidia':
            return
        long, self.seen = now - self.seen if self.seen is not None else 0, now
        had, self.used = self.used, {}
        for client, engines in self._clients().items():
            for name, (used, of, many) in engines.items():
                self.used[client, name] = used, of
                before, then = had.get((client, name), (0, 0))
                all_ = of - then if of else long * 1e9 * many
                if long and all_ > 0:
                    self.took[name] = self.took.get(name, 0) + max(0, used - before) / all_ * long

    def _clients(self):
        """{client: {part of the card: (used, of how much or 0 when time counts, how many there are of it)}}"""
        found = {}
        for d in self._programs():
            try:
                files = list((d / 'fdinfo').iterdir())
            except OSError:
                continue
            for f in files:
                try:
                    says = dict(re.findall(r'^(drm-[\w-]+):\s*(\S+)', f.read_text(), re.M))
                except OSError:
                    continue
                if says.get('drm-client-id') and (':' not in self.card['at'] or says.get('drm-pdev', self.card['at']) == self.card['at']):
                    found[says['drm-client-id']] = {
                        **{k[11:]: (int(v), 0, int(says.get(f'drm-engine-capacity-{k[11:]}', 1))) for k, v in says.items() if k.startswith('drm-engine-') and not k.startswith('drm-engine-capacity-')},
                        **{k[11:]: (int(v), int(says[f'drm-total-cycles-{k[11:]}']), 1) for k, v in says.items() if k.startswith('drm-cycles-') and f'drm-total-cycles-{k[11:]}' in says}}
        return found

    @staticmethod
    def _programs():
        me = str(os.getpid())
        for d in PROC.glob('[0-9]*'):
            try:
                if (d / 'stat').read_text().rpartition(')')[2].split()[1] == me:
                    yield d
            except (OSError, IndexError):
                continue


class Watch:
    def __init__(self, card):
        self.card, self.points, self.n, self.asked, self.on = card, [], 0, time.monotonic(), True
        threading.Thread(target=self._run, daemon=True, name='card load').start()

    def _run(self):
        meter = Meter(self.card)
        meter.read(time.monotonic())
        while True:
            for n in range(GLANCES):
                with _change:
                    _change.wait(EVERY / GLANCES)
                    if not self.on or time.monotonic() - self.asked > PATIENCE:
                        self.on = False
                        return
                if n < GLANCES - 1:
                    meter.glance(time.monotonic())
            point = meter.read(time.monotonic())
            with _change:
                self.points, self.n = [*self.points, point][-KEPT:], self.n + 1


def of(card):
    """The last two minutes, the newest last. `n`: how many there were. Asking keeps it going."""
    global _watch
    with _change:
        if _watch is None or not _watch.on or _watch.card['at'] != card['at'] or time.monotonic() - _watch.asked > PATIENCE:
            if _watch:
                _watch.on = False
            _watch = Watch(card)
        _watch.asked = time.monotonic()
        return {'name': card['name'], 'every': EVERY, 'n': _watch.n, 'points': _watch.points}


def stop():
    """For the tests."""
    global _watch
    with _change:
        if _watch:
            _watch.on = False
        _watch = None
        _change.notify_all()
