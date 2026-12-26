"""Cuts a film into pieces while ffmpeg makes it: every piece begins at a keyframe, at exactly the moment the list says.

ffmpeg writes fragmented MP4, with one fragment for each keyframe. Whatever moment it started at,
its time stamps are those of the film, so pieces of one run go together with those of another.
"""
import math
from bisect import bisect_right

LEAST = 4  # seconds of one piece
SHIFT = 10  # seconds added to every time stamp: the first ones of a film can be below zero, and an MP4 can not say that
NEAR = .05  # how far a keyframe may be off from the list
# For ffmpeg, before the film goes in and before it comes out.
BEFORE = ('-copyts',)
AFTER = ('-output_ts_offset', str(SHIFT), '-avoid_negative_ts', 'disabled', '-f', 'mp4', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+frag_discont', '-use_editlist', '0')


# ── Which pieces there are ──

def by_keyframes(keys, duration, least=LEAST):
    """Where the pieces of a film begin whose picture stays as it is."""
    if not keys:
        return []
    starts = [0]
    for key in keys:
        if key - starts[-1] >= least:
            starts.append(key)
    return _end(starts, duration)


def every(duration, seconds):
    """Where they begin when the picture is made anew, so a keyframe can be anywhere."""
    return _end([n * seconds for n in range(max(1, math.ceil(duration / seconds)))], duration)


def _end(starts, duration):
    """What is left at the end goes with the piece before it."""
    while len(starts) > 1 and duration - starts[-1] < 1:
        starts = starts[:-1]
    return starts


def at(starts, moment):
    return max(0, bisect_right(starts, moment) - 1)


def playlist(starts, duration, tail=''):
    """`tail` comes behind every address."""
    long = [max(.1, b - a) for a, b in zip(starts, [*starts[1:], duration])]
    pieces = ''.join(f'#EXTINF:{seconds:.3f},\n{n}.m4s{tail}\n' for n, seconds in enumerate(long))
    return f'#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:{math.ceil(max(long))}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-MAP:URI="begin.mp4{tail}"\n{pieces}#EXT-X-ENDLIST\n'


# ── The boxes of an MP4 ──

def _box(data, at):
    """Kind, where its content begins and where it ends; None while not all of its head is there."""
    if at + 8 > len(data):
        return None
    size, kind, head = int.from_bytes(data[at:at + 4], 'big'), bytes(data[at + 4:at + 8]), 8
    if size == 1:
        if at + 16 > len(data):
            return None
        size, head = int.from_bytes(data[at + 8:at + 16], 'big'), 16
    if size < head or not kind.isalnum():
        raise ValueError('This is no MP4')
    return kind, at + head, at + size


def _inside(data, a, z):
    while a < z and (box := _box(data, a)):
        yield box
        a = box[2]


def _find(data, a, z, *way):
    """Every box at the end of this way, such as moof, traf."""
    for kind, b, e in _inside(data, a, z):
        if kind == way[0]:
            if len(way) == 1:
                yield b, e
            else:
                yield from _find(data, b, e, *way[1:])


def _int(data, at, n):
    return int.from_bytes(data[at:at + n], 'big')


def _picture(init):
    """The number of the picture in the beginning of a film, and how many parts it has in a second."""
    for a, z in _find(init, 0, len(init), b'moov', b'trak'):
        if any(init[b + 8:b + 12] == b'vide' for b, _ in _find(init, a, z, b'mdia', b'hdlr')):
            head, media = next(_find(init, a, z, b'tkhd'))[0], next(_find(init, a, z, b'mdia', b'mdhd'))[0]
            return _int(init, head + (20 if init[head] else 12), 4), _int(init, media + (20 if init[media] else 12), 4)
    raise ValueError('There is no picture in it')


def _begins(data, a, z, picture):
    """The moment of the first picture in the moof from `a` to `z`; None without a picture."""
    track, scale = picture
    for b, e in _find(data, a, z, b'traf'):
        head = next(_find(data, b, e, b'tfhd'))[0]
        if _int(data, head + 4, 4) != track:
            continue
        time, run = next(_find(data, b, e, b'tfdt'))[0], next(_find(data, b, e, b'trun'), (None,))[0]
        decoded, later = _int(data, time + 4, 8 if data[time] else 4), 0
        if run is not None:
            flags = _int(data, run + 1, 3)
            if flags & 0x800:  # shown later than it is decoded, as there are B-frames
                first = run + 8 + (4 if flags & 1 else 0) + (4 if flags & 4 else 0) + 4 * sum(bool(flags & f) for f in (0x100, 0x200, 0x400))
                later = int.from_bytes(data[first:first + 4], 'big', signed=True)
        return (decoded + later) / scale - SHIFT
    return None


def moment(init, piece):
    """When a piece begins."""
    kind, a, z = _box(piece, 0)
    return _begins(piece, a, z, _picture(init))


class Cutter:
    """Gets what ffmpeg writes, and hands over the beginning and each piece as soon as it is whole.

    `first`: what comes before this piece is left out. `single`: every piece has one keyframe,
    so it is whole as soon as that part is there.
    """

    def __init__(self, starts, first, single, on_init, on_piece):
        self.starts, self.first, self.single, self.on_init, self.on_piece = starts, first, single, on_init, on_piece
        self.data, self.init, self.picture = bytearray(), b'', None
        self.n, self.parts, self.done = None, [], first - 1

    def feed(self, data):
        self.data += data
        used = 0
        while box := _box(self.data, used):
            kind, a, z = box
            if kind == b'moof':
                after = _box(self.data, z) if z <= len(self.data) else None
                if after is None or after[2] > len(self.data):
                    break
                self._part(used, a, z, after[2])
                used = after[2]
                continue
            if z > len(self.data):
                break
            if self.picture is None:
                self.init += self.data[used:z]
                if kind == b'moov':
                    self.picture = _picture(self.init)
                    self.on_init(bytes(self.init))
            used = z
        del self.data[:used]

    def _part(self, whole, a, z, end):
        moment = _begins(self.data, a, z, self.picture)
        n = self.n if moment is None else at(self.starts, moment + NEAR)
        if n is None or n < self.first:
            return
        part = bytes(self.data[whole:end])
        n = max(n, self.done + 1)  # a keyframe too many: it goes with the next one
        if n >= len(self.starts):
            return  # a frame after the end
        if n != self.n:
            self._whole()
            self.n = n
        self.parts.append(part)
        if self.single:
            self._whole()

    def _whole(self):
        if self.parts:
            self.on_piece(self.n, self.parts)
            self.done, self.parts = self.n, []

    def end(self):
        self._whole()
