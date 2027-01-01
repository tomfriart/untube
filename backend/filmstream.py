"""A film in pieces, made while somebody watches: the picture as it is, or made anew by the graphics chip or the processor.

One ffmpeg for each screen writes to a pipe, and a Cutter makes pieces of that. When there is enough
for the next minute or so nobody reads the pipe, and ffmpeg waits by itself.
"""
import logging
import os
import re
import shutil
import subprocess
import threading
import time
from collections import namedtuple
from functools import lru_cache

import cards
import filmcut

logger = logging.getLogger('app')
SECONDS = filmcut.LEAST
MOST = 3  # conversions at once; to leave the picture as it is takes hardly any work
AHEAD, BEHIND, SOON = 90, 60, 40  # seconds that are made beyond the piece somebody asked for, that stay behind it, and that are worth waiting for when the picture stays as it is
BYTES = 1_000_000_000  # for one screen
STILL = 45  # seconds after which somebody who paused gives way to somebody else
IDLE, GONE = 120, 20 * 60  # when ffmpeg ends for who asks for nothing, and when the pieces go
WAIT = 40
BOX = {1080: (1920, 1080), 720: (1280, 720), 480: (854, 480)}
RATE = {1080: ('8M', '12M'), 720: ('4M', '6M'), 480: ('1800k', '2700k')}
# What a graphics chip reads by itself: how the picture is made, and with how many bits.
READS = {('h264', 8), ('hevc', 8), ('hevc', 10), ('vp9', 8), ('vp9', 10), ('av1', 8), ('av1', 10), ('mpeg2video', 8)}

# `info`: from filmfile.probe; `keys`: from filmfile.keyframes
Film = namedtuple('Film', 'id path info keys')

changed = threading.Condition()  # one for all: there are never many
streams = {}  # screen: Stream
_clock = time.monotonic


class Found(dict):
    """{video or film: what could make it anew, when something better could not}, for a while.

    A card can be full for a moment, with what other apps ask of it. When it does not even write, that says more about
    the card than about the video, and it gets another chance soon. What it can not read it will not read later either,
    but it still does most of the work then."""

    def __init__(self):
        super().__init__()
        self._since = {}

    def learn(self, what, way):
        self[what], self._since[what] = way, _clock()

    def clear(self):
        super().clear()
        self._since.clear()

    def of(self, what):
        """None when nothing failed, or when it is time to try again."""
        way = self.get(what)
        if way and _clock() - self._since.get(what, _clock()) > (60 if way == 'processor' else 3600):
            return self.pop(what, None) and None
        return way


works = Found()


