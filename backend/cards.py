"""The graphics cards of the server: which ones there are, whether UnTube can use them, and which one converts the films.

Linux lists every card of the server inside a container too, also those the container was not given.
"""
import os
import re
import subprocess
import threading
from pathlib import Path

PCI, DEV, NVIDIA = Path('/sys/bus/pci/devices'), Path('/dev'), Path('/proc/driver/nvidia/gpus')
SCREEN = '0x03'  # how the class of everything for a screen begins
MAKERS = {'0x10de': 'nvidia', '0x8086': 'intel', '0x1002': 'amd'}
NAMES = {'nvidia': 'NVIDIA', 'intel': 'Intel', 'amd': 'AMD', '': ''}
SCREENS = {'0x1a03': 'ASPEED', '0x102b': 'Matrox'}  # on the board of many servers, and not made for video
CHOICES = ('auto', 'nvidia', 'intel', 'amd', 'processor')
ORDER = ('nvidia', 'intel', 'amd', '')

_chosen = 'auto'
_tried = {}  # card: whether it works, and what ffmpeg said
_trying = threading.Lock()


def choose(what):
    global _chosen
    _chosen = what if what in CHOICES else 'auto'


def forget():
    """The next one who asks makes them show again what they can."""
    _tried.clear()


# ── What Linux says ──

def _said(path):
    try:
        return path.read_text().strip()
    except OSError:
        return ''


def _nodes(folder):
    try:
        return sorted(n for n in os.listdir(folder) if n.startswith('renderD'))
    except OSError:
        return []


def _found():
    """`node`: how ffmpeg reaches it, for all but NVIDIA. `given`: the container has it. `driver`: of the server, '' when there is none."""
    cards, seen = [], set()
    try:
        there = sorted(os.listdir(PCI))
    except OSError:
        there = []
    for at in there:
        if not _said(PCI / at / 'class').startswith(SCREEN):
            continue
        vendor, node = _said(PCI / at / 'vendor'), next(iter(_nodes(PCI / at / 'drm')), '')
        maker, driver = MAKERS.get(vendor, ''), os.path.basename(os.path.realpath(PCI / at / 'driver')) if (PCI / at / 'driver').is_symlink() else ''
        seen.add(node)
        path = DEV / 'dri' / node
        # NVIDIA's container toolkit gives a folder for each card, and none when it is an old one.
        given = (DEV / 'nvidiactl').exists() and ((NVIDIA / at).is_dir() or not NVIDIA.is_dir()) if maker == 'nvidia' else bool(node) and path.exists()
        cards.append({'at': at, 'maker': maker, 'name': SCREENS.get(vendor, NAMES[maker]), 'node': str(path) if node else '', 'given': given, 'driver': driver})
    for node in _nodes(DEV / 'dri'):
        if node not in seen:
            cards.append({'at': node, 'maker': '', 'name': '', 'node': str(DEV / 'dri' / node), 'given': True, 'driver': '?'})
    return cards


# ── Whether it works ──

def _try(card):
    """Makes half a second of video, and says whether that went well and what ffmpeg told about it."""
    if card['maker'] == 'nvidia':
        before, after = [], ['-c:v', 'h264_nvenc']
    else:
        before, after = ['-init_hw_device', f'vaapi=va:{card["node"]}', '-filter_hw_device', 'va'], ['-vf', 'format=nv12,hwupload', '-c:v', 'h264_vaapi']
    try:
        ran = subprocess.run(['ffmpeg', '-hide_banner', '-v', 'verbose', '-nostdin', *before, '-f', 'lavfi', '-i', 'color=size=256x256:rate=10:duration=0.5', *after, '-f', 'null', '-'], capture_output=True, timeout=20)
        return ran.returncode == 0, ran.stderr.decode(errors='replace')
    except (OSError, subprocess.SubprocessError):
        return False, ''


def _result(card):
    key = card['maker'], card['node'], card['at']
    with _trying:
        if key not in _tried:
            _tried[key] = _try(card)
        return _tried[key]


def _state(card):
    maker, driver = card['maker'], card['driver']
    if driver == 'vfio-pci':
        return 'machine'
    if not maker and not card['given']:
        return 'unknown'
    if maker == 'nvidia' and driver != 'nvidia' or maker and not card['given'] and (not driver or not card['node'] and maker != 'nvidia'):
        return 'asleep'
    if not card['given']:
        return 'away'
    if maker != 'nvidia' and not os.access(card['node'], os.R_OK | os.W_OK):
        return 'closed'
    works, said = _result(card)
    if works:
        return 'works'
    if 'Cannot load lib' in said:
        return 'video'
    if 'minimum required Nvidia driver' in said:
        return 'old'
    return 'fails' if maker else 'unknown'


def _name(card, state):
    if card['maker'] == 'nvidia' and (model := re.search(r'^Model:\s*(.+)$', _said(NVIDIA / card['at'] / 'information'), re.M)):
        return model[1].strip()
    if card['maker'] == 'amd' and state == 'works' and (model := re.search(r'VAAPI driver: Mesa .*? for (.+?) \(', _result(card)[1])):
        return model[1]
    return card['name']


# ── For the others ──

def look():
    """Every card, with its `state`. works. away: not given to the container. asleep: the server has no driver for it.
    machine: the server keeps it for a virtual machine. closed: UnTube may not use it. video: given without its part for video.
    old: its driver is too old. fails: it makes no video. unknown: of a kind UnTube does not use."""
    return [{'at': c['at'], 'maker': c['maker'], 'name': _name(c, state), 'state': state} for c in _found() for state in (_state(c),)]


def using():
    """The card that converts, or None when the processor does. The chosen one goes first; when it does not work, another one."""
    if _chosen == 'processor':
        return None
    found = _found()
    for maker in sorted(ORDER, key=lambda m: m != _chosen):
        for card in found:
            if card['maker'] == maker and _state(card) == 'works':
                return {'maker': maker, 'name': NAMES[maker], 'node': card['node'], 'at': card['at']}
    return None
