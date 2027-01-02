import errno, os, re, json, uuid, threading, logging, time, sqlite3, subprocess, signal
import shutil
import glob
from collections import deque
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
from urllib.parse import quote, urlparse
from concurrent.futures import Future, ThreadPoolExecutor

from flask import Flask, Response, abort, g, jsonify, request, send_file, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import BadRequest, UnsupportedMediaType
from werkzeug.utils import safe_join
import yt_dlp
from apscheduler.schedulers.background import BackgroundScheduler

import access
import admin
import door
import feed
import filmcare
import filmfile
import filmlist
import films
import filmstream
import move7
import network
import asking
import browsing
import checking
import clockwork
import children
import direct
import cleaning
import conversions
import downloads
import following
import kids
import library
import messages
import mine
import nowplaying
import people
import pictures
import pieces
import playlists
import rules
import schema
import searching
import settings
import sharing
import signing
import speaking
import subtitles
import together
import wastebin
import watching
import wishes
from access import level
from helpers import (
    HALF, NoAnswer, channels_in, is_not_there, is_permanent_error, normalize_channel_url, plain_error, retry_delay,
    safe_filename, safe_folder, subtitle_glob_pattern, subtitle_lang,
    effective_max_duration, duration_limit_raised,
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger(__name__)

# ─── yt-dlp log buffer ───────────────────────────────────────────────
_log_buffer = deque(maxlen=500)
_log_counter = 0
_log_lock = threading.Lock()


def _append_log(level, msg):
    global _log_counter
    ts = datetime.now().strftime('%H:%M:%S')
    with _log_lock:
        _log_counter += 1
        _log_buffer.append({'i': _log_counter, 'ts': ts, 'level': level, 'msg': str(msg)})


class _BufHandler(logging.Handler):
    def emit(self, record):
        _append_log(record.levelname, record.getMessage())


_buf_handler = _BufHandler()
for _said in (logger, conversions.logger):
    _said.addHandler(_buf_handler)


class _YdlLogger:
    def debug(self, msg):
        if msg.startswith('[debug] '):
            return
        _append_log('DEBUG', msg)

    def info(self, msg):
        _append_log('INFO', msg)

    def warning(self, msg):
        _append_log('WARNING', msg)

    def error(self, msg):
        _append_log('ERROR', msg)

app = Flask(__name__, static_folder=None)
# The bundled frontend is same-origin, so CORS is unnecessary by default.
# Set UNTube_CORS_ORIGINS="https://a,https://b" only for external clients.
_cors_origins = [o.strip() for o in os.environ.get('UNTube_CORS_ORIGINS', '').split(',') if o.strip()]
if _cors_origins:
    CORS(app, resources={r'/api/*': {'origins': _cors_origins}})

API_KEY = os.environ.get('UNTube_API_KEY', '').strip()
MAX_UPLOAD_MB = int(os.environ.get('UNTube_MAX_UPLOAD_MB', '50'))
app.config['MAX_CONTENT_LENGTH'] = MAX_UPLOAD_MB * 1024 * 1024

# Optional ownership for files created inside the container (Unraid-friendly).
PUID = int(os.environ.get('PUID', '0') or 0)
PGID = int(os.environ.get('PGID', '0') or 0)
try:
    os.umask(int(os.environ.get('UMASK', '0022'), 8))
except Exception:
    os.umask(0o022)


def _qint(name, default):
    """Integer query parameter; a malformed value falls back to the default
    instead of crashing the route with a 500."""
    try:
        return int(request.args.get(name, default))
    except (TypeError, ValueError):
        return default


def _json_object():
    """The request body as a dict ({} for a missing, null or non-object body)."""
    d = request.get_json(silent=True)
    return d if isinstance(d, dict) else {}


def _body():
    """The same, but what is no object is refused."""
    d = request.json
    if d is not None and not isinstance(d, dict):
        raise BadRequest
    return d or {}


def _text(d, key, default=''):
    """A text out of what was sent, without what is around it."""
    said = default if d.get(key) is None else d[key]
    if not isinstance(said, str):
        raise BadRequest
    return said.strip()


def _ids(d, key):
    """The ids of videos out of what was sent."""
    said = d.get(key) or []
    if not isinstance(said, list) or not all(isinstance(i, str) for i in said):
        raise BadRequest
    return said


DATA_DIR = Path(os.environ.get('DATA_DIR', './data'))
DOWNLOADS_DIR = Path(os.environ.get('DOWNLOADS_DIR', './downloads'))
DB_PATH = DATA_DIR / 'db.sqlite'
THUMB_CACHE_DIR = DATA_DIR / 'thumbcache'
# UnTube's own copy of each library video's thumbnail, so cards never
# depend on YouTube still having it.
THUMBS_DIR = DATA_DIR / 'thumbs'
STORYBOARD_DIR = DATA_DIR / 'storyboards'
DATA_DIR.mkdir(parents=True, exist_ok=True)
DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)

scheduler = BackgroundScheduler()
active_downloads = {}
cancelled_downloads = {}  # and who did
downloads_lock = threading.Lock()
check_running = threading.Lock()
# Checks requested while another check runs: channel ids, or None for "all".
# They run as soon as the current check finishes instead of being dropped.
_pending_checks = set()
_pending_checks_lock = threading.Lock()
metadata_refresh_running = threading.Lock()
subtitle_running = threading.Lock()
_fixperm_lock = threading.Lock()
_subtitle_last_error = {}
_shutting_down = threading.Event()

# ─── SQLite layer ────────────────────────────────────────────────────

APP_VERSION = '4.10.5'
START_TIME = time.time()

_local = threading.local()


def _get_conn():
    if not hasattr(_local, 'conn') or _local.conn is None:
        conn = sqlite3.connect(str(DB_PATH), check_same_thread=False, timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA journal_mode=WAL')
        conn.execute('PRAGMA synchronous=NORMAL')
        conn.execute('PRAGMA foreign_keys=ON')
        _local.conn = conn
    return _local.conn


def _cleanup_seen_videos():
    n = watching.clean(_get_conn())
    if n:
        logger.info(f"Cleaned {n} stale seen_videos entries")


def _cleanup_thumb_cache():
    THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cutoff = time.time() - 30 * 86400
    removed = 0
    for f in THUMB_CACHE_DIR.glob('*.jpg'):
        try:
            if f.stat().st_mtime < cutoff:
                f.unlink()
                removed += 1
        except Exception:
            pass
    pictures.tidy(THUMB_CACHE_DIR, 30)
    if removed:
        logger.info(f"Cleaned {removed} stale thumbnails from cache")


# ── Filesystem / ownership ───────────────────────────────────────────

def _fix_ownership(path):
    """Give files created by the root container Unraid-friendly ownership."""
    if not PUID and not PGID:
        return
    try:
        p = Path(path)
        if not p.exists():
            return
        if PUID and PGID:
            os.chown(p, PUID, PGID)
        elif PUID:
            os.chown(p, PUID, -1)
        elif PGID:
            os.chown(p, -1, PGID)
        os.chmod(p, 0o775 if p.is_dir() else 0o664)
    except Exception as e:
        logger.warning(f"Could not fix ownership for {path}: {e}")


def _free_gb():
    try:
        return shutil.disk_usage(str(DOWNLOADS_DIR)).free / (1024 ** 3)
    except Exception:
        return -1.0


def _quiet_hours_active(s=None):
    s = s or server()
    if not s.get('quiet_hours_enabled'):
        return False
    start = settings.clock(s.get('quiet_hours_start'), '23:00')
    end = settings.clock(s.get('quiet_hours_end'), '07:00')
    now = datetime.now().strftime('%H:%M')
    if start == end:
        return False
    if start < end:
        return start <= now < end
    return now >= start or now < end


def _cookie_path():
    s = server()
    name = (s.get('cookie_file') or 'cookies.txt').strip() or 'cookies.txt'
    p = Path(name)
    if not p.is_absolute():
        p = DATA_DIR / p
    return p


def _backup_db(reason='manual', spare=None):
    """Create a consistent SQLite backup and prune old copies, but not `spare`."""
    if not DB_PATH.exists():
        return None
    backup_dir = DATA_DIR / 'backups'
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')
    safe_reason = ''.join(c for c in reason if c.isalnum() or c in ('-', '_')) or 'manual'
    dest = backup_dir / f'db-{stamp}-{safe_reason}.sqlite'
    src = dst = None
    try:
        src = sqlite3.connect(str(DB_PATH), timeout=30)
        dst = sqlite3.connect(str(dest))
        with dst:
            src.backup(dst)
        _fix_ownership(dest)
        keep = max(1, int(server().get('backup_keep', 7) or 7))
        # What the library was before it moved is the way back to the UnTube before: it stays.
        backups = sorted((p for p in backup_dir.glob('db-*.sqlite') if '-before-v' not in p.name and p.name != (spare and spare.name)),
                         key=lambda p: p.stat().st_mtime, reverse=True)
        for old in backups[keep:]:
            for p in (old, Path(f'{old}-wal'), Path(f'{old}-shm')):
                try:
                    p.unlink(missing_ok=True)
                except Exception:
                    pass
        # Sidecar files whose backup is gone (left by older versions).
        for side in list(backup_dir.glob('db-*.sqlite-wal')) + list(backup_dir.glob('db-*.sqlite-shm')):
            if not Path(str(side)[:-4]).exists():
                try:
                    side.unlink()
                except Exception:
                    pass
        logger.info(f"Database backup created: {dest.name}")
        log_activity(None, 'success', 'backup', f'Database backup created: {dest.name}',
                     {'reason': reason, 'size': dest.stat().st_size})
        return dest
    except Exception as e:
        logger.error(f"Database backup failed: {e}")
        try:
            dest and dest.unlink()
        except Exception:
            pass
        return None
    finally:
        for c in (src, dst):
            try:
                c and c.close()
            except Exception:
                pass


def log_activity(person, level, category, message, meta=None):
    """Persist a short activity event for the dashboard timeline.

    `person` is whose list it is about; None: about the server or a download."""
    try:
        conn = _get_conn()
        now = datetime.now(timezone.utc).isoformat()
        raw_meta = ''
        if meta:
            try:
                raw_meta = json.dumps(meta, ensure_ascii=False, default=str)
            except Exception:
                raw_meta = str(meta)[:2000]
        with conn:
            conn.execute(
                'INSERT INTO activity_log (person, ts, level, category, message, meta) '
                'VALUES (?,?,?,?,?,?)',
                (person, now, str(level or 'info')[:20], str(category or 'general')[:40],
                 str(message or '')[:1000], raw_meta[:4000]))
            # Keep the timeline bounded; it is a UI convenience, not an audit log.
            conn.execute(
                'DELETE FROM activity_log WHERE id <= '
                '(SELECT COALESCE(MAX(id), 0) - 2000 FROM activity_log)')
    except Exception as e:
        logger.warning(f"Could not record activity: {e}")


def me():
    """Who asks. Jobs and threads have nobody: they get the person handed over, or use server()."""
    return access.person()


def server():
    """The settings of the server."""
    return people.server_settings(_get_conn())


access.guard(app, lambda: _get_conn(), lambda: API_KEY, lambda: _cors_origins)
app.register_blueprint(door.addresses)
app.register_blueprint(admin.addresses)
app.register_blueprint(mine.addresses)
app.register_blueprint(sharing.addresses)
app.register_blueprint(children.addresses)
app.register_blueprint(films.addresses)
app.register_blueprint(direct.addresses)
app.register_blueprint(nowplaying.addresses)
app.register_blueprint(together.addresses)
access.server.__dict__.update(connect=_get_conn, data=lambda: DATA_DIR, own=lambda path: _fix_ownership(path), change_settings=lambda d: _change_server(d),
                              wake=lambda: _wake(), stop=lambda person, vids: _stop(person, vids), tidy=lambda vids: _tidy(vids),
                              disk=lambda media: _disk(media), sort_in=lambda person, vid: _sort_in(person, vid), coming=lambda person: _coming(person), picture=lambda vid, **how: _picture(vid, **how), remote_picture=lambda url: _remote_picture(url), remove_channel=lambda person, cid: remove_channel(person, cid), search=lambda words, n: _search_youtube(words, n), stub=lambda vid: fetch_video_stub(vid), look=lambda vid: _look_at(vid), saw=lambda stubs: _saw(stubs), browse=lambda ch, words, n, start, shorts: _on_youtube(ch, words, n, start, shorts), channel=lambda link: _channel_of(link),
                              sent=lambda fp: _sent(fp), smaller=lambda *a: _smaller(*a), smaller_piece=lambda *a: _smaller_piece(*a), texts=lambda video: _subtitle_tracks(video), text=lambda video, lang: _subtitle(video, lang),
                              waiting=lambda: _everybodys(), follow_up=lambda done: _follow_up(done), empty=lambda vids: wastebin.empty(_get_conn(), _files(), vids, in_use=_in_use))


def init_db():
    """Makes, moves or opens the library, and stops UnTube when that can not be done."""
    version = schema.version(DB_PATH)
    if version > schema.VERSION:
        raise SystemExit(f'This library was made by a newer UnTube (version {version}). Nothing was changed. Update UnTube.')
    try:
        if move7.run(DB_PATH, DATA_DIR / 'backups', DATA_DIR / 'db.json', logger):
            for backup in (DATA_DIR / 'backups').glob('*-before-v*.sqlite'):
                _fix_ownership(backup)
    except move7.MoveFailed as e:
        raise SystemExit(f'The library could not be moved to version {schema.VERSION}: {e}. Nothing was changed. Start {schema.made_by(version)} again; your library is as it was.')

    downloads.recover(_get_conn())
    _tidy()
    pieces.clear(_get_conn(), DATA_DIR)
    _cleanup_thumb_cache()
    _cleanup_seen_videos()


# ── Settings ──


def get_settings():
    """All settings as who asks has them."""
    return people.settings(_get_conn(), me())


def save_settings(s, server=True):
    people.save_settings(_get_conn(), me(), s, server=server)
    _wake()


# ── Channels ──

def remove_channel(person, cid, keep=False):
    """Takes a channel off someone's list, with its videos or without: then those become single ones."""
    conn = _get_conn()
    with schema.step(conn):
        vids = list(library.states(conn, person, cid))
        stop = library.leave(conn, person, cid, keep=keep)
        if not library.has_channel(conn, person, cid):  # kept single videos keep their place
            following.unfollow(conn, person, cid)
    _stop(person, stop)
    _tidy(vids)


# ── Videos ──

def get_video(vid):
    """A video as it is to who asks; None when it is not in their list."""
    return library.video(_get_conn(), me(), vid)


def _may_play(vid):
    """The file of a video, converted for who may open it as it is; see serve()."""
    video = library.facts(_get_conn(), vid)
    if not video or not video['file_path'] or not _may_open(video['file_path']):
        abort(404)
    return video


def _playable(vid):
    """A video that who asks has a file of. For everybody else it does not exist."""
    video = get_video(vid)
    if not video or not video['file_path']:
        abort(404)
    return video


def _files():
    return wastebin.Files(DOWNLOADS_DIR, STORYBOARD_DIR, THUMBS_DIR)


def _tidy(vids=None):
    """After lists changed: what nobody keeps goes to the bin, and what was there long enough goes for real.

    `vids` are videos that somebody decided on just now. Others are left alone
    while they are being watched.
    """
    conn, files, decided = _get_conn(), _files(), set(vids or ())
    for vid in library.settle(conn, vids):
        files.forget(vid)
    went = wastebin.sweep(conn, files, days=int(people.server_settings(conn)['bin_days']), in_use=lambda vid: vid not in decided and _in_use(vid))
    following.forget_unused(conn)
    return went


def _sort_in(person, vid):
    """What this person's rules make of a video that is in their list. Returns 1 when they rejected it just now."""
    conn = _get_conn()
    return library.reject(conn, person, [vid]) if rules.apply(conn, person, vid) else 0


def update_video_height(vid, height):
    conn = _get_conn()
    with conn:
        conn.execute('UPDATE videos SET height = ? WHERE id = ?', (height, vid))


def update_video_full_meta(vid, title, upload_date, thumbnail, duration, view_count, like_count, description):
    conn = _get_conn()
    with conn:
        conn.execute(
            'UPDATE videos SET title=?, upload_date=?, thumbnail=?, duration=?,'
            ' view_count=?, like_count=?, description=?,'
            ' metadata_updates=COALESCE(metadata_updates,0)+1,'
            ' metadata_updated_at=? WHERE id=?',
            (title, upload_date, thumbnail, duration,
             view_count, like_count, description,
             datetime.now(timezone.utc).isoformat(), vid))


def update_video_metadata_fields(vid, view_count, like_count, description):
    conn = _get_conn()
    with conn:
        conn.execute(
            "UPDATE videos SET view_count = COALESCE(NULLIF(?, 0), view_count), like_count = COALESCE(NULLIF(?, 0), like_count), description = COALESCE(NULLIF(?, ''), description),"
            ' metadata_updates=COALESCE(metadata_updates,0)+1,'
            ' metadata_updated_at=? WHERE id=?',
            (view_count, like_count, description,
             datetime.now(timezone.utc).isoformat(), vid))


# ── Deleted / skipped IDs ──

def unskip_too_long(person, cid=None):
    """Re-allow videos skipped for their length, so the next check judges them again.

    With a channel, only that channel's videos. Without one (the general limit
    changed), every channel's except those with their own limit, which did not change.
    """
    conn = _get_conn()
    if cid is not None:
        return library.unskip(conn, person, cid=cid, reason='longer than')
    own = {c['id'] for c in following.channels(conn, person) if c['max_video_duration'] is not None}
    return sum(library.unskip(conn, person, vid=r['video_id']) for r in library.skipped(conn, person)
               if r['reason'].startswith('longer than') and r['channel_id'] not in own)


# ─── The waiting list for downloads ──────────────────────────────────

def _download_entry(job, status='queued'):
    """A download as the page shows it."""
    return {
        'id': job['video_id'], 'title': job['title'], 'channel_name': job['channel_name'], 'channel_id': job['channel_id'],
        'thumbnail': job['thumbnail'], 'duration': job['duration'], 'upload_date': job['upload_date'], 'view_count': 0,
        'progress': 0, 'status': status, 'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0,
    }


def _why_all_wait(s):
    """Why nothing is downloaded now; '' when nothing is in the way."""
    if s.get('downloads_paused'):
        return 'Downloads paused'
    if _quiet_hours_active(s):
        return 'Quiet hours'
    least = float(s.get('min_free_gb') or 0)
    return 'Low disk space' if least > 0 and 0 <= _free_gb() < least else ''


def _waiting_reason(row, why, now_iso):
    if row['state'] == 'downloading':
        return 'Downloading now'
    if why:
        return why
    if row['next_attempt'] > now_iso:
        return f"Retry at {datetime.fromisoformat(row['next_attempt']).astimezone():%H:%M}"
    if row['turn'] is not None:
        return 'Queued'
    return 'Your space is full' if row['priority'] > 0 or row['channel_on'] else 'Channel paused'


def _everybodys():
    """The whole waiting list as admins see it: how many want each video, never who."""
    why, now = _why_all_wait(server()), schema.now()
    rows = downloads.rows(_get_conn())
    for r in rows:
        r['waiting_reason'] = _waiting_reason(r, why, now).replace('Your space is full', 'Nobody has room')
    return rows


def _on_the_way(person):
    """Of someone: (what runs and what starts as soon as there is room, the rows of the queue page).

    A download is only on that page when it runs, failed before, or can not start.
    """
    why, now = _why_all_wait(server()), schema.now()
    with downloads_lock:  # nothing starts while this looks
        rows = downloads.own_rows(_get_conn(), person)
        mine = {r['video_id']: r['channel_id'] for r in rows}
        going = [{**d, 'channel_id': mine.get(vid, d['channel_id'])} for vid, d in active_downloads.items() if vid in mine or cancelled_downloads.get(vid) == person]
    waiting = []
    for r in rows:
        r['waiting_reason'] = _waiting_reason(r, why, now)
        if r['waiting_reason'] == 'Queued' and not r['attempts']:
            going.append(_download_entry(r))
        else:
            waiting.append(r)
    return going, waiting


def _coming(person):
    """What is on its way to someone, for who looks after them: each once, what runs first. `why`: what it waits for, '' when it starts as soon as there is room."""
    going, waiting = _on_the_way(person)
    found = {d['id']: {'status': d['status'], 'progress': round(d['progress']), 'why': '', 'tries': 0, 'error': '', 'title': d['title'], 'thumbnail': d['thumbnail'], 'duration': d['duration']} for d in going}
    for r in waiting:
        found.setdefault(r['video_id'], {'status': 'waiting', 'progress': 0, 'why': r['waiting_reason'], 'tries': r['attempts'], 'error': r['last_error'], 'title': r['title'], 'thumbnail': r['thumbnail'], 'duration': r['duration']})
    return [{'id': vid, **d} for vid, d in found.items()]


_disk_was_full = False
_hold_downloads = threading.Event()


def _next_download():
    """The next one to download; None when there is none or everything has to wait."""
    global _disk_was_full
    if _shutting_down.is_set() or _hold_downloads.is_set():
        return None
    s, conn = server(), _get_conn()
    if _why_all_wait(s) == 'Low disk space' and downloads.due(conn):
        wastebin.free_up(conn, _files(), int((float(s['min_free_gb']) - _free_gb()) * 1024 ** 3) + 1, in_use=_in_use)
    with downloads_lock:
        downloads.revive(conn, active_downloads)
        why = _why_all_wait(s)
        if not why:
            _disk_was_full = False
            job = downloads.take(conn, busy=list(active_downloads), turns=bool(s['take_turns']))
            if job:
                active_downloads[job['video_id']] = _download_entry(job, 'starting')
            return job
        if why != 'Low disk space' or _disk_was_full or not downloads.due(conn):
            return None
        _disk_was_full = True
    free, least = _free_gb(), float(s['min_free_gb'])
    logger.warning(f'Downloads wait: only {free:.1f} GB free (minimum {least:g} GB)')
    log_activity(None, 'warning', 'download', f'Downloads wait: only {free:.1f} GB free (minimum {least:g} GB)')
    messages.disk_low(conn, free, least)
    return None


def _wake():
    """The workers look at the waiting list. Called after everything that can make a download start."""
    workers.resize(int(server().get('max_concurrent') or 1))


def _refuse(vid, reason):
    """Nobody gets it. Those who want it now have it as skipped."""
    conn = _get_conn()
    with schema.step(conn):
        for person in library.wanted_by(conn, vid):
            downloads.refuse(conn, person, vid, reason)


def _judge(job, video, *, done=()):
    """Everyone's own limits, now that this much is known of a video they want. Returns who may have it; the others have it as skipped, each with the reason.

    `done`: people who were judged before, by the full details.
    """
    conn, vid, left, reasons = _get_conn(), job['video_id'], [], {}
    for taker in downloads.takers(conn, vid):
        why = '' if taker['person'] in done else checking.refusal(video, taker['wish'], taker['settings'], job['priority'] >= downloads.BY_HAND)
        if why:
            downloads.refuse(conn, taker['person'], vid, why)
            reasons.setdefault(why, taker['channel'])
        else:
            left.append(taker)
    if not left:
        for why, cid in reasons.items():
            log_activity(None, 'info', 'download', f"Skipped '{job['title'] or vid}': {why.split(' (')[0]}", {'video_id': vid, 'channel_id': cid})
    return left


def _try_later(job, channel, error):
    """After a failure. When it never can work, or after the last try, it is skipped with the reason."""
    vid, title, error = job['video_id'], job['title'] or job['video_id'], plain_error(error)
    if not is_permanent_error(error):
        if downloads.put_off(_get_conn(), vid, error):
            logger.warning(f'  {vid} is tried again later')
            return
        logger.error(f"  Giving up on {vid} after {downloads.TRIES} attempts: {error}")
        log_activity(None, 'error', 'download',
                     f"Gave up on '{title}' after {downloads.TRIES} attempts",
                     {'video_id': vid, 'channel_id': channel['id'], 'error': error[:300]})
        if server().get('notify_failures', True):
            messages.about_server(
                _get_conn(), 'download_failed', 'Download failed',
                f"{title} gave up after {downloads.TRIES} attempts: {error[:200]}",
                {'id': vid, 'channel_id': channel['id'], 'channel_name': channel['name'], 'thumbnail': job['thumbnail']})
    downloads.give_up(_get_conn(), vid, error[:300])


def _stop(person, vids):
    """Stops workers with downloads that nobody wants any more, now that this person does not."""
    with downloads_lock:
        for vid in vids:
            if vid in active_downloads:
                cancelled_downloads[vid] = person
                active_downloads[vid]['status'] = 'cancelling'


def _cancel(person, vids=None):
    """Someone does not want these downloads any more, or none that are on their way. Returns how many."""
    ids = [d['id'] for d in _on_the_way(person)[0] if vids is None or d['id'] in vids]
    _stop(person, [vid for vid in ids if downloads.cancel(_get_conn(), person, vid) == 'stop'])
    _tidy(ids)
    return len(ids)

# ─── yt-dlp ─────────────────────────────────────────────────────────

_rate_lock = threading.Lock()
_rate_last_times: dict[int, float] = {}


def _rate_limit(min_delay=2.0):
    tid = threading.get_ident()
    with _rate_lock:
        last = _rate_last_times.get(tid, 0)
    elapsed = time.time() - last
    if elapsed < min_delay:
        wait = min_delay - elapsed
        logger.debug(f"  Rate limit: waiting {wait:.1f}s")
        time.sleep(wait)
    with _rate_lock:
        _rate_last_times[tid] = time.time()


def _retry(fn, retries=3, delay=5, backoff=2, label=''):
    last_err = None
    for attempt in range(retries):
        try:
            return fn()
        except Exception as e:
            last_err = e
            if is_permanent_error(e):
                logger.warning(f"  {label} permanent error (not retrying): {e}")
                raise
            if attempt < retries - 1:
                wait = delay * (backoff ** attempt)
                logger.warning(f"  {label} attempt {attempt+1} failed: {e}, retrying in {wait}s")
                time.sleep(wait)
    logger.error(f"  {label} failed after {retries} attempts: {last_err}")
    raise last_err


_age_cache = {}
_age_cache_lock = threading.Lock()
_AGE_CACHE_MAX = 500


def set_dl(v, d):
    with downloads_lock: active_downloads[v] = d


def update_dl(v, p):
    with downloads_lock:
        if v in active_downloads: active_downloads[v].update(p)


def remove_dl(v):
    with downloads_lock: active_downloads.pop(v, None); cancelled_downloads.pop(v, None)


def is_cancelled(v):
    with downloads_lock: return v in cancelled_downloads


def get_all_dl():
    with downloads_lock: return dict(active_downloads)


def base_opts():
    opts = {
        'quiet': True, 'no_warnings': True,
        'logger': _YdlLogger(),
        'sleep_interval': 1,
        'max_sleep_interval': 3,
        'sleep_interval_requests': 1,
    }
    cp = _cookie_path()
    try:
        if cp.exists() and cp.stat().st_size > 0:
            opts['cookiefile'] = str(cp)
    except Exception:
        pass
    return opts


def get_channel_info(url, tell=False):
    """What YouTube says of a channel, or None. `tell`: NoAnswer when YouTube could not be asked, so that None means there is no such channel."""
    wrong = None
    try:
        original = (url or '').strip()
        norm = normalize_channel_url(original)
        if norm is None:
            # The user pasted a video URL. Resolve its channel instead of
            # storing a watch URL that will fail on every check.
            def _resolve():
                with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True}) as ydl:
                    return ydl.extract_info(original, download=False)
            info0 = _retry(_resolve, label=f'resolve_channel({original})')
            url = info0.get('channel_url') or info0.get('uploader_url') or ''
            norm = normalize_channel_url(url)
            if not norm:
                return None
        else:
            url = norm

        def _fetch():
            nonlocal wrong
            with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True, 'playlist_items': '1'}) as ydl:
                # A channel with only Shorts has no page with videos, and one that is only live neither of them.
                for page in ('videos', 'shorts', 'streams'):
                    try:
                        if info := ydl.extract_info(f"{url.rstrip('/')}/{page}", download=False):
                            return info
                    except yt_dlp.utils.DownloadError as e:
                        if not is_not_there(e):
                            wrong = e
            return None
        info = _retry(_fetch, label=f'get_channel_info({url})')
        if not info:
            if tell and wrong:
                raise NoAnswer
            return None
        resolved = info.get('channel_url') or info.get('uploader_url') or info.get('webpage_url') or url
        resolved = normalize_channel_url(resolved) or url
        return {
            'id': info.get('channel_id') or info.get('id', str(uuid.uuid4())),
            'name': info.get('channel') or info.get('uploader') or info.get('title', 'Unknown'),
            'url': resolved,
            'thumbnail': info.get('thumbnails', [{}])[-1].get('url', '') if info.get('thumbnails') else '',
            'subscriber_count': info.get('channel_follower_count'),
        }
    except NoAnswer:
        raise
    except Exception as e:
        logger.error(f"Channel info error: {e}")
        if tell and not is_not_there(e):
            raise NoAnswer from None
        return None


