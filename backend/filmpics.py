"""Pictures of films and episodes in the size they are shown, and one out of every episode that is looked at.

They are made when somebody sees them first, and most of them already at night.
"""
import json
import os
import re
import subprocess
import threading
import time
from pathlib import Path

import filmdb
import filmfile
import filmlist
import filmnames

HERE = "v.gone = ''"
NAME = re.compile(r'[\w-]+\.(?:jpg|png)', re.A)
UPRIGHT, FLAT = 342, 640  # pixels wide: what a sharp screen shows of a poster, and of a picture of an episode
PATIENCE = 6  # seconds that somebody waits for a turn
AHEAD = 24
_slots = threading.BoundedSemaphore(3)


class Busy(Exception):
    pass


def _webp(*source, data=None, find=''):
    """A small picture, or None. What comes in can be anything."""
    how = f"{find}scale='if(gt(iw*sar,ih),min({FLAT},iw*sar),min({UPRIGHT},iw))':-2,setsar=1,format=yuv420p"
    try:
        r = subprocess.run(['nice', '-n', '10', 'ffmpeg', '-hide_banner', '-v', 'error', *(['-nostdin'] if data is None else []), '-threads', '2', *source, '-map', '0:V:0', '-frames:v', '1', '-vf', how, '-c:v', 'libwebp', '-quality', '78', '-f', 'image2pipe', '-'],
                           input=data, capture_output=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout if r.stdout[:4] == b'RIFF' else None


def _keep(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    new = path.with_name(f'{path.name}.{threading.get_ident()}.new')
    new.write_bytes(data)
    os.replace(new, path)


def _at(folder, name):
    return folder / 'small' / f"{name.rpartition('.')[0]}.webp"


def small(folder, name):
    """(file, whether it is the small one). FileNotFoundError when there is no such picture."""
    path = _at(folder, name)
    if path.exists():
        return path, True
    if not (folder / name).is_file():
        raise FileNotFoundError(name)
    if _slots.acquire(timeout=PATIENCE):
        try:
            if data := _webp('-i', str(folder / name)):
                _keep(path, data)
                return path, True
        finally:
            _slots.release()
    return folder / name, False


def _still_at(folder, video):
    return folder / 'stills' / f"{video['id']}.{video['changed']}.webp"


def still(folder, media, video, service):
    """One picture of an episode; None when there is none. `service`: themoviedb.org, or None without a key."""
    path = _still_at(folder, video)
    if not path.exists():
        if not _slots.acquire(timeout=PATIENCE):
            raise Busy
        try:
            _keep(path, _from_there(service, json.loads(video['says']).get('still')) or _out_of(Path(media) / os.fsdecode(video['path'])) or b'')  # an empty one: not tried again before the night
        finally:
            _slots.release()
    return path if path.stat().st_size else None


def _from_there(service, path):
    if not (service and filmdb.called('original', path)):
        return None
    try:
        return _webp('-i', 'pipe:0', data=service.picture('original', path))
    except filmdb.No:
        return None
    finally:
        service.close()


def _out_of(path):
    at = filmdb._somewhere(path)
    return _webp(*(['-ss', f'{at:.1f}'] if at else []), '-i', str(path), find='thumbnail=48,') if path.is_file() else None


# ── Beforehand ──

def prepare(conn, folder, media, service, told):
    _tidy(conn, folder)
    todo = [p.name for p in folder.iterdir() if p.is_file() and NAME.fullmatch(p.name) and not _at(folder, p.name).exists()]
    each = [p['folder'] for p in filmlist.places(conn) if conn.execute('SELECT kind FROM film_folders WHERE name = ?', (p['folder'],)).fetchone()['kind'] == 'each']
    new = [v for top in each for v in conn.execute(f'SELECT v.* FROM film_videos v JOIN films f ON f.id = v.film WHERE {HERE} AND f.folder = ? ORDER BY v.added DESC LIMIT ?', (top, AHEAD)).fetchall()]
    new = [v for v in new if not _still_at(folder, v).exists()]
    for n, what in enumerate([*todo, *new]):
        told(n, len(todo) + len(new))
        try:
            small(folder, what) if isinstance(what, str) else still(folder, media, what, service)
        except (Busy, OSError):
            continue


def _tidy(conn, folder):
    """What belongs to nothing any more, what could not be made, and what themoviedb.org has to be asked for again."""
    there = {f"{r['id']}.{r['changed']}.webp" for r in conn.execute('SELECT id, changed FROM film_videos')}
    used, old = {f'{p.stem}.webp' for p in folder.iterdir() if p.is_file()}, time.time() - filmdb.NO_LONGER.total_seconds()
    for p in (folder / 'small').glob('*'):
        if p.name not in used:
            p.unlink(missing_ok=True)
    for p in [*(folder / 'stills').glob('*'), *(folder / 'boards').glob('*')]:  # filmboard.py
        if '.'.join([*p.name.split('.')[:2], 'webp']) not in there or not (st := p.stat()).st_size or st.st_mtime < old:
            p.unlink(missing_ok=True)


# ── How sharp a film is ──

def sharpness(picture):
    w, h = picture['width'], picture['height']
    return 2160 if w > 2600 or h > 1600 else 1080 if w > 1280 or h > 720 else 720 if w > 854 or h > 576 else 480


def qualities(conn, media, told):
    """As the name of a film says, and otherwise the film itself. Of episodes nobody asks."""
    todo = conn.execute(f"SELECT v.id, v.path FROM film_videos v JOIN films f ON f.id = v.film WHERE v.quality = 0 AND f.kind = 'film' AND {HERE}").fetchall()
    for n, v in enumerate(todo):
        told(n, len(todo))
        name = os.fsdecode(v['path'])
        info = None if (says := filmnames.quality(name)) else filmfile.probe(Path(media) / name)
        with filmlist.schema.step(conn):
            conn.execute('UPDATE film_videos SET quality = ? WHERE id = ?', (says or (sharpness(info['picture']) if info else -1), v['id']))
