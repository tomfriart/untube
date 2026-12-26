"""Subtitles beside a film are often made for another version of it: a few seconds off, or for television, that runs faster.
What is inside the film has the right times, so the two are laid over each other. Nothing is written to the folder."""
import bisect
from collections import Counter
from statistics import median

import filmfile

# Pictures a second: a cinema has 24, a disc 23.976 and television 25.
SPEEDS = (1, 25 / 24, 24 / 25, 25025 / 24000, 24000 / 25025, 1.001, 1 / 1.001)
STEP, FAR = .2, 300  # seconds
SEEN = .5  # less than this nobody notices
SHARE, LEAD = .5, 1.25  # of the lines that come together, and how much better this is than the next best
ENOUGH = 80  # lines


def _lay(loose, inside, speed):
    """How many lines come together at the best moment, at the next best, and what that best moment is."""
    apart = Counter()
    for t in loose:
        t *= speed
        for y in inside[bisect.bisect(inside, t - FAR):bisect.bisect(inside, t + FAR)]:
            apart[round((y - t) / STEP)] += 1
    if not apart:
        return 0, 0, 0
    near = {k: apart[k - 1] + apart[k] + apart[k + 1] for k in apart}
    best = max(near, key=near.get)
    return near[best], max((n for k, n in near.items() if abs(k - best) > 5), default=0), best * STEP


def _compare(loose, inside):
    """(share, lead, speed, by): the best way to lay the loose lines over those inside."""
    tried = sorted(((*_lay(loose, inside, speed), speed) for speed in SPEEDS), key=lambda x: x[0] * (1.05 if x[3] == 1 else 1), reverse=True)
    n, rest, by, speed = tried[0]
    # The exact moment: the middle of all that came together.
    close = [y - t * speed for t in loose for y in inside[bisect.bisect(inside, t * speed + by - .4):bisect.bisect(inside, t * speed + by + .4)]]
    # 24 and 23.976 differ too little to tell in a short episode, so they do not compete.
    others = [m for m, _, _, other in tried if abs(other - speed) > .002]
    return n / min(len(loose), len(inside)), n / max(1, rest, *others), speed, median(close) if close else by


def fit(loose, *insides):
    """(speed, by) for `time * speed + by`; None when it fits already, or when nothing can be said."""
    insides = [i for i in insides if len(i) >= ENOUGH]
    if len(loose) < ENOUGH or not insides:
        return None
    loose = sorted(loose)
    share, lead, speed, by = max((_compare(loose, i) for i in insides), key=lambda x: x[0] * x[1])
    if share < SHARE or lead < LEAD or (speed == 1 and abs(by) < SEEN):
        return None
    return speed, by


def seconds(line):
    """When a line begins, in what a browser reads."""
    h, m, s = line.split(' ')[0].split(':')
    return int(h) * 3600 + int(m) * 60 + float(s)


def fitted(path, data):
    """An .srt as a browser reads it, with its times made to fit this film."""
    said = filmfile.lines(data)
    return filmfile.vtt(said, fit([a for a, _, _ in said], *filmfile.spoken(path)[:6]) or (1, 0))