def fetch_video_stub(vid, url=None):
    """Fetch lightweight metadata for a single video (best effort)."""
    url = url or f'https://www.youtube.com/watch?v={vid}'
    try:
        with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True}) as ydl:
            info = ydl.extract_info(url, download=False)
            if info:
                return {
                    'id': vid,
                    'title': info.get('title', vid),
                    'url': url,
                    'duration': info.get('duration', 0),
                    'thumbnail': (info.get('thumbnails') or [{}])[-1].get('url', ''),
                }
    except Exception as e:
        logger.warning(f"  Could not fetch stub for {vid}: {e}")
    return {'id': vid, 'title': vid, 'url': url, 'duration': 0, 'thumbnail': ''}


def _look_at(vid):
    """All that YouTube says of a video, with the addresses of its files. Somebody waits for it, so without pauses."""
    with yt_dlp.YoutubeDL({**base_opts(), 'format': 'bv*/b', 'sleep_interval_requests': 0, 'socket_timeout': 10, 'extractor_retries': 1,
                           'writesubtitles': True, 'writeautomaticsub': True, 'subtitleslangs': _subtitle_langs(), 'subtitlesformat': 'vtt'}) as ydl:
        return ydl.extract_info(f'https://www.youtube.com/watch?v={vid}', download=False)


def _search_youtube(words, n):
    """What YouTube finds, as it says it."""
    _rate_limit(2.0)
    with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True, 'socket_timeout': 10, 'extractor_retries': 1}) as ydl:
        return ydl.extract_info(f'ytsearch{n}:{words}', download=False)['entries']


def _stub(e):
    return {'id': e['id'], 'title': e.get('title') or 'Untitled', 'url': e.get('url') or f"https://www.youtube.com/watch?v={e['id']}",
            'duration': e.get('duration'), 'thumbnail': e['thumbnails'][-1].get('url', '') if e.get('thumbnails') else ''}


SEEN = 5000
_seen, _seen_lock = {}, threading.Lock()  # what YouTube said lately of the videos of a channel, the last one at the end


def _saw(stubs):
    """Somebody looks at these now. What they choose of them does not have to be looked up again."""
    with _seen_lock:
        for s in stubs:
            _seen.pop(s['id'], None)
            _seen[s['id']] = s
        for vid in list(_seen)[:max(0, len(_seen) - SEEN)]:
            del _seen[vid]


def fetch_channel_videos(channel_url, max_items=30):
    """Fetch video stubs. Returns (videos, error_message)."""
    _rate_limit(2.0)
    videos = []
    norm = normalize_channel_url(channel_url)
    if norm is None:
        return [], 'This looks like a video URL, not a channel URL.'
    if not norm or norm.rstrip('/') in ('https://www.youtube.com', 'https://youtube.com'):
        return [], 'Please provide a channel URL (for example https://www.youtube.com/@handle).'
    base = norm.rstrip('/')
    target = base + '/videos'
    try:
        def _fetch():
            with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True,
                                    'playlist_items': f'1-{max_items}'}) as ydl:
                return ydl.extract_info(target, download=False)
        info = _fetch()  # a channel that does not answer has its turn again later (_schedule_channel_retry)
        if not info:
            return [], 'YouTube returned no channel data (the channel may be unavailable)'
        for e in (info.get('entries') or []):
            if e and e.get('id'):
                videos.append(_stub(e))
        logger.info(f"  {len(videos)} stubs from {base}")
        return videos, ''
    except Exception as e:
        if 'does not have a videos tab' in str(e):
            return [], ''  # only Shorts there, or live ones
        logger.error(f"Fetch error for {base}: {e}")
        return [], plain_error(e)


def fetch_channel_shorts(channel_url, most):
    """The Shorts of a channel, the newest first. YouTube keeps them on a page of their own, and does not say there how long they are. Without them the videos still come."""
    base = (normalize_channel_url(channel_url) or '').rstrip('/')
    _rate_limit(2.0)

    def _fetch():
        try:
            with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True, 'playlist_items': f'1-{most}'}) as ydl:
                return ydl.extract_info(base + '/shorts', download=False)
        except Exception as e:
            if 'does not have a shorts tab' in str(e):
                return None
            raise
    try:
        info = _retry(_fetch, label=f'fetch_channel_shorts({base})')
    except Exception as e:
        logger.warning(f'  The Shorts of {base} did not come: {e}')
        return []
    return [_stub(e) for e in (info or {}).get('entries') or [] if e and e.get('id')]


def _on_tab(key):
    """Everything on one page of a channel, the newest first, asked for as far as somebody looks. Nothing when it has no such page."""
    base, tab = key
    _rate_limit(2.0)
    youtube = yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True})

    def _ask():
        try:
            return youtube.extract_info(f'{base}/{tab}', download=False, process=False)
        except Exception as e:
            if f'does not have a {tab} tab' in str(e):
                return None
            raise
    for e in (_retry(_ask, label=f'{base}/{tab}') or {}).get('entries') or []:
        if e and e.get('id'):
            yield _stub(e)


_pages = browsing.Pages(_on_tab)


def search_channel(channel_url, words, most):
    """The videos that YouTube finds in one channel; None when it does not answer. What is live now or still has to come cannot be downloaded."""
    from urllib.parse import quote_plus
    base = (normalize_channel_url(channel_url) or '').rstrip('/')
    _rate_limit(2.0)
    try:
        with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True, 'socket_timeout': 10, 'extractor_retries': 1, 'playlist_items': f'1-{most}'}) as ydl:
            info = ydl.extract_info(f'{base}/search?query={quote_plus(words)}', download=False)
    except Exception as e:
        logger.warning(f'Searching {base} failed: {e}')
        return None
    return info and [_stub(e) for e in info.get('entries') or [] if e and len(e.get('id') or '') == 11 and e.get('live_status') not in ('is_live', 'is_upcoming')]


SPEED_WINDOW = 3.0  # seconds; yt-dlp's own speed starts again with every piece


def stream_sizes(info):
    """Expected bytes per stream (video and audio) that is going to be downloaded."""
    return {str(f.get('format_id')): f.get('filesize') or f.get('filesize_approx') or 0
            for f in info.get('requested_formats') or [info]}


def make_progress_hook(video_id, sizes=None):
    """One figure for all streams together, which never goes back. `sizes` is
    filled by stream_sizes() once yt-dlp has chosen what it downloads."""
    sizes = {} if sizes is None else sizes
    got, seen, samples = {}, {}, deque()
    highest = 0.0

    def hook(d):
        nonlocal highest
        if is_cancelled(video_id):
            raise yt_dlp.utils.DownloadCancelled("Cancelled")
        if d['status'] not in ('downloading', 'finished'):
            return
        stream = str((d.get('info_dict') or {}).get('format_id') or d.get('filename') or '')
        done = d.get('downloaded_bytes') or 0
        total = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
        if d['status'] == 'finished':
            done = total = total or done or got.get(stream, 0)
        got[stream] = done
        if total:
            seen[stream] = max(total, done)
        all_got, all_total = sum(got.values()), sum({**sizes, **seen}.values())
        now = time.monotonic()
        samples.append((now, all_got))
        while len(samples) > 2 and now - samples[0][0] > SPEED_WINDOW:
            samples.popleft()
        took = now - samples[0][0]
        speed = max(0, all_got - samples[0][1]) / took if took > 0.5 else d.get('speed') or 0
        if d['status'] == 'finished':
            # Fires once per stream (video, then audio), so the status stays
            # "downloading"; make_postprocessor_hook marks "processing".
            highest = max(highest, min(100, all_got / all_total * 100) if all_total else 100)
            update_dl(video_id, {'progress': round(highest, 1), 'speed': 0, 'eta': 0, 'stream_done': True})
            return
        highest = max(highest, min(100, all_got / all_total * 100) if all_total else 0)
        update_dl(video_id, {
            'progress': round(highest, 1), 'status': 'downloading', 'speed': speed,
            'eta': round((all_total - all_got) / speed) if speed and all_total > all_got else 0,
            'downloaded_bytes': all_got, 'total_bytes': all_total,
        })
    return hook


def make_postprocessor_hook(video_id):
    """Marks a download as "processing" once yt-dlp starts post-processing."""
    def hook(d):
        if is_cancelled(video_id):
            raise yt_dlp.utils.DownloadCancelled("Cancelled")
        # pre_process postprocessors also report "started", before any
        # download; only those after a finished stream count.
        if d.get('status') == 'started' and get_all_dl().get(video_id, {}).get('stream_done'):
            update_dl(video_id, {'status': 'processing', 'progress': 100, 'speed': 0, 'eta': 0})
    return hook


def _age(day):
    """In days, of an upload date like 20261223; None when it is not one."""
    try:
        return (datetime.now(timezone.utc) - datetime.strptime(day or '', '%Y%m%d').replace(tzinfo=timezone.utc)).total_seconds() / 86400
    except ValueError:
        return None


def _look_up(stub):
    """Asks YouTube when a video was uploaded, without downloading it. Returns (what is known of it now, its age in days or None)."""
    vid = stub['id']
    with _age_cache_lock:
        asked, age = _age_cache.get(vid, (0, None))
    if time.time() - asked < 3600:
        return stub, age
    _rate_limit(1.5)

    def _fetch():
        with yt_dlp.YoutubeDL({**base_opts(), 'skip_download': True}) as ydl:
            return ydl.extract_info(stub['url'], download=False)
    info = _retry(_fetch, retries=2, delay=3, label=f'age_check({vid})') or {}
    age = _age(info.get('upload_date'))
    if age is None:
        logger.warning(f"  Could not find upload date for {vid}")
        return stub, None
    with _age_cache_lock:
        for old in sorted(_age_cache, key=lambda k: _age_cache[k][0])[:max(0, len(_age_cache) - _AGE_CACHE_MAX + 1)]:
            del _age_cache[old]
        _age_cache[vid] = (time.time(), age)
    return {**stub, **{k: info[k] for k in ('title', 'duration', 'thumbnail') if info.get(k)}}, age


def _safe_filename(title):
    return safe_filename(title)


def _skip_unavailable(stub, channel, err):
    """Record a video that can never be downloaded (members-only, private,
    removed) so checks and the queue stop trying it."""
    vid = stub['id']
    logger.info(f"  SKIP (unavailable): '{stub.get('title') or vid}' — {err}")
    log_activity(None, 'warning', 'download',
                 f"Skipped '{stub.get('title') or vid}': {str(err)[:200]}",
                 {'video_id': vid, 'channel_id': channel.get('id', '')})
    downloads.skip(_get_conn(), vid, str(err)[:300], channel.get('id', ''))


SUBTITLE_MAX_ATTEMPTS = 5


def _subtitle_langs():
    s = server()
    langs = [x.strip() for x in str(s.get('subtitle_langs') or 'en').split(',') if x.strip()]
    return langs or ['en']


def enqueue_subtitle_job(vid, url, error=''):
    if not server().get('subtitle_backfill', True):
        return
    conn = _get_conn()
    now = datetime.now(timezone.utc)
    next_at = (now + timedelta(minutes=15)).isoformat()
    with conn:
        conn.execute(
            'INSERT INTO subtitle_jobs (video_id, url, attempts, next_attempt, last_error, created_at) '
            'VALUES (?,?,0,?,?,?) ON CONFLICT(video_id) DO UPDATE SET '
            'url=excluded.url, last_error=excluded.last_error, '
            'next_attempt=CASE WHEN subtitle_jobs.last_error = excluded.last_error '
            'THEN subtitle_jobs.next_attempt ELSE excluded.next_attempt END',
            (vid, url or f'https://www.youtube.com/watch?v={vid}', next_at,
             str(error or '')[:500], now.isoformat()))


def _fetch_auto_subtitles(url, video_path, vid, attempts=1, enqueue_on_failure=True):
    """Best-effort subtitle download next to a finished video.

    YouTube aggressively rate-limits its timedtext endpoint (HTTP 429), so a
    subtitle failure must never fail the video itself. Failed fetches are
    handed to the background subtitle_jobs queue instead of blocking a worker.
    """
    import glob as _glob
    base = video_path.with_suffix('')
    pattern = _glob.escape(str(base)) + '*.vtt'

    existing = sorted(_glob.glob(pattern))
    if existing:
        _subtitle_last_error.pop(vid, None)
        return str(Path(existing[0]).relative_to(DOWNLOADS_DIR))

    opts = {
        **base_opts(),
        'skip_download': True,
        'writesubtitles': True,
        'writeautomaticsub': True,
        'subtitleslangs': _subtitle_langs(),
        'subtitlesformat': 'vtt',
        'outtmpl': str(base) + '.%(ext)s',
        'retries': 1,
        'extractor_retries': 0,
    }
    last_err = ''
    for attempt in range(1, max(1, attempts) + 1):
        if is_cancelled(vid):
            return None
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                ydl.download([url])
        except Exception as e:
            last_err = str(e)
            if attempt < attempts:
                logger.warning(f"  Subtitle fetch attempt {attempt}/{attempts} failed for "
                               f"{vid}: {e}")
                continue
            logger.warning(f"  Subtitles unavailable for {vid} (keeping video): {e}")
            break
        found = sorted(_glob.glob(pattern))
        if found:
            logger.info(f"  Subtitles: {Path(found[0]).name}")
            _subtitle_last_error.pop(vid, None)
            return str(Path(found[0]).relative_to(DOWNLOADS_DIR))
        last_err = 'no subtitle file produced'
        break
    _subtitle_last_error[vid] = last_err or 'subtitle fetch failed'
    if enqueue_on_failure:
        enqueue_subtitle_job(vid, url, last_err)
    return None


def seed_subtitle_jobs(limit=5):
    """Slowly queue existing videos that were downloaded before backfill existed."""
    if not server().get('subtitle_backfill', True):
        return 0
    conn = _get_conn()
    try:
        queued = conn.execute('SELECT COUNT(*) FROM subtitle_jobs').fetchone()[0]
        room = max(0, limit - queued)
        if not room:
            return 0
        rows = conn.execute(
            "SELECT id FROM videos WHERE file_path != '' "
            "AND (subtitle_path IS NULL OR subtitle_path = '') "
            "AND (subtitle_checked IS NULL OR subtitle_checked = 0) "
            'AND id NOT IN (SELECT video_id FROM subtitle_jobs) '
            'ORDER BY downloaded_at DESC LIMIT ?', (room,)).fetchall()
        now = datetime.now(timezone.utc)
        with conn:
            for i, row in enumerate(rows):
                next_at = (now + timedelta(minutes=2 * i)).isoformat()
                conn.execute(
                    'INSERT OR IGNORE INTO subtitle_jobs '
                    '(video_id, url, attempts, next_attempt, last_error, created_at) '
                    'VALUES (?,?,0,?,?,?)',
                    (row['id'], f'https://www.youtube.com/watch?v={row["id"]}',
                     next_at, '', now.isoformat()))
        return len(rows)
    except Exception as e:
        logger.warning(f"Could not seed subtitle jobs: {e}")
        return 0


def process_subtitle_jobs():
    """Scheduler job: slowly backfill subtitles that were rate-limited."""
    if not server().get('subtitle_backfill', True):
        return
    seed_subtitle_jobs(limit=3)
    if not subtitle_running.acquire(blocking=False):
        return
    try:
        now = datetime.now(timezone.utc).isoformat()
        rows = _get_conn().execute(
            'SELECT * FROM subtitle_jobs WHERE next_attempt <= ? ORDER BY next_attempt LIMIT 2',
            (now,)).fetchall()
        for row in rows:
            vid = row['video_id']
            vrow = _get_conn().execute(
                'SELECT file_path, subtitle_path FROM videos WHERE id = ?', (vid,)).fetchone()
            if not vrow or not vrow['file_path']:
                with _get_conn() as c:
                    c.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
                continue
            if vrow['subtitle_path']:
                with _get_conn() as c:
                    c.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
                continue
            path = DOWNLOADS_DIR / vrow['file_path']
            if not path.exists():
                with _get_conn() as c:
                    c.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
                continue
            rel = _fetch_auto_subtitles(row['url'], path, vid, attempts=1,
                                        enqueue_on_failure=False)
            if rel:
                with _get_conn() as c:
                    c.execute('UPDATE videos SET subtitle_path = ?, subtitle_checked = 1 '
                              'WHERE id = ?', (rel, vid))
                    c.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
                logger.info(f"  Backfilled subtitles for {vid}")
            else:
                err = _subtitle_last_error.pop(vid, '') or 'subtitle fetch failed'
                if '429' in err or 'too many requests' in err.lower():
                    # Rate limits are transient. Do not burn an attempt or mark
                    # the video as having no captions; retry much later.
                    with _get_conn() as c:
                        c.execute('UPDATE subtitle_jobs SET next_attempt=?, last_error=? '
                                  'WHERE video_id = ?',
                                  ((datetime.now(timezone.utc) + timedelta(hours=6)).isoformat(),
                                   'rate limited: ' + err[:200], vid))
                    continue
                attempts = int(row['attempts'] or 0) + 1
                with _get_conn() as c:
                    if attempts >= SUBTITLE_MAX_ATTEMPTS:
                        # No captions are available for this video. Remember that
                        # so the seeder does not retry it forever; the UI can
                        # still force a retry.
                        c.execute('UPDATE videos SET subtitle_checked = 1 WHERE id = ?', (vid,))
                        c.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
                    else:
                        next_at = (datetime.now(timezone.utc) +
                                   timedelta(seconds=retry_delay(attempts, base=900, cap=6 * 3600))
                                   ).isoformat()
                        c.execute('UPDATE subtitle_jobs SET attempts=?, next_attempt=?, '
                                  'last_error=? WHERE video_id = ?',
                                  (attempts, next_at, 'subtitle fetch failed', vid))
    finally:
        subtitle_running.release()


def _probe_media(path):
    """Return basic media facts, or None when the file is not playable."""
    try:
        result = subprocess.run(
            ['ffprobe', '-v', 'error', '-print_format', 'json',
             '-show_format', '-show_streams', str(path)],
            capture_output=True, timeout=25)
        if result.returncode != 0:
            return None
        data = json.loads(result.stdout.decode('utf-8', 'replace') or '{}')
        streams = data.get('streams') or []
        video = [s for s in streams if s.get('codec_type') == 'video']
        if not video:
            return None
        fmt = data.get('format') or {}
        duration = float(fmt.get('duration') or 0)
        size = int(fmt.get('size') or 0) or path.stat().st_size
        if duration <= 0 or size < 4096:
            return None
        return {
            'duration': duration,
            'size': size,
            'height': int(video[0].get('height') or 0),
            'width': int(video[0].get('width') or 0),
            'codec': video[0].get('codec_name') or '',
        }
    except Exception:
        return None


def _learn_codecs():
    """What kind of picture the files have that came before 4.1.3, or that were put here by hand. What can not be read is tried again after the next start."""
    conn = _get_conn()
    for vid, path in conn.execute("SELECT id, file_path FROM videos WHERE file_path != '' AND codec = ''").fetchall():
        found = _probe_media(DOWNLOADS_DIR / path)
        if found and found['codec']:
            with schema.step(conn):
                conn.execute("UPDATE videos SET codec = ? WHERE id = ? AND file_path = ? AND codec = ''", (found['codec'], vid, path))


def _quarantine_file(path):
    try:
        corrupt_dir = DOWNLOADS_DIR / '.corrupt'
        corrupt_dir.mkdir(parents=True, exist_ok=True)
        dest = corrupt_dir / f'{path.stem}-{int(time.time())}{path.suffix}'
        shutil.move(str(path), str(dest))
        return dest
    except Exception as e:
        logger.warning(f"Could not quarantine {path}: {e}")
        try:
            path.unlink()
        except Exception:
            pass
        return None


def _download(job):
    """Downloads one video; `job` is its row on the waiting list. Returns what came into the library, or None."""
    conn, vid = _get_conn(), job['video_id']
    channel = {'id': job['channel_id'], 'name': job['channel_name']}
    try:
        if is_cancelled(vid):
            return None
        takers = downloads.takers(conn, vid)
        for taker in takers:
            if not taker['wish']:
                downloads.cancel(conn, taker['person'], vid)  # they left its channel
        # Somebody may have asked for it by its link: then its channel comes first.
        wish = next((t['wish'] for t in sorted(takers, key=lambda t: t['channel'] == 'uncategorized') if t['wish']), None)
        if not wish:
            downloads.give_up(conn, vid)
            return None
        channel = wish
        wastebin.finish(conn, _files(), vid)  # nothing of an earlier file is in the way
        return _download_one(job, channel)
    except Exception as e:
        logger.exception(f"  Download of {vid} stopped")
        _try_later(job, channel, e)
        return None
    finally:
        remove_dl(vid)


