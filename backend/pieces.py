"""Where the pieces go of what is converted while it plays. They stay for minutes, not days."""
import os
import shutil
import tempfile
import time
from pathlib import Path

import people

OWN = 'untube-pieces'  # the only folder that is ever cleared
MOUNTED = Path('/transcode')  # used by itself when the container was given one
LEAST = 2 * 1024 ** 3
known = {}  # folder: (until when, what is wrong with it)


def _inside_container(path):
    """What is not a folder of the server itself ends up in the file of Docker, which is small on many servers."""
    return (os.path.exists('/.dockerenv') or os.path.exists('/run/.containerenv')) and os.stat(path).st_dev == os.stat('/').st_dev


def wrong(path):
    """Why pieces can not go there, or ''."""
    if not path.is_dir():
        return f'There is no folder {path} in the container of UnTube. Give it to the container first.'
    if _inside_container(path):
        return f'{path} is inside the container itself. Give the container a folder of the server for it.'
    try:
        (path / OWN).mkdir(exist_ok=True)
        fd, name = tempfile.mkstemp(dir=path / OWN)
        os.close(fd)
        try:
            Path(name).write_bytes(b'x')
        finally:
            os.unlink(name)
    except OSError:
        return f'UnTube may not write in {path}. It runs as user {os.geteuid()} and group {os.getegid()}.'
    return ''


def checked(folder, taken):
    """The folder as it is kept, '' for the usual one. ValueError says why it can not be. `taken`: folders that have their use."""
    text = folder.strip() if isinstance(folder, str) else None
    if text == '':
        return ''
    if text is None or not text.startswith('/') or '\0' in text or len(text) > 500:
        raise ValueError('A folder starts with a slash, such as /transcode.')
    path, real = Path(os.path.normpath(text)), Path(os.path.realpath(text))
    if any(real == t or t in real.parents for t in (Path(os.path.realpath(t)) for t in taken)):
        raise ValueError(f'{path} is for something else. Choose a folder that has no other use.')
    problem = wrong(path)
    if problem:
        raise ValueError(problem)
    if shutil.disk_usage(path).free < LEAST:
        raise ValueError(f'There is less than {LEAST // 1024 ** 3} GB of space in {path}.')
    return str(path)


def state(conn, data):
    """`{folder, chosen, error, free}`: which folder it is now, and why it is not the one that was chosen."""
    chosen = people.server_settings(conn)['pieces_folder']
    want = chosen or (str(MOUNTED) if MOUNTED.is_dir() else '')
    until, error = known.get(want, (0, ''))
    if want and (time.monotonic() > until or not Path(want).is_dir()):
        error = wrong(Path(want))
        known[want] = (time.monotonic() + 20, error)
    folder = data if error or not want else Path(want)
    return {'folder': str(folder), 'chosen': chosen, 'error': error, 'free': shutil.disk_usage(folder).free}


def root(conn, data):
    return Path(state(conn, data)['folder']) / OWN


def clear(conn, data):
    """What a server left behind that ended suddenly."""
    for own in {root(conn, data), data / OWN}:
        for old in own.iterdir() if own.is_dir() else ():
            shutil.rmtree(old, ignore_errors=True)
    shutil.rmtree(data / 'hls', ignore_errors=True)  # as it was called up to 3.10
