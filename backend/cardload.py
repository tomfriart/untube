"""How busy the graphics card is that converts: all of it, and what UnTube takes of it.

Only read while somebody looks. Linux tells no card's use in one way: Intel counts how long it slept,
AMD gives a percentage, and NVIDIA has a program for it. What UnTube takes stands with each program
that uses the card, for Intel and AMD. https://docs.kernel.org/gpu/drm-usage-stats.html
NVIDIA tells it of each part: https://docs.nvidia.com/deploy/nvidia-smi/index.html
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
OFTEN = 200  # milliseconds between two words of NVIDIA
NOT_VIDEO = {'gfx', 'compute', 'dma'}  # the parts of a card of AMD that do something else
_change = threading.Condition()
_watch = None


def _number(path):
    try:
        return int(path.read_text())
    except (OSError, ValueError):
        return None


class Nvidia:
    """What its program goes on telling while somebody looks: how busy the encoder and the decoder were in the last second
    at most. Asked only once for each point, what a fast card did in between would not be seen."""

    def __init__(self, at):
        self.ask, self.heard, self.then, self.lock = ['nvidia-smi', '-q', '-d', 'UTILIZATION', '-i', at], {}, (None, None), threading.Lock()
        try:
            self.proc = subprocess.Popen([*self.ask, '-lms', str(OFTEN)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, errors='replace')
        except OSError:
            self.proc = None
            return
        threading.Thread(target=self._listen, daemon=True, name='card load of NVIDIA').start()

    def _listen(self):
        try:
            for line in self.proc.stdout:
                self._hear(line)
        except (OSError, ValueError):  # closed meanwhile
            pass

    def _hear(self, text):
        with self.lock:
            for part, much in re.findall(r'^\s*(Encoder|Decoder)\s*:\s*(\d+) %', text, re.M):
                self.heard.setdefault(part, []).append(int(much))

    def read(self):
        """How busy they were on average since the last time; the same as then when nothing was heard."""
        if self.proc is not None and self.proc.poll() is not None and not self.heard:  # it does not go on by itself
            try:
                self._hear(subprocess.run(self.ask, capture_output=True, text=True, timeout=5).stdout)
            except (OSError, subprocess.SubprocessError):
                self.then = None, None
        with self.lock:
            heard, self.heard = self.heard, {}
        if heard:
            self.then = tuple(sum(h) / len(h) if (h := heard.get(part)) else None for part in ('Encoder', 'Decoder'))
        return self.then

    def close(self):
        if self.proc is None:
            return
        try:
            self.proc.kill()
            self.proc.wait(5)
        except (OSError, subprocess.SubprocessError):
            pass


class Meter:
    """Reads one card, each time from the last time on."""

    def __init__(self, card):
        self.card, self.pci = card, cards.PCI / card['at']
        self.at, self.slept = None, {}
        self.seen, self.used, self.took = None, {}, {}  # took: seconds of each part of the card since the last point
        self.says = None
        # What the two numbers of a point are. AMD tells of its part for video apart, Intel does not.
        self.lines = ('encoder', 'decoder') if card['maker'] == 'nvidia' else ('video' if self._video() is not None else 'whole', 'own')

    def _video(self):
        return _number(self.pci / 'vcn_busy_percent') if self.card['maker'] == 'amd' else None

    def close(self):
        if self.says:
            self.says.close()

    def read(self, now):
        """Two percentages, see `lines`; None for what can not be read."""
        long, self.at = now - self.at if self.at is not None else 0, now
        if self.card['maker'] == 'nvidia':
            self.says = self.says or Nvidia(self.card['at'])
            return tuple(None if x is None else min(100, round(x)) for x in self.says.read())
        self.glance(now)
        own = max((n for part, n in self.took.items() if self.lines[0] != 'video' or part not in NOT_VIDEO), default=0) / long * 100 if long else 0  # of the part that has most to do
        self.took = {}
        whole = self._video() if self.lines[0] == 'video' else _number(self.pci / 'gpu_busy_percent') if self.card['maker'] == 'amd' else self._awake(long)
        if whole is not None:
            whole = max(whole, own)
        return tuple(None if x is None else min(100, max(0, round(x))) for x in (whole, own))

    def _awake(self, long):
        """Of the part that slept least."""
        had, self.slept = self.slept, {}
        for where in ('drm/card*/gt/gt*/rc6_residency_ms', 'tile*/gt*/gtidle/idle_residency_ms', 'drm/card*/power/rc6_residency_ms'):
            self.slept = {p: n for p in self.pci.glob(where) if (n := _number(p)) is not None}
            if self.slept:
                break
        return max((100 - (n - had[p]) / long / 10 for p, n in self.slept.items() if p in had), default=None) if long else None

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
        self.card, self.points, self.n, self.asked, self.on, self.meter = card, [], 0, time.monotonic(), True, Meter(card)
        threading.Thread(target=self._run, daemon=True, name='card load').start()

    def _run(self):
        try:
            self._look(self.meter)
        finally:
            self.meter.close()

    def _look(self, meter):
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
        return {'name': card['name'], 'every': EVERY, 'n': _watch.n, 'lines': _watch.meter.lines, 'points': _watch.points}


def stop():
    """For the tests."""
    global _watch
    with _change:
        if _watch:
            _watch.on = False
        _watch = None
        _change.notify_all()
