"""The bin: files that no list keeps, and deleting them. Nothing else deletes videos.

First the library forgets a file and notes it in `leftovers`, in one step in
which nobody keeps it. Then the file goes, then the note. So after a restart
in between nothing is left that nobody knows about.
"""
import glob
import logging
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import library
import pictures
import schema
from helpers import subtitle_glob_pattern, subtitle_lang

logger = logging.getLogger(__name__)
_lock = threading.RLock()  # one at a time, so nothing goes at a path that a download writes to already


class Files:
    """Everything on disk that belongs to a video. Only what is inside the downloads folder is touched."""

    def __init__(self, downloads, storyboards, thumbs):
        self.root, self.storyboards, self.thumbs = Path(downloads), Path(storyboards), Path(thumbs)

    def _own(self, row):
        """The video itself, and every subtitle next to it."""
        root, found = self.root.resolve(), set()
        for path in (row['file_path'], row['subtitle_path']):
            if path:
                found.add((self.root / path).resolve())
        if row['file_path']:
            media = (self.root / row['file_path']).resolve()
            if media.is_relative_to(root):
                found |= {p for p in map(Path, glob.glob(subtitle_glob_pattern(media.with_suffix('')))) if subtitle_lang(media.stem, p.name) is not None}
        return [p for p in found if p.is_relative_to(root) and p.is_file()]

    def size(self, row):
        return sum(p.stat().st_size for p in self._own(row))

    def delete(self, row):
        """The video, all its subtitles and preview pictures, and folders that are empty now. False when something is still there."""
        done = True
        for path in self._own(row):
            try:
                path.unlink()
            except OSError as e:
                logger.warning(f'Could not delete a file of {row["video"]}, UnTube tries again later: {e}')
                done = False
                continue
            for folder in path.parents:
                if folder == self.root.resolve():
                    break
                try:
                    folder.rmdir()
                except OSError:
                    break  # there is something else in it
        self._drop(self.storyboards, row['video'], 'jpg', 'json')
        return done

    def forget(self, vid):
        """The picture of a video that is in no list any more."""
        self._drop(self.thumbs, vid, 'jpg')
        self._drop(self.thumbs / 'small', vid, *(f'{w}.webp' for w in pictures.WIDTHS))

    def _drop(self, folder, vid, *kinds):
        for kind in kinds:
            path = folder / f'{vid}.{kind}'
            try:
                if path.parent == folder:  # an id is never a way out of it
                    path.unlink(missing_ok=True)
            except OSError as e:
                logger.warning(f'Could not delete {vid}.{kind}: {e}')


def _binned(conn, before):
    return conn.execute("SELECT id AS video, file_path, subtitle_path FROM videos WHERE file_path != '' AND bin_since != '' AND bin_since <= ? ORDER BY bin_since, id", (before,)).fetchall()


def _take_out(conn, vid):
    """The library forgets the file, unless someone keeps it after all."""
    if conn.in_transaction:
        raise RuntimeError('Finish the step first: files only go when what is written about them is certain')
    with schema.step(conn):
        row = conn.execute(f"SELECT file_path, subtitle_path FROM videos WHERE id = ? AND file_path != '' AND NOT {library.KEPT}", (vid,)).fetchone()
        if not row:
            return False
        conn.execute('INSERT OR REPLACE INTO leftovers (video, file_path, subtitle_path) VALUES (?,?,?)', (vid, *row))
        conn.execute("UPDATE videos SET file_path = '', subtitle_path = NULL, size = 0, bin_since = '' WHERE id = ?", (vid,))
        library.settle(conn, [vid])
        return True


def _delete(conn, files, before, wanted, in_use):
    with _lock:
        gone = [vid for vid in [row['video'] for row in _binned(conn, before)] if wanted(vid) and not in_use(vid) and _take_out(conn, vid)]
        finish(conn, files)
    return gone


def sweep(conn, files, *, days, in_use, now=None):
    """Deletes what is in the bin for this many days; 0 is at once. Returns the videos."""
    return _delete(conn, files, ((now or datetime.now(timezone.utc)) - timedelta(days=days)).isoformat(), lambda vid: True, in_use)


def empty(conn, files, vids=None, *, in_use):
    """Deletes these videos from the bin now, or all. Returns those that are gone."""
    return _delete(conn, files, schema.now(), lambda vid: vids is None or vid in vids, in_use)


def inside(conn, days):
    """What is in the bin and the moment it goes, the first one first."""
    after = timedelta(days=days)
    return [{**{k: r[k] for k in ('id', 'title', 'channel', 'size')}, 'goes': (datetime.fromisoformat(r['bin_since']) + after).isoformat()} for r in conn.execute(
        "SELECT id, title, channel_name AS channel, size, bin_since FROM videos WHERE file_path != '' AND bin_since != '' ORDER BY bin_since, id")]


def free_up(conn, files, need, *, in_use):
    """Deletes from the bin until this many bytes are free, the oldest first. Returns how many that were."""
    freed = 0
    with _lock:
        for row in _binned(conn, schema.now()):
            if freed >= need:
                break
            size = files.size(row)
            if not in_use(row['video']) and _take_out(conn, row['video']) and finish(conn, files, row['video']):
                freed += size
    return freed


def finish(conn, files, vid=None):
    """Deletes the files that were noted: of this video, or of all that are not being downloaded again. Returns how many videos are done."""
    done = 0
    with _lock:
        which, args = ("video NOT IN (SELECT video_id FROM downloads WHERE state = 'downloading')", ()) if vid is None else ('video = ?', (vid,))
        for row in conn.execute(f'SELECT video, file_path, subtitle_path FROM leftovers WHERE {which}', args).fetchall():
            if files.delete(row):
                with schema.step(conn):
                    conn.execute('DELETE FROM leftovers WHERE video = ? AND file_path = ?', (row['video'], row['file_path']))
                if not conn.execute('SELECT 1 FROM videos WHERE id = ?', (row['video'],)).fetchone():
                    files.forget(row['video'])
                done += 1
    return done
