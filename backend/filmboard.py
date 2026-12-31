"""Small pictures of a whole film, on one sheet, for who drags along its line.

A film is far too large to read for that: there is a jump to each moment instead, one at a time and with
the lowest right to the processor. A few spread over all of it come first, so there is something to see
soon, and then those between them. It only goes on while somebody has the film open; what is finished stays for everybody.
"""
import logging
import math
import os
import subprocess
import threading
import time

import filmstream

logger = logging.getLogger('app')
WIDE, COLS = 160, 10  # of one picture as it is shown, in pixels; and how many of them in a row
SHARP = 1.5  # so much larger they are made: a phone has two or three points in each pixel
MOST, LEAST = 300, 10  # pictures of one film; seconds between two
STEPS = (12, 3, 1)  # one in so many is made first, then those between them; after each there is a sheet
PATIENCE = 30  # seconds after the last question that it goes on
TRIES = 8  # so many in a row that do not come: it can not be read

_change = threading.Condition()
_jobs = {}  # file: Job
_given_up = set()  # files that could not be written; not tried again before UnTube starts anew
_worker = None


def plan(film):
    """How the sheet of this film looks, as the player wants to know it."""
    seconds, p = film.info['duration'], film.info['picture']
    shape = p.get('shape') or (p['width'] / p['height'] if p['height'] else 16 / 9)
    wide, high = (WIDE, WIDE / shape) if shape >= 1 else (WIDE * shape, WIDE)
    every = max(LEAST, math.ceil(seconds / MOST))
    return {'cols': COLS, 'tile_w': max(2, round(wide / 2) * 2), 'tile_h': max(2, round(high / 2) * 2), 'interval': every, 'count': max(1, math.ceil(seconds / every))}


def made(size):
    """How many pixels a picture has that is shown this large."""
    return round(size * SHARP / 2) * 2


def order(count):
    return sorted(range(count), key=lambda n: next(turn for turn, step in enumerate(STEPS) if n % step == 0))


def _one(film, at, w, h):
    """The picture at the keyframe before this moment, as plain bytes; None when there is none."""
    # Without setpts it would be thrown away, as it comes before the moment that was asked for, and all of the film up to there be read.
    # In two steps: the quick way alone skips most of a large picture, and the good way alone takes twice as long.
    change = f'setpts=0,scale={w * 3}:{h * 3}:flags=fast_bilinear,scale={w}:{h}:flags=area' + (f',zscale={filmstream.BY_HAND},format=yuv420p' if film.info['picture']['hdr'] else '')
    try:
        got = subprocess.run(['nice', '-n', '15', 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', '-threads', '1', '-noaccurate_seek', '-ss', f'{at:.2f}', '-i', str(film.path),
                              '-map', '0:V:0', '-frames:v', '1', '-vf', f'{change},setsar=1', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], capture_output=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    return got if len(got) == w * h * 3 // 2 else None


class Job:
    def __init__(self, film, path):
        self.film, self.path, self.plan = film, path, plan(film)
        self.todo, self.made, self.missed, self.asked = order(self.plan['count']), {}, 0, time.monotonic()

    def begun(self):
        """Whether there is something to see of it."""
        return len(self.todo) <= self.plan['count'] - len(range(0, self.plan['count'], STEPS[0]))

    def step(self):
        """One picture. True when there is nothing more to do."""
        n = self.todo.pop(0)
        w, h, every, end = made(self.plan['tile_w']), made(self.plan['tile_h']), self.plan['interval'], self.film.info['duration']
        got = _one(self.film, min((n + .5) * every, max(0, end - .5)), w, h)
        self.missed = 0 if got else self.missed + 1
        if got:
            self.made[n] = got
        if self.missed >= TRIES or not self.todo and not self.made:
            _keep(self.path, b'')  # it is known now that there is nothing
            return True
        for turn, step in enumerate(STEPS):
            if self.made and len(self.todo) == self.plan['count'] - len(range(0, self.plan['count'], step)):
                _keep(_sheet_at(self.path, step), self._sheet(range(0, self.plan['count'], step)))
                for before in STEPS[:turn]:
                    _sheet_at(self.path, before).unlink(missing_ok=True)
        return not self.todo

    def _sheet(self, which):
        """One that did not come shows the one before it, and at the beginning the one after it."""
        last, pictures = self.made[min(self.made)], []
        for n in which:
            last = self.made.get(n, last)
            pictures.append(last)
        rows = math.ceil(len(pictures) / COLS)
        return subprocess.run(['nice', '-n', '15', 'ffmpeg', '-hide_banner', '-v', 'error', '-threads', '1', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f"{made(self.plan['tile_w'])}x{made(self.plan['tile_h'])}", '-r', '1', '-i', '-',
                               '-vf', f'tile={COLS}x{rows}', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '60', '-f', 'image2pipe', '-'], input=b''.join(pictures), capture_output=True, timeout=60, check=True).stdout


def _keep(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    new = path.with_name(f'{path.name}.new')
    new.write_bytes(data)
    os.replace(new, path)


def _sheet_at(path, step):
    return path if step == 1 else path.with_suffix(f'.{step}.webp')


def file(folder, film, changed, step=1):
    return _sheet_at(folder / 'boards' / f'{film.id}.{changed}.webp', step)


def of(folder, film, changed):
    """(what there is to show, with `step`, or None; whether more comes). Asking keeps it going. `changed`: of the file, as another file has other pictures."""
    path, whole = file(folder, film, changed), plan(film)

    def says(step):
        count = len(range(0, whole['count'], step))
        return {**whole, 'interval': whole['interval'] * step, 'count': count, 'rows': math.ceil(count / COLS), 'step': step}
    try:
        return says(1) if path.stat().st_size else None, False
    except FileNotFoundError:
        pass
    global _worker
    with _change:
        if path in _given_up:
            return None, False
        job = _jobs.get(path)
        if job is None:
            job = _jobs[path] = Job(film, path)
        job.asked = time.monotonic()
        if _worker is None or not _worker.is_alive():
            _worker = threading.Thread(target=_work, daemon=True, name='boards')
            _worker.start()
    step = next((step for step in reversed(STEPS[:-1]) if _sheet_at(path, step).exists()), None)
    return step and says(step), True


def _next():
    """What to go on with: first the first few of everything that is open, then the rest of it."""
    now = time.monotonic()
    for path in [p for p, job in _jobs.items() if now - job.asked > PATIENCE]:
        del _jobs[path]
    return min(_jobs.values(), key=Job.begun, default=None)


def _work():
    global _worker
    while True:
        with _change:
            job = _next()
            if job is None:
                _worker = None
                return
        try:
            done = job.step()
        except (OSError, subprocess.SubprocessError) as e:
            logger.warning('The small pictures of a film could not be made: %s', type(e).__name__)
            done = True
            _given_up.add(job.path)
        if done:
            with _change:
                _jobs.pop(job.path, None)


def stop():
    """For the tests: nothing is made any more."""
    with _change:
        _jobs.clear()
        _given_up.clear()
        worker = _worker
    if worker:
        worker.join(30)
