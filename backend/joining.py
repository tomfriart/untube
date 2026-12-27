"""Joins the picture and the sound of a video, which YouTube keeps in files of their own, into the pieces of one film. Nothing is converted.

Such a file has an index at the front, which says where its pieces are and how long they last.
A piece of the film is a piece of the picture with the sound of that time.
"""
from math import inf
from typing import NamedTuple

from boxes import box, find, inside, number

PICTURE, SOUND = 1, 2  # the numbers of the tracks


class Track(NamedTuple):
    head: bytes  # what a player reads first
    scale: int  # parts of a second
    starts: tuple  # when each piece begins, and when the last one ends
    places: tuple  # the first byte of each, and the one behind its last


# ── One file ──

def index(data):
    """From the first bytes of a file. A number: so many are needed."""
    at, head = 0, None
    while one := box(data, at):
        kind, a, z = one
        if kind not in (b'ftyp', b'moov') and not (head and kind == b'sidx'):
            break
        if z > len(data):
            return z
        if kind == b'sidx':
            return Track(head, *_listed(data, a, z))
        if kind == b'moov':
            head = data[:z]
        at = z
    else:
        return at + 16
    raise ValueError('This file has no index at the front')


def _listed(data, a, z):
    long = 8 if data[a] else 4
    scale, count, first = number(data, a + 8, 4), number(data, a + 14 + 2 * long, 2), a + 16 + 2 * long
    starts, places, at = [number(data, a + 12, long)], [], z + number(data, a + 12 + long, long)
    for i in range(first, first + 12 * count, 12):
        size = number(data, i, 4)
        if size >> 31:
            raise ValueError('This is an index of indexes')
        places.append((at, at + size))
        starts.append(starts[-1] + number(data, i + 4, 4))
        at += size
    if not places or not scale:
        raise ValueError('There is nothing in the index')
    return scale, tuple(starts), tuple(places)


def samples(data):
    """When each sample of a piece with one track begins, how long it lasts, and where it is."""
    moof = 0
    for kind, a, z in inside(data, 0, len(data)):
        if kind == b'moof':
            for b, e in find(data, a, z, b'traf'):
                yield from _of(data, moof, b, e)
        moof = z


def _of(data, moof, a, z):
    head, time = next(find(data, a, z, b'tfhd'))[0], next(find(data, a, z, b'tfdt'))[0]
    flags = number(data, head + 1, 3)
    at = head + (12 if flags & 2 else 8)
    usual, at = (number(data, at, 4), at + 4) if flags & 8 else (0, at)
    size = number(data, at, 4) if flags & 0x10 else 0
    moment = number(data, time + 4, 8 if data[time] else 4)
    for run, _ in find(data, a, z, b'trun'):
        has = number(data, run + 1, 3)
        place, at = moof + number(data, run + 8, 4), run + (16 if has & 4 else 12)
        for _ in range(number(data, run + 4, 4)):
            lasts = usual
            if has & 0x100:
                lasts, at = number(data, at, 4), at + 4
            here = size
            if has & 0x200:
                here, at = number(data, at, 4), at + 4
            at += (4 if has & 0x400 else 0) + (4 if has & 0x800 else 0)
            yield moment, lasts, place, place + here
            moment, place = moment + lasts, place + here


# ── Both ──

def _n(value, size=4):
    return value.to_bytes(size, 'big')


def _box(kind, *content):
    return _n(8 + sum(map(len, content))) + kind + b''.join(content)


def _one(data, *way):
    """The box at the end of this way, with its head, to write in."""
    a, z = next(find(data, 0, len(data), *way))
    return bytearray(_n(z - a + 8) + way[-1] + data[a:z])


def beginning(picture, sound=None):
    """What a player reads first. The sound is the second track."""
    movie = _one(picture.head, b'moov', b'mvhd')
    movie[-4:] = _n(SOUND + 1)  # the next number that is free
    tracks, fragments = [_one(picture.head, b'moov', b'trak')], [_one(picture.head, b'moov', b'mvex', b'trex')]
    if sound:
        track, about, other = _one(sound.head, b'moov', b'trak'), _one(sound.head, b'moov', b'mvex', b'trex'), _one(sound.head, b'moov', b'mvhd')
        head = next(find(track, 8, len(track), b'tkhd'))[0]
        # Both files say how long they last, each in its own parts of a second.
        track[head + 12:head + 16], track[head + 20:head + 24] = _n(SOUND), _n(number(track, head + 20, 4) * number(movie, 20, 4) // number(other, 20, 4))
        about[12:16] = _n(SOUND)
        tracks.append(track)
        fragments.append(about)
    return bytes(_one(picture.head, b'ftyp') + _box(b'moov', movie, *tracks, _box(b'mvex', *fragments)))


def _span(picture, sound, n):
    """From when until when the sound of a piece is. In parts that are whole numbers for both, so nothing is missing and nothing is there twice."""
    return picture.starts[n] * sound.scale if n else 0, picture.starts[n + 1] * sound.scale if n + 1 < len(picture.places) else inf


def goes_with(picture, sound, n):
    """Which pieces of the sound this one needs."""
    a, z = _span(picture, sound, n)
    return [m for m in range(len(sound.places)) if sound.starts[m + 1] * picture.scale > a and sound.starts[m] * picture.scale < z]


def piece(n, picture, data, sound=None, heard=()):
    """Piece `n` of the film. `data`: its picture, as it came; `heard`: the pieces of the sound that go with it."""
    trafs, content, filled, at, here = [], [], 0, 0, []
    while at < len(data):
        kind, a, z = box(data, at) or (b'', 0, inf)
        if z > len(data):
            raise ValueError('This piece is not whole')
        if kind == b'moof':
            here, moof = [data[b - 8:e] for b, e in find(data, a, z, b'traf')], at
        elif kind == b'mdat':
            trafs += [(traf, filled - (a - moof)) for traf in here]
            content.append(data[a:z])
            here, filled = [], filled + z - a
        at = z
    if not trafs:
        raise ValueError('There is no picture in this piece')
    if sound:
        a, z = _span(picture, sound, n)
        chosen = [(t, lasts, part[b:e]) for part in heard for t, lasts, b, e in samples(part) if a <= t * picture.scale < z]
        if chosen:
            trafs.append((_heard(chosen), filled))
            content += [what for _, _, what in chosen]
    front = 8 + 16 + sum(len(traf) for traf, _ in trafs) + 8  # until the first byte of what is in it
    return _box(b'moof', _box(b'mfhd', _n(0), _n(n + 1)), *(_moved(traf, front + by) for traf, by in trafs)) + _box(b'mdat', *content)


def _heard(chosen):
    """What stands in a fragment about its sound."""
    listed = b''.join(_n(lasts) + _n(len(what)) for _, lasts, what in chosen)
    return _box(b'traf', _box(b'tfhd', _n(0x020020), _n(SOUND), _n(0x02000000)), _box(b'tfdt', _n(1 << 24), _n(chosen[0][0], 8)), _box(b'trun', _n(0x301), _n(len(chosen)), _n(0), listed))


def _moved(traf, by):
    """The same, with what it is about so many bytes further."""
    traf = bytearray(traf)
    for a, _ in find(traf, 8, len(traf), b'trun'):
        traf[a + 8:a + 12] = _n(number(traf, a + 8, 4) + by)
    return bytes(traf)
