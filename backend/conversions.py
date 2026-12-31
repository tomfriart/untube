"""A video in a smaller size, made while it plays: in pieces of a few seconds, for each person their own."""
import logging
import math
import shutil
import subprocess
import threading
import time
from functools import lru_cache

import filmfile
import filmstream

logger = logging.getLogger('app')
SIZES = (360, 480, 720, 1080)
SECONDS = 4  # of one piece
# How far behind what is ready a piece may be before ffmpeg starts again right there.
AHEAD = 12
KEPT = 3 * 3600  # seconds that pieces nobody asks for stay
LONGEST = 4 * 3600
WAIT = 60
WAYS = ('chip', 'mixed', 'half', 'processor')  # as in filmstream
# With the graphics card, or in the colours of HDR: how much it may take. Most of it is watched away from home.
RATE = {1080: ('6M', '9M'), 720: ('3M', '4500k'), 480: ('1200k', '1800k'), 360: ('700k', '1050k')}

running = {}  # key: {proc, dir, started, start_seg, ways}
works = {}  # video: the first way that is worth trying
lock = threading.Lock()
slots = threading.Semaphore(8)


class No(Exception):
    """There is no piece; `code` says it to the browser."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def key(vid, size, person):
    return f'{vid}_{size}_{person}'


def busy_with(vid):
    with lock:
        return any(k.rsplit('_', 2)[0] == vid for k in running)


def converts():
    """Whether a video is being converted at this moment."""
    with lock:
        return any(info['proc'].poll() is None for info in running.values())


def by_chip(vid, size, person):
    """Whether the graphics card makes it smaller for this person, or did so last."""
    info = running.get(key(vid, size, person))
    if info:
        return info['ways'][0] != 'processor'
    return works.get(vid) != 'processor' and filmstream.chip() is not None


def begin_anew():
    """Something else may convert from now on. What runs goes on as it is, until somebody jumps."""
    works.clear()


def clean(root):
    now = time.time()
    with lock:
        for k in list(running):
            # The slot is freed by the reader of ffmpeg's messages when ffmpeg ends, not here.
            if running[k]['proc'].poll() is not None:
                del running[k]  # finished: its pieces stay
            elif now - running[k]['started'] > LONGEST:
                _kill(running.pop(k)['proc'])
        active = {v['dir'] for v in running.values()}
    for d in root.iterdir() if root.exists() else ():
        try:
            if str(d) not in active and d.is_dir() and now - d.stat().st_mtime > KEPT:
                shutil.rmtree(d, ignore_errors=True)
        except OSError:
            pass


def _kill(proc):
    try:
        proc.kill()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=3)
    except Exception:
        pass


def stop(vid, size, person):
    """The pieces stay a while, for who goes on."""
    with lock:
        info = running.pop(key(vid, size, person), None)
    if info:
        _kill(info['proc'])


def stop_all():
    with lock:
        for info in running.values():
            _kill(info['proc'])
            shutil.rmtree(info['dir'], ignore_errors=True)
        running.clear()


def playlist(duration, tail=''):
    """`tail` comes behind the address of every piece."""
    pieces = [f'#EXTINF:{min(SECONDS, duration - n * SECONDS):.3f},\nseg_{n:05d}.ts{tail}\n' for n in range(math.ceil(duration / SECONDS))]
    return (f'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:{SECONDS + 1}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n'
            f"{''.join(pieces)}#EXT-X-ENDLIST\n")


# ── Pieces ──

def _file(folder, n):
    return folder / f'seg_{n:05d}.ts'


def ready(folder, n):
    p = _file(folder, n)
    try:
        return p.stat().st_size > 0 and not p.with_suffix('.ts.tmp').exists()
    except OSError:
        return False


def _comes(info, folder, n):
    """Whether this conversion makes piece `n` before long."""
    start = head = info['start_seg']
    while ready(folder, head):
        head += 1
    return start <= n < head + AHEAD


# ── What ffmpeg is told ──

@lru_cache(64)
def _looks(path, changed):
    said = filmfile.probe(path)
    return said and said['picture']


def looks(source):
    """The picture of this file, as filmfile tells it; None when nobody can say."""
    try:
        return _looks(source, source.stat().st_mtime)
    except OSError:
        return None


def ways(vid, picture, card):
    """What can make it smaller, the best first; what failed before is not tried again."""
    can = filmstream.can(picture, card) if picture else ['processor']
    return [w for w in can if WAYS.index(w) >= WAYS.index(works.get(vid, 'chip'))]


def _picture(picture, size, way, card):
    """What ffmpeg gets before and after the file. Never larger than the file itself."""
    if way == 'processor' and not (picture and picture['hdr']):
        return [], ['-vf', f'scale=-2:min({size}\\,ih),format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
                    '-force_key_frames', f'expr:gte(t,n_forced*{SECONDS})', '-crf', '23' if size >= 720 else '28', '-threads', '0']
    high = min(size, picture['height'])
    wide = max(2, round((picture['shape'] or 16 / 9) * high / 2) * 2)
    before, after = filmstream.anew(picture, wide, high // 2 * 2, way, card, RATE[size], SECONDS)
    return before, [*after, '-bf', '0']


def _start(k, name, source, size, folder, n, can, card):
    """Starts ffmpeg at piece `n`, in the first of the ways in `can`. The lock is held."""
    old = running.pop(k, None)
    if old:
        _kill(old['proc'])
    folder.mkdir(parents=True, exist_ok=True)
    begin = n * SECONDS
    before, after = _picture(looks(source), size, can[0], card)
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', *before, *(['-ss', str(begin)] if begin else []), '-i', str(source), *after, '-c:a', 'aac', '-b:a', '96k' if size <= 480 else '128k', '-ac', '2',
           '-f', 'hls', '-hls_time', str(SECONDS), '-hls_list_size', '0', '-hls_flags', 'independent_segments+temp_file',
           '-hls_segment_filename', str(folder / 'seg_%05d.ts'), '-start_number', str(n), '-output_ts_offset', str(begin), str(folder / '_live.m3u8')]
    logger.info(f'HLS session [{name}] start at seg {n} (t={begin}s)')
    # Not longer: whoever holds the lock keeps every other request waiting. A
    # slot of the session that was ended above comes back within moments.
    if not slots.acquire(timeout=5):
        logger.warning(f'HLS [{name}]: transcode limit reached')
        raise No(503)
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except Exception:
        slots.release()
        raise
    running[k] = {'proc': proc, 'dir': str(folder), 'started': time.time(), 'start_seg': n, 'ways': can, 'card': card}

    def read():
        for line in proc.stderr:
            said = line.decode('utf-8', errors='replace').rstrip()
            if said:
                logger.warning(f'HLS [{name}] {said}')
        slots.release()
    threading.Thread(target=read, daemon=True).start()


def piece(root, vid, size, person, source, n):
    """The file of piece `n`. Starts ffmpeg there, unless a conversion gets there soon, and waits for it."""
    k, name = key(vid, size, person), f'{vid}_{size}'
    folder = root / k
    if ready(folder, n):
        return _file(folder, n)
    if not source.exists():
        raise No(404)
    with lock:
        info = running.get(k)
        if not info or info['proc'].poll() is not None or not _comes(info, folder, n):
            try:
                card = filmstream.chip()
                _start(k, name, source, size, folder, n, ways(vid, looks(source), card), card)
            except No:
                raise
            except Exception as e:
                logger.error(f'HLS session start failed [{name}]: {e}')
                raise No(500) from None
        waiting_on = running[k]['proc']

    until = time.time() + WAIT
    while time.time() < until:
        if ready(folder, n):
            return _file(folder, n)
        with lock:
            info = running.get(k)
            alive = info is not None and info['proc'].poll() is None
            if info is not None and info['proc'].poll() and len(info['ways']) > 1 and not ready(folder, info['start_seg']):
                # It failed before it made anything: something else goes on right there.
                logger.warning(f'HLS [{name}]: the graphics card could not make it ({info["ways"][0]})')
                works[vid] = info['ways'][1]
                _start(k, name, source, size, folder, info['start_seg'], info['ways'][1:], info['card'])
                continue
        if not alive:
            if ready(folder, n):  # written at the very end
                return _file(folder, n)
            logger.error(f'HLS session died before producing piece {n} [{name}]')
            raise No(404)
        if info['proc'] is not waiting_on:
            # Somebody jumped in the video meanwhile. When the new session does
            # not come here, nobody waits for this piece any more.
            if not _comes(info, folder, n):
                raise No(409)
            waiting_on = info['proc']
        time.sleep(0.05)
    logger.error(f'HLS timeout waiting for piece {n} [{name}]')
    raise No(504)