def _download_one(job, channel):
    s, vid = server(), job['video_id']
    stub = {'id': vid, 'url': job['url'], 'title': job['title'], 'duration': job['duration'], 'thumbnail': job['thumbnail']}
    takers = _judge(job, stub)
    if not takers:
        return None
    quality = checking.best_quality([(t['wish'].get('quality') or t['settings'].get('quality', '720'), t['quality']) for t in takers if t['wish']], s['highest_quality'])
    judged = set()

    def match(info, *, incomplete=False):
        """yt-dlp asks this before it downloads. The list may not say how long a video is; the full details do."""
        if incomplete:
            return None
        if is_cancelled(vid):
            raise yt_dlp.utils.DownloadCancelled('Cancelled')
        if checking.for_members(info):
            log_activity(None, 'info', 'download', f"Skipped '{stub.get('title') or vid}': {checking.MEMBERS}", {'video_id': vid, 'channel_id': channel['id']})
            downloads.give_up(_get_conn(), vid, checking.MEMBERS)
            return checking.MEMBERS
        left = _judge(job, info, done=judged)
        judged.update(t['person'] for t in left)
        return None if left else 'nobody may have it'

    logger.info(f"Downloading: '{stub.get('title','')}'")
    log_activity(None, 'info', 'download', f"Starting '{stub.get('title') or vid}'",
                 {'video_id': vid, 'channel_id': channel.get('id', '')})
    _rate_limit(2.0)
    safe_ch = safe_folder(channel['name'])
    month_str = datetime.now(timezone.utc).strftime('%Y-%m')
    cdir = DOWNLOADS_DIR / safe_ch / month_str
    cdir.mkdir(parents=True, exist_ok=True)

    safe_title = _safe_filename(stub.get('title', ''))
    outtmpl = str(cdir / f'{safe_title} [{vid}].%(ext)s')

    codec_pref = str(s.get('codec_preference') or 'compatibility').lower()
    if codec_pref == 'efficiency':
        vcodec_sort = 'vcodec:av01,h265,h264'
    else:
        vcodec_sort = 'vcodec:h264,h265'
    if quality != 'best':
        sort = [f'res:{quality}', 'ext:mp4:m4a', vcodec_sort, 'acodec:m4a,aac']
    else:
        sort = ['res', 'ext:mp4:m4a', vcodec_sort, 'acodec:m4a,aac']

    sizes = {}
    opts = {
        **base_opts(),
        'format': 'bv*+ba/b/bv',
        'format_sort': sort,
        'outtmpl': outtmpl,
        'merge_output_format': 'mp4',
        'restrictfilenames': False,
        'progress_hooks': [make_progress_hook(vid, sizes)],
        'postprocessor_hooks': [make_postprocessor_hook(vid)],
        'postprocessors': [
            {'key': 'FFmpegVideoConvertor', 'preferedformat': 'mp4'},
            {'key': 'FFmpegMetadata', 'add_metadata': True},
        ],
        'parse_metadata': [f'{vid}:%(meta_youtube_id)s'],
        # Let yt-dlp ride out transient HTTP 403/429/network errors itself.
        'retries': 10,
        'fragment_retries': 10,
        'extractor_retries': 3,
        'file_access_retries': 3,
        'match_filter': match,
    }
    rate_kbps = int(channel.get('rate_limit_kbps') or s.get('download_rate_limit_kbps') or 0)
    if rate_kbps > 0:
        opts['ratelimit'] = rate_kbps * 1024

    captured = {}

    class Cap(yt_dlp.postprocessor.PostProcessor):
        def run(self, info):
            captured.update(info)
            return [], info

    class Sizes(yt_dlp.postprocessor.PostProcessor):
        def run(self, info):
            sizes.clear()
            sizes.update(stream_sizes(info))
            return [], info

    # The status "downloading" comes with the first bytes: until then YouTube is asked what there is.
    last_err = None
    for attempt in range(1, 4):
        if is_cancelled(vid):
            last_err = yt_dlp.utils.DownloadCancelled('Cancelled')
            break
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                ydl.add_post_processor(Cap(), when='pre_process')
                ydl.add_post_processor(Sizes(), when='before_dl')
                ydl.download([stub['url']])
            last_err = None
            # The integrity check and subtitle fetch still run after this.
            update_dl(vid, {'status': 'processing', 'progress': 100, 'speed': 0, 'eta': 0})
            break
        except yt_dlp.utils.DownloadCancelled as e:
            last_err = e
            break
        except Exception as e:
            last_err = e
            msg = str(e).lower()
            if is_permanent_error(e) or 'premieres in' in msg or 'will begin in' in msg:
                break
            if attempt < 3:
                wait = 20 * attempt
                logger.warning(f"  Download attempt {attempt}/3 failed for "
                               f"'{stub.get('title', vid)}': {e}; retrying in {wait}s")
                time.sleep(wait)

    if last_err is not None:
        if isinstance(last_err, yt_dlp.utils.DownloadCancelled):
            if _shutting_down.is_set():
                # Keep .part files for resume and put the job back in the queue.
                downloads.put_off(_get_conn(), vid, 'Interrupted by shutdown', count=False, seconds=60)
                log_activity(None, 'info', 'download',
                             f"Paused '{stub.get('title') or vid}' for shutdown",
                             {'video_id': vid, 'channel_id': channel.get('id', '')})
                return None
            for root, dirs, files in os.walk(str(DOWNLOADS_DIR / safe_ch)):
                for f in files:
                    if vid in f:
                        try: os.unlink(os.path.join(root, f))
                        except Exception: pass
            log_activity(None, 'info', 'download', f"Cancelled '{stub.get('title') or vid}'",
                         {'video_id': vid, 'channel_id': channel.get('id', '')})
            return None
        if is_permanent_error(last_err):
            _skip_unavailable(stub, channel, last_err)
            downloads.give_up(_get_conn(), vid)
            return None
        logger.error(f"Download error {stub['url']}: {last_err}")
        log_activity(None, 'error', 'download',
                     f"Download failed for '{stub.get('title') or vid}': {str(last_err)[:200]}",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        _try_later(job, channel, last_err)
        return None

    fp = None
    ch_base = DOWNLOADS_DIR / safe_ch
    for root, dirs, files in os.walk(str(ch_base)):
        for f in files:
            if vid in f and f.endswith('.mp4') and not HALF.search(f):
                full = Path(root) / f
                fp = str(full.relative_to(DOWNLOADS_DIR))
                break
        if fp:
            break

    if not fp and not library.wanted_by(_get_conn(), vid):
        return None  # skipped, and the log says why
    if not fp:
        logger.info(f"  No file produced for '{stub.get('title','')}' — skipped")
        log_activity(None, 'warning', 'download',
                     f"No file produced for '{stub.get('title') or vid}'",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        _refuse(vid, 'no file was produced (filtered or unavailable)')
        return None

    media_path = DOWNLOADS_DIR / fp
    media_probe = _probe_media(media_path)
    if s.get('verify_downloads', True) and not media_probe:
        logger.error(f"  Integrity check failed for '{stub.get('title','')}' ({fp})")
        log_activity(None, 'error', 'download',
                     f"Integrity check failed for '{stub.get('title') or vid}'",
                     {'video_id': vid, 'channel_id': channel.get('id', ''), 'path': fp})
        quarantined = _quarantine_file(media_path)
        _try_later(job, channel, f'integrity check failed (quarantined {quarantined.name if quarantined else "file"})')
        return None

    # Subtitles are fetched only after the video is safely on disk. YouTube
    # rate-limits its timedtext endpoint hard (HTTP 429), so this is
    # best-effort and must never fail the download itself.
    vtt_fp = None

    meta = captured or {}
    ud = meta.get('upload_date', '')
    if ud and len(ud) >= 6:
        correct_month = f"{ud[:4]}-{ud[4:6]}"
        if correct_month != month_str:
            correct_dir = DOWNLOADS_DIR / safe_ch / correct_month
            correct_dir.mkdir(parents=True, exist_ok=True)
            src = DOWNLOADS_DIR / fp
            dst = correct_dir / src.name
            try:
                src.rename(dst)
                fp = str(dst.relative_to(DOWNLOADS_DIR))
                logger.info(f"  Moved to {correct_month}/ folder")
            except Exception as e:
                logger.warning(f"  Could not move to correct month: {e}")

    _fix_ownership(DOWNLOADS_DIR / fp)
    # Local thumbnail, embedded as cover art. Best-effort: never fails the download.
    cover = 'failed:error'
    try:
        cover = _thumbnail_and_cover({'id': vid, 'file_path': fp,
                                      'thumbnail': meta.get('thumbnail') or stub.get('thumbnail', ''),
                                      'duration': meta.get('duration') or 0})
    except Exception as e:
        logger.warning(f"  Thumbnail step failed for {vid}: {e}")
    vtt_fp = _fetch_auto_subtitles(stub['url'], DOWNLOADS_DIR / fp, vid)
    if vtt_fp:
        _fix_ownership(DOWNLOADS_DIR / vtt_fp)
    try:
        _fix_ownership(cdir)
        _fix_ownership(DOWNLOADS_DIR / safe_ch)
    except Exception:
        pass

    vid_height = int((media_probe or {}).get('height') or 0)

    entry = {
        'id': vid,
        'title': meta.get('title', stub.get('title', '')),
        'description': meta.get('description', ''),
        'channel_id': channel['id'],
        'channel_name': (meta.get('uploader') or meta.get('channel') or channel['name'])
                        if channel['id'] == 'uncategorized' else channel['name'],
        'duration': meta.get('duration', 0),
        'upload_date': ud,
        'view_count': meta.get('view_count', 0),
        'like_count': meta.get('like_count', 0),
        'thumbnail': meta.get('thumbnail', ''),
        'file_path': fp,
        'downloaded_at': datetime.now(timezone.utc).isoformat(),
        'is_short': '/shorts/' in (stub.get('url') or ''),
        'height': vid_height,
        'codec': (media_probe or {}).get('codec') or '',
        'subtitle_path': vtt_fp,
        'size': _files().size({'file_path': fp, 'subtitle_path': vtt_fp}),
        'adult': (meta.get('age_limit') or 0) >= 18,
    }
    _judge(job, meta, done=judged)  # who came in meanwhile
    who = downloads.arrive(_get_conn(), entry)
    # Set explicitly: a re-download replaces the file, so an old mark is stale.
    _set_cover_embedded(vid, cover in ('embedded', 'already'))
    for person in who:
        try:
            _sort_in(person, vid)
        except Exception as e:
            logger.warning(f"  Rules failed for {vid}: {e}")
    if not who:  # cancelled at the last moment, or only someone is left who may not have it
        _tidy([vid])
        if is_cancelled(vid): log_activity(None, 'info', 'download', f"Cancelled '{entry['title'] or vid}'", {'video_id': vid, 'channel_id': channel.get('id', '')})
        return None
    for person in who:
        wish = following.channel(_get_conn(), person, library.line(_get_conn(), person, vid)['channel'])
        if wish and wish['notify']:
            messages.new_video(_get_conn(), person, entry, wish)
    messages.new_ones(_get_conn())
    logger.info(f"Done: {entry['title']} -> {fp}")
    log_activity(None, 'success', 'download', f"Downloaded '{entry['title']}'",
                 {'video_id': entry['id'], 'channel_id': channel.get('id', ''),
                  'path': fp, 'height': vid_height})
    return entry


workers = downloads.Workers(_next_download, _download)


def _record_channel_result(cid, error=''):
    """Update channel health and optionally auto-pause a repeatedly failing feed."""
    if cid == 'uncategorized':
        return
    try:
        s = server()
        after = int(s.get('auto_pause_after', 5) or 5) if s.get('auto_pause_failed_channels') else 0
        row = following.record(_get_conn(), cid, error, after)
        if not row:
            return
        if error:
            count = row['count']
            log_activity(None, 'warning', 'channel',
                         f"Channel check failed for '{row['name']}': {str(error)[:200]}",
                         {'channel_id': cid, 'error_count': count})
            if s.get('notify_channel_errors') and count in (3, 10, 25):
                messages.about_server(_get_conn(), 'channel_error', 'Channel check failing',
                                      f"{row['name']}: {str(error)[:200]}")
            if row['paused']:
                logger.warning(f"  Auto-paused '{row['name']}' after {count} consecutive errors")
                log_activity(None, 'error', 'channel',
                             f"Auto-paused '{row['name']}' after {count} failed checks",
                             {'channel_id': cid, 'error_count': count})
                messages.about_server(_get_conn(), 'channel_paused', 'Channel paused',
                                      f"{row['name']} was paused after {count} failed checks: {str(error)[:200]}")
        elif row['was_failing']:
            log_activity(None, 'success', 'channel', f"Channel recovered: '{row['name']}'",
                         {'channel_id': cid})
    except Exception as e:
        logger.warning(f"Could not record channel health for {cid}: {e}")


CHANNEL_CHECK_RETRY_MINUTES = 15
CHANNEL_CHECK_RETRY_ATTEMPTS = 2


def _schedule_channel_retry(channel_ids, attempt):
    """Retry transient channel-check failures without waiting for the full interval. Those of an earlier check that still wait come along, at the moment that was meant for them."""
    if _shutting_down.is_set() or not scheduler.running:
        return
    ids = sorted({str(cid) for cid in channel_ids if cid})
    if not ids or attempt < 1 or attempt > CHANNEL_CHECK_RETRY_ATTEMPTS:
        return
    delay = CHANNEL_CHECK_RETRY_MINUTES * attempt
    run_at = datetime.now(timezone.utc) + timedelta(minutes=delay)
    try:
        if waits := scheduler.get_job('chk-retry'):
            ids, attempt, run_at = sorted({*ids, *waits.args[1]}), min(attempt, waits.args[2]), min(run_at, waits.next_run_time)
            delay = max(1, round((run_at - datetime.now(timezone.utc)).total_seconds() / 60))
        scheduler.add_job(
            check_for_new_videos, 'date', run_date=run_at,
            args=[None, ids, attempt], id='chk-retry',
            replace_existing=True, misfire_grace_time=300,
        )
        logger.info(f"Scheduled retry for {len(ids)} failed channel(s) in {delay} min")
        log_activity(None, 'info', 'check',
                     f"Retrying {len(ids)} failed channel(s) in {delay} min",
                     {'channel_ids': ids, 'attempt': attempt})
    except Exception as e:
        logger.warning(f"Could not schedule channel check retry: {e}")


def _queue_pending_check(channel_id, person=None, of=None):
    with _pending_checks_lock:
        _pending_checks.add((channel_id, person, of))
    logger.info(f"Check already running; queued a check for {channel_id or ('all channels' if of is None else 'some channels')}")


def _run_pending_checks():
    with _pending_checks_lock:
        pending = set(_pending_checks)
        _pending_checks.clear()
    if not pending:
        return

    def _run():
        rest = pending
        if (None, None, None) in pending:
            check_for_new_videos()
            # That leaves out what somebody paused. Who asked for it by hand still gets it.
            done = {(ch['id'], f['person']) for ch in following.to_check(_get_conn()) for f in ch['followers']}
            rest = [p for p in pending if p[0] and p[:2] not in done]
        for cid, person, of in rest:
            check_for_new_videos(cid, person=person, of=of)
    threading.Thread(target=_run, daemon=True).start()


class _Looks:
    """What YouTube says of videos during one check. Each is asked at most once, also when several people need to know."""

    def __init__(self):
        self._answers = {}

    def one(self, stub, days):
        if not self._known(stub):
            answer = self._answers[stub['id']] = Future()
            try:
                answer.set_result(_look_up(stub))
            except Exception as e:
                answer.set_exception(e)
        return self._looked(stub, days)

    def all(self, stubs, days):
        new = [s for s in stubs if not self._known(s)]
        logger.info(f'  Pre-checking {len(new)} videos for age (max {days}d)...')
        pool = ThreadPoolExecutor(max_workers=2)
        for stub in new:
            self._answers[stub['id']] = pool.submit(_look_up, stub)
        pool.shutdown(wait=False)
        return [self._looked(s, days, 30) for s in stubs]

    def _known(self, stub):
        """Asked before, or the video is here."""
        if stub['id'] not in self._answers:
            age = _age((_is_there(stub['id']) or {}).get('upload_date'))
            if age is None:
                return False
            self._answers[stub['id']] = Future()
            self._answers[stub['id']].set_result((stub, age))
        return True

    def _looked(self, stub, days, seconds=None):
        try:
            found, age = self._answers[stub['id']].result(timeout=seconds)
        except Exception as e:
            logger.error(f"  Pre-check of {stub['id']} failed: {e!r}")
            return checking.Looked(stub, False, -1, (checking.NEVER if is_permanent_error(e) else '') + plain_error(e))
        return checking.Looked(found, age is not None and age <= days, -1 if age is None else age, '')


def check_for_new_videos(channel_id=None, retry_ids=None, retry_attempt=0, person=None, of=None):
    """Looks for new videos, once per channel for everybody who follows it and has not paused it.

    With `channel_id` only that one. When `person` asks for it, their own pause does not count.
    `of`: only the channels of this person.
    """
    if not check_running.acquire(blocking=False):
        if not retry_ids:
            _queue_pending_check(channel_id, person, of)
        return
    try:
        logger.info("Checking...")
        log_activity(None, 'info', 'check',
                     f'Channel check started for {channel_id}' if channel_id else 'Channel check started')
        known, looks, failed = {}, _Looks(), []
        for ch in following.to_check(_get_conn(), channel_id or None, person if channel_id else None, of):
            if retry_ids and ch['id'] not in retry_ids:
                continue
            try:
                went = _check_channel(ch, known, looks)
            except Exception as e:  # what went wrong with one keeps nobody from the others
                logger.exception(f"  The check of {ch['name']} went wrong")
                _record_channel_result(ch['id'], plain_error(e))
                went = 'failed'
            if went == 'failed':
                failed.append(ch['id'])
            elif went == 'new':
                time.sleep(3)
        if failed and not channel_id and retry_attempt < CHANNEL_CHECK_RETRY_ATTEMPTS:
            _schedule_channel_retry(failed, retry_attempt + 1)
        messages.new_ones(_get_conn())
        if not (channel_id or of or retry_ids):
            clockwork.done(_get_conn(), 'chk', datetime.now(timezone.utc))
        logger.info("Check done.")
        log_activity(None, 'info', 'check', 'Channel check finished')
    finally:
        check_running.release()
        _run_pending_checks()


def _look_soon(request_id):
    threading.Thread(target=_look_into, args=(request_id,), daemon=True).start()


def _look_into(request_id):
    """How much it takes what somebody asked for, for the admin who answers. What YouTube does not say stays unknown."""
    conn = _get_conn()
    q = asking.one(conn, request_id)
    s = people.settings(conn, q['who']['id'])
    most = checking.how_many({'download_mode': 'all', 'max_days_old': 0}, s, False)
    stubs, err = fetch_channel_videos(q['url'], most)

    def age_of(stub):
        try:
            return _look_up(stub)[1]
        except Exception as e:
            logger.warning(f"Could not look up how old {stub['id']} is: {e!r}")
    if not err:
        asking.learn(conn, request_id, {**checking.worth(stubs, s, age_of), 'newest': len(stubs) >= most})


def _follow_up(done):
    """What an answer to a question sets going."""
    for vid in done['taken']:
        _sort_in(done['person'], vid)
    if done['next'] == 'check':
        _start_check(done['subject'], done['person'])
    elif done['next'] == 'sort':
        _sort_in(done['person'], done['subject'])
    elif done['next'] == 'download':
        _wake()


def _start_check(cid, person):
    """Looks at one channel for who asks, or after the check that runs now."""
    threading.Thread(target=check_for_new_videos, args=(cid,), kwargs={'person': person}, daemon=True).start()


def _check_channel(ch, known, looks):
    """One channel for all its followers. `known`: per person what is not new to them, kept during a check. Returns 'failed', 'new' or ''."""
    conn, cid = _get_conn(), ch['id']
    if not ch['url']:
        _record_channel_result(cid, 'No URL configured')
        return ''
    # Repair legacy URLs (watch links, trailing /videos) so the feed
    # fetch does not 404 forever.
    url = normalize_channel_url(ch['url'])
    if url is None:
        url = (get_channel_info(ch['url']) or {}).get('url')
        logger.info(f"  Resolved video URL to channel: {url}")
    if url is None:
        _record_channel_result(cid, 'Not a channel URL (looks like a video link)')
        return ''
    if url != ch['url']:
        following.change(conn, ch['followers'][0]['person'], cid, {'url': url})
    for f in ch['followers']:
        f['settings'], f['has'] = people.settings(conn, f['person']), library.has_channel(conn, f['person'], cid)
        f['most'] = checking.how_many(f['wish'], f['settings'], f['has'])
    most = max(f['most'] for f in ch['followers'])
    stubs, err = fetch_channel_videos(url, most)
    shorts = [] if all(checking.skips_shorts(f['wish'], server()) for f in ch['followers']) else fetch_channel_shorts(url, most)
    if shorts:
        err = ''  # a channel with only Shorts has no page with videos
    _record_channel_result(cid, err)
    if err:
        return 'failed'
    if (not ch['thumbnail'] or ch['name'] == cid) and time.time() - _unknown.get(cid, 0) > 86400:
        _unknown[cid] = time.time()
        _get_to_know(ch, url)
    went = ''
    for f in ch['followers']:
        person, pages = f['person'], [page[:f['most']] for page in (stubs, [] if checking.skips_shorts(f['wish'], f['settings']) else shorts) if page] or [[]]
        if not following.channel(conn, person, cid):
            continue  # they left while YouTube was asked
        if person not in known:
            known[person] = library.known(conn, person)
        seen = known[person]
        # Each page by itself: neither says when something came, so together they have no order.
        choice = checking.together([checking.choose(f['wish'], mine, seen, f['settings'], f['has'], looks.one, looks.all) for mine in pages])
        mine = {s['id'] for page in pages for s in page}
        if mine - seen:
            went = 'new'
        seen.update(mine)
        logger.info(f"  {ch['name']}: {f['wish']['download_mode']}, {len(choice.take)} wanted")
        for stub, why in choice.never:
            _skip_unavailable(stub, ch, why)
            for others in known.values():
                others.add(stub['id'])
        for stub in choice.take:
            _take(person, stub, f)
        if choice.done:
            # Its videos are on the waiting list, so from now on the latest are enough.
            following.change(conn, person, cid, {'download_mode': 'latest'})
            logger.info(f"  Auto-switched '{ch['name']}' to 'latest' mode")
    _wake()
    return went


_unknown = {}  # when YouTube was last asked about a channel without a picture or a name: once a day is enough


def _get_to_know(ch, url):
    """How a channel looks, and how it is called when nobody knows: one out of a list that somebody read in. Before its videos come, whose folder has that name."""
    info = get_channel_info(url) or {}
    new = {k: info[k] for k in ('name', 'thumbnail', 'subscriber_count') if info.get(k) and (ch['name'] == ch['id'] if k == 'name' else not ch[k])}
    following.change(_get_conn(), ch['followers'][0]['person'], ch['id'], new)
    ch.update(new)


def _take(person, stub, f):
    """A check found this for someone. What is here already they have at once, when their limits allow it; no message then."""
    conn, wish, there = _get_conn(), f['wish'], _is_there(stub['id'])
    why = checking.refusal(there, wish, f['settings']) if there else ''
    if why:
        library.skip(conn, person, stub['id'], wish['id'], why)
    # A paused channel is only checked by hand; what is found then does not wait for it to be on.
    elif downloads.want(conn, person, stub, wish['id'], 0 if wish['enabled'] else 1) == 'active':
        _sort_in(person, stub['id'])


def fetch_video_metadata(vid):
    """Fetch current view_count, like_count, description from YouTube via yt-dlp (no download)."""
    url = f"https://www.youtube.com/watch?v={vid}"
    _rate_limit(2.0)
    try:
        def _fetch():
            with yt_dlp.YoutubeDL({**base_opts(), 'skip_download': True}) as ydl:
                return ydl.extract_info(url, download=False)
        info = _retry(_fetch, retries=2, delay=3, label=f'metadata({vid})')
        if info:
                return {
                    'view_count': int(info.get('view_count') or 0),
                    'like_count': int(info.get('like_count') or 0),
                    'description': info.get('description') or '',
                }
    except Exception as e:
        logger.error(f"Metadata fetch error for {vid}: {e}")
    return None


def refresh_all_metadata():
    """Weekly job: refresh view_count, like_count, description for videos updated fewer than 4 times."""
    if not metadata_refresh_running.acquire(blocking=False):
        logger.info("Metadata refresh already running — skipping")
        return
    try:
        rows = _get_conn().execute(
            "SELECT id, title FROM videos WHERE file_path != ''"
            ' AND COALESCE(metadata_updates, 0) < 4'
            ' ORDER BY COALESCE(metadata_updated_at, \'\') ASC'
        ).fetchall()

        logger.info(f"Metadata refresh: {len(rows)} videos eligible")
        updated = skipped = 0

        for row in rows:
            vid, title = row['id'], row['title']
            meta = fetch_video_metadata(vid)
            if meta:
                update_video_metadata_fields(vid, meta['view_count'], meta['like_count'], meta['description'])
                logger.info(f"  Metadata updated: '{title}' — {meta['view_count']:,} views")
                updated += 1
            else:
                logger.warning(f"  Metadata fetch failed: '{title}' ({vid})")
                skipped += 1

        logger.info(f"Metadata refresh done: {updated} updated, {skipped} failed")
    finally:
        metadata_refresh_running.release()


# ─── API ─────────────────────────────────────────────────────────────

@app.errorhandler(413)
def too_large(e):
    return jsonify({'error': f'File too large (max {MAX_UPLOAD_MB}MB)'}), 413


@app.errorhandler(BadRequest)
@app.errorhandler(UnsupportedMediaType)
@app.errorhandler(OverflowError)
@app.errorhandler(UnicodeEncodeError)
@app.errorhandler(sqlite3.ProgrammingError)
@app.errorhandler(OSError)
def cannot_be(e):
    """What was asked can not be read, or holds what no library can: a number without end, half a letter, a name as long as a page, a list where a text belongs."""
    if isinstance(e, sqlite3.ProgrammingError) and 'binding parameter' not in str(e) or isinstance(e, OSError) and e.errno != errno.ENAMETOOLONG:
        raise e
    return jsonify({'error': 'That can not be read.'}), e.code if isinstance(e, UnsupportedMediaType) else 400


@app.route('/api/channels', methods=['GET'])
@level('member')
def r_channels():
    channels = following.channels(_get_conn(), me())
    if request.args.get('latest') == '1':
        latest = feed.latest_uploads(_get_conn(), me())
        channels = [{**c, 'latest_upload': latest.get(c['id'], '')} for c in channels]
    return jsonify(channels)


def _channel_link(text):
    """The address somebody means with a handle or an address; '' when it is not one of YouTube."""
    if not re.match(r'^https?://', text, re.I):
        text = ('https://' if text.lower().startswith(('youtube.com', 'www.youtube.com', 'm.youtube.com')) else 'https://www.youtube.com/') + text
    try:
        host = urlparse(text).hostname
    except ValueError:
        return ''
    return text if host in ('youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com') else ''


def _channel_of(text):
    """The channel somebody means, as YouTube has it. None: there is none. NoAnswer: nobody knows."""
    info = get_channel_info(link, tell=True) if (link := _channel_link(text)) else None
    return info and {k: info.get(k) for k in ('id', 'name', 'url', 'thumbnail', 'subscriber_count')}


@app.route('/api/channels', methods=['POST'])
@level('member')
def r_add():
    d = _json_object(); url = str(d.get('url') or '').strip()
    if not url: return jsonify({'error': 'URL required'}), 400
    url = _channel_link(url)
    if not url:
        return jsonify({'error': 'Only YouTube URLs are supported'}), 400
    take, conn, s = d.get('take'), _get_conn(), get_settings()
    if take not in (None, 'there', 'new', 'older'):
        return jsonify({'error': 'Unknown choice'}), 400
    info = following.by_link(conn, url) if access.signing_in() else None
    if not (info and (take or library.ready(conn, me(), info['id'], s))):
        info = get_channel_info(url)
    if not info: return jsonify({'error': 'Could not fetch channel.'}), 400
    if following.channel(conn, me(), info['id']):
        return jsonify({'error': 'Already added'}), 409
    info = {k: info.get(k) for k in ('id', 'name', 'url', 'thumbnail', 'subscriber_count')}
    if access.asks() and not following.followers(conn, info['id']):  # also when some of its videos are still here
        return _ask('channel', info['id'], info)
    ready = library.ready(conn, me(), info['id'], s) if access.signing_in() else []
    if ready and not take:
        return jsonify({'error': 'Already on this server', 'there': len(ready), 'channel': sharing.on_the_card(info)}), 409
    info['download_mode'] = {'there': 'latest', 'new': 'latest', 'older': 'all'}.get(take) or d.get('download_mode', 'latest')
    try:
        info['max_days_old'] = max(0, int(d.get('max_days_old', 0) or 0))
    except (TypeError, ValueError):
        info['max_days_old'] = 0
    older = access.asks() and info['download_mode'] != 'latest'
    if not access.is_admin():
        info['download_mode'] = 'latest'
    info['enabled'], info['in_feed'] = True, d.get('in_feed') is not False
    with schema.step(conn):
        if not following.follow(conn, me(), info):
            return jsonify({'error': 'Already added'}), 409
        taken = library.take(conn, me(), info['id'], ready if take != 'new' else [])
        for vid in taken:
            _sort_in(me(), vid)
    _start_check(info['id'], me())
    if older:
        _ask('channel', info['id'], {**info, 'older': True})
    return jsonify({**info, **({'taken': len(taken)} if take else {}), **({'asked': True} if older else {})}), 201


@app.route('/api/channels/<cid>', methods=['PUT'])
@level('member')
def r_upd(cid):
    ch = following.channel(_get_conn(), me(), cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    updates = _body()
    if not access.is_admin():  # the rest is the same for everybody
        updates = {k: v for k, v in updates.items() if k in following.WISHES}
    if 'url' in updates:
        raw = str(updates.get('url') or '').strip()
        if raw:
            norm = normalize_channel_url(raw)
            if norm is None:
                return jsonify({'error': 'That is a video URL; enter the channel URL instead'}), 400
            updates['url'] = norm or raw
    if not access.is_admin() and 'max_video_duration' in updates and updates['max_video_duration'] != ch['max_video_duration']:
        return access.no(403, 'This is for admins.')
    if not access.sure() and any(updates[k] != ch[k] for k in following.FACTS if k in updates):
        return access.ask_again()
    try:
        more = not access.is_admin() and checking.reach({**ch, **updates}) > checking.reach(ch)
        if more and not access.asks():
            return access.no(403, 'Only an admin can have all videos of a channel.')
        older = more  # an admin looks at those first
        if older:
            updates = {k: v for k, v in updates.items() if k not in ('download_mode', 'max_days_old')}
        following.change(_get_conn(), me(), cid, updates)
    except (TypeError, ValueError) as e:
        return jsonify({'error': f'Invalid channel setting: {e}'}), 400
    updated = following.channel(_get_conn(), me(), cid)
    if 'max_video_duration' in updates:
        s = get_settings()
        if duration_limit_raised(effective_max_duration(ch, s), effective_max_duration(updated, s)):
            removed = unskip_too_long(me(), cid)
            if removed:
                logger.info(f"Raised the duration limit of '{updated['name']}'; "
                            f"re-queued {removed} previously skipped videos")
    if older:
        _ask('channel', cid, {**{k: ch[k] for k in ('name', 'url', 'thumbnail')}, 'older': True})
        return jsonify({**updated, 'asked': True}), 202
    return jsonify(updated)


@app.route('/api/channels/<cid>', methods=['DELETE'])
@level('member')
def r_del(cid):
    keep_files = request.args.get('keep_files', '').lower() in ('1', 'true', 'yes')
    remove_channel(me(), cid, keep_files)
    return jsonify({'ok': True})


def _feed_filters(given):
    """Which videos a feed request is about, from its address or its body."""
    def number(name):
        try:
            return int(given.get(name) or 0)
        except (TypeError, ValueError):
            return 0
    return {'flt': str(given.get('filter') or 'All'), 'q': str(given.get('q') or ''),
            'channel_id': given.get('channel_id') or None, 'within': str(given.get('list') or ''),
            'day': given.get('day') or None, 'tz': max(-840, min(840, number('tz'))),
            'new_days': int(get_settings().get('new_badge_days', 2))}


@app.route('/api/feed', methods=['GET'])
@level('member')
def r_feed():
    """A list of videos as light cards, filtered and sorted over the whole library."""
    try:
        return jsonify(feed.feed_page(
            _get_conn(), me(), **_feed_filters(request.args),
            sort=request.args.get('sort', 'date'),
            watched=request.args.get('watched', '1') != '0',
            ghosts=request.args.get('ghosts', '1') != '0', films=_cinema(),
            page=max(1, _qint('page', 1)),
            per_page=max(1, min(200, _qint('per_page', 100)))))
    except ValueError as e:
        return jsonify({'error': str(e)}), 400


@app.route('/api/feed/watched', methods=['POST'])
@level('member')
def r_feed_watched():
    """Marks everything a feed request covers as watched."""
    given = request.get_json(silent=True)
    if not isinstance(given, dict):  # never "everything" by mistake
        return jsonify({'error': 'Say which videos'}), 400
    try:
        return jsonify({'marked': feed.mark_watched(_get_conn(), me(), **_feed_filters(given))})
    except ValueError as e:
        return jsonify({'error': str(e)}), 400


@app.route('/api/watch/<vid>', methods=['GET'])
@level('member')
def r_watch(vid):
    v = feed.video_page(_get_conn(), me(), vid, int(get_settings().get('new_badge_days', 2)))
    if v and v['file_path'] and g.device:  # for a TV, which plays by itself and has no cookie
        v['pass'] = signing.make_pass(g.device, me(), vid, signing.now())
    return jsonify(v) if v else (jsonify({'error': 'This video is not in your library.'}), 404)


@app.route('/api/changes', methods=['GET'])
@level('member')
def r_changes():
    """One cheap request that tells the page which lists to load again."""
    conn, s = _get_conn(), get_settings()
    if access.signing_in():
        s['mine_at_most'] = people.highest(conn, me())  # an admin can change that for one person
    changes = {'topics': feed.signatures(conn, me(), s), 'counts': feed.counts(conn, me(), int(s.get('new_badge_days', 2))), 'downloads': _on_the_way(me())[0]}
    if access.signing_in():
        changes['topics'].update(me=mine.signature(), asked=asking.signature(conn, me()) + wishes.signature(conn, me(), kids.now()))
        changes['together'] = together.invited(conn, me())
        changes['coming'] = [{'child': child, **d} for child in kids.children_of(conn, me()) for d in _coming(child)]
        changes['counts'].update(requests=asking.how_many(conn) if access.is_admin() else 0, wishes=wishes.count(conn, me(), kids.now()))
    return jsonify(changes)


def _subtitle_tracks(video):
    """All '<video>.<lang>.vtt' files next to a video, default track first."""
    if not video or not video.get('file_path'):
        return []
    video_path = DOWNLOADS_DIR / video['file_path']
    stem = video_path.with_suffix('').name
    folder = video_path.parent
    if not folder.is_dir():
        return []
    default_name = Path(video.get('subtitle_path') or '').name
    tracks = []
    for p in sorted(folder.iterdir()):
        lang = subtitle_lang(stem, p.name)
        if lang is None or not p.is_file():
            continue
        tracks.append({'lang': lang or 'und', 'file': p.name, 'default': p.name == default_name})
    tracks.sort(key=lambda t: (not t['default'], t['lang']))
    return tracks


@app.route('/api/videos/<vid>/subtitles', methods=['GET'])
@level('member')
def r_subtitle_tracks(vid):
    tracks = _subtitle_tracks(get_video(vid))
    return jsonify([{'lang': t['lang'], 'default': t['default'],
                     'url': f'/api/videos/{vid}/subtitles/{t["lang"]}'} for t in tracks])


@app.route('/api/videos/<vid>/subtitles/<lang>', methods=['GET'])
@level('member')
def r_subtitle_track(vid, lang):
    return _subtitle(get_video(vid), lang)


def _subtitle(video, lang):
    for t in _subtitle_tracks(video):
        if t['lang'] == lang:
            folder = (DOWNLOADS_DIR / video['file_path']).parent.resolve()
            if not folder.is_relative_to(DOWNLOADS_DIR.resolve()):
                break
            calm = subtitles.readable((folder / t['file']).read_text(encoding='utf-8', errors='replace'))
            if calm is None:
                return send_from_directory(str(folder), t['file'], mimetype='text/vtt')
            r = Response(calm, mimetype='text/vtt')
            r.add_etag()  # another one than that of the file, or a browser would keep what it had
            r.cache_control.no_cache = True
            return r.make_conditional(request)
    return '', 404


@app.route('/api/videos/<vid>/subtitles', methods=['POST'])
@level('admin')
def r_subtitle_upload(vid):
    video = get_video(vid)
    if not video or not video.get('file_path'):
        return jsonify({'error': 'Video not found'}), 404
    upload = request.files.get('file')
    if upload is None:
        return jsonify({'error': 'No subtitle file provided'}), 400
    raw = upload.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        return jsonify({'error': 'Subtitle file is too large (max 2 MB)'}), 413
    text = filmfile.read(raw).strip()
    if not text:
        return jsonify({'error': 'Subtitle file is empty'}), 400
    name = (upload.filename or '').lower()
    if name.endswith('.srt'):
        said = filmfile.lines(raw)
        if not said:
            return jsonify({'error': 'There are no subtitles in this file'}), 400
        text = filmfile.vtt(said)
    elif name.endswith('.vtt'):
        if not text.lstrip().startswith('WEBVTT'):
            text = 'WEBVTT\n\n' + text
    else:
        return jsonify({'error': 'Upload a .srt or .vtt file'}), 400
    lang = str(request.form.get('lang') or 'en').strip()[:16] or 'en'
    lang = ''.join(c for c in lang if c.isalnum() or c in '-_') or 'en'
    video_path = DOWNLOADS_DIR / video['file_path']
    if not video_path.exists():
        return jsonify({'error': 'Video file is missing'}), 404
    dest = video_path.with_suffix('').with_name(video_path.with_suffix('').name + f'.{lang}.vtt')
    try:
        dest.write_text(text, encoding='utf-8')
        _fix_ownership(dest)
    except Exception as e:
        return jsonify({'error': f'Could not save subtitles: {e}'}), 500
    rel = str(dest.relative_to(DOWNLOADS_DIR))
    # Only take over as the default track when there is no working default
    # yet, or this is the preferred language; an extra language must not
    # replace e.g. the English track the player opens with.
    s = get_settings()
    preferred = (s.get('subtitle_lang') or
                 (s.get('subtitle_langs') or 'en').split(',')[0]).strip().lower()
    current = video.get('subtitle_path') or ''
    current_ok = bool(current) and (DOWNLOADS_DIR / current).is_file()
    make_default = (not current_ok or current == rel
                    or lang.lower() == preferred
                    or lang.lower().split('-')[0] == preferred.split('-')[0])
    with _get_conn() as conn:
        if make_default:
            conn.execute('UPDATE videos SET subtitle_path=?, subtitle_checked=1 WHERE id=?',
                         (rel, vid))
        else:
            conn.execute('UPDATE videos SET subtitle_checked=1 WHERE id=?', (vid,))
        conn.execute('DELETE FROM subtitle_jobs WHERE video_id = ?', (vid,))
    log_activity(None, 'success', 'subtitle', f"Uploaded subtitles for '{video['title']}'",
                 {'video_id': vid, 'path': rel})
    return jsonify({'ok': True, 'subtitle_path': rel, 'default': make_default})


@app.route('/api/downloads/<vid>/cancel', methods=['POST'])
@level('member')
def r_cancel(vid):
    return jsonify({'ok': True}) if _cancel(me(), {vid}) else (jsonify({'error': 'Not found'}), 404)


@app.route('/api/downloads/cancel-all', methods=['POST'])
@level('member')
def r_cancel_all():
    _cancel(me())
    return jsonify({'ok': True})


@app.route('/api/downloads/pause', methods=['POST'])
@level('admin')
def r_downloads_pause():
    people.save_server(_get_conn(), {'downloads_paused': True}); _wake()
    log_activity(None, 'info', 'download', 'Downloads paused from the web UI')
    return jsonify({'ok': True, 'paused': True})


@app.route('/api/downloads/resume', methods=['POST'])
@level('admin')
def r_downloads_resume():
    people.save_server(_get_conn(), {'downloads_paused': False}); _wake()
    log_activity(None, 'info', 'download', 'Downloads resumed from the web UI')
    return jsonify({'ok': True, 'paused': False})


@app.route('/api/downloads/queue', methods=['GET'])
@level('member')
def r_dl_queue():
    s, rows = get_settings(), _on_the_way(me())[1]
    return jsonify({
        'queue': rows,
        'count': len(rows),
        'max_attempts': downloads.TRIES,
        'paused': bool(s.get('downloads_paused')),
        'quiet_hours_enabled': bool(s.get('quiet_hours_enabled')),
        'quiet_hours_active': _quiet_hours_active(s),
        'rate_limit_kbps': int(s.get('download_rate_limit_kbps') or 0),
    })


@app.route('/api/downloads/queue/<vid>/priority', methods=['PUT'])
@level('member')
def r_dl_queue_priority(vid):
    try:
        priority = max(0, min(100, int(_body().get('priority', 0))))
    except Exception:
        return jsonify({'error': 'Invalid priority'}), 400
    if not downloads.prioritise(_get_conn(), me(), vid, priority):
        return jsonify({'error': 'Not found'}), 404
    _wake()
    return jsonify({'ok': True, 'priority': priority})


@app.route('/api/downloads/queue/<vid>/run', methods=['POST'])
@level('member')
def r_dl_queue_run(vid):
    with downloads_lock:
        if vid in active_downloads:
            return jsonify({'error': 'Already downloading'}), 409
    if not downloads.hurry(_get_conn(), me(), vid):
        return jsonify({'error': 'Not found'}), 404
    _wake()
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/<vid>/retry', methods=['POST'])
@level('member')
def r_dl_queue_retry(vid):
    with downloads_lock:
        if vid in active_downloads:
            return jsonify({'error': 'Already downloading'}), 409
    if not downloads.hurry(_get_conn(), me(), vid, again=True):
        return jsonify({'error': 'Not found'}), 404
    _wake()
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/<vid>', methods=['DELETE'])
@level('member')
def r_dl_queue_remove(vid):
    if not _cancel(me(), {vid}):  # one that failed before is not on its way
        downloads.cancel(_get_conn(), me(), vid)
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/retry-all', methods=['POST'])
@level('member')
def r_dl_queue_retry_all():
    n = downloads.retry_all(_get_conn(), me())
    _wake()
    return jsonify({'ok': True, 'queued': n})


@app.route('/api/subtitles/missing', methods=['GET'])
@level('admin')
def r_missing_subtitles():
    limit = max(1, min(200, _qint('limit', 50)))
    rows = _get_conn().execute(
        f"SELECT id, title, channel_id, channel_name, file_path, subtitle_checked FROM {library.MINE} "
        "WHERE file_path != '' AND (subtitle_path IS NULL OR subtitle_path = '') "
        'ORDER BY downloaded_at DESC LIMIT :limit', {'person': me(), 'limit': limit}).fetchall()
    jobs = {r['video_id']: dict(r) for r in _get_conn().execute('SELECT * FROM subtitle_jobs')}
    out = []
    for r in rows:
        d = dict(r)
        d['job'] = jobs.get(r['id'])
        out.append(d)
    return jsonify(out)


@app.route('/api/subtitles/<vid>/retry', methods=['POST'])
@level('admin')
def r_subtitle_retry(vid):
    v = get_video(vid)
    if not v:
        return jsonify({'error': 'Not found'}), 404
    conn = _get_conn()
    now = datetime.now(timezone.utc).isoformat()
    _subtitle_last_error.pop(vid, None)
    with conn:
        conn.execute('UPDATE videos SET subtitle_checked = 0 WHERE id = ?', (vid,))
        conn.execute(
            'INSERT INTO subtitle_jobs (video_id, url, attempts, next_attempt, last_error, created_at) '
            'VALUES (?,?,0,?,?,?) ON CONFLICT(video_id) DO UPDATE SET attempts=0, '
            "next_attempt=excluded.next_attempt, last_error=''",
            (vid, f'https://www.youtube.com/watch?v={vid}', now, '', now))
    threading.Thread(target=process_subtitle_jobs, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/skipped/details', methods=['GET'])
@level('member')
def r_skipped_details():
    return jsonify(library.skipped(_get_conn(), me()))


@app.route('/api/skipped/<vid>', methods=['DELETE'])
@level('member')
def r_unskip(vid):
    library.unskip(_get_conn(), me(), vid=vid)
    return jsonify({'ok': True})


def _of_whom():
    sent = request.get_json(silent=True)
    return sent.get('of', '') if isinstance(sent, dict) else ''


@app.route('/api/skipped/unskip-duration', methods=['POST'])
@level('member')
def r_unskip_duration():
    n = library.unskip(_get_conn(), me(), reason='longer than', of=_of_whom())
    return jsonify({'ok': True, 'removed': n})


@app.route('/api/skipped/clear', methods=['POST'])
@level('member')
def r_clear_skipped():
    n = library.unskip(_get_conn(), me(), of=_of_whom())
    return jsonify({'ok': True, 'removed': n})


def _ask(kind, subject, facts):
    """Somebody who asks first wants this: the admins say whether."""
    request_id = asking.ask(_get_conn(), me(), kind, subject, facts)
    if request_id:
        messages.question(_get_conn(), me(), kind, facts)
        if kind == 'channel':
            _look_soon(request_id)
    return jsonify({'asked': True, 'name': facts.get('name') or subject}), 202


def _no_lists():
    return access.no(403, 'Importing lists is not possible for you: an admin looks at what you add first.') if access.asks() else None


def _get(vid, cid, stub=None):
    """Who asks wants this video now, also when they deleted it before.

    Returns 'there' when it was here already, for they have it at once; 'wanted';
    or the answer to send when an admin has to say yes first.
    """
    conn, there = _get_conn(), _is_there(vid)
    stub = {'id': vid} if there else stub or fetch_video_stub(vid)
    if not there and access.asks() and not library.wanted_by(conn, vid):
        return _ask('video', vid, {'name': stub.get('title') or vid, 'channel': cid, **{k: stub.get(k) for k in ('duration', 'thumbnail', 'url')}})
    wanted = downloads.want(conn, me(), stub, cid, downloads.BY_HAND) == 'wanted'
    if not wanted:
        _sort_in(me(), vid)
    _wake()
    return 'wanted' if wanted else 'there'


def _is_there(vid):
    facts = library.facts(_get_conn(), vid)
    return facts if facts and facts['file_path'] else None


@app.route('/api/downloads/oneoff', methods=['POST'])
@level('member')
def r_oneoff():
    import re
    url = _text(_body(), 'url')
    if not url:
        return jsonify({'error': 'URL required'}), 400
    m = (re.search(r'[?&]v=([A-Za-z0-9_-]+)', url)
         or re.search(r'youtu\.be/([A-Za-z0-9_-]+)', url)
         or re.search(r'/shorts/([A-Za-z0-9_-]+)', url))
    if not m:
        return jsonify({'error': 'Could not extract video ID from URL'}), 400
    vid_id = m.group(1)

    # Already in the library or downloading: queuing it again would download
    # a second copy and overwrite the active download entry.
    existing = get_video(vid_id)
    if existing and not existing.get('ghost'):
        return jsonify({'error': 'This video is already in your library',
                        'video_id': vid_id}), 409
    if any(d['id'] == vid_id for d in _on_the_way(me())[0]):
        return jsonify({'error': 'This video is already downloading',
                        'video_id': vid_id}), 409

    s = get_settings()
    # Fetch metadata up front so the duration limit (and the title/thumbnail)
    # apply to one-off downloads too. Previously the stub had no duration, so
    # the limit was silently bypassed on this path.
    stub = _is_there(vid_id) or _seen.get(vid_id) or fetch_video_stub(vid_id, url)
    max_dur = int(s.get('max_video_duration', 60) or 0)
    dur = int(stub.get('duration') or 0)
    if max_dur > 0 and dur > max_dur * 60:
        logger.info(f"  SKIP (>{max_dur}min): '{stub.get('title', vid_id)}' ({dur // 60}min)")
        return jsonify({
            'error': f"Video is {dur // 60} min long; the limit is {max_dur} min"
        }), 400

    got = _get(vid_id, following.singles(_get_conn(), me())['id'], stub)
    if got not in ('there', 'wanted'):
        return got
    return jsonify({'ok': True, 'video_id': vid_id, 'title': stub.get('title', vid_id), **({'there': True} if got == 'there' else {})})


@app.route('/api/export', methods=['GET'])
@level('admin', key=True)
def r_export():
    data = {
        'version': 1,
        'exported_at': datetime.now(timezone.utc).isoformat(),
        'channels': [c for c in following.channels(_get_conn(), me()) if c['id'] != 'uncategorized'],
        'settings': get_settings(),
        'watch_progress': watching.times(_get_conn(), me()),
    }
    date_str = datetime.now().strftime('%Y-%m-%d')
    from flask import Response
    return Response(
        json.dumps(data, indent=2),
        mimetype='application/json',
        headers={'Content-Disposition': f'attachment; filename=untube-export-{date_str}.json'},
    )


@app.route('/api/import', methods=['POST'])
@level('admin')
def r_import():
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    try:
        data = json.loads(request.files['file'].read())
    except Exception:
        return jsonify({'error': 'Invalid JSON'}), 400
    if not isinstance(data, dict) or data.get('version') != 1:
        return jsonify({'error': 'Unsupported backup version'}), 400
    channels, times = data.get('channels') or [], data.get('watch_progress') or {}
    if not (isinstance(channels, list) and all(isinstance(c, dict) for c in channels) and isinstance(times, dict) and all(isinstance(t, (int, float)) and abs(t) < 1e9 for t in times.values())):
        return jsonify({'error': 'That can not be read.'}), 400
    imported_channels = 0
    for ch in channels:
        if ch.get('id') and following.follow(_get_conn(), me(), ch):
            imported_channels += 1
    if isinstance(data.get('settings'), dict):
        # Same validation as the settings page (an unchecked update allowed
        # e.g. an absolute cookie_file path), applied right away.
        try:
            save_settings(_apply_settings(data['settings'], get_settings(), other=True))
        except (TypeError, ValueError) as e:
            return jsonify({'error': f'Invalid setting in backup: {e}'}), 400
    imported_wp = watching.import_times(_get_conn(), me(), times)
    return jsonify({'ok': True, 'imported_channels': imported_channels, 'imported_watch_progress': imported_wp})


@app.route('/api/import/opml', methods=['POST'])
@level('member')
def r_import_opml():
    if refused := _no_lists():
        return refused
    import xml.etree.ElementTree as ET
    import re
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    try:
        raw = request.files['file'].read().decode('utf-8')
        root = ET.fromstring(raw)
    except Exception:
        return jsonify({'error': 'Invalid OPML/XML'}), 400
    channel_ids = set()
    for outline in root.iter('outline'):
        xml_url = outline.get('xmlUrl', '')
        m = re.search(r'channel_id=([A-Za-z0-9_-]+)', xml_url)
        if m:
            channel_ids.add(m.group(1))
            continue
        html_url = outline.get('htmlUrl', '')
        m2 = re.search(r'channel/([A-Za-z0-9_-]+)', html_url)
        if m2:
            channel_ids.add(m2.group(1))
    imported = 0
    skipped = 0
    for cid in channel_ids:
        name = cid
        for outline in root.iter('outline'):
            xml_url = outline.get('xmlUrl', '')
            m = re.search(r'channel_id=([A-Za-z0-9_-]+)', xml_url)
            if m and m.group(1) == cid:
                name = outline.get('text', '') or outline.get('title', '') or cid
                break
        if following.follow(_get_conn(), me(), {'id': cid, 'name': name, 'url': f'https://www.youtube.com/channel/{cid}'}):
            imported += 1
        else:
            skipped += 1
    return jsonify({'ok': True, 'imported': imported, 'skipped': skipped, 'total_found': len(channel_ids)})


@app.route('/api/progress/<vid>', methods=['PUT'])
@level('member')
def r_wp_set(vid):
    try:
        t = float(_json_object().get('time', 0) or 0)
    except (TypeError, ValueError):
        return jsonify({'error': 'time must be a number'}), 400
    if t != t or t in (float('inf'), float('-inf')):
        return jsonify({'error': 'time must be a number'}), 400
    watching.set_time(_get_conn(), me(), vid, t)
    return jsonify({'ok': True})


@app.route('/api/seen', methods=['POST'])
@level('member')
def r_seen_post():
    body = request.get_json(silent=True)
    ids = body if isinstance(body, list) else [(body or {}).get('video_id') if isinstance(body, dict) else None]
    watching.saw(_get_conn(), me(), *[str(i) for i in ids if i])
    return jsonify({'ok': True})


def _has_valid_api_key():
    return not API_KEY or access.signing_in() or access.key_fits(API_KEY)


@app.route('/api/settings', methods=['GET'])
@level('member')
def r_settings():
    speaking.heard(_get_conn(), me(), request.accept_languages.values())
    if access.signing_in():
        return jsonify(_own_settings())
    s = get_settings()
    if not _has_valid_api_key():
        # Without the key nothing can be changed anyway, so hide the URLs.
        # The flag tells the save route to ignore these fields if a client
        # sends the masked object back after the key is entered.
        for k in settings.SECRET:
            if s.get(k):
                s[k] = ''
        s['secrets_hidden'] = True
    return jsonify({**s, **_shelves()})


def _shelves():
    """For the menu while nobody signs in; otherwise `/api/me` says it."""
    return {'films': True, 'shelves': filmlist.places(_get_conn())} if films.there() else {}


def _cinema():
    """Whether who asks sees films and series."""
    return people.sees_films(_get_conn(), me()) and films.there()


def _own_settings():
    """Once people sign in: one's own, and what a page needs to know of the server."""
    s = get_settings()
    return {**people.split(s)[1], 'highest_quality': people.highest(_get_conn(), me()), **{k: s[k] for k in ('downloads_paused', 'quiet_hours_end', 'bin_days', 'skip_shorts', 'max_video_duration', 'together_links')}}


@app.route('/api/settings', methods=['PUT'])
@level('member')
def r_upd_settings():
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        return jsonify({'error': 'JSON object required'}), 400
    if access.signing_in():
        d = people.split(d)[1]  # the server's have a page of their own
        if not access.is_admin():
            d.pop('ntfy_url', None)  # the server opens it
    try:
        s = _apply_settings(d, get_settings())
    except (TypeError, ValueError) as e:
        return jsonify({'error': f'Invalid setting value: {e}'}), 400
    save_settings(s, server=not access.signing_in())
    return jsonify(_own_settings() if access.signing_in() else {**s, **_shelves()})


@app.route('/api/me/network', methods=['PUT'])
@level('member')
def r_call_network():
    """Whether the network of now is Wi-Fi, for a device that can not tell. Every answer says what it counts as."""
    d = request.get_json(silent=True)
    if not isinstance(d, dict) or not isinstance(d.get('wifi'), bool):
        return jsonify({'error': 'Say whether it is Wi-Fi.'}), 400
    address = access.address()
    if address:
        network.call(_get_conn(), me(), address, d['wifi'])
    return jsonify({'ok': True})


def _apply_settings(d, s, other=False):
    """The settings `s` with those of `d`. What they change right away happens here. `other`: they may come from another server."""
    new = settings.checked(d, s)
    if 'pieces_folder' in d:
        _move_pieces(new, s.get('pieces_folder', ''), other)
    if new.get('convert_with', 'auto') != s.get('convert_with', 'auto'):
        filmstream.begin_with(new['convert_with'])
        conversions.begin_anew()
    if 'check_interval' in d:
        reschedule(new['check_interval'])
    # A higher limit (or none) should re-allow videos that were only skipped
    # for being too long; the next check picks them up.
    if 'max_video_duration' in d and duration_limit_raised(int(s.get('max_video_duration', 60) or 0), new['max_video_duration']):
        removed = sum(unskip_too_long(person) for person in people.everyone(_get_conn()))
        if removed:
            logger.info(f"Raised duration limit; re-queued {removed} previously skipped videos")
    return new


def _video_pieces():
    return pieces.root(_get_conn(), DATA_DIR) / 'videos'


def _move_pieces(new, before, other):
    """Another folder for what is converted. Who watches at this moment goes on there."""
    try:
        new['pieces_folder'] = pieces.checked(new['pieces_folder'], [DOWNLOADS_DIR, '/media'])
    except ValueError:
        if not other:
            raise
        new['pieces_folder'] = before
    if new['pieces_folder'] != before:
        old = pieces.root(_get_conn(), DATA_DIR)
        conversions.stop_all()
        filmstream.stop_all()
        shutil.rmtree(old, ignore_errors=True)


def _change_server(d):
    """New settings of the server, from an admin page."""
    new = _apply_settings(d, server())
    people.save_server(_get_conn(), {k: new[k] for k in d if k in new})
    _wake()


# ─── Cookies ─────────────────────────────────────────────────────────

@app.route('/api/settings/cookies', methods=['GET'])
@level('admin')
def r_cookies_status():
    p = _cookie_path()
    present = False
    size = 0
    updated = ''
    try:
        if p.exists() and p.stat().st_size > 0:
            present = True
            size = p.stat().st_size
            updated = datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).isoformat()
    except Exception:
        pass
    return jsonify({'present': present, 'size': size, 'updated_at': updated,
                    'name': p.name})


@app.route('/api/settings/cookies', methods=['POST'])
@level('admin')
def r_cookies_upload():
    f = request.files.get('file')
    if f is None:
        return jsonify({'error': 'No file provided'}), 400
    max_bytes = 3 * 1024 * 1024
    raw = f.read(max_bytes + 1)
    if len(raw) > max_bytes:
        return jsonify({'error': 'Cookies file is too large (max 3 MB)'}), 413
    text = raw.decode('utf-8', 'replace').strip()
    if not text:
        return jsonify({'error': 'Cookies file is empty'}), 400
    looks_netscape = ('\t' in text and ('youtube.com' in text or '.youtube.com' in text
                                        or 'YOUTUBE' in text)) or 'netscape' in text.lower()
    if not looks_netscape:
        return jsonify({'error': 'This does not look like a Netscape cookies.txt export'}), 400
    p = _cookie_path()
    try:
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(p.name + '.tmp')
        tmp.write_bytes(raw)
        os.chmod(tmp, 0o600)
        tmp.replace(p)
        os.chmod(p, 0o600)
    except Exception as e:
        return jsonify({'error': f'Could not save cookies: {e}'}), 500
    logger.info('Cookies file updated from the web UI')
    log_activity(None, 'success', 'settings', 'Cookies file uploaded', {'size': len(raw)})
    return jsonify({'ok': True, 'size': len(raw)})


@app.route('/api/settings/cookies', methods=['DELETE'])
@level('admin')
def r_cookies_delete():
    p = _cookie_path()
    try:
        if p.exists():
            p.unlink()
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    log_activity(None, 'info', 'settings', 'Cookies file removed')
    return jsonify({'ok': True})


# ─── Storage, cleanup and backups ────────────────────────────────────

def _disk(media):
    """The disk with the downloads, and when it is full if this many bytes of videos came at an even pace."""
    try:
        usage = shutil.disk_usage(str(DOWNLOADS_DIR))
        total, used, free = usage.total, usage.used, usage.free
    except Exception:
        total = used = free = 0
    days_until_full = None
    try:
        oldest = _get_conn().execute("SELECT MIN(downloaded_at) FROM videos WHERE file_path != '' AND downloaded_at != ''").fetchone()[0]
        if oldest and media > 0:
            age_days = max(1, (datetime.now(timezone.utc) - datetime.fromisoformat(oldest.replace('Z', '+00:00'))).days)
            days_until_full = round(free / (media / age_days))
    except Exception:
        pass
    return {'free': free, 'total': total, 'used': used, 'days_until_full': days_until_full}


def _by_folder():
    """How many bytes the files in each folder with downloads take. One that goes away while UnTube counts, as when a download is ready, counts for nothing."""
    def weight(folder):
        total = 0
        for at, _, names in os.walk(folder):
            for name in names:
                try:
                    total += os.stat(os.path.join(at, name)).st_size
                except OSError:
                    pass
        return total
    try:
        return {folder.name: weight(folder) for folder in DOWNLOADS_DIR.iterdir() if folder.is_dir()}
    except OSError:  # it is not there, or UnTube may not read it: the disk itself still has something to say
        return {}


@app.route('/api/storage/status', methods=['GET'])
@level('admin')
def r_storage_status():
    s = get_settings()
    media_bytes = sum(_by_folder().values())
    disk = _disk(media_bytes)
    total, used, free = disk['total'], disk['used'], disk['free']
    return jsonify({
        'total_gb': round(total / 1024 ** 3, 2),
        'used_gb': round(used / 1024 ** 3, 2),
        'free_gb': round(free / 1024 ** 3, 2),
        'used_pct': round((used / total * 100) if total else 0, 1),
        'media_gb': round(media_bytes / 1024 ** 3, 2),
        'min_free_gb': float(s.get('min_free_gb') or 0),
        'days_until_full': disk['days_until_full'],
        'puid': PUID, 'pgid': PGID,
        'pieces': pieces.state(_get_conn(), DATA_DIR),
    })


@app.route('/api/storage/retention', methods=['POST'])
@level('admin')
def r_storage_retention():
    _enforce_channel_retention()
    log_activity(None, 'info', 'storage', 'Per-channel retention enforced manually')
    return jsonify({'ok': True})


def _extract_video_id_from_name(name):
    import re
    m = re.findall(r'\[([A-Za-z0-9_-]{11})\]', name)
    return m[-1] if m else None


def _scan_cleanup_candidates():
    s = server()
    stale_days = int(s.get('stale_part_days', 14) or 0)
    cutoff = time.time() - stale_days * 86400
    parts = []
    orphans = []
    try:
        referenced = {r[0] for r in _get_conn().execute('SELECT id FROM videos UNION SELECT video_id FROM downloads')}
        for f in DOWNLOADS_DIR.rglob('*'):
            if not f.is_file():
                continue
            if f.name.endswith('.part'):
                if stale_days and f.stat().st_mtime < cutoff:
                    parts.append({'path': str(f.relative_to(DOWNLOADS_DIR)),
                                  'size': f.stat().st_size,
                                  'mtime': datetime.fromtimestamp(f.stat().st_mtime, timezone.utc).isoformat()})
            elif f.suffix.lower() in ('.mp4', '.mkv', '.webm'):
                vid = _extract_video_id_from_name(f.stem)
                if vid and vid not in referenced:
                    orphans.append({'path': str(f.relative_to(DOWNLOADS_DIR)),
                                    'video_id': vid, 'size': f.stat().st_size})
    except Exception as e:
        logger.warning(f"Cleanup scan failed: {e}")
    return parts, orphans


def _scan_library_reconcile():
    conn = _get_conn()
    rows = conn.execute(
        "SELECT id, title, channel_name, file_path, subtitle_path FROM videos "
        "WHERE file_path != ''"
    ).fetchall()
    db_paths = {r['file_path']: r for r in rows}
    missing = []
    for r in rows:
        if not (DOWNLOADS_DIR / r['file_path']).exists():
            missing.append(dict(r))
    files_by_id = {}
    untracked = []
    root = DOWNLOADS_DIR.resolve()
    for f in DOWNLOADS_DIR.rglob('*'):
        if not f.is_file() or f.suffix.lower() not in ('.mp4', '.mkv', '.webm'):
            continue
        try:
            rel = str(f.relative_to(DOWNLOADS_DIR))
            size = f.stat().st_size
        except Exception:
            continue
        vid = _extract_video_id_from_name(f.stem)
        if vid:
            files_by_id.setdefault(vid, []).append({'path': rel, 'size': size})
        if rel not in db_paths:
            untracked.append({'path': rel, 'size': size, 'video_id': vid or ''})
    duplicates = []
    for vid, files in files_by_id.items():
        if len(files) <= 1:
            continue
        db_row = db_paths.get(next((f['path'] for f in files if f['path'] in db_paths), ''))
        keep = None
        if db_row:
            keep = db_row['file_path']
        else:
            keep = max(files, key=lambda x: x['size'])['path']
        duplicates.append({
            'video_id': vid,
            'title': (db_row['title'] if db_row else vid),
            'keep': keep,
            'files': files,
        })
    return missing, untracked, duplicates


def _disk_away(missing, untracked):
    """Not one video has its file, and no other one is there either. Then the disk with the downloads did not start, rather than that somebody deleted them all."""
    there = _get_conn().execute("SELECT COUNT(*) FROM videos WHERE file_path != ''").fetchone()[0]
    return len(missing) == there and there > 1 and not untracked


@app.route('/api/library/reconcile', methods=['GET'])
@level('admin')
def r_library_reconcile():
    missing, untracked, duplicates = _scan_library_reconcile()
    return jsonify({
        'missing': missing,
        'untracked': untracked,
        'duplicates': duplicates,
        'empty': _disk_away(missing, untracked),
    })


@app.route('/api/library/reconcile', methods=['POST'])
@level('admin')
def r_library_reconcile_action():
    action = str(_body().get('action') or '')
    missing, untracked, duplicates = _scan_library_reconcile()
    if action == 'mark_missing_ghost':
        if _disk_away(missing, untracked):
            return jsonify({'error': 'UnTube finds not one video in the folder with the downloads. Is that disk connected?'}), 409
        # The media file is gone, for everybody who had it; its leftover
        # subtitles and storyboard go too.
        for row in missing:
            library.remove_for_all(_get_conn(), row['id'])
            _files().delete({**row, 'video': row['id']})
        _tidy([row['id'] for row in missing])
        log_activity(None, 'warning', 'storage',
                     f"Marked {len(missing)} missing video(s) as ghost entries")
        return jsonify({'ok': True, 'affected': len(missing)})
    if action == 'delete_duplicates':
        root = DOWNLOADS_DIR.resolve()
        removed = 0
        freed = 0
        for group in duplicates:
            keep = group['keep']
            for item in group['files']:
                if item['path'] == keep:
                    continue
                p = (DOWNLOADS_DIR / item['path']).resolve()
                if not p.is_relative_to(root) or not p.exists():
                    continue
                try:
                    freed += p.stat().st_size
                    p.unlink()
                    removed += 1
                except Exception as e:
                    logger.warning(f"Could not remove duplicate {item['path']}: {e}")
        log_activity(None, 'success', 'storage',
                     f"Removed {removed} duplicate file(s), freed {round(freed / 1024 ** 3, 2)} GB")
        return jsonify({'ok': True, 'removed': removed, 'freed_bytes': freed})
    return jsonify({'error': 'Unknown action'}), 400


@app.route('/api/storage/cleanup', methods=['GET'])
@level('admin')
def r_cleanup_preview():
    parts, orphans = _scan_cleanup_candidates()
    return jsonify({'parts': parts, 'orphans': orphans,
                    'parts_bytes': sum(p['size'] for p in parts),
                    'orphans_bytes': sum(o['size'] for o in orphans)})


@app.route('/api/storage/cleanup', methods=['POST'])
@level('admin')
def r_cleanup_run():
    d = _body()
    do_parts = bool(d.get('parts'))
    do_orphans = bool(d.get('orphans'))
    if not (do_parts or do_orphans):
        return jsonify({'error': 'Nothing selected'}), 400
    if do_orphans and not d.get('confirm'):
        return jsonify({'error': 'Orphan deletion requires confirm=true'}), 400
    parts, orphans = _scan_cleanup_candidates()
    removed = 0
    freed = 0
    targets = []
    if do_parts:
        targets += [p['path'] for p in parts]
    if do_orphans:
        targets += [o['path'] for o in orphans]
    root = DOWNLOADS_DIR.resolve()
    for rel in targets:
        p = (DOWNLOADS_DIR / rel).resolve()
        if not p.is_relative_to(root) or not p.exists():
            continue
        try:
            size = p.stat().st_size
            p.unlink()
            removed += 1
            freed += size
        except Exception as e:
            logger.warning(f"Cleanup could not delete {rel}: {e}")
    if removed:
        log_activity(None, 'success', 'storage',
                     f"Cleanup removed {removed} file(s), freed {round(freed / 1024 ** 3, 2)} GB",
                     {'removed': removed, 'freed_bytes': freed})
    return jsonify({'ok': True, 'removed': removed, 'freed_bytes': freed})


@app.route('/api/storage/fix-permissions', methods=['POST'])
@level('admin')
def r_fix_permissions():
    if not PUID and not PGID:
        return jsonify({'error': 'Set PUID and/or PGID to use this'}), 400
    if not _fixperm_lock.acquire(blocking=False):
        return jsonify({'error': 'Already running'}), 409

    def _run():
        try:
            count = 0
            for root, dirs, files in os.walk(str(DOWNLOADS_DIR)):
                _fix_ownership(root)
                for name in files:
                    _fix_ownership(Path(root) / name)
                    count += 1
            data_root = DATA_DIR
            for name in ('db.sqlite', 'db.sqlite-wal', 'db.sqlite-shm'):
                _fix_ownership(data_root / name)
            logger.info(f"Fixed ownership for {count} files")
        except Exception as e:
            logger.error(f"fix-permissions failed: {e}")
        finally:
            _fixperm_lock.release()

    threading.Thread(target=_run, daemon=True).start()
    return jsonify({'ok': True, 'started': True})


def _open_backup(path):
    """For reading. A standalone backup is opened immutable, so that leaves no -wal/-shm files behind (backups keep WAL mode).

    A database with a live WAL (e.g. the running one) must read its WAL too.
    """
    mode = 'mode=ro' if Path(f'{path}-wal').exists() else 'immutable=1'
    return sqlite3.connect(f'file:{path.resolve().as_posix()}?{mode}', uri=True)


def _signs_in(path):
    conn = _open_backup(path)
    try:
        return access.on(conn)
    finally:
        conn.close()


def _validate_backup_db(path):
    try:
        if not path.exists() or path.stat().st_size < 4096:
            return 'Backup file is missing or empty'
        with open(path, 'rb') as f:
            if f.read(16) != b'SQLite format 3\x00':
                return 'Not a SQLite database'
        conn = _open_backup(path)
        try:
            ok = conn.execute('PRAGMA integrity_check').fetchone()[0]
            if ok != 'ok':
                return f'SQLite integrity check failed: {ok}'
            tables = {r[0] for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            missing = {'channels', 'videos', 'settings'} - tables
            if missing:
                return f"Not an UnTube database (missing: {', '.join(sorted(missing))})"
            version = conn.execute('PRAGMA user_version').fetchone()[0]
            if version > schema.VERSION:
                return f'This backup was made by a newer UnTube (version {version}). Update UnTube first.'
        finally:
            conn.close()
        return ''
    except Exception as e:
        return str(e)


@app.route('/api/backups', methods=['GET'])
@level('admin')
def r_backups():
    backup_dir = DATA_DIR / 'backups'
    out = []
    if backup_dir.exists():
        for p in sorted(backup_dir.glob('db-*.sqlite'), key=lambda x: x.stat().st_mtime, reverse=True):
            out.append({'name': p.name, 'size': p.stat().st_size,
                        'created_at': datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).isoformat()})
    return jsonify(out)


@app.route('/api/backups', methods=['POST'])
@level('admin')
def r_backup_now():
    dest = _backup_db('manual')
    if not dest:
        return jsonify({'error': 'Backup failed'}), 500
    return jsonify({'ok': True, 'name': dest.name, 'size': dest.stat().st_size})


@app.route('/api/backups/restore', methods=['POST'])
@level('admin')
def r_backup_restore():
    _hold_downloads.set()
    restarting = False
    try:
        with downloads_lock:
            if active_downloads:
                return jsonify({'error': 'Finish or cancel active downloads first'}), 409
        answer = _restore_backup()
        restarting = not isinstance(answer, tuple)  # then nothing starts before the restart
        return answer
    finally:
        if not restarting:
            _hold_downloads.clear()


def _restore_backup():
    payload = _json_object()
    given = lambda key: str(payload.get(key) or request.form.get(key) or '').strip()  # noqa: E731
    upload, name, sent = request.files.get('file'), given('name'), None
    if upload is not None:
        source = sent = DATA_DIR / f'restore-upload-{int(time.time())}.sqlite'
        upload.save(sent)
    elif name:
        if not name.startswith('db-') or not name.endswith('.sqlite') or '/' in name or '\\' in name:
            return jsonify({'error': 'Invalid backup name'}), 400
        backup_dir = (DATA_DIR / 'backups').resolve()
        source = (backup_dir / name).resolve()
        if not source.is_relative_to(backup_dir) or not source.exists():
            return jsonify({'error': 'Backup not found'}), 404
    else:
        return jsonify({'error': 'Choose a backup or upload a database'}), 400
    try:
        err = _validate_backup_db(source)
        if err:
            return jsonify({'error': err}), 400
        if access.signing_in() and given('confirm') != 'nobody-signs-in' and not _signs_in(source):
            return jsonify({'error': 'In this backup nobody signs in. Once it is restored, everybody who can open UnTube is the admin.', 'ask': 'nobody-signs-in'}), 409
        safety = _backup_db('pre-restore', spare=source)
        if not safety:
            return jsonify({'error': 'Could not create a safety backup'}), 500
        return _put_back(source, safety)
    finally:
        if sent:
            sent.unlink(missing_ok=True)


def _put_back(source, safety):
    try:
        try:
            scheduler.pause()
        except Exception:
            pass
        src = sqlite3.connect(str(source), timeout=30)
        dst = sqlite3.connect(str(DB_PATH), timeout=30)
        try:
            with dst:
                src.backup(dst)
            with dst:  # it may know devices that were signed out since
                if dst.execute("SELECT 1 FROM sqlite_master WHERE name = 'devices'").fetchone():
                    signing.nobody_in(dst)
        finally:
            src.close(); dst.close()
        log_activity(None, 'warning', 'backup',
                     f'Database restored from {source.name}; restarting',
                     {'safety_backup': safety.name})
    except Exception as e:
        logger.error(f"Restore failed: {e}")
        try:
            scheduler.resume()
        except Exception:
            pass
        return jsonify({'error': f'Restore failed: {e}',
                        'safety_backup': safety.name}), 500

    threading.Thread(target=_end, args=(1.5,), daemon=True).start()
    return jsonify({'ok': True, 'restarting': True,
                    'safety_backup': safety.name})


@app.route('/api/backups/<name>', methods=['GET'])
@level('admin', key=True)
def r_backup_download(name):
    if not name.startswith('db-') or not name.endswith('.sqlite') or '/' in name or '\\' in name:
        abort(404)
    backup_dir = (DATA_DIR / 'backups').resolve()
    p = (backup_dir / name).resolve()
    if not p.is_relative_to(backup_dir) or not p.exists():
        abort(404)
    return send_from_directory(str(backup_dir), name, as_attachment=True)


@app.route('/api/backups/<name>', methods=['DELETE'])
@level('admin')
def r_backup_delete(name):
    if not name.startswith('db-') or not name.endswith('.sqlite') or '/' in name:
        abort(404)
    backup_dir = (DATA_DIR / 'backups').resolve()
    p = (backup_dir / name).resolve()
    if not p.is_relative_to(backup_dir) or not p.exists():
        abort(404)
    p.unlink()
    return jsonify({'ok': True})

def _youtube_host_ok(url):
    try:
        from urllib.parse import urlparse
        host = (urlparse(url).hostname or '').lower()
        return host in ('youtube.com', 'www.youtube.com', 'm.youtube.com',
                        'music.youtube.com', 'youtu.be')
    except Exception:
        return False


def _playlist_stub(entry, fallback_channel=''):
    vid = entry.get('id')
    if not vid:
        return None
    url = entry.get('url') or ''
    if not str(url).startswith('http'):
        url = f'https://www.youtube.com/watch?v={vid}'
    thumbs = entry.get('thumbnails') or []
    thumb = (thumbs[-1].get('url') if thumbs else '') or entry.get('thumbnail') or ''
    return {
        'id': vid,
        'title': entry.get('title') or 'Untitled',
        'duration': entry.get('duration') or 0,
        'thumbnail': thumb,
        'url': url,
        'channel_id': entry.get('channel_id') or entry.get('uploader_id') or '',
        'channel_name': entry.get('channel') or entry.get('uploader') or fallback_channel,
        'priority': 10,
    }


@app.route('/api/playlists/import/preview', methods=['POST'])
@level('member')
def r_playlist_import_preview():
    d = _body()
    url = str(d.get('url') or '').strip()
    try:
        limit = max(1, min(100, int(d.get('limit', 50))))
    except Exception:
        limit = 50
    if not url or not _youtube_host_ok(url):
        return jsonify({'error': 'Enter a YouTube video, playlist, or channel URL'}), 400
    try:
        with yt_dlp.YoutubeDL({
            **base_opts(), 'extract_flat': True,
            'playlist_items': f'1-{limit}',
        }) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as e:
        return jsonify({'error': plain_error(e)[:400]}), 400
    if not info:
        return jsonify({'error': 'YouTube returned no data for that URL'}), 400
    entries = info.get('entries')
    fallback = info.get('channel') or info.get('uploader') or info.get('title') or ''
    if entries:
        videos = [s for e in entries if e for s in [_playlist_stub(e, fallback)] if s]
        title = info.get('title') or 'Playlist'
    else:
        one = _playlist_stub(info, fallback)
        videos = [one] if one else []
        title = info.get('title') or 'Video'
    return jsonify({'title': title, 'count': len(videos), 'videos': videos,
                    'limit': limit})


@app.route('/api/playlists/import', methods=['POST'])
@level('member')
def r_playlist_import():
    if refused := _no_lists():
        return refused
    d = _body()
    videos = d.get('videos') or []
    if not isinstance(videos, list) or not videos:
        return jsonify({'error': 'Select at least one video'}), 400
    channel = following.singles(_get_conn(), me())
    s = get_settings()
    max_dur = int(s.get('max_video_duration', 60) or 0)
    known = library.known(_get_conn(), me())
    queued = skipped = failed = 0
    for item in videos[:100]:
        if not isinstance(item, dict):
            failed += 1; continue
        vid = str(item.get('id') or '').strip()
        if not vid or not all(c.isalnum() or c in '_-' for c in vid) or len(vid) != 11:
            failed += 1; continue
        if vid in known:
            skipped += 1; continue
        dur = int(item.get('duration') or 0)
        if max_dur > 0 and dur > max_dur * 60:
            library.skip(_get_conn(), me(), vid, 'uncategorized', f'longer than {max_dur} min ({dur // 60} min)')
            skipped += 1; continue
        stub = {
            'id': vid,
            'title': str(item.get('title') or vid)[:500],
            'duration': dur,
            'thumbnail': str(item.get('thumbnail') or ''),
            'url': str(item.get('url') or f'https://www.youtube.com/watch?v={vid}'),
        }
        _get(vid, channel['id'], stub)
        queued += 1
        known.add(vid)
    log_activity(None, 'success' if queued else 'info', 'download',
                 f"Playlist import queued {queued} video(s)",
                 {'queued': queued, 'skipped': skipped, 'failed': failed})
    return jsonify({'ok': True, 'queued': queued, 'skipped': skipped, 'failed': failed})


@app.route('/api/playlists', methods=['GET'])
@level('member')
def r_playlists():
    return jsonify(playlists.all_of(_get_conn(), me(), _cinema()))


@app.route('/api/playlists', methods=['POST'])
@level('member')
def r_create_playlist():
    d = _body()
    name = _text(d, 'name')
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    return jsonify(playlists.make(_get_conn(), me(), name, _text(d, 'description'))), 201


@app.route('/api/playlists/<pl_id>', methods=['PUT'])
@level('member')
def r_update_playlist(pl_id):
    d = _body()
    changed = playlists.change(_get_conn(), me(), pl_id, name=_text(d, 'name'), description=None if d.get('description') is None else _text(d, 'description'))
    return jsonify(changed) if changed else (jsonify({'error': 'Playlist not found'}), 404)


@app.route('/api/playlists/<pl_id>', methods=['DELETE'])
@level('member')
def r_delete_playlist(pl_id):
    playlists.delete(_get_conn(), me(), pl_id)
    return jsonify({'ok': True})


@app.route('/api/playlists/<pl_id>/videos', methods=['POST'])
@level('member')
def r_add_to_playlist(pl_id):
    video_ids = _ids(_body(), 'video_ids')
    if not video_ids:
        return jsonify({'error': 'No video IDs provided'}), 400
    added = playlists.put_in(_get_conn(), me(), pl_id, video_ids, _cinema())
    if added is None:
        return jsonify({'error': 'Playlist not found'}), 404
    return jsonify({'ok': True, 'added': added})


@app.route('/api/playlists/<pl_id>/videos/<video_id>', methods=['DELETE'])
@level('member')
def r_remove_from_playlist(pl_id, video_id):
    playlists.take_out(_get_conn(), me(), pl_id, video_id)
    return jsonify({'ok': True})


@app.route('/api/playlists/<pl_id>/reorder', methods=['PUT'])
@level('member')
def r_reorder_playlist(pl_id):
    order = _ids(_body(), 'order')
    if not order:
        return jsonify({'error': 'No order provided'}), 400
    playlists.order(_get_conn(), me(), pl_id, order)
    return jsonify({'ok': True})


@app.route('/api/playlists/for-video/<video_id>', methods=['GET'])
@level('member')
def r_playlists_for_video(video_id):
    return jsonify(playlists.holding(_get_conn(), me(), video_id))


# ─── Tags ────────────────────────────────────────────────────────────

@app.route('/api/tags', methods=['GET'])
@level('member')
def r_tags():
    return jsonify(rules.tags(_get_conn(), me()))


@app.route('/api/tags', methods=['POST'])
@level('member')
def r_create_tag():
    d = _body()
    name = _text(d, 'name')
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    color = _text(d, 'color') or '#6366f1'
    tag_id = rules.make_tag(_get_conn(), me(), name, color)
    if tag_id is None:
        return jsonify({'error': 'Tag already exists'}), 409
    return jsonify({'ok': True, 'id': tag_id, 'name': name, 'color': color})


@app.route('/api/tags/<int:tag_id>', methods=['PUT'])
@level('member')
def r_update_tag(tag_id):
    d = _body()
    if not rules.change_tag(_get_conn(), me(), tag_id, **{k: _text(d, k) for k in ('name', 'color') if k in d}):
        return jsonify({'error': 'Tag already exists'}), 409
    return jsonify({'ok': True})


@app.route('/api/tags/<int:tag_id>', methods=['DELETE'])
@level('member')
def r_delete_tag(tag_id):
    rules.delete_tag(_get_conn(), me(), tag_id)
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/tags', methods=['GET'])
@level('member')
def r_channel_tags(cid):
    return jsonify(rules.channel_tags(_get_conn(), me(), cid))


@app.route('/api/channels/<cid>/tags', methods=['POST'])
@level('member')
def r_add_channel_tag(cid):
    tag_id = _body().get('tag_id')
    if not tag_id:
        return jsonify({'error': 'tag_id required'}), 400
    if not rules.tag_channel(_get_conn(), me(), cid, tag_id):
        return jsonify({'error': 'Not found'}), 404
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/tags/<int:tag_id>', methods=['DELETE'])
@level('member')
def r_remove_channel_tag(cid, tag_id):
    rules.untag_channel(_get_conn(), me(), cid, tag_id)
    return jsonify({'ok': True})


# ─── Rules ───────────────────────────────────────────────────────────

@app.route('/api/rules', methods=['GET'])
@level('member')
def r_rules():
    return jsonify(rules.all_of(_get_conn(), me()))


@app.route('/api/rules', methods=['POST'])
@level('member')
def r_create_rule():
    d = _body()
    if not _text(d, 'pattern'):
        return jsonify({'error': 'Pattern is required'}), 400
    try:
        rule_id = rules.make_rule(_get_conn(), me(), name=_text(d, 'name'), pattern=d['pattern'], match_type=d.get('match_type', 'contains'),
                                  field=d.get('field', 'title'), action=d.get('action', 'tag'), tag_id=d.get('tag_id'))
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    return jsonify({'ok': True, 'id': rule_id})


@app.route('/api/rules/<int:rule_id>', methods=['PUT'])
@level('member')
def r_update_rule(rule_id):
    d = _body()
    try:
        rules.change_rule(_get_conn(), me(), rule_id, **{k: _text(d, k) if k in ('name', 'pattern') else d[k] for k in ('name', 'pattern', 'match_type', 'field', 'action', 'tag_id', 'enabled') if k in d})
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    return jsonify({'ok': True})


@app.route('/api/rules/<int:rule_id>', methods=['DELETE'])
@level('member')
def r_delete_rule(rule_id):
    rules.delete_rule(_get_conn(), me(), rule_id)
    return jsonify({'ok': True})


@app.route('/api/rules/apply', methods=['POST'])
@level('member')
def r_apply_rules():
    vids = _get_conn().execute(f"SELECT id FROM {library.MINE} WHERE status = 'active'", {'person': me()}).fetchall()
    return jsonify({'ok': True, 'affected': sum(_sort_in(me(), row['id']) for row in vids)})


# ─── Archive / Reject ────────────────────────────────────────────────

@app.route('/api/videos/<vid>/archive', methods=['POST'])
@level('member')
def r_archive_video(vid):
    if not get_video(vid):
        return jsonify({'error': 'Not found'}), 404
    library.reject(_get_conn(), me(), [vid])
    return jsonify({'ok': True})


# ─── Watch Later ─────────────────────────────────────────────────────

@app.route('/api/watch-later', methods=['POST'])
@level('member')
def r_add_watch_later():
    d = _body()
    video_id = _text(d, 'video_id')
    bucket = d.get('bucket', 'today')
    if not video_id:
        return jsonify({'error': 'video_id required'}), 400
    if bucket not in ('today', 'tonight', 'tomorrow', 'weekend'):
        return jsonify({'error': 'Invalid bucket'}), 400
    if not watching.later(_get_conn(), me(), video_id, bucket):
        return jsonify({'error': 'Not found'}), 404
    return jsonify({'ok': True})


@app.route('/api/watch-later/<vid>', methods=['DELETE'])
@level('member')
def r_remove_watch_later(vid):
    watching.not_later(_get_conn(), me(), vid)
    return jsonify({'ok': True})


# ─── SponsorBlock ────────────────────────────────────────────────────

@app.route('/api/sponsorblock/<vid>', methods=['GET'])
@level('child')
def r_sponsorblock(vid):
    import urllib.request as _ur
    import urllib.error
    import urllib.parse
    import hashlib
    s, child = get_settings(), g.role == 'child'
    if child and not kids.theirs(_get_conn(), me(), vid):
        abort(404)
    if not child and not s.get('sponsorblock_enabled'):  # for a child they are always skipped
        return jsonify([])
    categories = (s.get('sponsorblock_categories') or 'sponsor,selfpromo,interaction').split(',')
    try:
        sha = hashlib.sha256(vid.encode()).hexdigest()[:4]
        cats_param = json.dumps(categories)
        url = f'https://sponsor.ajay.app/api/skipSegments/{sha}?categories={urllib.parse.quote(cats_param)}'
        req = _ur.Request(url, headers={'User-Agent': 'UnTube/1.0'})
        resp = _ur.urlopen(req, timeout=5)
        data = json.loads(resp.read())
        segments = []
        for item in data:
            if item.get('videoID') == vid:
                for seg in item.get('segments', []):
                    segments.append({
                        'category': seg.get('category', ''),
                        'segment': seg.get('segment', [0, 0]),
                        'actionType': seg.get('actionType', 'skip'),
                    })
                break
        return jsonify(segments)
    except (urllib.error.URLError, json.JSONDecodeError, Exception):
        return jsonify([])


@app.route('/api/notifications/test', methods=['POST'])
@level('member')
def r_test_notifications():
    tried = {'ntfy': messages.try_it(_get_conn(), me()), 'webhook': messages.try_webhook(_get_conn()) if access.is_admin() else ''}
    results = {to: result for to, result in tried.items() if result}
    if not results:
        return jsonify({'error': 'Turn on messages under You, or fill in a webhook.' if access.signing_in() else 'No notification URLs configured'}), 400
    return jsonify(results)


@app.route('/api/watch-stats', methods=['POST'])
@level('member')
def r_add_watch_stats():
    body = _body()
    try:
        n = int(body.get('seconds', 0))
    except (TypeError, ValueError):
        return jsonify({'error': 'seconds must be a number'}), 400
    if 0 < n <= 86400:
        watching.add_seconds(_get_conn(), me(), n)
    return jsonify({'ok': True})


@app.route('/api/watch-stats', methods=['GET'])
@level('member')
def r_get_watch_stats():
    return jsonify(watching.stats(_get_conn(), me()))


@app.route('/api/check-now', methods=['POST'])
@level('admin', again=False)
def r_check():
    """The channels of the admin who asks, or with `all` those of everybody."""
    everybody = not access.signing_in() or bool(_json_object().get('all'))
    if everybody and not access.sure():
        return access.ask_again()
    if check_running.locked():
        return jsonify({'ok': True, 'note': 'check already in progress'})
    threading.Thread(target=check_for_new_videos, kwargs={} if everybody else {'of': me()}, name='check-now', daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/metadata-refresh', methods=['POST'])
@level('admin')
def r_metadata_refresh():
    threading.Thread(target=refresh_all_metadata, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/check', methods=['POST'])
@level('admin', again=False)
def r_channel_check(cid):
    if cid == 'uncategorized':
        return jsonify({'error': 'Uncategorized is not a channel'}), 400
    ch = following.channel(_get_conn(), me(), cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    log_activity(None, 'info', 'check', f"Channel check requested for '{ch['name']}'",
                 {'channel_id': cid})
    _start_check(cid, me())
    return jsonify({'ok': True, 'channel_id': cid})


@app.route('/api/channels/<cid>/health', methods=['GET'])
@level('member')
def r_channel_health(cid):
    if cid == 'uncategorized':
        return jsonify({'ok': False, 'error': 'Uncategorized is not a channel'}), 400
    ch = following.channel(_get_conn(), me(), cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    try:
        url = ch['url']
        norm = normalize_channel_url(url)
        if norm is None:
            info = get_channel_info(url)
        else:
            if norm and norm != url:
                following.change(_get_conn(), me(), cid, {'url': norm})
            info = get_channel_info(ch['url'])
        if not info:
            _record_channel_result(cid, 'Could not reach channel')
            return jsonify({'ok': False, 'error': 'Could not reach channel'})
        if info.get('url') and info['url'] != ch['url']:
            following.change(_get_conn(), me(), cid, {'url': info['url'], 'name': info.get('name') or ch['name'],
                                 'thumbnail': info.get('thumbnail') or ch.get('thumbnail', '')})
        _record_channel_result(cid, '')
        fresh = following.channel(_get_conn(), me(), cid) or ch
        return jsonify({'ok': True, 'name': info.get('name'),
                        'subscriber_count': info.get('subscriber_count'),
                        'url': fresh.get('url'), 'last_checked': fresh.get('last_checked'),
                        'error_count': fresh.get('error_count', 0)})
    except Exception as e:
        _record_channel_result(cid, plain_error(e))
        return jsonify({'ok': False, 'error': plain_error(e)})


def _on_youtube(ch, words, most, start=0, shorts=False):
    """What a channel has there from number `start`, of its videos or of its Shorts, or what is found in it; None when YouTube does not answer."""
    if words:
        stubs = search_channel(ch['url'], words, most)
    else:
        try:
            stubs = _pages.page(((normalize_channel_url(ch['url']) or '').rstrip('/'), 'shorts' if shorts else 'videos'), start, most)
        except Exception as e:
            logger.warning(f"Browsing {ch['name']} failed: {e}")
            stubs = None
    if stubs is None:
        return None
    _saw(stubs)
    return [{**s, 'short': '/shorts/' in (s.get('url') or '')} for s in stubs]


@app.route('/api/channels/<cid>/browse', methods=['GET'])
@level('member')
def r_browse(cid):
    ch = following.channel(_get_conn(), me(), cid)
    if not ch:
        return jsonify({'error': 'Channel not found'}), 404

    max_items, start, shorts = max(1, min(200, _qint('max', 50))), max(0, _qint('from', 0)), 'shorts' in request.args
    words = ' '.join(request.args.get('q', '').split())[:100]

    if cid == 'uncategorized':
        videos = [] if shorts else library.singles(_get_conn(), me(), -1 if words else start + max_items)[0 if words else start:]
        if words:
            videos = [v for v in videos if searching.finds(words, v['title'])][:max_items]
        for v in videos:
            v['status'], v['short'] = 'deleted' if v.get('ghost') else 'downloaded', False
        return jsonify(videos)

    stubs = _on_youtube(ch, words, max_items, start, shorts)
    if stubs is None:
        return jsonify({'error': 'YouTube does not answer. Try again in a moment.'}), 502

    mine, of_channel = library.states(_get_conn(), me()), library.states(_get_conn(), me(), cid)
    downloading_ids = {d['id'] for d in _on_the_way(me())[0] if d['channel_id'] == cid}
    asked = asking.videos(_get_conn(), me()) if access.asks() else ()

    result = []
    for s in stubs:
        status = 'available'
        if s['id'] in downloading_ids:
            status = 'downloading'
        elif of_channel.get(s['id']) in library.THERE:
            status = 'downloaded'
        elif s['id'] in asked:
            status = 'asked'
        elif mine.get(s['id']) in ('removed', 'gone'):
            status = 'deleted'
        result.append({**s, 'status': status})

    return jsonify(result)


@app.route('/api/videos/<vid>', methods=['DELETE'])
@level('member')
def r_del_video(vid):
    if not get_video(vid):
        return jsonify({'error': 'Not found'}), 404
    library.remove(_get_conn(), me(), [vid])
    _tidy([vid])
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/remove', methods=['POST'])
@level('member')
def r_remove_video(vid):
    """Remove a deleted video for good (its grey "Deleted" card goes too)."""
    video = get_video(vid)
    if not video:
        return jsonify({'error': 'Not found'}), 404
    if not video.get('ghost'):
        return jsonify({'error': 'Only deleted videos can be removed'}), 409
    _cancel(me(), {vid})  # it may be on its way back
    downloads.cancel(_get_conn(), me(), vid)
    library.forget(_get_conn(), me(), vid)
    _tidy([vid])
    log_activity(me(), 'info', 'storage', f"Removed '{video.get('title') or vid}' for good",
                 {'video_id': vid, 'channel_id': video.get('channel_id', '')})
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/restore', methods=['POST'])
@level('member')
def r_restore_video(vid):
    """Un-reject a rejected video, or re-download a deleted (ghost) one."""
    video = get_video(vid)
    if not video:
        return jsonify({'error': 'Not found'}), 404
    if library.unreject(_get_conn(), me(), [vid]):
        return jsonify({'ok': True})
    if not video.get('ghost'):
        # Still on disk: re-downloading would only create a duplicate file.
        return jsonify({'ok': True, 'already_downloaded': True})
    if library.take_back(_get_conn(), me(), vid):
        return jsonify({'ok': True, 'there': True})

    # Videos added with "Download URL" live in the Uncategorized channel,
    # which exists only once something was downloaded that way.
    oneoff = video.get('channel_id') == 'uncategorized'
    ch = following.singles(_get_conn(), me()) if oneoff else following.channel(_get_conn(), me(), video.get('channel_id', ''))
    if not ch:
        # Check before changing anything, so a failed restore loses nothing.
        return jsonify({'error': 'Channel not found'}), 404
    if any(d['id'] == vid for d in _on_the_way(me())[0]):
        return jsonify({'ok': True, 'already_queued': True})

    got = _get(vid, ch['id'], {k: video[k] for k in ('id', 'title', 'duration', 'thumbnail')})
    return jsonify({'ok': True}) if got in ('there', 'wanted') else got


ASK_AT_ONCE = 10  # questions, so that the admins keep an overview


@app.route('/api/videos/download', methods=['POST'])
@level('member')
def r_manual_download():
    d = _json_object()
    video_ids, channel_id = [v for v in _ids(d, 'video_ids') if v], _text(d, 'channel_id')

    if not video_ids or not channel_id:
        return jsonify({'error': 'video_ids and channel_id required'}), 400

    ch = following.channel(_get_conn(), me(), channel_id)
    if not ch:
        return jsonify({'error': 'Channel not found'}), 404
    if access.asks() and len(video_ids) > ASK_AT_ONCE:
        return jsonify({'error': f'Ask for at most {ASK_AT_ONCE} videos at a time.'}), 400

    # Only what is there counts as existing: the user picked these in Browse,
    # so a deleted video is downloaded again.
    mine = library.states(_get_conn(), me())
    skipped = {r['video_id'] for r in library.skipped(_get_conn(), me())}
    active = {d['id'] for d in _on_the_way(me())[0]}
    queued = asked = 0

    for vid in video_ids:
        if mine.get(vid) in library.THERE or vid in skipped:
            continue
        if vid in active or _get(vid, ch['id'], _seen.get(vid)) in ('there', 'wanted'):
            queued += 1  # also what waits already: the same can be sent twice
        else:
            asked += 1

    return jsonify({'ok': True, 'queued': queued, **({'asked': asked} if asked else {})})


@app.route('/api/videos/<vid>/resolution', methods=['GET'])
@level('member')
def r_resolution(vid):
    import subprocess
    video = get_video(vid)
    if not video:
        return jsonify({'height': 0})
    stored = video.get('height', 0)
    if stored and stored > 0:
        return jsonify({'height': stored})
    if not video.get('file_path'):
        return jsonify({'height': 0})
    fp = DOWNLOADS_DIR / video['file_path']
    if not fp.exists():
        return jsonify({'height': 0})
    try:
        cmd = ['ffprobe', '-v', 'error', '-select_streams', 'v:0',
               '-show_entries', 'stream=height', '-of', 'csv=p=0', str(fp)]
        result = subprocess.run(cmd, capture_output=True, timeout=10)
        h = int(result.stdout.decode().strip())
        update_video_height(vid, h)
        return jsonify({'height': h})
    except Exception:
        return jsonify({'height': 0})


# ─── DeArrow ─────────────────────────────────────────────────────

@app.route('/api/dearrow/<vid>', methods=['GET'])
@level('member')
def r_dearrow(vid):
    import urllib.request, urllib.error
    import hashlib
    sha = hashlib.sha256(vid.encode()).hexdigest()[:4]
    result = {'title': None, 'thumbnail': None}
    try:
        req = urllib.request.Request(
            f'https://dearrow.ajay.app/api/getVideo?videoID={vid}',
            headers={'User-Agent': 'UnTube/1.0'}
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            if data.get('type') == 'registered':
                titles = data.get('titles', [])
                thumbs = data.get('thumbnails', [])
                if titles:
                    result['title'] = titles[0].get('title', '')
                if thumbs:
                    result['thumbnail'] = thumbs[0].get('url', '')
    except Exception:
        pass
    return jsonify(result)


# ─── Comments ────────────────────────────────────────────────────

@app.route('/api/comments/<vid>', methods=['GET'])
@level('member')
def r_comments(vid):
    import urllib.request, urllib.error
    comments = []
    try:
        url = f'https://returnyoutubedislikeapi.com/votes?videoId={vid}'
        req = urllib.request.Request(url, headers={'User-Agent': 'UnTube/1.0'})
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            comments.append({
                'text': f'👍 {data.get("likes", 0)} likes · 👎 {data.get("dislikes", 0)} dislikes · {data.get("viewCount", 0)} views',
                'author': 'Stats',
                'likes': 0,
            })
    except Exception:
        pass
    return jsonify({'comments': comments})


# ─── Google Takeout Import ──────────────────────────────────────

@app.route('/api/import/takeout', methods=['POST'])
@level('member')
def r_import_takeout():
    if refused := _no_lists():
        return refused
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    try:
        found = channels_in(request.files['file'].read().decode('utf-8-sig'))
    except ValueError:
        return jsonify({'error': 'Could not read file'}), 400
    imported = 0
    skipped = 0
    for cid, name in found.items():
        if following.follow(_get_conn(), me(), {'id': cid, 'name': name or cid, 'url': f'https://www.youtube.com/channel/{cid}'}):
            imported += 1
        else:
            skipped += 1
    return jsonify({'ok': True, 'imported': imported, 'skipped': skipped, 'total_found': len(found)})


# ─── Smart Retention ────────────────────────────────────────────

def _smart_retention():
    """Archives (rejects) videos that someone finished watching more than N days ago."""
    conn = _get_conn()
    for person in people.everyone(conn):
        s = people.settings(conn, person)
        n = library.reject(conn, person, cleaning.watched(conn, person, s))
        if n:
            logger.info(f"Smart retention: archived {n} video(s) watched more than {s['smart_retention_days']} days ago")
            log_activity(person, 'info', 'retention', f'Smart retention archived {n} watched video(s)')


def _let_go(person, vids, why):
    """A job deletes videos from someone's list, except what is being watched right now. Returns how many."""
    conn, vids = _get_conn(), [vid for vid in vids if not _in_use(vid)]
    n = library.remove(conn, person, vids)
    _tidy(vids)
    if n:
        logger.info(f'{why}: {n} video(s) removed')
    return n


def _auto_delete_rejected():
    conn = _get_conn()
    asking.expire(conn)
    _tidy(wishes.expire(conn, kids.now()))
    for person in people.everyone(conn):
        _let_go(person, cleaning.long_rejected(conn, person, people.settings(conn, person)), 'Rejected retention')


def _auto_delete_old_videos():
    conn = _get_conn()
    for person in people.everyone(conn):
        _let_go(person, cleaning.old(conn, person, people.settings(conn, person)), 'Auto-delete')


def _enforce_channel_retention():
    """Daily per-channel keep-last-N and max-storage enforcement."""
    def size(path):
        try:
            return (DOWNLOADS_DIR / path).stat().st_size
        except OSError:
            return 0
    conn = _get_conn()
    for person in people.everyone(conn):
        for cid, vids in cleaning.over_limit(conn, person, size).items():
            ch = following.channel(conn, person, cid)
            removed = _let_go(person, vids, f"Retention of '{ch['name']}'")
            if removed:
                log_activity(person, 'info', 'storage',
                             f"Retention removed {removed} video(s) from '{ch['name']}'",
                             {'channel_id': cid, 'removed': removed,
                              'keep_last_n': int(ch['keep_last_n'] or 0), 'max_storage_gb': float(ch['max_storage_gb'] or 0)})


# ─── Channel Playback Speed ────────────────────────────────────

@app.route('/api/channels/<cid>/speed', methods=['PUT'])
@level('member')
def r_set_channel_speed(cid):
    d = _body()
    try:
        speed = float(d.get('speed', 1.0))
    except (TypeError, ValueError):
        return jsonify({'error': 'The speed must be a number'}), 400
    speed = max(0.25, min(4.0, speed))
    following.change(_get_conn(), me(), cid, {'playback_speed': speed})
    return jsonify({'ok': True, 'speed': speed})


# ─── Live HLS Transcoding ─────────────────────────────────────────

NOT_KEPT = {'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', 'Pragma': 'no-cache', 'Expires': '0'}


@app.route('/api/hls/<vid>/<int:q>/index.m3u8')
@level('child', passes=lambda vid, **_: [vid])
def r_hls_playlist(vid, q):
    given = request.args.get('pass')
    return _smaller(_may_play(vid), q, f'?pass={quote(given)}' if given else '') if q in conversions.SIZES else abort(400)


def _smaller(video, q, tail=''):
    """The list of the pieces of a video in this size."""
    src = DOWNLOADS_DIR / video['file_path']
    if not src.exists():
        abort(404)
    conversions.clean(_video_pieces())
    duration = video['duration'] or 0
    if duration <= 0:
        try:
            probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(src)], capture_output=True, timeout=10)
            duration = float(probe.stdout.decode().strip())
        except Exception:
            duration = 3600
    return Response(conversions.playlist(duration, tail), mimetype='application/vnd.apple.mpegurl', headers=NOT_KEPT)


@app.route('/api/hls/<vid>/<int:q>/<segment>')
@level('child', passes=lambda vid, **_: [vid])
def r_hls_segment(vid, q, segment):
    n = re.fullmatch(r'seg_([0-9]{1,6})\.ts', segment)
    return _smaller_piece(_may_play(vid), q, me(), int(n[1])) if n and q in conversions.SIZES else abort(400)


def _smaller_piece(video, q, person, n):
    try:
        piece = conversions.piece(_video_pieces(), video['id'], q, person, DOWNLOADS_DIR / video['file_path'], n)
        return Response(piece.read_bytes(), mimetype='video/mp2t', headers=NOT_KEPT)
    except conversions.No as e:
        abort(e.code)


@app.route('/api/hls/<vid>/<int:q>/stop', methods=['POST'])
@level('child')
def r_hls_stop(vid, q):
    if not together.needs(me(), vid, q):  # others may still watch along in this size
        conversions.stop(vid, q, me())
    return jsonify({'ok': True})


# ─── Seek-preview storyboards ─────────────────────────────────────

_storyboard_jobs = set()
_storyboard_lock = threading.Lock()

STORYBOARD_COLS = 10
STORYBOARD_TILE_W = 160


def _generate_storyboard(vid, src, duration):
    import subprocess, json as _json, math
    try:
        interval = max(5, math.ceil(duration / 100))
        count = max(1, math.ceil(duration / interval))
        rows = math.ceil(count / STORYBOARD_COLS)
        STORYBOARD_DIR.mkdir(parents=True, exist_ok=True)
        jpg = STORYBOARD_DIR / f'{vid}.jpg'
        tmp = STORYBOARD_DIR / f'{vid}.tmp.jpg'
        cmd = [
            'ffmpeg', '-hide_banner', '-loglevel', 'error',
            '-skip_frame', 'nokey', '-i', str(src),
            '-vf', (f'fps=1/{interval},scale={STORYBOARD_TILE_W}:-2,'
                    f'tile={STORYBOARD_COLS}x{rows}'),
            '-frames:v', '1', '-q:v', '6', '-y', str(tmp)
        ]
        r = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=600)
        if r.returncode != 0 or not tmp.exists() or tmp.stat().st_size == 0:
            logger.error(f"Storyboard failed for {vid}: {r.stderr.decode(errors='ignore')[-200:]}")
            if tmp.exists(): tmp.unlink()
            return
        probe = subprocess.run(
            ['ffprobe', '-v', 'error', '-select_streams', 'v:0',
             '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(tmp)],
            capture_output=True, timeout=15)
        w, h = (int(x) for x in probe.stdout.decode().strip().rstrip(',').split(','))
        tmp.rename(jpg)
        meta = {
            'interval': interval, 'count': count, 'cols': STORYBOARD_COLS,
            'tile_w': w // STORYBOARD_COLS, 'tile_h': h // rows,
        }
        (STORYBOARD_DIR / f'{vid}.json').write_text(_json.dumps(meta))
        logger.info(f"Storyboard ready for {vid}: {count} tiles @ {interval}s")
    except Exception as e:
        logger.error(f"Storyboard error for {vid}: {e}")
    finally:
        with _storyboard_lock:
            _storyboard_jobs.discard(vid)


@app.route('/api/videos/<vid>/storyboard')
@level('member')
def r_storyboard_meta(vid):
    import json as _json
    if access.signing_in():
        _playable(vid)
    meta_file = STORYBOARD_DIR / f'{vid}.json'
    if meta_file.exists() and (STORYBOARD_DIR / f'{vid}.jpg').exists():
        meta = _json.loads(meta_file.read_text())
        meta['url'] = f'/api/videos/{vid}/storyboard.jpg'
        return jsonify(meta)

    video = get_video(vid)
    if not video or not video.get('file_path'):
        abort(404)
    src = DOWNLOADS_DIR / video['file_path']
    if not src.exists():
        abort(404)
    duration = video.get('duration') or 0
    if duration <= 0:
        abort(404)

    with _storyboard_lock:
        if vid not in _storyboard_jobs:
            _storyboard_jobs.add(vid)
            threading.Thread(target=_generate_storyboard,
                             args=(vid, src, duration), daemon=True).start()
    return jsonify({'status': 'generating'}), 202


@app.route('/api/videos/<vid>/storyboard.jpg')
@level('member')
def r_storyboard_img(vid):
    from flask import send_file
    if access.signing_in():
        _playable(vid)
    jpg = STORYBOARD_DIR / f'{vid}.jpg'
    if not jpg.exists():
        abort(404)
    return send_file(jpg, mimetype='image/jpeg', max_age=86400)


THUMB_HOSTS = ('i.ytimg.com', 'i1.ytimg.com', 'i2.ytimg.com', 'i3.ytimg.com',
               'img.youtube.com', 'yt3.ggpht.com', 'yt3.googleusercontent.com',
               'lh3.googleusercontent.com')
THUMB_MAX_BYTES = 5 * 1024 * 1024


def _thumb_host_allowed(url):
    from urllib.parse import urlparse
    host = urlparse(url).hostname or ''
    return any(host == h or host.endswith('.' + h) for h in THUMB_HOSTS)


def _thumb_cache_file(url):
    import hashlib
    return THUMB_CACHE_DIR / f'{hashlib.md5(url.encode()).hexdigest()}.jpg'


def _fetch_remote_image(url):
    """Download an image from an allowed thumbnail host.

    Returns (bytes, content_type). Raises urllib.error.HTTPError for HTTP
    errors, ValueError('not an image' / 'too large') and OSError otherwise.
    """
    import urllib.request, urllib.error
    if not url.startswith('http') or not _thumb_host_allowed(url):
        raise ValueError('host not allowed')

    class _NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            # A redirect could point at an internal address; refuse them.
            raise urllib.error.HTTPError(req.full_url, code,
                                         'redirects are not allowed', headers, fp)

    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; UnTube/1.0)',
        'Referer': 'https://www.youtube.com/',
    })
    with opener.open(req, timeout=8) as resp:
        ct = resp.headers.get('Content-Type', 'image/jpeg')
        if not ct.lower().startswith('image/'):
            raise ValueError('not an image')
        data = resp.read(THUMB_MAX_BYTES + 1)
        if len(data) > THUMB_MAX_BYTES:
            raise ValueError('too large')
    return data, ct


@app.route('/api/thumb')
@level('member')
def r_thumb():
    return _remote_picture(request.args.get('url', '').strip())


def _in_size(path):
    """A picture as wide as was asked, or as it is. A browser keeps it for a week."""
    w = pictures.wide(request.args.get('w'))
    shown = pictures.small(path, w) if w else path
    with open(shown, 'rb') as f:
        begins = f.read(12)
    kind = 'image/webp' if begins[8:] == b'WEBP' else 'image/png' if begins[:4] == b'\x89PNG' else 'image/jpeg'
    return send_file(shown, mimetype=kind, max_age=3600 if w and shown == path else 7 * 86400)


def _remote_picture(url):
    """A picture of YouTube, from UnTube's own copy when there is one."""
    import urllib.error
    if not url or not url.startswith('http'):
        abort(400)
    if not _thumb_host_allowed(url):
        abort(403)

    THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = _thumb_cache_file(url)
    ttl = 30 * 86400

    try:
        if cache_file.exists() and cache_file.stat().st_size > 0:
            if (time.time() - cache_file.stat().st_mtime) < ttl:
                return _in_size(cache_file)
    except Exception:
        pass

    try:
        data, ct = _fetch_remote_image(url)
    except urllib.error.HTTPError as e:
        abort(e.code)
    except ValueError as e:
        abort(415 if str(e) == 'not an image' else 413)
    except Exception as e:
        logger.error(f"Thumb proxy error: {e}")
        abort(502)
    try:
        pictures.keep(cache_file, data)
        return _in_size(cache_file)
    except Exception as e:
        logger.warning(f"Thumb cache write failed: {e}")
    return Response(data, mimetype=ct, headers={
        'Cache-Control': 'public, max-age=86400',
    })


_VIDEO_ID_RE = re.compile(r'[A-Za-z0-9_-]{1,64}')


def _local_thumb_path(vid):
    if not isinstance(vid, str) or not _VIDEO_ID_RE.fullmatch(vid):
        return None
    return THUMBS_DIR / f'{vid}.jpg'


def _ffmpeg_jpeg(args, dest):
    """Run ffmpeg with input args, writing one JPEG frame (max 1280 px wide)
    to dest via a temp file. Returns True on success."""
    tmp = dest.with_name(dest.stem + '.tmp.jpg')
    cmd = (['nice', '-n', '19', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y']
           + args + ['-frames:v', '1', '-vf', "scale='min(1280,iw)':-2",
                     '-pix_fmt', 'yuvj420p', '-q:v', '3', str(tmp)])
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=120)
        if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 0:
            os.replace(tmp, dest)
            return True
        logger.debug(f"Thumbnail ffmpeg failed: {r.stderr.decode(errors='ignore')[-200:]}")
    except Exception as e:
        logger.debug(f"Thumbnail ffmpeg error: {e}")
    try:
        tmp.unlink()
    except FileNotFoundError:
        pass
    return False


def _thumb_image_bytes(url):
    """A thumbnail's bytes from the proxy cache, else from YouTube, else None."""
    try:
        cached = _thumb_cache_file(url)
        if cached.is_file() and cached.stat().st_size > 0:
            return cached.read_bytes()
    except Exception:
        pass
    try:
        return _fetch_remote_image(url)[0]
    except Exception:
        return None


def ensure_thumbnail(video):
    """Its own picture of a video, and that in the sizes of a card and a line. See _own_thumbnail."""
    dest = _own_thumbnail(video)
    if dest:
        for w in (pictures.CARD, pictures.LINE):
            pictures.small(dest, w, nice=19)
    return dest


def _own_thumbnail(video):
    """Make sure UnTube has its own JPEG thumbnail for a video.

    Tries the proxy cache and YouTube first, then a frame from the video file
    at 10% of its length. Returns the JPEG path, or None when nothing worked.
    """
    vid = (video or {}).get('id')
    dest = _local_thumb_path(vid)
    if not dest:
        return None
    if dest.is_file() and dest.stat().st_size > 0:
        return dest
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    urls = []
    for url in (video.get('thumbnail') or '',
                f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg',
                f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'):
        if url and url not in urls:
            urls.append(url)
    for url in urls:
        data = _thumb_image_bytes(url)
        if not data:
            continue
        src = dest.with_name(dest.stem + '.src')
        try:
            src.write_bytes(data)
            if _ffmpeg_jpeg(['-i', str(src)], dest):
                _fix_ownership(dest)
                return dest
        finally:
            try:
                src.unlink()
            except FileNotFoundError:
                pass
    rel = video.get('file_path') or ''
    media = (DOWNLOADS_DIR / rel) if rel else None
    if media and media.is_file():
        duration = float(video.get('duration') or 0) or _media_duration(media)
        if _ffmpeg_jpeg(['-ss', f'{duration * 0.1:.2f}', '-i', str(media), '-map', '0:V:0'], dest):
            _fix_ownership(dest)
            return dest
    return None


def _media_duration(path):
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'csv=p=0', str(path)], capture_output=True, timeout=30)
        return float(r.stdout.decode().strip() or 0)
    except Exception:
        return 0.0


_COVER_KEEP_FREE = 1024 ** 3          # leave at least 1 GB free after a rewrite
_COVER_TAGS_IGNORED = {'encoder', 'major_brand', 'minor_version', 'compatible_brands'}


def _low_priority():
    """Command prefix that runs a process at idle CPU and disk priority."""
    prefix = ['nice', '-n', '19']
    if shutil.which('ionice'):
        prefix += ['ionice', '-c', '3']
    return prefix


def _probe_json(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-print_format', 'json',
                        '-show_format', '-show_streams', str(path)],
                       capture_output=True, timeout=60)
    if r.returncode != 0:
        return None
    return json.loads(r.stdout.decode('utf-8', 'replace') or '{}')


def _is_cover(stream):
    return bool((stream.get('disposition') or {}).get('attached_pic'))


def _cover_copy_problem(old, new):
    """Why the rewritten file is not a faithful copy plus one cover, or None."""
    if not new:
        return 'unreadable'
    covers = [st for st in new.get('streams', []) if _is_cover(st)]
    if len(covers) != 1:
        return 'cover'
    kinds = lambda info: [(st.get('codec_type'), st.get('codec_name'))  # noqa: E731
                          for st in info.get('streams', [])
                          if not _is_cover(st) and st.get('codec_type') != 'data']
    if kinds(old) != kinds(new):
        return 'streams'
    try:
        if abs(float(old['format']['duration']) - float(new['format']['duration'])) > 1.0:
            return 'duration'
    except (KeyError, TypeError, ValueError):
        return 'duration'
    old_tags = {k.lower(): v for k, v in (old.get('format', {}).get('tags') or {}).items()}
    new_tags = {k.lower(): v for k, v in (new.get('format', {}).get('tags') or {}).items()}
    for k, v in old_tags.items():
        if k not in _COVER_TAGS_IGNORED and new_tags.get(k) != v:
            return 'tags'
    return None


def embed_cover(media, jpg, may_replace=None):
    """Embed a JPEG as cover art in an mp4 without risking the original.

    The streams are copied (not re-encoded) into a temp file next to the
    original, which is replaced only after the copy is verified, and only if
    the original is still there and may_replace() (when given) still agrees.
    Returns 'embedded', 'already', 'skipped:<why>' or 'failed:<why>'.
    """
    media, jpg = Path(media), Path(jpg)
    if not media.is_file() or not jpg.is_file():
        return 'failed:missing'
    old = _probe_json(media)
    if not old:
        return 'failed:unreadable'
    streams = old.get('streams', [])
    if any(_is_cover(st) for st in streams):
        return 'already'
    st = media.stat()
    if shutil.disk_usage(media.parent).free < st.st_size + _COVER_KEEP_FREE:
        return 'skipped:space'
    # Hidden and without .mp4, so library scans never mistake it for a video.
    tmp = media.with_name('.' + media.stem + '.cover.tmp')
    n_video = sum(1 for x in streams if x.get('codec_type') == 'video')
    cmd = _low_priority() + [
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-ignore_unknown',
        '-i', str(media), '-i', str(jpg),
        '-map', '0', '-dn', '-map', '1', '-map_metadata', '0', '-map_chapters', '0',
        '-c', 'copy', f'-disposition:v:{n_video}', 'attached_pic',
        '-movflags', '+faststart', '-f', 'mp4', str(tmp)]
    try:
        timeout = max(900, st.st_size // (5 * 1024 * 1024))
        r = subprocess.run(cmd, capture_output=True, timeout=timeout)
        if r.returncode != 0 or not tmp.is_file():
            logger.warning(f"Cover embed failed for {media.name}: "
                           f"{r.stderr.decode(errors='ignore')[-200:]}")
            return 'failed:ffmpeg'
        problem = _cover_copy_problem(old, _probe_json(tmp))
        if problem:
            logger.warning(f"Cover embed check failed for {media.name}: {problem}")
            return f'failed:{problem}'
        if may_replace is not None and not may_replace():
            return 'skipped:in-use'
        if not media.exists():
            # Deleted while we worked: replacing it would bring it back.
            return 'failed:gone'
        try:
            os.chown(tmp, st.st_uid, st.st_gid)
        except OSError:
            pass
        os.chmod(tmp, st.st_mode & 0o7777)
        os.utime(tmp, (st.st_atime, st.st_mtime))
        os.replace(tmp, media)
        return 'embedded'
    except Exception as e:
        logger.warning(f"Cover embed error for {media.name}: {e}")
        return 'failed:error'
    finally:
        try:
            tmp.unlink()
        except FileNotFoundError:
            pass


def _set_cover_embedded(vid, done):
    conn = _get_conn()
    with conn:
        conn.execute('UPDATE videos SET cover_embedded = ? WHERE id = ?', (1 if done else 0, vid))
    if done:
        _measure(vid)


def _measure(vid):
    """How much a video takes on the disk, with its subtitles."""
    conn, facts = _get_conn(), library.facts(_get_conn(), vid)
    if facts:
        with conn:
            conn.execute('UPDATE videos SET size = ? WHERE id = ?', (_files().size(facts), vid))


def _fill_sizes():
    """In the background after the start: videos from before UnTube kept their size."""
    for row in _get_conn().execute("SELECT id FROM videos WHERE size = 0 AND file_path != ''").fetchall():
        if _shutting_down.is_set():
            return
        _measure(row[0])


def _thumbnail_and_cover(video, may_replace=None):
    """Give a downloaded video its local thumbnail and embed it in the file.

    Returns embed_cover's result ('failed:nothumb' when no thumbnail could be
    made). Marks the row done or to-do; a skipped file keeps its mark.
    """
    jpg = ensure_thumbnail(video)
    rel = video.get('file_path') or ''
    if not jpg:
        result = 'failed:nothumb'
    elif not rel:
        result = 'failed:missing'
    else:
        result = embed_cover(DOWNLOADS_DIR / rel, jpg, may_replace)
    if not result.startswith('skipped'):
        _set_cover_embedded(video['id'], result in ('embedded', 'already'))
    return result


def _in_use(vid):
    """Being played, streamed or downloaded right now: leave its file alone."""
    if conversions.busy_with(vid):
        return True
    with downloads_lock:
        if vid in active_downloads:
            return True
    return watching.recently(_get_conn(), vid)


_cover_backfill_lock = threading.Lock()


def _cover_todo():
    return [dict(r) for r in _get_conn().execute(
        "SELECT id FROM videos WHERE file_path != '' "
        "AND cover_embedded = 0 ORDER BY downloaded_at DESC").fetchall()]


def _cleanup_cover_temps(max_age=3600):
    """Remove temp files left by a rewrite that was cut short (e.g. a restart).
    A temp file still being written is newer than max_age, so it stays."""
    cutoff = time.time() - max_age
    for p in DOWNLOADS_DIR.rglob('.*.cover.tmp'):
        try:
            if p.stat().st_mtime < cutoff:
                p.unlink()
                logger.info(f"Removed unfinished cover temp file {p.name}")
        except OSError:
            pass


def run_cover_backfill():
    """Give every library video a local thumbnail embedded as cover art.

    One file at a time at idle priority. Done files are marked, so a restart
    resumes where it stopped; skipped and failed files are tried again on the
    next run.
    """
    if not _cover_backfill_lock.acquire(blocking=False):
        return
    try:
        _cleanup_cover_temps()
        rows = _cover_todo()
        if not rows:
            return
        logger.info(f"Thumbnails: adding to {len(rows)} videos")
        log_activity(None, 'info', 'storage', f'Adding thumbnails to {len(rows)} videos')
        done = failed = later = 0
        for i, row in enumerate(rows, 1):
            if _shutting_down.is_set():
                later += len(rows) - i + 1
                break
            # Re-read: the video may have been deleted since the list was made.
            v = library.facts(_get_conn(), row['id'])
            if not v or not v['file_path']:
                continue
            vid = v['id']
            if _in_use(vid):
                later += 1
                continue
            try:
                result = _thumbnail_and_cover(v, may_replace=lambda vid=vid: not _in_use(vid))
            except Exception as e:
                logger.warning(f"Thumbnail step failed for {v['id']}: {e}")
                result = 'failed:error'
            if result in ('embedded', 'already'):
                done += 1
            elif result.startswith('skipped'):
                later += 1
            else:
                failed += 1
            if i % 25 == 0:
                logger.info(f"Thumbnails: {i}/{len(rows)} ({done} done, {failed} failed)")
        msg = f'Added thumbnails to {done} videos'
        if failed:
            msg += f', {failed} failed'
        if later:
            msg += f', {later} left for later'
        logger.info(f"Thumbnails: {msg}")
        log_activity(None, 'warning' if failed else 'success', 'storage', msg)
    finally:
        _cover_backfill_lock.release()


@app.route('/api/videos/<vid>/thumb')
@level('member')
def r_video_thumb(vid):
    """A library video's thumbnail: UnTube's own copy, else the YouTube proxy."""
    if access.signing_in() and not get_video(vid):
        abort(404)
    return _picture(vid)


def _picture(vid, to_child=False):
    from flask import redirect, url_for
    p = _local_thumb_path(vid)
    if p and p.is_file():
        return _in_size(p)
    video = library.facts(_get_conn(), vid) if p else None
    if to_child and video and video.get('thumbnail'):  # which may not open the other address
        return _remote_picture(video['thumbnail'])
    if video and video.get('thumbnail'):
        return redirect(url_for('r_thumb', url=video['thumbnail'], w=pictures.wide(request.args.get('w'))))
    abort(404)


def _installed_ytdlp_version():
    """Version on disk (may differ from the already-imported module)."""
    try:
        from importlib.metadata import version as _dist_version
        return _dist_version('yt-dlp')
    except Exception:
        try:
            return yt_dlp.version.__version__
        except Exception:
            return 'unknown'


@app.route('/api/ytdlp/version', methods=['GET'])
@level('admin')
def r_ytdlp_version():
    return jsonify({'version': _installed_ytdlp_version(),
                    'loaded': getattr(yt_dlp.version, '__version__', 'unknown'),
                    'restart_required': _ytdlp_restart_required})


@app.route('/api/ytdlp/logs', methods=['GET'])
@level('admin')
def r_ytdlp_logs():
    since = _qint('since', 0)
    with _log_lock:
        entries = [e for e in _log_buffer if e['i'] > since]
    return jsonify(entries)


_ytdlp_updating = False
_ytdlp_restart_required = False
_ytdlp_update_lock = threading.Lock()


@app.route('/api/ytdlp/update', methods=['POST'])
@level('admin')
def r_ytdlp_update():
    global _ytdlp_updating
    with downloads_lock:
        if active_downloads:
            return jsonify({'ok': False,
                            'error': 'Downloads are in progress; update when idle'}), 409
    with _ytdlp_update_lock:
        if _ytdlp_updating:
            return jsonify({'ok': False, 'error': 'Update already in progress'}), 409
        _ytdlp_updating = True

    def do_update():
        global _ytdlp_updating, _ytdlp_restart_required
        try:
            _append_log('INFO', '=== yt-dlp update started ===')
            result = subprocess.run(
                ['pip', 'install', '--user', '--no-cache-dir', '-U', 'yt-dlp[default]'],
                capture_output=True, text=True, timeout=180
            )
            for line in result.stdout.splitlines():
                if line.strip():
                    _append_log('INFO', line)
            for line in result.stderr.splitlines():
                if line.strip():
                    _append_log('WARNING', line)
            if result.returncode == 0:
                installed = _installed_ytdlp_version()
                loaded = getattr(yt_dlp.version, '__version__', 'unknown')
                if installed != loaded:
                    _ytdlp_restart_required = True
                _append_log('INFO', f'=== yt-dlp update complete — installed {installed} '
                                    f'(loaded {loaded}); restart UnTube to apply ===')
                log_activity(None, 'success', 'system',
                             f'yt-dlp updated to {installed} (loaded {loaded})',
                             {'installed': installed, 'loaded': loaded})
            else:
                _append_log('ERROR', f'=== yt-dlp update failed (exit {result.returncode}) ===')
                log_activity(None, 'error', 'system',
                             f'yt-dlp update failed (exit {result.returncode})')
        except subprocess.TimeoutExpired:
            _append_log('ERROR', '=== yt-dlp update timed out ===')
        except Exception as e:
            _append_log('ERROR', f'=== yt-dlp update error: {e} ===')
        finally:
            with _ytdlp_update_lock:
                _ytdlp_updating = False

    threading.Thread(target=do_update, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/ytdlp/update-status', methods=['GET'])
@level('admin')
def r_ytdlp_update_status():
    with _ytdlp_update_lock:
        return jsonify({'updating': _ytdlp_updating,
                        'restart_required': _ytdlp_restart_required,
                        'version': _installed_ytdlp_version()})


@app.route('/healthz')
@level('open')
def r_healthz():
    ok = True
    db_ok = True
    try:
        _get_conn().execute('SELECT 1').fetchone()
    except Exception:
        db_ok = False
        ok = False
    free = _free_gb()
    return jsonify({'ok': ok, 'db': db_ok, 'free_gb': round(free, 2) if free >= 0 else None}), (200 if ok else 503)


@app.route('/api/version', methods=['GET'])
@level('admin')
def r_version():
    return jsonify({
        'app': APP_VERSION,
        'schema': schema.VERSION,
        'ytdlp': _installed_ytdlp_version(),
        'loaded_ytdlp': getattr(yt_dlp.version, '__version__', 'unknown'),
        'uptime_seconds': int(time.time() - START_TIME),
    })


@app.route('/metrics', methods=['GET'])
@level('open')
def r_metrics():
    if os.environ.get('UNTube_METRICS', '0') != '1':
        abort(404)
    conn = _get_conn()
    def scalar(sql, params=()):
        try:
            return conn.execute(sql, params).fetchone()[0] or 0
        except Exception:
            return 0
    videos_active = scalar("SELECT COUNT(*) FROM videos WHERE file_path != ''")
    going, waiting = set(), set()
    for person in people.everyone(conn):
        runs, waits = _on_the_way(person)
        going |= {d['id'] for d in runs}
        waiting |= {r['video_id'] for r in waits if r['state'] == 'queued'}
    channel_count = scalar("SELECT COUNT(DISTINCT channel) FROM subscriptions WHERE channel != 'uncategorized'")
    subtitle_jobs = scalar("SELECT COUNT(*) FROM subtitle_jobs")
    lines = [
        '# HELP untube_videos_active Active library videos',
        '# TYPE untube_videos_active gauge',
        f'untube_videos_active {videos_active}',
        '# HELP untube_queue_depth Queued download jobs',
        '# TYPE untube_queue_depth gauge',
        f'untube_queue_depth {len(waiting - going)}',
        '# HELP untube_active_downloads Active downloads',
        '# TYPE untube_active_downloads gauge',
        f'untube_active_downloads {len(going)}',
        '# HELP untube_channels_total Configured channels',
        '# TYPE untube_channels_total gauge',
        f'untube_channels_total {channel_count}',
        '# HELP untube_subtitle_jobs Queued subtitle jobs',
        '# TYPE untube_subtitle_jobs gauge',
        f'untube_subtitle_jobs {subtitle_jobs}',
        '# HELP untube_disk_free_bytes Free bytes on the downloads volume',
        '# TYPE untube_disk_free_bytes gauge',
        f'untube_disk_free_bytes {int(shutil.disk_usage(str(DOWNLOADS_DIR)).free)}',
    ]
    return Response('\n'.join(lines) + '\n', mimetype='text/plain; version=0.0.4')


@app.route('/api/status', methods=['GET'])
@level('member')
def r_status():
    """One aggregate payload for the dashboard."""
    conn = _get_conn()
    s = get_settings()
    try:
        usage = shutil.disk_usage(str(DOWNLOADS_DIR))
        disk = {
            'total_gb': round(usage.total / 1024 ** 3, 2),
            'used_gb': round(usage.used / 1024 ** 3, 2),
            'free_gb': round(usage.free / 1024 ** 3, 2),
            'used_pct': round(usage.used / usage.total * 100, 1) if usage.total else 0,
            'min_free_gb': float(s.get('min_free_gb') or 0),
        }
    except Exception:
        disk = {'total_gb': 0, 'used_gb': 0, 'free_gb': 0,
                'used_pct': 0, 'min_free_gb': float(s.get('min_free_gb') or 0)}
    channels = [{**{k: c[k] for k in ('id', 'name', 'last_checked', 'last_error', 'error_count')}, 'enabled': int(c['enabled'])}
                for c in sorted(following.channels(conn, me()), key=lambda c: c['name']) if c['id'] != 'uncategorized']
    counts = conn.execute(
        "SELECT COALESCE(SUM(NOT ghost), 0) AS videos, COALESCE(SUM(ghost), 0) AS ghosts, "
        "COALESCE(SUM(file_path != '' AND COALESCE(subtitle_path, '') = ''), 0) AS missing_subtitles, "
        f"(SELECT COUNT(*) FROM subtitle_jobs) AS subtitle_jobs FROM {library.MINE}", {'person': me()}).fetchone()
    active, waiting = _on_the_way(me())
    last_check = max((c.get('last_checked') or '' for c in channels), default='')
    last_activity = conn.execute(
        f"SELECT id, ts, level, category, message FROM activity_log WHERE {_OWN_LINES if access.is_admin() else 'person = ?'} ORDER BY id DESC LIMIT 1", (me(),)
    ).fetchone()
    jobs = []
    try:
        for job in scheduler.get_jobs():
            jobs.append({
                'id': job.id,
                'name': job.name,
                'next_run_time': job.next_run_time.isoformat() if job.next_run_time else None,
            })
    except Exception:
        pass
    errors = [c for c in channels if c.get('last_error')]
    status = {
        'ok': True,
        'generated_at': datetime.now(timezone.utc).isoformat(),
        'channels': {
            'total': len(channels),
            'enabled': sum(c['enabled'] for c in channels),
            'paused': sum(not c['enabled'] for c in channels),
            'with_errors': len(errors),
            'errors': errors[:10],
        },
        'videos': {
            'active': counts['videos'] if counts else 0,
            'ghost': counts['ghosts'] if counts else 0,
            'missing_subtitles': counts['missing_subtitles'] if counts else 0,
        },
        'downloads': {
            'active': len(active),
            'queue': sum(r['state'] == 'queued' for r in waiting),
            'skipped': len(library.skipped(conn, me())),
            'active_items': active[:20],
        },
        'subtitles': {'jobs': counts['subtitle_jobs'] if counts else 0,
                      'missing': counts['missing_subtitles'] if counts else 0},
        'storage': disk,
        'health': {'last_check': last_check, 'channels_with_errors': len(errors)},
        'ytdlp': {
            'installed': _installed_ytdlp_version(),
            'loaded': getattr(yt_dlp.version, '__version__', 'unknown'),
            'restart_required': _ytdlp_restart_required,
        },
        'scheduler': jobs,
        'messages': messages.missed(conn, me()),
        'last_activity': dict(last_activity) if last_activity else None,
    }
    if access.signing_in():
        status['space'] = library.room(conn, me())
    if not access.is_admin():
        for of_the_server in ('subtitles', 'storage', 'ytdlp', 'scheduler'):
            del status[of_the_server]
        del status['videos']['missing_subtitles']
    return jsonify(status)


_OWN_LINES = '(person IS NULL OR person = ?)'  # and those of the server, for admins


@app.route('/api/activity', methods=['GET'])
@level('member')
def r_activity():
    try:
        limit = max(1, min(200, _qint('limit', 50)))
    except Exception:
        limit = 50
    category = (request.args.get('category') or '').strip()
    level = (request.args.get('level') or '').strip()
    clauses, params = [_OWN_LINES if access.is_admin() else 'person = ?'], [me()]
    if category:
        clauses.append('category = ?')
        params.append(category)
    if level:
        clauses.append('level = ?')
        params.append(level)
    rows = _get_conn().execute(
        f"SELECT id, ts, level, category, message, meta FROM activity_log WHERE {' AND '.join(clauses)} "
        'ORDER BY id DESC LIMIT ?', (*params, limit)).fetchall()
    out = []
    for row in rows:
        item = dict(row)
        try:
            item['meta'] = json.loads(item['meta']) if item.get('meta') else {}
        except Exception:
            item['meta'] = item.get('meta') or ''
        out.append(item)
    return jsonify(out)


_ytdlp_latest_cache = {'checked': 0.0, 'version': ''}


@app.route('/api/ytdlp/latest', methods=['GET'])
@level('admin')
def r_ytdlp_latest():
    """Check PyPI for the newest yt-dlp release (cached for an hour)."""
    now = time.time()
    if now - _ytdlp_latest_cache['checked'] < 3600 and _ytdlp_latest_cache['version']:
        return jsonify({'version': _ytdlp_latest_cache['version'],
                        'installed': _installed_ytdlp_version(),
                        'fetched': True})
    try:
        import urllib.request as _ur
        req = _ur.Request('https://pypi.org/pypi/yt-dlp/json',
                          headers={'User-Agent': 'UnTube/1.0'})
        with _ur.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        latest = (data.get('info') or {}).get('version') or ''
        _ytdlp_latest_cache['checked'] = now
        _ytdlp_latest_cache['version'] = latest
        return jsonify({'version': latest, 'installed': _installed_ytdlp_version(),
                        'fetched': True})
    except Exception as e:
        return jsonify({'version': '', 'installed': _installed_ytdlp_version(),
                        'fetched': False, 'error': str(e)})


@app.route('/api/app/restart', methods=['POST'])
@level('admin')
def r_app_restart():
    with downloads_lock:
        active = len(active_downloads)
    if active:
        return jsonify({'error': f'{active} download(s) in progress; try again when idle'}), 409
    logger.info('Restart requested from the web UI; supervisor will bring the app back up')
    log_activity(None, 'info', 'system', 'Restart requested from the web UI')
    threading.Thread(target=_end, args=(1.5,), daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/storage', methods=['GET'])
@level('member')
def r_storage():
    sizes, conn = _by_folder(), _get_conn()
    if len(people.everyone(conn)) > 1:  # the names of channels say what somebody watches
        mine = {safe_folder(c['name']) for c in following.channels(conn, me())}
        sizes = {name: size for name, size in sizes.items() if name in mine}
    return jsonify(sizes)


def _may_open(fp):
    """Whether who asks may have this file: a child what it may watch now, everybody else what is in their list or in that of a child they look after."""
    conn = _get_conn()
    if g.role == 'child':
        return any(kids.may_play(conn, me(), vid, kids.now()) for vid in library.at(conn, fp))
    return not access.signing_in() or library.may_open(conn, me(), fp)


@app.route('/media/<path:fp>')
@level('child', passes=lambda fp: library.at(_get_conn(), fp))
def serve(fp):
    return _sent(fp) if _may_open(fp) else abort(404)


def _sent(fp):
    """Says whether; nginx in this container, which asks with X-Files-At, sends the file itself."""
    path = safe_join(str(DOWNLOADS_DIR.absolute()), fp)
    if not path or not os.path.isfile(path):
        abort(404)
    if 'X-Files-At' in request.headers:
        answer = Response(headers={'X-Accel-Redirect': '/files/' + quote(fp)})
        del answer.headers['Content-Type']  # nginx knows what kind of file it is
    else:
        answer = send_file(path)
    answer.headers['Cache-Control'] = 'private, no-cache' if access.signing_in() else 'private, max-age=3600'
    return answer


import atexit


def _shutdown_db():
    conn = getattr(_local, 'conn', None)
    if conn:
        try:
            conn.close()
        except Exception:
            pass
        _local.conn = None


atexit.register(conversions.stop_all)
atexit.register(_shutdown_db)


def _run_analyze():
    _get_conn().execute('ANALYZE')
    logger.info("ANALYZE complete")


def reschedule(mins):
    """Looks for new videos every so many minutes, counted from the last time, also when that was before a restart."""
    conn, now = _get_conn(), datetime.now(timezone.utc)
    try:
        since = datetime.fromisoformat(conn.execute('SELECT max(last_checked) FROM channels').fetchone()[0])
        since = since if since.tzinfo else None
    except (TypeError, ValueError):
        since = None
    scheduler.add_job(check_for_new_videos, 'interval', minutes=mins, id='chk', replace_existing=True, misfire_grace_time=None,
                      next_run_time=clockwork.first(conn, 'chk', timedelta(minutes=mins), now, since))


def _every(job, does, **long):
    """Does something once in so many hours, days or weeks, however often the server is started anew."""
    def run():
        does()
        clockwork.done(_get_conn(), job, datetime.now(timezone.utc))
    scheduler.add_job(run, 'interval', id=job, replace_existing=True, misfire_grace_time=None,
                      next_run_time=clockwork.first(_get_conn(), job, timedelta(**long), datetime.now(timezone.utc)), **long)


def _read_mp4_tags(mp4_path):
    """Return dict of metadata tags embedded in an mp4, or {} on failure."""
    try:
        import json as _json
        probe = subprocess.run(
            ['ffprobe', '-v', 'quiet', '-print_format', 'json',
             '-show_format', str(mp4_path)],
            capture_output=True, timeout=15)
        data = _json.loads(probe.stdout.decode())
        tags = data.get('format', {}).get('tags', {})
        # ffprobe lowercases tag keys on some builds, uppercase on others
        return {k.lower(): v for k, v in tags.items()}
    except Exception:
        return {}


def _enrich_scan_videos(vids):
    """Fetch real metadata from YouTube for scan-registered videos and update the DB."""
    logger.info(f"Enriching {len(vids)} scan-registered video(s) with YouTube metadata…")
    updated = failed = 0
    for vid in vids:
        _rate_limit(2.0)
        try:
            with yt_dlp.YoutubeDL({**base_opts(), 'skip_download': True}) as ydl:
                info = ydl.extract_info(f'https://www.youtube.com/watch?v={vid}', download=False)
            if not info:
                failed += 1
                continue
            ud = info.get('upload_date', '')
            update_video_full_meta(
                vid,
                title=info.get('title', ''),
                upload_date=ud,
                thumbnail=info.get('thumbnail', f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'),
                duration=int(info.get('duration') or 0),
                view_count=int(info.get('view_count') or 0),
                like_count=int(info.get('like_count') or 0),
                description=info.get('description', ''),
            )
            for person in library.owners(_get_conn(), vid):
                _sort_in(person, vid)
            logger.info(f"  Enriched '{info.get('title', vid)}' ({ud})")
            updated += 1
        except Exception as e:
            logger.warning(f"  Enrich failed for {vid}: {e}")
            failed += 1
    logger.info(f"Enrichment complete: {updated} updated, {failed} failed")


def _scan_downloads():
    """Register .mp4 files in DOWNLOADS_DIR that are not already in the DB.

    Reads embedded metadata tags (youtube_id, title, date) written at download
    time.  Falls back to filename parsing for files without tags.
    """
    import re


    conn = _get_conn()
    ch_map = {safe_folder(ch['name']): ch for ch in conn.execute('SELECT id, name FROM channels ORDER BY rowid')}
    running = {r['video_id'] for r in downloads.rows(conn) if r['state'] == 'downloading'}
    rows = conn.execute('SELECT id, file_path FROM videos').fetchall()
    existing_ids = {r[0] for r in rows} | running  # a file that is still being written is not one to find
    known_paths = {r[1] for r in rows if r[1]} | {r[0] for r in conn.execute('SELECT file_path FROM leftovers')}

    added = no_channel = 0
    needs_enrichment = []

    for mp4 in DOWNLOADS_DIR.rglob('*.mp4'):
        rel = mp4.relative_to(DOWNLOADS_DIR)
        parts = rel.parts
        if len(parts) < 2:
            continue

        ch = ch_map.get(parts[0])
        if ch is None:
            no_channel += 1
            continue

        # Almost every file is already in the library. Recognise it by its
        # path or by the "[VID_ID]" in its name before running ffprobe on it.
        if HALF.search(mp4.name):
            continue  # one half of a download that was cut short; yt-dlp goes on with it
        m = re.search(r'\[([A-Za-z0-9_-]+)\]$', mp4.stem)
        name_vid = m.group(1) if m else ''
        if str(rel) in known_paths or (name_vid and name_vid in existing_ids):
            continue

        tags = _read_mp4_tags(mp4)
        # Fall back to the file name: "Title [VID_ID].mp4" or "VID_ID.mp4"
        vid = tags.get('youtube_id', '').strip() or name_vid or mp4.stem

        if not vid or vid in existing_ids:
            continue

        # For who follows the channel, else for the first admin; never again for who removed it.
        finders = following.followers(conn, ch['id'])
        cid = ch['id'] if finders else 'uncategorized'
        takers = [p for p in finders or [people.first_admin(conn)] if (library.line(conn, p, vid) or {}).get('state') not in ('removed', 'gone')]
        if not takers and not library.wanted_by(conn, vid):
            continue

        # Title: prefer tag, then filename, then empty
        title = tags.get('title', '').strip()
        if not title:
            m = re.search(r'\[([A-Za-z0-9_-]+)\]$', mp4.stem)
            title = mp4.stem[:m.start()].strip() if m else ''

        # upload_date: prefer tag (YYYYMMDD), then approximate from dir
        raw_date = tags.get('date', '').replace('-', '')
        if re.match(r'^\d{8}$', raw_date):
            upload_date = raw_date
        elif len(parts) == 3 and re.match(r'^\d{4}-\d{2}$', parts[1]):
            upload_date = parts[1].replace('-', '') + '01'
        else:
            upload_date = ''

        vtt_fp = None
        for f in mp4.parent.glob(f'*{vid}*.vtt'):
            vtt_fp = str(f.relative_to(DOWNLOADS_DIR))
            break

        height = 0
        try:
            probe = subprocess.run(
                ['ffprobe', '-v', 'error', '-select_streams', 'v:0',
                 '-show_entries', 'stream=height', '-of', 'csv=p=0', str(mp4)],
                capture_output=True, timeout=10)
            height = int(probe.stdout.decode().strip() or 0)
        except Exception:
            pass

        downloaded_at = datetime.fromtimestamp(mp4.stat().st_mtime, tz=timezone.utc).isoformat()
        thumbnail = f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'

        facts = {
            'id': vid, 'title': title, 'description': '',
            'channel_id': ch['id'], 'channel_name': ch['name'],
            'duration': 0, 'upload_date': upload_date,
            'view_count': 0, 'like_count': 0, 'thumbnail': thumbnail,
            'file_path': str(rel), 'downloaded_at': downloaded_at,
            'is_short': False, 'height': height, 'subtitle_path': vtt_fp,
        }
        with schema.step(conn):
            for person in takers:
                if cid == 'uncategorized':
                    following.singles(conn, person)
                library.give(conn, person, vid, cid, added=downloaded_at, placed=downloaded_at)
            downloads.arrive(conn, facts)
        existing_ids.add(vid)
        added += 1
        needs_enrichment.append(vid)
        logger.info(f"Scan: registered '{title or vid}' → {rel}")

    logger.info(f"Download scan complete: {added} registered, {no_channel} skipped (no channel match)")

    _fill_sizes()
    if needs_enrichment:
        threading.Thread(target=_enrich_scan_videos, args=(needs_enrichment,), daemon=True).start()


def _scheduled_backup():
    if not server().get('backup_enabled', True):
        return
    _backup_db('daily')


def _auto_cleanup_parts():
    """Delete stale .part files so a full disk does not fill with dead fragments."""
    if not server().get('auto_cleanup_parts', True):
        return
    parts, _orphans = _scan_cleanup_candidates()
    removed = 0
    for p in parts:
        path = (DOWNLOADS_DIR / p['path']).resolve()
        try:
            if path.is_relative_to(DOWNLOADS_DIR.resolve()) and path.exists():
                path.unlink()
                removed += 1
        except Exception:
            pass
    if removed:
        logger.info(f"Cleaned {removed} stale .part file(s)")

    # Unplayable downloads are moved to .corrupt/ and re-downloaded; nothing
    # removed them afterwards. Keep them for a while for inspection only.
    corrupt_dir = DOWNLOADS_DIR / '.corrupt'
    if corrupt_dir.is_dir():
        days = max(7, int(server().get('stale_part_days') or 0))
        cutoff = time.time() - days * 86400
        purged = 0
        for p in corrupt_dir.iterdir():
            try:
                if p.is_file() and p.stat().st_mtime < cutoff:
                    p.unlink()
                    purged += 1
            except Exception:
                pass
        if purged:
            logger.info(f"Removed {purged} quarantined file(s) older than {days} days")


def _end(after=0):
    """Ends UnTube, `after` so many seconds, and with it what still converts: an ffmpeg that writes files goes on by itself. The films first, as a player that still asks for a piece of a video begins a new one."""
    time.sleep(after)
    for what in (filmstream, conversions):
        try:
            what.stop_all()
        except Exception as e:
            logger.warning(f'What converts could not be stopped: {e}')
    os._exit(0)


def _handle_shutdown(signum, frame):
    if _shutting_down.is_set():
        os._exit(0)
    _shutting_down.set()
    logger.info(f"Received signal {signum}; stopping gracefully")
    try:
        log_activity(None, 'info', 'system', 'Graceful shutdown started')
    except Exception:
        pass
    with downloads_lock:
        for vid in list(active_downloads.keys()):
            cancelled_downloads[vid] = None
    try:
        scheduler.shutdown(wait=False)
    except Exception:
        pass
    workers.stop(8)
    _end()


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, _handle_shutdown)
    signal.signal(signal.SIGINT, _handle_shutdown)
    init_db()
    s = server()
    filmstream.begin_with(s['convert_with'])
    log_activity(None, 'info', 'system', 'UnTube started')
    if access.open_to_all(_get_conn(), API_KEY):
        logger.warning("UNTube_API_KEY is not set — the API is unauthenticated. "
                       "Set it (or enable nginx basic auth) if this is exposed beyond your LAN.")
    threading.Thread(target=_scan_downloads, daemon=True).start()
    scheduler.start()
    reschedule(s.get('check_interval', 180))
    _every('meta_refresh', refresh_all_metadata, weeks=1)
    _every('analyze', _run_analyze, weeks=1)
    _every('seen_cleanup', _cleanup_seen_videos, days=1)
    _every('thumb_cleanup', _cleanup_thumb_cache, days=1)
    # Thumbnails for videos downloaded before 1.5.8, and any left for later.
    scheduler.add_job(run_cover_backfill, 'interval', days=1, id='cover_backfill',
                      next_run_time=datetime.now() + timedelta(minutes=2), replace_existing=True)
    _every('auto_delete', _auto_delete_old_videos, days=1)
    _every('channel_retention', _enforce_channel_retention, days=1)
    _every('smart_retention', _smart_retention, days=1)
    _every('rejected_retention', _auto_delete_rejected, days=1)
    scheduler.add_job(_tidy, 'interval', hours=1, id='bin', replace_existing=True)
    scheduler.add_job(lambda: messages.new_ones(_get_conn()), 'interval', minutes=20, id='new_ones', replace_existing=True)
    scheduler.add_job(lambda: conversions.clean(_video_pieces()), 'interval', hours=1, id='hls_gc', replace_existing=True)
    # Not at once: the network may not be there yet when the server just started.
    scheduler.add_job(_wake, 'date', run_date=datetime.now(timezone.utc) + timedelta(seconds=45), id='downloads', replace_existing=True)
    scheduler.add_job(process_subtitle_jobs, 'interval', minutes=10,
                      id='subtitle_backfill', replace_existing=True,
                      next_run_time=datetime.now(timezone.utc) + timedelta(minutes=2))
    from apscheduler.triggers.cron import CronTrigger
    scheduler.add_job(_scheduled_backup, CronTrigger(hour=3, minute=30),
                      id='daily_backup', replace_existing=True)
    scheduler.add_job(lambda: films.look_soon(_get_conn), CronTrigger(hour=4, minute=10), id='films', replace_existing=True, misfire_grace_time=3600)
    scheduler.add_job(lambda: films.intros_soon(_get_conn), 'interval', minutes=10, id='intros', replace_existing=True)
    if filmcare.new_ones(_get_conn(), films.MEDIA):
        films.look_soon(_get_conn)
    scheduler.add_job(lambda: pictures.make_all(THUMBS_DIR, _shutting_down.is_set), 'interval', days=1, id='small_pictures', replace_existing=True, next_run_time=datetime.now() + timedelta(minutes=1))
    scheduler.add_job(_learn_codecs, 'date', run_date=datetime.now(timezone.utc) + timedelta(seconds=20), id='codecs', replace_existing=True)
    _every('part_cleanup', _auto_cleanup_parts, hours=6)
    from waitress import serve as waitress_serve
    logger.info("Serving on 0.0.0.0:5000 (waitress)")
    # Only nginx in this container is asked whether a page came over https.
    # A piece of a conversion can keep a thread for a minute, and with 16 threads
    # 16 of those kept every film waiting. 32 cost 45 MB more when all are busy.
    waitress_serve(app, host='0.0.0.0', port=5000, threads=32, channel_timeout=120, trusted_proxy='127.0.0.1', trusted_proxy_headers='x-forwarded-proto')
