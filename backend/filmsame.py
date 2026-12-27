"""What sounds the same in the episodes of a season: the intro, and the music at the end. ffmpeg makes a pattern of the sound, a number for every eighth of a second; two files with the same tune have nearly the same numbers there."""
import array
import subprocess
import sys
from collections import Counter, defaultdict
from itertools import accumulate
from statistics import median

RATE = 11025
STEP = 4096 / 3 / RATE  # seconds from one number to the next
ALIKE = 8  # bits of 32 that may differ: another file, another volume, a voice through it
GAP = round(2 / STEP)  # that may differ altogether, in the middle of it
SHORTEST, LONGEST = 12, 600  # seconds; what is shorter is a sound, and no intro
AROUND = round(1 / STEP)  # before and after a moment, to see whether it is alike there
MOVES = 5  # bits that change in a second, in the middle: in music many do, in silence and a hum hardly any
CLOSE = 4  # seconds between what two others say of the same part
OFTEN = 12  # places of one number that are looked at; silence has thousands


class Unreadable(OSError):
    pass


def prints(path, begin, length):
    """The pattern of a part of a file; empty when it has no sound."""
    try:
        r = subprocess.run(['nice', '-n', '15', 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', '-threads', '1', '-ss', f'{begin:.3f}', '-t', f'{length:.3f}', '-i', path,
                            '-map', '0:a:0?', '-vn', '-sn', '-dn', '-ac', '1', '-ar', str(RATE), '-f', 'chromaprint', '-fp_format', 'raw', '-'], capture_output=True, timeout=300)
    except subprocess.TimeoutExpired:
        raise Unreadable('It took too long') from None
    if r.returncode and b'does not contain any stream' not in r.stderr:
        raise Unreadable('ffmpeg could not read it')
    all_ = array.array('I')
    all_.frombytes(r.stdout[:len(r.stdout) // 4 * 4])
    if sys.byteorder == 'big':
        all_.byteswap()
    return all_


def _shifts(a, b):
    """How far the two have to be moved for the most numbers to be the same, the best first."""
    where, votes = defaultdict(list), Counter()
    for j, x in enumerate(b):
        where[x >> 6].append(j)
    for i, x in enumerate(a):
        found = where.get(x >> 6, ())
        if len(found) <= OFTEN:
            for j in found:
                votes[i - j] += 1
    near = Counter()
    for s, n in votes.items():
        for by in (-1, 0, 1):
            near[s + by] += n
    return [s for s, _ in near.most_common(8)]


def _moves(a, first, last):
    second = round(1 / STEP)
    return median((a[i] ^ a[i + second]).bit_count() for i in range(first, last - second))


def _runs(a, b, shift):
    """(first, last) of each part that is alike when b is moved by so much. Around every moment of it at least half is alike: a number now and then is chance."""
    begin, end = max(0, shift), min(len(a), len(b) + shift)
    alike = [(a[i] ^ b[i - shift]).bit_count() <= ALIKE for i in range(begin, end)]
    sums, long = [0, *accumulate(alike)], len(alike)
    first = last = None
    for i in range(long):
        if alike[i] and sums[min(long, i + AROUND + 1)] - sums[max(0, i - AROUND)] > AROUND:
            if first is not None and i - last > GAP:
                yield begin + first, begin + last
                first = None
            first, last = i if first is None else first, i
    if first is not None:
        yield begin + first, begin + last


def common(a, b, most=LONGEST):
    """(from, to, shift) in seconds of the longest part of a that is in b too, or None. `shift`: how much later it is in a. What is longer than `most` is something else, such as the same episode twice."""
    best = None
    for shift in _shifts(a, b):
        for first, last in _runs(a, b, shift):
            long = last - first + 1
            if SHORTEST <= long * STEP <= most and (best is None or long > best[1] - best[0] + 1) and _moves(a, first, last) >= MOVES:
                best = first, last, shift
    return best and (best[0] * STEP, (best[1] + 1) * STEP, best[2] * STEP)


def _agreed(said, needed):
    """What the most of the others say, when those are enough."""
    best = []
    for one in said:
        same = [s for s in said if abs(s[0] - one[0]) <= CLOSE and abs(s[1] - one[1]) <= CLOSE]
        if (len(same), one[1] - one[0]) > (len(best), best[0][1] - best[0][0] if best else 0):
            best = same
    return (median(s[0] for s in best), median(s[1] for s in best)) if len(best) >= needed else None


def parts(season, most=LONGEST):
    """For each pattern (from, to) in seconds, or None. Two others have to agree on it, unless there is only one other."""
    heard = [i for i, p in enumerate(season) if len(p)]
    said = {i: [] for i in heard}
    for n, i in enumerate(heard):
        for j in heard[n + 1:]:
            if m := common(season[i], season[j], most):
                said[i].append((m[0], m[1]))
                said[j].append((m[0] - m[2], m[1] - m[2]))
    needed = max(1, min(2, len(heard) - 1))
    return [_agreed(said[i], needed) if i in said else None for i in range(len(season))]