class No(Exception):
    """There is no piece; `code` says it to the browser."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def clock(seconds):
    return f'{int(seconds) // 60}:{int(seconds) % 60:02}'


def by(way):
    return 'the processor' if way == 'processor' else 'the graphics card'


# What ffmpeg says after the reason, and what it only has to remark on a file.
ADDED = re.compile(r'Task finished with error|Terminating thread|Nothing was written into|before EOF|Error reinitializing|Error while opening encoder|Error opening (input|output) files?\b|Conversion failed|Last message repeated|mmco: ')


def why(said):
    """The reason in the lines that ffmpeg wrote."""
    lines = [line for raw in said if (line := re.sub(r' @ 0x[0-9a-f]+', '', raw).strip(' .'))]
    told = list(dict.fromkeys(line for line in lines if not ADDED.search(line)))
    return '. '.join(told[-2:] or lines[-1:]) or 'no reason given'


# What goes on when something better could not, for the log.
NOW = {'mixed': 'the processor does the colours, and the card the rest', 'half': 'the processor reads it, and the card still writes', 'processor': 'the processor does it'}


# ── What ffmpeg is told ──

def chip():
    """The graphics card that converts, when there is one that works and the admin wants it; None otherwise."""
    return cards.using()


def _try_hdr(card):
    """One grey picture in HDR, as the chip makes it; nothing when it can not."""
    made = subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', '-f', 'lavfi', '-i', 'color=gray:size=256x256:rate=10:duration=0.1', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-c:v', 'libx265', '-preset', 'ultrafast',
                           '-x265-params', 'log-level=none:pools=1:hdr10=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:max-cll=1000,400:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,50)', '-f', 'matroska', '-'], capture_output=True, timeout=20, check=True).stdout
    return subprocess.run(['ffmpeg', '-hide_banner', '-v', 'error', *_device(card), *READ, '-i', '-', '-vf', f'{ON_CHIP}hwdownload,format=nv12,format=gray', '-f', 'rawvideo', '-'], input=made, capture_output=True, timeout=20, check=True).stdout


@lru_cache(8)
def _hdr(node):
    try:
        grey = _try_hdr({'node': node})
    except (OSError, subprocess.SubprocessError):
        grey = b''
    return bool(grey) and sum(grey) / len(grey) > 40


def hdr(card):
    """Whether the card can turn HDR into what every screen shows. Some drivers say so, and make it black. NVIDIA has nothing for it."""
    return card['maker'] != 'nvidia' and _hdr(card['node'])


NVIDIA = ['-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda']
# Without the second one a piece would not begin with a picture that stands by itself.
BY_NVIDIA = ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-forced-idr', '1', '-no-scenecut', '1', '-bf', '0', '-profile:v', 'high']
READ = ['-hwaccel', 'vaapi', '-hwaccel_device', 'va', '-hwaccel_output_format', 'vaapi']
ON_CHIP = 'tonemap_vaapi=format=nv12:p=bt709:t=bt709:m=bt709,'
# The chip makes HDR as dark as a cinema, so what is dark gets lighter. The chip also puts the picture in the order this needs: ffmpeg takes four cores for that.
LIGHTER = "hwdownload,format=yuv420p,lutyuv=y='16+219*pow(max(val-16\\,0)/219\\,.78)':u='128+(val-128)*1.15':v='128+(val-128)*1.15',hwupload,scale_vaapi=format=nv12"
BY_HAND = 't=linear:npl=100,format=gbrpf32le,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv'


def _device(card):
    return ['-init_hw_device', f'vaapi=va:{card["node"]}', '-filter_hw_device', 'va']


def can(picture, card):
    """What can make the picture anew, the best first. chip: all of it. mixed: only the colours of HDR are for the processor.
    half: the chip only writes. processor: nothing is for the chip."""
    if not card:
        return ['processor']
    reads = []
    if (picture['codec'], picture['depth']) in READS:
        reads = [*(['chip'] if not picture['hdr'] or hdr(card) else []), *(['mixed'] if picture['hdr'] else [])]
    return [*reads, 'half', 'processor']


def ways(film, card):
    there, known = can(film.info['picture'], card), works.of(film.id)
    return there[there.index(known):] if known in there else there


def size(picture, most):
    """At most so high and wide, in its own shape, and never larger than it is."""
    height = picture['height'] or 1
    width, (wide, high) = (picture.get('shape') or picture['width'] / height) * height, BOX[most]
    part = min(1, wide / width, high / height)
    return max(2, round(width * part / 2) * 2), max(2, round(height * part / 2) * 2)


def _nvidia(picture, w, h, way):
    wide = picture['hdr']
    if way == 'chip':
        change = f'scale_cuda=w={w}:h={h}:format=nv12,setsar=1'
    elif way == 'mixed':
        change = f'scale_cuda=w={w}:h={h}:format=p010le,hwdownload,format=p010le,zscale={BY_HAND},setsar=1,format=nv12'
    else:
        change = f'zscale=w={w}:h={h}:{BY_HAND},setsar=1,format=nv12' if wide else f'scale={w}:{h},format=nv12,setsar=1'
    return ['-filter_threads', '4', *(NVIDIA if way in ('chip', 'mixed') else [])], ['-vf', change, *BY_NVIDIA]


def _picture(film, most, way, card):
    if not most:
        return [], ['-c:v', 'copy', *(['-tag:v', 'hvc1'] if film.info['picture']['codec'] == 'hevc' else [])]
    return anew(film.info['picture'], *size(film.info['picture'], most), way, card, RATE[most], SECONDS)


def anew(picture, w, h, way, card, rates, seconds):
    """What ffmpeg gets before and after the file, to make this picture `w` wide and `h` high with a keyframe every so many seconds."""
    (rate, peak), wide = rates, picture['hdr']
    keys = ['-g', '1000', '-force_key_frames', f'expr:gte(t,n_forced*{seconds})', '-b:v', rate, '-maxrate', peak, '-bufsize', peak]
    if way == 'processor':
        change = f'zscale=w={w}:h={h}:{BY_HAND},format=yuv420p,setsar=1' if wide else f'scale={w}:{h},format=yuv420p,setsar=1'
        return [], ['-vf', change, '-c:v', 'libx264', '-preset', 'veryfast', '-sc_threshold', '0', *keys]
    if card['maker'] == 'nvidia':
        before, after = _nvidia(picture, w, h, way)
        return before, [*after, *keys]
    scale = f'scale_vaapi=w={w}:h={h}:format'
    if way == 'chip':
        change = f'{ON_CHIP}{scale}=nv12,{LIGHTER},setsar=1' if wide else f'{scale}=nv12,setsar=1'
    elif way == 'mixed':
        change = f'{scale}=p010,hwdownload,format=p010,zscale={BY_HAND},setsar=1,format=nv12,hwupload'
    elif wide:
        change = f'zscale=w={w}:h={h}:{BY_HAND},setsar=1,format=nv12,hwupload'
    else:
        change = f'format={"p010" if picture["depth"] > 8 else "nv12"},hwupload,{scale}=nv12,setsar=1'
    return [*_device(card), '-filter_threads', '4', *(READ if way in ('chip', 'mixed') else [])], ['-vf', change, '-c:v', 'h264_vaapi', '-profile:v', 'high', *keys]


def _sound(film, n, copy):
    """`copy`: the picture is not made anew, so both begin at the same keyframe. Otherwise only the picture would begin at the right moment."""
    sounds = film.info['sounds']
    if n >= len(sounds):
        return ['-an']
    plain = copy and sounds[n]['codec'] == 'aac' and sounds[n]['channels'] <= 2
    return ['-map', f'0:a:{n}', *(['-c:a', 'copy'] if plain else ['-c:a', 'aac', '-ac', '2', '-ar', '48000', '-b:a', '192k'])]


def command(film, how, n, starts, way, card=None):
    begin = starts[n]
    before, after = _picture(film, how[0], way, card)
    return [*(['nice', '-n', '5'] if way == 'processor' and how[0] else []), 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', *filmcut.BEFORE, *before, *(['-ss', f'{begin:.3f}'] if begin else []), '-i', str(film.path),
            '-map', '0:V:0', *after, *_sound(film, how[1], not how[0]), '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', *filmcut.AFTER, '-']


def starts(film, most):
    """Where the pieces begin. `most` 0 is the picture as it is, which only a film can have that lists its keyframes."""
    duration = film.info['duration']
    return filmcut.every(duration, SECONDS) if most else filmcut.by_keyframes(film.keys, duration)


# ── One screen that watches a film ──

class Stream:
    def __init__(self, root, key, film, how):
        self.folder, self.key, self.film, self.how, self.starts = root / key, key, film, how, starts(film, how[0])
        self.card = chip() if how[0] else None
        self.ways = ways(film, self.card) if how[0] else ['as it is']
        self.proc, self.run, self.made, self.first, self.asked, self.touched, self.over = None, 0, 0, 0, 0, time.time(), True
        self.sizes = {}
        self.many = False  # several watch it, and not all at the same moment
        self.disk = threading.Lock()  # held while a piece is written, and to clear the folder

    def runs(self):
        return self.proc is not None and self.proc.poll() is None

    def _file(self, n):
        return self.folder / f'{n}.m4s'

    def _there(self, n):
        return n in self.sizes

    def _refused(self):
        """Whether what ran last ended with an error before it made anything. What was there from before a jump says nothing about that."""
        return self.made == self.first and self.proc is not None and bool(self.proc.poll())

    def by_chip(self):
        return bool(self.how[0]) and self.ways[0] != 'processor'

    def busy(self):
        """Whether it makes the picture anew at this moment, and does not wait for who watches."""
        return bool(self.how[0]) and self.runs() and not self._enough()

    def _comes(self, n):
        """Whether what runs makes this piece before long. What it made and is no longer there does not come again."""
        return not self.over and self.made <= n and self.starts[n] - self.starts[self.made] <= (2 * SECONDS if self.how[0] else SOON)

    def _enough(self):
        ahead = self.made - 1 - self.asked
        return ahead > 1 and (self.starts[min(self.made, len(self.starts) - 1)] - self.starts[self.asked] > AHEAD or sum(self.sizes.values()) > BYTES)

    def _tidy(self):
        """What was watched goes, and what was left from before a jump."""
        low, high = self.starts[self.asked] - BEHIND * (3 if self.many else 1), self.starts[self.asked] + AHEAD + 2 * SOON
        for n in [n for n in self.sizes if not low <= self.starts[n] <= high]:
            self._file(n).unlink(missing_ok=True)
            del self.sizes[n]

    def halt(self):
        """Ends ffmpeg; the pieces stay."""
        self.run += 1
        self.over = True
        proc, self.proc = self.proc, None
        if proc is not None:
            _end(proc)
        changed.notify_all()

    def _start(self, n):
        self.halt()
        if self.how[0]:
            _room(self)
        if not self.film.path.exists():
            raise No(404)
        self.folder.mkdir(parents=True, exist_ok=True)
        said = open(self.folder / 'said', 'wb')
        with said:
            self.proc = subprocess.Popen(command(self.film, self.how, n, self.starts, self.ways[0], self.card), stdout=subprocess.PIPE, stderr=said, bufsize=0)
        if self.how[0]:
            logger.info(f'Film {self.film.id} [{self.how[0]}p]: starts at {clock(self.starts[n])}, by {by(self.ways[0])}')
        self.made = self.first = n
        self.over = False
        threading.Thread(target=self._read, args=(self.run, self.proc, n), daemon=True).start()

    def _read(self, run, proc, first):
        """Makes pieces of what ffmpeg writes, and stops reading when there is enough."""
        def beginning(data):
            path = self.folder / 'begin.mp4'
            with self.disk:
                if self.run == run and not path.exists():
                    _write(path, data)

        def piece(n, parts):
            path = self._file(n)
            with self.disk:
                if self.run != run:
                    return  # what is cleared stays empty
                size = _write(path, *parts)
            with changed:
                if self.run != run:
                    return  # somebody jumped meanwhile
                self.sizes[n], self.made = size, n + 1
                changed.notify_all()

        cutter = filmcut.Cutter(self.starts, first, bool(self.how[0]), beginning, piece)
        try:
            while data := proc.stdout.read(1 << 20):
                cutter.feed(data)
                with changed:
                    while self.run == run and self._enough():
                        changed.wait(10)
                    if self.run != run:
                        return
            if proc.wait() == 0:
                cutter.end()
        except (OSError, ValueError) as e:
            if self.run == run:
                logger.error(f'Film {self.film.id}: {type(e).__name__} while cutting')
        finally:
            proc.stdout.close()
            _end(proc)
            with changed:
                if self.run == run:
                    self.over = True
                    changed.notify_all()

    def _failed(self):
        """Whether something else can still make it. The name of the file stays out of the log: it says what somebody watches."""
        try:
            said = (self.folder / 'said').read_text(errors='replace').replace(str(self.film.path), 'the film')[-4000:]
        except OSError:
            said = ''
        reason, way = why(said.splitlines()), self.ways[0]
        what = f'Film {self.film.id}{f" [{self.how[0]}p]" if self.how[0] else ""}'
        if len(self.ways) > 1:
            self.ways.pop(0)
            logger.error(f'{what}: the graphics card could not make it ({way}): {reason}. Now {NOW[self.ways[0]]}')
            works.learn(self.film.id, self.ways[0])
            return True
        logger.error(f'{what}: could not be made ({way}): {reason}')
        return False

    def piece(self, n):
        """The file of piece `n`, as soon as it is there."""
        if not 0 <= n < len(self.starts):
            raise No(404 if self.starts else 415)
        with changed:
            self.asked, self.touched = n, time.time()
            changed.notify_all()  # there may be room to go on
            if not self._there(n) and not self._comes(n):
                if self.how[0]:
                    self.ways = ways(self.film, self.card)
                self._start(n)
            run, until = self.run, time.time() + WAIT
            while not self._there(n):
                if self.run != run:  # somebody jumped meanwhile
                    if not self._comes(n):
                        raise No(409)
                    run = self.run
                elif self.over:
                    if self.sizes and not self._refused() or not self._failed():
                        raise No(500)
                    self._start(n)
                    run = self.run
                elif time.time() > until:
                    raise No(504)
                else:
                    changed.wait(until - time.time() + .1)
            self._tidy()
            return self._file(n)


def _write(path, *parts):
    new = path.with_suffix('.new')
    with open(new, 'wb') as f:
        for part in parts:
            f.write(part)
    os.replace(new, path)
    return sum(map(len, parts))


def _end(proc):
    try:
        proc.kill()
        proc.wait(5)
    except (OSError, subprocess.SubprocessError):
        pass


def _room(new):
    """At most so many conversions at once. Who stands still for a while gives way."""
    busy = [s for s in streams.values() if s is not new and s.how[0] and s.runs()]
    if len(busy) < MOST:
        return
    still = min(busy, key=lambda s: s.touched)
    if time.time() - still.touched < STILL:
        raise No(503)
    still.halt()


# ── For the addresses ──

def _stream(root, key, film, how, many):
    """What this screen watches. Another film, size or sound ends the one before it."""
    with changed:
        now = streams.get(key)
        if now is None or (now.film.id, now.how, now.folder) != (film.id, how, root / key):
            stop(key)
            shutil.rmtree(root / key, ignore_errors=True)
            now = streams[key] = Stream(root, key, film, how)
            _keep()
        now.many = now.many or many
        return now


def shared(whose, film, how):
    """The key of a stream of this film that somebody watches already; their keys begin with `whose`."""
    with changed:
        return next((key for key, s in streams.items() if key.startswith(whose) and (s.film.id, s.how) == (film, how)), None)


def piece(root, key, film, how, n, many=False):
    return _stream(root, key, film, how, many).piece(n)


def beginning(root, key, film, how, n, many=False):
    """What every piece needs to be read. It is there as soon as one of them is, so `n` is the first that is wanted."""
    stream = _stream(root, key, film, how, many)
    stream.piece(n)
    return stream.folder / 'begin.mp4'


def stop(key):
    with changed:
        now = streams.pop(key, None)
        if now:
            now.halt()
            with now.disk:
                shutil.rmtree(now.folder, ignore_errors=True)


def converts():
    """Whether a film is being converted at this moment."""
    return any(s.how[0] and s.runs() for s in list(streams.values()))


def converting():
    """What makes a picture anew at this moment: 'chip', 'processor', both or nothing. Who is far enough ahead waits."""
    with changed:
        return {'chip' if s.by_chip() else 'processor' for s in streams.values() if s.busy()}


def by_chip(person, film):
    """Whether the graphics card converts this film for this person. Without a screen of theirs: whether it would."""
    with changed:
        of_them = [s for key, s in streams.items() if key.startswith(f'{person}-') and s.film.id == film and s.how[0]]
    return any(s.by_chip() for s in of_them) if of_them else works.of(film) != 'processor' and chip() is not None


_looked = 0


def begin_with(chosen):
    """What an admin wants films to be converted with, at the start and when it changes. Who watches goes on with that."""
    cards.choose(chosen)
    stop_all()
    works.clear()


def look_again():
    """An admin wants to see the cards, and may have repaired one. While a film is converted it would not be fair to a card."""
    global _looked
    if _clock() - _looked < 30 or converts():
        return
    _looked = _clock()
    cards.forget()
    _hdr.cache_clear()
    works.clear()


def stop_all():
    with changed:
        for key in list(streams):
            stop(key)


def clear(root):
    """What a server left behind that ended suddenly."""
    for old in root.iterdir() if root.is_dir() else ():
        shutil.rmtree(old, ignore_errors=True)


def sweep(now):
    """Who asks for nothing any more."""
    with changed:
        for key, s in list(streams.items()):
            if now - s.touched > GONE:
                stop(key)
            elif now - s.touched > IDLE and s.runs():
                s.halt()


_keeper = None


def _keep():
    global _keeper
    if _keeper is None or not _keeper.is_alive():
        def look():
            while streams:
                time.sleep(15)
                sweep(time.time())
        _keeper = threading.Thread(target=look, daemon=True)
        _keeper.start()
