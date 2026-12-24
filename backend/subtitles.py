"""Automatic subtitles of YouTube roll: each piece repeats the line before and adds one, so the text jumps up all the time.
Here they become calm ones: every line once, two at a time, one after the other. The files stay as they are."""
import re

_TIME = re.compile(r'(?:(\d+):)?(\d\d):(\d\d\.\d{3})\s+-->\s+(?:(\d+):)?(\d\d):(\d\d\.\d{3})')
# In seconds. Pieces that follow each other this closely belong together; a pause this long begins a new pair;
# a pair is not longer than this, and stays at least this long.
_TOUCHES, _PAUSE, _LONGEST, _SHORTEST = .05, .3, 8, 1


def _seconds(h, m, s):
    return int(h or 0) * 3600 + int(m) * 60 + float(s)


def _stamp(t):
    ms = round(t * 1000)
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}'


def _pieces(blocks):
    for block in blocks:
        lines = block.split('\n')
        for i, line in enumerate(lines[:2]):  # a piece can have a name above its time
            at = _TIME.match(line.strip())
            if at:
                said = [re.sub(r'<[^<>]*>', '', x).strip() for x in lines[i + 1:]]
                yield _seconds(*at.groups()[:3]), _seconds(*at.groups()[3:]), [x for x in said if x]
                break


def _repeated(lines, before):
    """How many lines at the top are the last ones of the piece before."""
    return next((n for n in range(min(len(lines), len(before)), 0, -1) if lines[:n] == before[-n:]), 0)


def readable(text):
    """The calm version, or None for subtitles that do not roll."""
    head, *blocks = re.split(r'\n{2,}', text.replace('\r\n', '\n').lstrip('\ufeff'))
    pieces = [p for p in _pieces(blocks) if p[2]]
    pairs = list(zip(pieces, pieces[1:]))
    if not head.startswith('WEBVTT') or not pairs:
        return None
    rolls, overlaps = sum(_repeated(b[2], a[2]) > 0 for a, b in pairs), sum(b[0] < a[1] - _TOUCHES for a, b in pairs)
    if rolls < len(pairs) * .4 and overlaps < len(pairs) * .5:
        return None

    said, before, until = [], [], None  # [from, to, lines]
    for start, end, lines in pieces:
        n = _repeated(lines, before)
        if n == len(lines) and start > until + _TOUCHES:
            n = 0  # said again after a while
        if said:
            said[-1][1] = min(said[-1][1], start) if n < len(lines) else max(said[-1][1], end)
        if n < len(lines):
            said.append([start, end, lines[n:]])
        before, until = lines, end

    calm = []
    for start, end, lines in said:
        last = calm[-1] if calm else None
        if last and len(last[2]) + len(lines) <= 2 and start - last[1] <= _PAUSE and end - last[0] <= _LONGEST:
            last[1], last[2] = end, last[2] + lines
        else:
            calm.append([start, end, lines])
    for i, c in enumerate(calm):
        c[1] = max(c[1], min(c[0] + _SHORTEST, calm[i + 1][0] if i + 1 < len(calm) else c[0] + _SHORTEST))
    return head + '\n\n' + ''.join(f'{_stamp(a)} --> {_stamp(b)}\n' + '\n'.join(lines) + '\n\n' for a, b, lines in calm)
