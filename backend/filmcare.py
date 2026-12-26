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
AT_FIRST = {'key': '', 'looked': '', 'wrong': ''}
state = {'step': '', 'done': 0, 'of': 0}  # what it does now: '' is nothing
_busy = threading.Lock()
_asked = threading.Event()  # to look, and it has not begun with that


class _Again(Exception):
    """Something changed while it was busy: it begins once more, with that. What it found out already stays."""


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


def _step(name):
    def told(done, of):
        if name != 'folders' and _asked.is_set():
            raise _Again
        state.update(step=name, done=done, of=of)
    told(0, 0)
    return told


def look(conn, media, pictures):
    """Everything, one after the other."""
    now, c = datetime.now(timezone.utc), conf(conn)
    filmlist.look(conn, media, now, _step('folders'))
    save(conn, looked=now.isoformat())
    service = filmdb.Service(c['key']) if c['key'] else None
    try:
        wrong = filmdb.fill(conn, service, pictures, media, now, _step('details'))
        filmpics.qualities(conn, media, _step('pictures'))
        filmkids.lengths(conn, media)
        filmpics.prepare(conn, pictures, media, service, _step('pictures'))
    finally:
        if service:
            service.close()
    save(conn, wrong=wrong)


def start(connect, media, pictures):
    """In the background. When it is busy, it begins once more with what changed, such as a key; then the answer is False."""
    _asked.set()
    if not _busy.acquire(blocking=False):
        return False
    _step('folders')

    def run():
        conn = None
        try:
            conn = connect()
            while _asked.is_set():
                _asked.clear()
                try:
                    look(conn, media, pictures)
                except _Again:
                    continue
        except Exception as e:
            logger.error(f'Looking for films stopped: {type(e).__name__}')
            _asked.clear()
        finally:
            state.update(step='', done=0, of=0)
            _busy.release()
            if _asked.is_set():  # at the very last moment
                start(connect, media, pictures)
    threading.Thread(target=run, daemon=True, name='films').start()
    return True


def new_ones(conn, media):
    """Whether there is a folder that was never looked through, or something that was never asked."""
    if conf(conn)['key'] and conn.execute("SELECT 1 FROM films WHERE asked = '' LIMIT 1").fetchone() and filmlist.folders(media):
        return True
    known = {r[0] for r in conn.execute('SELECT name FROM film_folders')}
    return any(top not in known for top in map(filmlist.text, filmlist.folders(media)))
