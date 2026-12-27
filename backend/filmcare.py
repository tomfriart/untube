"""Keeps the films and series up to date: every night, with a button, and when a folder is new. One at a time, in the background."""
import json
import logging
import threading
from datetime import datetime, timezone

import filmdb
import filmkids
import filmlist
import filmpics
import schema

logger = logging.getLogger('app')
AT_FIRST = {'key': '', 'looked': '', 'wrong': '', 'intros': True, 'intros_all': False}  # intros: whether UnTube looks for them; intros_all: an admin wants all of them now, until that is ready
# What it does now: '' is nothing. `percent`: of all steps together. `only`: the folders it is busy with, None for all of them. `failed`: the last time it could not.
state = {'step': '', 'done': 0, 'of': 0, 'percent': 0, 'only': None, 'failed': False}
# At how many per cent the parts of each step begin, and the last one ends. Reading a folder is most of the work, as every file is looked at; the first time that is what themoviedb.org has to say of it.
USUAL = {'folders': (0, 70), 'details': (70, 84, 90, 94), 'pictures': (94, 97, 100)}
AT_FIRST_LOOK = {'folders': (0, 20), 'details': (20, 60, 75, 85), 'pictures': (85, 90, 100)}
_busy = threading.Lock()
_list = threading.Lock()  # for what follows
_wanted = []  # what it still has to look through, and has not begun with: the names of some folders, or None for everything
_new = {}  # {folder: (films, episodes)} that the last time brought


class _Again(Exception):
    """Something changed while it was busy: it begins once more, with that. What it found out already stays."""


def here():
    """The time on the clock of the server."""
    return datetime.now().astimezone()


def conf(conn):
    """All of it, with the key. A row of its own, because pages get the settings of the server."""
    row = conn.execute("SELECT value FROM settings WHERE key = 'films'").fetchone()
    return {**AT_FIRST, **(json.loads(row[0]) if row else {})}


def save(conn, **what):
    with schema.step(conn):
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('films', ?)", (json.dumps({**conf(conn), **what}),))


def set_key(conn, text):
    """Only a key that works is kept. ValueError and filmdb.No say what is wrong."""
    key = filmdb.fits(text)
    if key:
        service = filmdb.Service(key)
        try:
            service.try_it()
        finally:
            service.close()
    save(conn, key=key, wrong='')


def _step(name, marks=USUAL):
    def told(done, of, part=0):
        if name != 'folders' and None in _wanted:
            raise _Again
        a, b = marks[name][part:part + 2]
        state.update(step=name, done=int(done), of=of, percent=int(a + (b - a) * done / of) if of else a)
    told(0, 0)
    return told


def look(conn, media, pictures, only=None, more=False):
    """Everything, or `only` some folders, one after the other. `more`: the time before did not come to its end, and what that found is new as well."""
    now, c = datetime.now(timezone.utc), conf(conn)
    known = {r[0] for r in conn.execute('SELECT name FROM film_folders')}
    marks = USUAL if known.issuperset(map(filmlist.text, filmlist.folders(media)) if only is None else only) else AT_FIRST_LOOK
    for folder, (films, episodes) in filmlist.look(conn, media, now, _step('folders', marks), only).items():
        was = _new.get(folder, (0, 0)) if more else (0, 0)
        _new[folder] = was[0] + films, was[1] + episodes
    if only is None:
        save(conn, looked=now.isoformat())
    service = filmdb.Service(c['key']) if c['key'] else None
    try:
        wrong = filmdb.fill(conn, service, pictures, media, now, _step('details', marks), only)
        told = _step('pictures', marks)
        filmpics.qualities(conn, media, told)
        filmkids.lengths(conn, media)
        filmpics.prepare(conn, pictures, media, service, lambda done, of: told(done, of, 1))
    finally:
        if service:
            service.close()
    save(conn, wrong=wrong)


def start(connect, media, pictures, only=None):
    """In the background. When it is busy, some folders wait until that is ready, and for everything it begins once more with what changed, such as a key; then the answer is False."""
    with _list:
        if only is None:
            _wanted[:] = [None]  # with all of them in it
        elif None not in _wanted and only not in _wanted:
            _wanted.append(only)
    return _go(connect, media, pictures)


def _next():
    with _list:
        only = _wanted.pop(0)
        state.update(step='folders', done=0, of=0, percent=0, only=only, failed=False)
        return only


def _go(connect, media, pictures):
    if not _busy.acquire(blocking=False):
        return False
    with _list:
        state.update(step='folders', only=_wanted[0] if _wanted else None)

    def run():
        failed = more = False
        try:
            conn = connect()
            while _wanted:
                only = _next()
                try:
                    look(conn, media, pictures, only, more)
                    more = False
                except _Again:
                    more = True
        except Exception as e:
            logger.error(f'Looking for films stopped: {type(e).__name__}')
            failed = True
            with _list:
                _wanted.clear()
        finally:
            state.update(step='', done=0, of=0, percent=0, only=None, failed=failed)
            _busy.release()
            if _wanted:  # at the very last moment
                _go(connect, media, pictures)
    threading.Thread(target=run, daemon=True, name='films').start()
    return True


def about(folders):
    """For a page of Cinema: whether UnTube is looking through its folders, or will, how far it is, and what the last time brought."""
    with _list:
        now, waiting = dict(state), list(_wanted)
    mine = lambda only: only is None or not set(only).isdisjoint(folders)  # noqa: E731
    busy = bool(now['step']) and mine(now['only'])
    waits = not busy and any(map(mine, waiting))
    new = [_new.get(f, (0, 0)) for f in folders]
    return {'busy': busy or waits, 'waits': waits, 'percent': now['percent'] if busy else 0,  # of another part it says nothing
            'failed': now['failed'], 'films': sum(n[0] for n in new), 'episodes': sum(n[1] for n in new)}


def new_ones(conn, media):
    """Whether there is a folder that was never looked through, or something that was never asked."""
    if conf(conn)['key'] and conn.execute("SELECT 1 FROM films WHERE asked = '' LIMIT 1").fetchone() and filmlist.folders(media):
        return True
    known = {r[0] for r in conn.execute('SELECT name FROM film_folders')}
    return any(top not in known for top in map(filmlist.text, filmlist.folders(media)))
