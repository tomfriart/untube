"""Pictures of videos and channels in the size they are shown.

UnTube's own are 1280 wide and 130 KB, for a card that is 360 wide. A small one is made when
somebody sees it first, and for the videos in the library beforehand.
"""
import logging
import os
import subprocess
import threading
import time
from pathlib import Path

logger = logging.getLogger(__name__)
LINE, CARD, LARGE = 360, 720, 1080  # pixels wide: beside a title, on a card, and for the large ones of a child
WIDTHS = LINE, CARD, LARGE
PATIENCE = 4  # seconds that somebody waits for a turn
_slots = threading.BoundedSemaphore(4)


def wide(text):
    """How wide somebody wants it, or None for as it is."""
    return next((w for w in WIDTHS if text == str(w)), None)


def keep(path, data):
    """Whole or not at all: whoever asks for it meanwhile never gets the half of it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    new = path.with_name(f'{path.name}.{threading.get_ident()}.new')
    try:
        new.write_bytes(data)
        os.replace(new, path)
    finally:
        new.unlink(missing_ok=True)


def at(source, w):
    return source.parent / 'small' / f'{source.stem}.{w}.webp'


def _there(source, w):
    """Made after the one it was made from."""
    try:
        return at(source, w).stat().st_mtime_ns >= source.stat().st_mtime_ns
    except FileNotFoundError:
        return False


def small(source, w, nice=10):
    """The small one; `source` itself when that is not possible, or not now."""
    source = Path(source)
    if _there(source, w):
        return at(source, w)
    if not _slots.acquire(timeout=PATIENCE):
        return source
    try:
        if not _there(source, w):
            whole = source.read_bytes()
            r = subprocess.run(['nice', '-n', str(nice), 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', '-threads', '2', '-i', str(source), '-map', '0:V:0', '-frames:v', '1',
                                '-vf', f"scale='min({w},iw)':-2", '-c:v', 'libwebp', '-quality', '75', '-f', 'image2pipe', '-'], capture_output=True, timeout=30)
            if r.stdout[:4] != b'RIFF':
                return source
            keep(at(source, w), min(r.stdout, whole, key=len))  # some are small enough as they come
        return at(source, w)
    except (OSError, subprocess.SubprocessError) as e:
        logger.debug(f'No small picture of {source.name}: {e}')
        return source
    finally:
        _slots.release()


def make_all(folder, stopped=lambda: False):
    """What the library still lacks, one after another and behind everything else. How many were made."""
    made = 0
    for source in sorted(Path(folder).glob('*.jpg'), key=lambda p: p.name):
        for w in (CARD, LINE):
            if stopped():
                return made
            if not _there(source, w) and small(source, w, nice=19) != source:
                made += 1
    return made


def tidy(folder, days):
    """Those nobody made anew for so long. What they were made from goes by itself."""
    for p in (Path(folder) / 'small').glob('*'):
        try:
            if p.stat().st_mtime < time.time() - days * 86400:
                p.unlink()
        except OSError:
            pass
