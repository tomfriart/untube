import os, re, json, uuid, threading, logging, time, sqlite3, subprocess, functools, signal
import hmac
import shutil
import glob
from collections import deque
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

from flask import Flask, jsonify, request, send_from_directory, abort, Response
from flask_cors import CORS
import yt_dlp
from apscheduler.schedulers.background import BackgroundScheduler

import feed
from helpers import (
    is_permanent_error, make_match_filter, normalize_channel_url, retry_delay,
    safe_filename, subtitle_glob_pattern, subtitle_lang, header_value,
    evaluate_rules, effective_max_duration, duration_limit_raised,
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
logger.addHandler(_buf_handler)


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

app = Flask(__name__)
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


def require_api_key(f):
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        if not API_KEY:
            return f(*args, **kwargs)
        key = request.headers.get('X-API-Key', '')
        if not key:
            key = request.args.get('api_key', '')
        if not hmac.compare_digest(str(key), str(API_KEY)):
            return jsonify({'error': 'Unauthorized'}), 401
        return f(*args, **kwargs)
    return decorated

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
cancelled_downloads = set()
downloads_lock = threading.Lock()
download_executor = None
executor_lock = threading.Lock()
check_running = threading.Lock()
# Checks requested while another check runs: channel ids, or None for "all".
# They run as soon as the current check finishes instead of being dropped.
_pending_checks = set()
_pending_checks_lock = threading.Lock()
metadata_refresh_running = threading.Lock()
retry_running = threading.Lock()
subtitle_running = threading.Lock()
_fixperm_lock = threading.Lock()
_subtitle_last_error = {}
_shutting_down = threading.Event()

# ─── SQLite layer ────────────────────────────────────────────────────

APP_VERSION = '2.2.0'
SCHEMA_VERSION = 6
START_TIME = time.time()

_SCHEMA = '''
CREATE TABLE IF NOT EXISTS channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    thumbnail TEXT DEFAULT '',
    subscriber_count INTEGER,
    download_mode TEXT DEFAULT 'latest',
    max_days_old INTEGER DEFAULT 0,
    enabled INTEGER DEFAULT 1,
    quality TEXT DEFAULT NULL,
    notify INTEGER DEFAULT 0,
    auto_delete_days INTEGER DEFAULT NULL,
    playback_speed REAL DEFAULT 1.0,
    last_checked TEXT DEFAULT '',
    last_error TEXT DEFAULT '',
    error_count INTEGER NOT NULL DEFAULT 0,
    rate_limit_kbps INTEGER NOT NULL DEFAULT 0,
    keep_last_n INTEGER NOT NULL DEFAULT 0,
    max_storage_gb REAL NOT NULL DEFAULT 0,
    max_video_duration INTEGER DEFAULT NULL
);
CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    description TEXT DEFAULT '',
    channel_id TEXT DEFAULT '',
    channel_name TEXT DEFAULT '',
    duration INTEGER DEFAULT 0,
    upload_date TEXT DEFAULT '',
    view_count INTEGER DEFAULT 0,
    like_count INTEGER DEFAULT 0,
    thumbnail TEXT DEFAULT '',
    file_path TEXT DEFAULT '',
    downloaded_at TEXT DEFAULT '',
    is_short INTEGER DEFAULT 0,
    height INTEGER DEFAULT 0,
    ghost INTEGER DEFAULT 0,
    ghost_at TEXT DEFAULT '',
    subtitle_path TEXT DEFAULT NULL,
    subtitle_checked INTEGER DEFAULT 0,
    metadata_updates INTEGER DEFAULT 0,
    metadata_updated_at TEXT DEFAULT '',
    sort_date TEXT GENERATED ALWAYS AS (CASE WHEN upload_date != '' THEN upload_date ELSE downloaded_at END) VIRTUAL
);
CREATE INDEX IF NOT EXISTS idx_videos_channel ON videos(channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_sort ON videos(upload_date, downloaded_at);
CREATE INDEX IF NOT EXISTS idx_videos_ghost ON videos(ghost, channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_channel_ghost ON videos(channel_id, ghost);
CREATE TABLE IF NOT EXISTS watch_progress (
    video_id TEXT PRIMARY KEY,
    time REAL DEFAULT 0,
    updated_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS deleted_ids (
    video_id TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS skipped_ids (
    video_id TEXT PRIMARY KEY,
    reason TEXT DEFAULT '',
    channel_id TEXT DEFAULT '',
    created_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS subtitle_jobs (
    video_id TEXT PRIMARY KEY,
    url TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt TEXT NOT NULL DEFAULT '',
    last_error TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_subtitle_jobs_next ON subtitle_jobs(next_attempt);
CREATE TABLE IF NOT EXISTS watch_stats (
    date TEXT NOT NULL,
    seconds_watched INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date)
);
CREATE TABLE IF NOT EXISTS seen_videos (
    video_id TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS playlists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS playlist_videos (
    playlist_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    position INTEGER DEFAULT 0,
    added_at TEXT DEFAULT '',
    PRIMARY KEY (playlist_id, video_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_playlist_videos_playlist ON playlist_videos(playlist_id);
CREATE INDEX IF NOT EXISTS idx_playlist_videos_video ON playlist_videos(video_id);

CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#6366f1'
);
CREATE TABLE IF NOT EXISTS video_tags (
    video_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (video_id, tag_id),
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS channel_tags (
    channel_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (channel_id, tag_id),
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    pattern TEXT NOT NULL,
    match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
    field TEXT NOT NULL DEFAULT 'title' CHECK (field IN ('title', 'description', 'both')),
    action TEXT NOT NULL DEFAULT 'tag' CHECK (action IN ('tag', 'reject', 'keep')),
    tag_id INTEGER DEFAULT NULL,
    enabled INTEGER DEFAULT 1,
    created_at TEXT DEFAULT '',
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS watch_later (
    video_id TEXT PRIMARY KEY,
    bucket TEXT NOT NULL DEFAULT 'today' CHECK (bucket IN ('today', 'tonight', 'tomorrow', 'weekend')),
    scheduled_at TEXT DEFAULT '',
    FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS download_retries (
    video_id TEXT PRIMARY KEY,
    channel_id TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    title TEXT DEFAULT '',
    duration INTEGER DEFAULT 0,
    thumbnail TEXT DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt TEXT NOT NULL DEFAULT '',
    last_error TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'queued',
    started_at TEXT DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_download_retries_next ON download_retries(next_attempt);
CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT 'info',
    category TEXT NOT NULL DEFAULT 'general',
    message TEXT NOT NULL DEFAULT '',
    meta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activity_ts ON activity_log(ts DESC);
CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_log(category, ts DESC);
'''

_DEFAULT_SETTINGS = {
    'quality': '720',
    'skip_shorts': True,
    'check_interval': 180,
    'max_concurrent': 1,
    'max_video_duration': 60,
    'new_badge_days': 2,
    'feed_filter': 'All',
    'feed_sort': 'date',
    'ntfy_url': '',
    'webhook_url': '',
    # Where UnTube is reached from other devices; notifications link here.
    'app_url': '',
    'auto_delete_days': 0,
    'check_fetch_count': 100,
    'downloads_paused': False,
    'download_rate_limit_kbps': 0,
    'quiet_hours_enabled': False,
    'quiet_hours_start': '23:00',
    'quiet_hours_end': '07:00',
    'verify_downloads': True,
    'latest_recover_hours': 72,
    'subtitle_langs': 'en',
    'subtitle_backfill': True,
    'min_free_gb': 5,
    'notify_failures': True,
    'notify_disk': True,
    'notify_channel_errors': False,
    'auto_pause_failed_channels': False,
    'auto_pause_after': 5,
    'stale_part_days': 14,
    'auto_cleanup_parts': True,
    'codec_preference': 'compatibility',
    'backup_enabled': True,
    'backup_keep': 7,
    'card_density': 'comfortable',
    'feed_add_button': True,
    'view_mode': 'grid',
    'thumbnail_size': 'medium',
    'subtitle_size': 'medium',
    'subtitle_bg': 'semi',
    'loop_video': False,
    'watched_style': 'dim',
    'theme': 'auto',
    'accent': 'blue',
    'accent_custom': '',
    'skin': 'expressive',
    'glass_tint': 55,
    'glass_colours': True,
    'glass_strength': 60,
    'dot_accent': 'none',
    'dot_mono': False,
    'incognito': False,
    'autoplay': True,
    'show_subtitles': False,
    'subtitle_lang': '',
    'playback_rate': 1.0,
    'sponsorblock_enabled': False,
    'sponsorblock_categories': 'sponsor,selfpromo,interaction',
    'dearrow_enabled': False,
    'dearrow_titles': True,
    'dearrow_thumbnails': False,
    'comments_enabled': False,
    'smart_retention_days': 0,
    'smart_retention_protect_liked': True,
    'rejected_retention_days': 0,
    'playlist_countdown': 5,
}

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


def _close_thread_conn():
    conn = getattr(_local, 'conn', None)
    if conn:
        try:
            conn.close()
        except Exception:
            pass
        _local.conn = None


def _cleanup_seen_videos():
    conn = _get_conn()
    with conn:
        result = conn.execute(
            'DELETE FROM seen_videos WHERE video_id NOT IN (SELECT id FROM videos)'
        )
    if result.rowcount:
        logger.info(f"Cleaned {result.rowcount} stale seen_videos entries")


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


def _normalize_hhmm(value, default='00:00'):
    try:
        parts = str(value or '').strip().split(':')
        h, m = int(parts[0]), int(parts[1])
        if 0 <= h <= 23 and 0 <= m <= 59:
            return f'{h:02d}:{m:02d}'
    except Exception:
        pass
    return default


def _quiet_hours_active(s=None):
    s = s or get_settings()
    if not s.get('quiet_hours_enabled'):
        return False
    start = _normalize_hhmm(s.get('quiet_hours_start'), '23:00')
    end = _normalize_hhmm(s.get('quiet_hours_end'), '07:00')
    now = datetime.now().strftime('%H:%M')
    if start == end:
        return False
    if start < end:
        return start <= now < end
    return now >= start or now < end


def _cookie_path():
    s = get_settings()
    name = (s.get('cookie_file') or 'cookies.txt').strip() or 'cookies.txt'
    p = Path(name)
    if not p.is_absolute():
        p = DATA_DIR / p
    return p


def _backup_db(reason='manual'):
    """Create a consistent SQLite backup and prune old copies."""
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
        keep = max(1, int(get_settings().get('backup_keep', 7) or 7))
        backups = sorted(backup_dir.glob('db-*.sqlite'), key=lambda p: p.stat().st_mtime, reverse=True)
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
        log_activity('success', 'backup', f'Database backup created: {dest.name}',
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


def log_activity(level, category, message, meta=None):
    """Persist a short activity event for the dashboard timeline."""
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
                'INSERT INTO activity_log (ts, level, category, message, meta) '
                'VALUES (?,?,?,?,?)',
                (now, str(level or 'info')[:20], str(category or 'general')[:40],
                 str(message or '')[:1000], raw_meta[:4000]))
            # Keep the timeline bounded; it is a UI convenience, not an audit log.
            conn.execute(
                'DELETE FROM activity_log WHERE id <= '
                '(SELECT COALESCE(MAX(id), 0) - 2000 FROM activity_log)')
    except Exception as e:
        logger.warning(f"Could not record activity: {e}")


def _send_event_notification(event, title, message, video=None):
    """Best-effort ntfy/webhook notification for failures and warnings."""
    import urllib.request as _ur
    s = get_settings()
    ntfy_url = (s.get('ntfy_url') or '').strip()
    webhook_url = (s.get('webhook_url') or '').strip()
    if not ntfy_url and not webhook_url:
        return
    text = f'{title}: {message}' if message else title
    if ntfy_url:
        try:
            headers = {'Title': header_value(f'UnTube — {title}'), 'User-Agent': 'UnTube/1.0'}
            if video and video.get('thumbnail'):
                headers['Attach'] = video['thumbnail']
            _ur.urlopen(_ur.Request(ntfy_url, data=text.encode('utf-8'), headers=headers), timeout=10)
        except Exception as e:
            logger.warning(f"ntfy notification failed: {e}")
    if webhook_url:
        try:
            data = {
                'event': event, 'title': title, 'message': message,
                'channel': (video or {}).get('channel_name', ''),
                'channel_id': (video or {}).get('channel_id', ''),
                'video_id': (video or {}).get('id', ''),
                'thumbnail': (video or {}).get('thumbnail', ''),
            }
            body, headers = _webhook_payload(webhook_url, data)
            _ur.urlopen(_ur.Request(webhook_url, data=body, headers=headers), timeout=10)
        except Exception as e:
            logger.warning(f"Webhook notification failed: {e}")


def _app_link(s, fragment=''):
    """A link into the UnTube web app, or '' while its address is not set.

    `s` is the settings dict; `fragment` is an in-app route such as
    '#watch/<id>'. An address without a scheme is taken as http, and a
    route copied along from the address bar (…/#feed) is dropped.
    """
    from urllib.parse import urlparse
    base = str(s.get('app_url') or '').strip()
    if not base:
        return ''
    if '://' not in base:
        base = 'http://' + base
    p = urlparse(base)
    if p.scheme not in ('http', 'https') or not p.netloc:
        return ''
    return f"{p.scheme}://{p.netloc}{p.path.rstrip('/')}/{fragment}"


def _webhook_payload(webhook_url, data):
    """Return (body_bytes, headers) adjusted for Discord vs generic webhooks."""
    is_discord = 'discord.com/api/webhooks' in webhook_url
    if is_discord:
        # An embed's link only works on its title.
        embed = {}
        title = str(data.get('title') or '')[:256]
        if title:
            embed['title'] = title
            if data.get('url'):
                embed['url'] = data['url']
        description = data.get('message') or (f"**{data['channel']}**" if data.get('channel') else '')
        if description:
            embed['description'] = description[:4096]
        if data.get('thumbnail'):
            embed['thumbnail'] = {'url': data['thumbnail']}
        body = json.dumps({'embeds': [embed]}).encode('utf-8')
    else:
        body = json.dumps(data).encode('utf-8')
    return body, {'Content-Type': 'application/json', 'User-Agent': 'UnTube/1.0'}


def _send_notifications(video_entry, channel):
    import urllib.request as _ur
    s = get_settings()
    ntfy_url = (s.get('ntfy_url') or '').strip()
    webhook_url = (s.get('webhook_url') or '').strip()
    thumbnail = (video_entry.get('thumbnail') or '').strip()
    link = _app_link(s, f"#watch/{video_entry['id']}")

    if ntfy_url:
        try:
            ntfy_headers = {
                'Title': header_value(f"New video from {channel['name']}"),
                'User-Agent': 'UnTube/1.0',
            }
            if thumbnail:
                ntfy_headers['Attach'] = thumbnail
            if link:
                ntfy_headers['Click'] = link
            req = _ur.Request(
                ntfy_url,
                data=video_entry['title'].encode('utf-8'),
                headers=ntfy_headers,
            )
            _ur.urlopen(req, timeout=10)
        except Exception as e:
            logger.warning(f"ntfy notification failed: {e}")

    if webhook_url:
        try:
            body, headers = _webhook_payload(webhook_url, {
                'channel': channel['name'],
                'channel_id': channel['id'],
                'title': video_entry['title'],
                'video_id': video_entry['id'],
                'thumbnail': thumbnail,
                'url': link,
            })
            req = _ur.Request(webhook_url, data=body, headers=headers)
            _ur.urlopen(req, timeout=10)
        except Exception as e:
            logger.warning(f"Webhook notification failed: {e}")


_disk_notify_lock = threading.Lock()
_last_disk_notify = 0.0


def _notify_disk_low(free_gb, minimum_gb):
    """Notify at most once every 6 hours about low disk space."""
    global _last_disk_notify
    if not get_settings().get('notify_disk', True):
        return
    with _disk_notify_lock:
        if time.time() - _last_disk_notify < 6 * 3600:
            return
        _last_disk_notify = time.time()
    _send_event_notification(
        'disk_low', 'Low disk space',
        f'Only {free_gb:.1f} GB free on the downloads volume (minimum {minimum_gb:g} GB). '
        f'Downloads are paused until space is available.')


def _ensure_column(conn, table, col, defn):
    try:
        cols = {r[1] for r in conn.execute(f'PRAGMA table_info({table})')}
        if col in cols:
            return
        try:
            conn.execute(f'ALTER TABLE {table} ADD COLUMN {col} {defn}')
            conn.commit()
            logger.info(f"Migrated schema: {table}.{col}")
        except sqlite3.OperationalError as e:
            if 'duplicate column' not in str(e).lower():
                logger.warning(f"Migration error ({table}.{col}): {e}")
    except Exception as e:
        logger.warning(f"Migration error ({table}.{col}): {e}")


def _ensure_index(conn, name, sql):
    try:
        conn.execute(sql)
        conn.commit()
    except Exception as e:
        logger.warning(f"Migration error ({name}): {e}")


def init_db():
    conn = _get_conn()
    conn.executescript(_SCHEMA)
    conn.commit()

    # Create a pre-migration backup for populated databases. Schema changes are
    # additive, but a rollback point is cheap insurance.
    try:
        version = conn.execute('PRAGMA user_version').fetchone()[0]
        populated = conn.execute(
            'SELECT (SELECT COUNT(*) FROM videos) + (SELECT COUNT(*) FROM channels)'
        ).fetchone()[0]
        if version < SCHEMA_VERSION and populated:
            _backup_db('pre-migration')
    except Exception as e:
        logger.warning(f"Pre-migration backup skipped: {e}")

    # Additive migrations for databases created by older UnTube versions.
    for col, defn in [
        ('metadata_updates', 'INTEGER DEFAULT 0'),
        ('metadata_updated_at', "TEXT DEFAULT ''"),
        ('sort_date', "TEXT GENERATED ALWAYS AS "
                      "(CASE WHEN upload_date != '' THEN upload_date ELSE downloaded_at END) VIRTUAL"),
        ('subtitle_path', 'TEXT DEFAULT NULL'),
        ('subtitle_checked', 'INTEGER DEFAULT 0'),
        ('status', "TEXT DEFAULT 'active'"),
        ('rejected_at', "TEXT DEFAULT ''"),
        # 1 once the file carries its thumbnail as cover art.
        ('cover_embedded', 'INTEGER DEFAULT 0'),
    ]:
        _ensure_column(conn, 'videos', col, defn)
    for col, defn in [
        ('quality', 'TEXT DEFAULT NULL'),
        ('notify', 'INTEGER DEFAULT 0'),
        ('auto_delete_days', 'INTEGER DEFAULT NULL'),
        ('playback_speed', 'REAL DEFAULT 1.0'),
        ('last_checked', "TEXT DEFAULT ''"),
        ('last_error', "TEXT DEFAULT ''"),
        ('error_count', 'INTEGER NOT NULL DEFAULT 0'),
        ('rate_limit_kbps', 'INTEGER NOT NULL DEFAULT 0'),
        ('keep_last_n', 'INTEGER NOT NULL DEFAULT 0'),
        ('max_storage_gb', 'REAL NOT NULL DEFAULT 0'),
        # Minutes; NULL follows the global max_video_duration, 0 means no limit.
        ('max_video_duration', 'INTEGER DEFAULT NULL'),
    ]:
        _ensure_column(conn, 'channels', col, defn)
    for col, defn in [
        ('reason', "TEXT DEFAULT ''"),
        ('channel_id', "TEXT DEFAULT ''"),
        ('created_at', "TEXT DEFAULT ''"),
    ]:
        _ensure_column(conn, 'skipped_ids', col, defn)
    for col, defn in [
        ('state', "TEXT NOT NULL DEFAULT 'queued'"),
        ('started_at', "TEXT DEFAULT ''"),
        ('priority', 'INTEGER NOT NULL DEFAULT 0'),
    ]:
        _ensure_column(conn, 'download_retries', col, defn)
    _ensure_column(conn, 'watch_progress', 'updated_at', "TEXT DEFAULT ''")

    _ensure_index(conn, 'idx_videos_sort_date', 'CREATE INDEX IF NOT EXISTS idx_videos_sort_date ON videos(sort_date DESC)')
    _ensure_index(conn, 'idx_videos_status', 'CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status, ghost)')
    _ensure_index(conn, 'idx_videos_channel_ghost', 'CREATE INDEX IF NOT EXISTS idx_videos_channel_ghost ON videos(channel_id, ghost)')
    _ensure_index(conn, 'idx_download_retries_state', 'CREATE INDEX IF NOT EXISTS idx_download_retries_state ON download_retries(state, next_attempt)')
    _ensure_index(conn, 'idx_download_retries_priority', 'CREATE INDEX IF NOT EXISTS idx_download_retries_priority ON download_retries(priority DESC, next_attempt)')
    _ensure_index(conn, 'idx_subtitle_jobs_next', 'CREATE INDEX IF NOT EXISTS idx_subtitle_jobs_next ON subtitle_jobs(next_attempt)')

    # Videos rejected before rejected_at existed: start their grace period now,
    # so the rejected-retention countdown does not delete them immediately.
    try:
        with conn:
            conn.execute(
                "UPDATE videos SET rejected_at=? WHERE status='rejected' "
                "AND (rejected_at IS NULL OR rejected_at='')",
                (datetime.now(timezone.utc).isoformat(),))
    except Exception as e:
        logger.warning(f"Could not backfill rejected_at: {e}")

    # A download that was in flight when the container stopped becomes due now.
    try:
        now = datetime.now(timezone.utc).isoformat()
        with conn:
            conn.execute(
                "UPDATE download_retries SET state='queued', started_at='', next_attempt=?, "
                "last_error=CASE WHEN last_error='' THEN 'Interrupted by restart' ELSE last_error END "
                "WHERE state='downloading'", (now,))
    except Exception as e:
        logger.warning(f"Could not reset in-flight retries: {e}")

    try:
        conn.execute(f'PRAGMA user_version = {SCHEMA_VERSION}')
        conn.commit()
    except Exception:
        pass

    import shutil
    legacy_data = Path('/app/internal-data')
    if legacy_data.exists() and legacy_data.is_dir():
        legacy_db = legacy_data / 'db.sqlite'
        if legacy_db.exists() and not DB_PATH.exists():
            try:
                shutil.copy2(legacy_db, DB_PATH)
                for suffix in ('-shm', '-wal'):
                    src = legacy_data / f'db.sqlite{suffix}'
                    if src.exists():
                        shutil.copy2(src, DATA_DIR / f'db.sqlite{suffix}')
                for subdir in ('thumbcache', 'storyboards'):
                    src = legacy_data / subdir
                    if src.exists() and src.is_dir():
                        dest = DATA_DIR / subdir
                        if not dest.exists():
                            shutil.copytree(src, dest)
                shutil.rmtree(legacy_data, ignore_errors=True)
                logger.info("Migrated database from legacy internal path to data volume")
            except Exception as e:
                logger.warning(f"Legacy data migration failed: {e}")
    hls_dir = DATA_DIR / 'hls'
    if hls_dir.exists():
        shutil.rmtree(hls_dir, ignore_errors=True)
        logger.info("Cleaned up stale HLS temp files on startup")
    json_file = DATA_DIR / 'db.json'
    if json_file.exists():
        try:
            _import_json(json_file)
            json_file.rename(DATA_DIR / 'db.json.imported')
            logger.info("Migrated db.json -> SQLite, renamed to db.json.imported")
        except Exception as e:
            logger.error(f"Migration from db.json failed: {e}")
    _cleanup_thumb_cache()
    _cleanup_seen_videos()


def _import_json(path):
    with open(path) as f:
        data = json.load(f)
    conn = _get_conn()
    with conn:
        for ch in data.get('channels', []):
            conn.execute(
                'INSERT OR IGNORE INTO channels (id, name, url, thumbnail, subscriber_count, download_mode, max_days_old, enabled) VALUES (?,?,?,?,?,?,?,?)',
                (ch.get('id', str(uuid.uuid4())), ch.get('name', ''), ch.get('url', ''),
                 ch.get('thumbnail', ''), ch.get('subscriber_count'),
                 ch.get('download_mode', 'all'), int(ch.get('max_days_old', 0) or 0),
                 1 if ch.get('enabled', True) else 0))
        for v in data.get('videos', []):
            conn.execute(
                'INSERT OR IGNORE INTO videos (id, title, description, channel_id, channel_name, duration, upload_date, view_count, like_count, thumbnail, file_path, downloaded_at, is_short, height, ghost, ghost_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                (v.get('id', ''), v.get('title', ''), v.get('description', ''),
                 v.get('channel_id', ''), v.get('channel_name', ''),
                 int(v.get('duration', 0) or 0), v.get('upload_date', ''),
                 int(v.get('view_count', 0) or 0), int(v.get('like_count', 0) or 0),
                 v.get('thumbnail', ''), v.get('file_path', ''),
                 v.get('downloaded_at', ''), 1 if v.get('is_short') else 0,
                 int(v.get('height', 0) or 0), 1 if v.get('ghost') else 0,
                 v.get('ghost_at', '')))
        for vid, t in data.get('watch_progress', {}).items():
            conn.execute('INSERT OR IGNORE INTO watch_progress (video_id, time) VALUES (?,?)',
                         (vid, float(t or 0)))
        s = data.get('settings', _DEFAULT_SETTINGS)
        conn.execute('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)',
                     ('settings', json.dumps(s)))
        for vid in data.get('deleted_ids', []):
            conn.execute('INSERT OR IGNORE INTO deleted_ids (video_id) VALUES (?)', (vid,))
        for vid in data.get('skipped_ids', []):
            conn.execute('INSERT OR IGNORE INTO skipped_ids (video_id) VALUES (?)', (vid,))
    logger.info(f"  Imported {len(data.get('channels', []))} channels, {len(data.get('videos', []))} videos")


def _row_to_channel(row):
    keys = row.keys()
    return {
        'id': row['id'], 'name': row['name'], 'url': row['url'],
        'thumbnail': row['thumbnail'], 'subscriber_count': row['subscriber_count'],
        'download_mode': row['download_mode'], 'max_days_old': row['max_days_old'],
        'enabled': bool(row['enabled']),
        'received_at': row['received_at'] if 'received_at' in keys else '',
        'quality': row['quality'] if 'quality' in keys else None,
        'notify': bool(row['notify']) if 'notify' in keys else False,
        'auto_delete_days': row['auto_delete_days'] if 'auto_delete_days' in keys else None,
        'playback_speed': row['playback_speed'] if 'playback_speed' in keys else 1.0,
        'last_checked': row['last_checked'] if 'last_checked' in keys else '',
        'last_error': row['last_error'] if 'last_error' in keys else '',
        'error_count': row['error_count'] if 'error_count' in keys else 0,
        'rate_limit_kbps': row['rate_limit_kbps'] if 'rate_limit_kbps' in keys else 0,
        'keep_last_n': row['keep_last_n'] if 'keep_last_n' in keys else 0,
        'max_storage_gb': row['max_storage_gb'] if 'max_storage_gb' in keys else 0,
        'max_video_duration': row['max_video_duration'] if 'max_video_duration' in keys else None,
    }


def _row_to_video(row):
    keys = row.keys()
    d = {
        'id': row['id'], 'title': row['title'], 'description': row['description'],
        'channel_id': row['channel_id'], 'channel_name': row['channel_name'],
        'duration': row['duration'], 'upload_date': row['upload_date'],
        'view_count': row['view_count'], 'like_count': row['like_count'],
        'thumbnail': row['thumbnail'], 'file_path': row['file_path'],
        'downloaded_at': row['downloaded_at'], 'is_short': bool(row['is_short']),
        'height': row['height'], 'ghost': bool(row['ghost']), 'ghost_at': row['ghost_at'],
        'metadata_updates': row['metadata_updates'] if 'metadata_updates' in keys else 0,
        'metadata_updated_at': row['metadata_updated_at'] if 'metadata_updated_at' in keys else '',
        'subtitle_path': row['subtitle_path'] if 'subtitle_path' in keys else None,
        'subtitle_checked': row['subtitle_checked'] if 'subtitle_checked' in keys else 0,
        'status': row['status'] if 'status' in keys else 'active',
    }
    if 'bucket' in keys:
        d['bucket'] = row['bucket']
    if 'scheduled_at' in keys:
        d['scheduled_at'] = row['scheduled_at']
    return d


# ── Settings ──

_DEFAULT_SPONSOR_CATEGORIES = 'sponsor,selfpromo,interaction'


def _normalize_sponsor_categories(value):
    """Return a stable comma-separated SponsorBlock category list."""
    if isinstance(value, (list, tuple, set)):
        parts = list(value)
    else:
        raw = str(value or '').strip()
        if raw.startswith('['):
            try:
                decoded = json.loads(raw)
                parts = decoded if isinstance(decoded, list) else raw.split(',')
            except (TypeError, ValueError):
                parts = raw.split(',')
        else:
            parts = raw.split(',')
    categories = []
    for part in parts:
        category = str(part).strip()
        if category and category not in categories:
            categories.append(category)
    return ','.join(categories) or _DEFAULT_SPONSOR_CATEGORIES


def _sync_sponsor_settings(s):
    """Keep the canonical SponsorBlock keys and legacy aliases in sync."""
    categories = _normalize_sponsor_categories(s.get('sponsorblock_categories'))
    s['sponsorblock_categories'] = categories
    s['sponsor_categories'] = [c for c in categories.split(',') if c]
    s['skip_sponsors'] = bool(s.get('sponsorblock_enabled'))
    return s


def get_settings():
    row = _get_conn().execute('SELECT value FROM settings WHERE key = ?', ('settings',)).fetchone()
    if row:
        try:
            raw = json.loads(row['value'])
            merged = {**_DEFAULT_SETTINGS, **raw}
            if 'sponsorblock_enabled' not in raw and 'skip_sponsors' in raw:
                merged['sponsorblock_enabled'] = bool(raw.get('skip_sponsors'))
            if 'sponsorblock_categories' not in raw and 'sponsor_categories' in raw:
                merged['sponsorblock_categories'] = _normalize_sponsor_categories(raw.get('sponsor_categories'))
            return _sync_sponsor_settings(merged)
        except Exception:
            pass
    return _sync_sponsor_settings(dict(_DEFAULT_SETTINGS))


def save_settings(s):
    conn = _get_conn()
    with conn:
        conn.execute('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)',
                     ('settings', json.dumps(s)))


# ── Channels ──

def get_channels():
    return [_row_to_channel(r) for r in _get_conn().execute('SELECT * FROM channels ORDER BY rowid')]


def get_channel(cid):
    r = _get_conn().execute('SELECT * FROM channels WHERE id = ?', (cid,)).fetchone()
    return _row_to_channel(r) if r else None


def channel_exists(cid):
    return _get_conn().execute('SELECT 1 FROM channels WHERE id = ?', (cid,)).fetchone() is not None


def add_channel(ch):
    conn = _get_conn()
    with conn:
        conn.execute(
            'INSERT INTO channels (id, name, url, thumbnail, subscriber_count, download_mode, max_days_old, enabled) VALUES (?,?,?,?,?,?,?,?)',
            (ch['id'], ch.get('name', ''), ch.get('url', ''), ch.get('thumbnail', ''),
             ch.get('subscriber_count'), ch.get('download_mode', 'latest'),
             int(ch.get('max_days_old', 0) or 0), 1 if ch.get('enabled', True) else 0))


def update_channel(cid, updates):
    sets, vals = [], []
    if 'url' in updates:
        sets.append('url = ?'); vals.append(str(updates['url'] or ''))
    if 'name' in updates:
        sets.append('name = ?'); vals.append(str(updates['name'] or ''))
    if 'thumbnail' in updates:
        sets.append('thumbnail = ?'); vals.append(str(updates['thumbnail'] or ''))
    if 'subscriber_count' in updates:
        sets.append('subscriber_count = ?'); vals.append(updates['subscriber_count'])
    if 'download_mode' in updates:
        sets.append('download_mode = ?'); vals.append(updates['download_mode'])
    if 'max_days_old' in updates:
        sets.append('max_days_old = ?'); vals.append(int(updates['max_days_old']))
    if 'enabled' in updates:
        sets.append('enabled = ?'); vals.append(1 if updates['enabled'] else 0)
    if 'quality' in updates:
        sets.append('quality = ?')
        vals.append(updates['quality'] or None)
    if 'notify' in updates:
        sets.append('notify = ?')
        vals.append(1 if updates['notify'] else 0)
    if 'auto_delete_days' in updates:
        sets.append('auto_delete_days = ?')
        v = updates['auto_delete_days']
        vals.append(None if v is None else int(v))
    if 'playback_speed' in updates:
        sets.append('playback_speed = ?')
        vals.append(max(0.25, min(4.0, float(updates['playback_speed']))))
    if 'rate_limit_kbps' in updates:
        sets.append('rate_limit_kbps = ?')
        vals.append(max(0, min(10_000_000, int(updates['rate_limit_kbps'] or 0))))
    if 'keep_last_n' in updates:
        sets.append('keep_last_n = ?')
        vals.append(max(0, min(100000, int(updates['keep_last_n'] or 0))))
    if 'max_storage_gb' in updates:
        sets.append('max_storage_gb = ?')
        vals.append(max(0.0, min(100000.0, float(updates['max_storage_gb'] or 0))))
    if 'max_video_duration' in updates:
        sets.append('max_video_duration = ?')
        v = updates['max_video_duration']
        vals.append(None if v is None or v == '' else max(0, min(100000, int(v))))
    if not sets:
        return
    vals.append(cid)
    conn = _get_conn()
    with conn:
        conn.execute(f'UPDATE channels SET {", ".join(sets)} WHERE id = ?', vals)


def delete_channel(cid, delete_files=True):
    """Remove a channel, its videos and its queued downloads.

    The videos' files are deleted too unless `delete_files` is False. Their
    storyboards always go: they are UnTube's own cache.
    """
    conn = _get_conn()
    videos = [dict(r) for r in conn.execute(
        'SELECT id, file_path, subtitle_path FROM videos WHERE channel_id = ?', (cid,))]
    folders = set()
    for v in videos:
        if delete_files:
            folders |= _delete_video_files(v)
        else:
            _delete_storyboard(v['id'])
    _prune_empty_folders(folders)
    with conn:
        conn.execute('DELETE FROM channels WHERE id = ?', (cid,))
        conn.execute('DELETE FROM videos WHERE channel_id = ?', (cid,))
        conn.execute('DELETE FROM channel_tags WHERE channel_id = ?', (cid,))
        conn.execute('DELETE FROM download_retries WHERE channel_id = ?', (cid,))


# ── Videos ──

def get_videos(channel_id=None, include_ghosts=True, page=1, per_page=100, status=None):
    conds, vals = [], []
    if channel_id:
        conds.append('channel_id = ?'); vals.append(channel_id)
    if not include_ghosts:
        conds.append('ghost = 0')
    if status is not None:
        conds.append('status = ?'); vals.append(status)
    where = (' WHERE ' + ' AND '.join(conds)) if conds else ''
    sort = 'ORDER BY downloaded_at DESC'
    total = _get_conn().execute(f'SELECT COUNT(*) FROM videos{where}', vals).fetchone()[0]
    rows = _get_conn().execute(
        f'SELECT * FROM videos{where} {sort} LIMIT ? OFFSET ?',
        vals + [per_page, (page - 1) * per_page]).fetchall()
    return [_row_to_video(r) for r in rows], total


def get_video(vid):
    r = _get_conn().execute('SELECT * FROM videos WHERE id = ?', (vid,)).fetchone()
    return _row_to_video(r) if r else None


def add_video(v):
    conn = _get_conn()
    with conn:
        conn.execute(
            # An upsert, not INSERT OR REPLACE: REPLACE deletes the old row
            # first, and with foreign keys on that cascades and silently drops
            # the video from playlists, tags and Watch Later.
            'INSERT INTO videos '
            '(id, title, description, channel_id, channel_name, duration, upload_date, '
            'view_count, like_count, thumbnail, file_path, downloaded_at, is_short, height, '
            'ghost, ghost_at, subtitle_path) '
            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) '
            'ON CONFLICT(id) DO UPDATE SET '
            'title=excluded.title, description=excluded.description, '
            'channel_id=excluded.channel_id, channel_name=excluded.channel_name, '
            'duration=excluded.duration, upload_date=excluded.upload_date, '
            'view_count=excluded.view_count, like_count=excluded.like_count, '
            'thumbnail=excluded.thumbnail, file_path=excluded.file_path, '
            'downloaded_at=excluded.downloaded_at, is_short=excluded.is_short, '
            'height=excluded.height, ghost=excluded.ghost, ghost_at=excluded.ghost_at, '
            'subtitle_path=excluded.subtitle_path',
            (v['id'], v.get('title', ''), v.get('description', ''),
             v.get('channel_id', ''), v.get('channel_name', ''),
             int(v.get('duration', 0) or 0), v.get('upload_date', ''),
             int(v.get('view_count', 0) or 0), int(v.get('like_count', 0) or 0),
             v.get('thumbnail', ''), v.get('file_path', ''),
             v.get('downloaded_at', ''), 1 if v.get('is_short') else 0,
             int(v.get('height', 0) or 0), 1 if v.get('ghost') else 0,
             v.get('ghost_at', ''), v.get('subtitle_path')))


def mark_video_ghost(vid):
    conn = _get_conn()
    with conn:
        conn.execute(
            "UPDATE videos SET ghost = 1, ghost_at = ?, file_path = '' WHERE id = ?",
            (datetime.now(timezone.utc).isoformat(), vid))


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
            'UPDATE videos SET view_count=?, like_count=?, description=?,'
            ' metadata_updates=COALESCE(metadata_updates,0)+1,'
            ' metadata_updated_at=? WHERE id=?',
            (view_count, like_count, description,
             datetime.now(timezone.utc).isoformat(), vid))


def set_video_status(vids, status, only_from=None, conn=None):
    """Set videos to 'active' or 'rejected'.

    rejected_at records when a video was rejected (rejected retention counts
    from then) and is cleared again on un-reject. Videos already in `status`
    keep their timestamp. With `only_from`, only videos currently in that
    status change. Returns the number of videos changed.
    """
    if isinstance(vids, str):
        vids = [vids]
    vids = list(vids)
    if not vids:
        return 0
    c = conn or _get_conn()
    stamp = datetime.now(timezone.utc).isoformat() if status == 'rejected' else ''
    changed = 0
    for i in range(0, len(vids), 500):
        chunk = vids[i:i + 500]
        sql = (f"UPDATE videos SET status=?, rejected_at=? "
               f"WHERE id IN ({','.join('?' * len(chunk))}) ")
        params = [status, stamp, *chunk]
        if only_from:
            sql += "AND COALESCE(status, 'active') = ?"
            params.append(only_from)
        else:
            sql += "AND COALESCE(status, 'active') != ?"
            params.append(status)
        changed += c.execute(sql, params).rowcount
    if conn is None:
        c.commit()
    return changed


def _delete_video_files(video):
    """Delete a video's file, every subtitle next to it and its storyboard.

    Only paths inside the downloads folder are touched. Returns the folders
    files were deleted from.
    """
    root = DOWNLOADS_DIR.resolve()
    targets = set()
    for key in ('file_path', 'subtitle_path'):
        rel = video.get(key)
        if rel:
            targets.add((DOWNLOADS_DIR / rel).resolve())
    rel = video.get('file_path')
    if rel:
        media = (DOWNLOADS_DIR / rel).resolve()
        stem = media.stem
        try:
            for vtt in glob.glob(subtitle_glob_pattern(media.with_suffix(''))):
                p = Path(vtt).resolve()
                if subtitle_lang(stem, p.name) is not None:
                    targets.add(p)
        except Exception as e:
            logger.warning(f"Could not list subtitles for {rel}: {e}")
    folders = set()
    for p in targets:
        try:
            if p.is_relative_to(root) and p.is_file():
                p.unlink()
                folders.add(p.parent)
        except Exception as e:
            logger.warning(f"Could not delete {p}: {e}")
    if video.get('id'):
        _delete_storyboard(video['id'])
    return folders


def _delete_storyboard(vid):
    for name in (f'{vid}.jpg', f'{vid}.json'):
        try:
            (STORYBOARD_DIR / name).unlink(missing_ok=True)
        except Exception:
            pass


def _prune_empty_folders(folders):
    """Remove folders under the downloads folder that are now empty, walking
    up towards it; a folder that still holds anything is left alone."""
    root = DOWNLOADS_DIR.resolve()
    for folder in sorted(folders, key=lambda p: len(p.parts), reverse=True):
        p = folder
        while p != root and p.is_relative_to(root):
            try:
                p.rmdir()
            except OSError:
                break
            p = p.parent


def delete_video(vid):
    """Delete a downloaded video. Every deletion path uses this.

    Every file it owns goes (media, all subtitle languages, storyboard). The
    row stays as a ghost so playlists and history still show it, the id is
    never downloaded again, and its watch progress is dropped. Returns False
    for an unknown video.
    """
    video = get_video(vid)
    if not video:
        return False
    _delete_video_files(video)
    mark_video_ghost(vid)
    add_deleted_id(vid)
    delete_watch_progress(vid)
    return True


def remove_video_record(vid):
    """Forget a deleted (ghost) video entirely. Its playlist, tag and Watch
    Later links go with the row; the id stays on the deleted list so channel
    checks never download it again."""
    add_deleted_id(vid)
    conn = _get_conn()
    with conn:
        for table in ('watch_progress', 'seen_videos', 'subtitle_jobs', 'download_retries'):
            conn.execute(f'DELETE FROM {table} WHERE video_id = ?', (vid,))
        conn.execute('DELETE FROM videos WHERE id = ? AND ghost = 1', (vid,))
    p = _local_thumb_path(vid)
    if p:
        try:
            p.unlink()
        except FileNotFoundError:
            pass


def get_existing_video_ids():
    return {r[0] for r in _get_conn().execute('SELECT id FROM videos')}


def has_channel_videos(cid):
    return _get_conn().execute(
        'SELECT 1 FROM videos WHERE channel_id = ? AND ghost = 0 LIMIT 1', (cid,)).fetchone() is not None


def get_downloaded_ids_for_channel(cid):
    # Ghosts (deleted videos) keep their row but are not on disk.
    return {r[0] for r in _get_conn().execute(
        'SELECT id FROM videos WHERE channel_id = ? AND ghost = 0', (cid,))}


def get_present_video_ids():
    """IDs of videos that are actually in the library (not deleted ghosts)."""
    return {r[0] for r in _get_conn().execute('SELECT id FROM videos WHERE ghost = 0')}


def search_videos(q, limit=30):
    pattern = f'%{q}%'
    rows = _get_conn().execute(
        "SELECT * FROM videos WHERE ghost = 0 AND LOWER(title) LIKE LOWER(?)"
        " ORDER BY downloaded_at DESC LIMIT ?",
        (pattern, limit)).fetchall()
    return [_row_to_video(r) for r in rows]


def count_channels_and_videos():
    conn = _get_conn()
    ch = conn.execute('SELECT COUNT(*) FROM channels').fetchone()[0]
    vids = conn.execute('SELECT COUNT(*) FROM videos').fetchone()[0]
    return ch, vids


# ── Watch progress ──

def get_watch_progress(vid):
    r = _get_conn().execute('SELECT time FROM watch_progress WHERE video_id = ?', (vid,)).fetchone()
    return r['time'] if r else 0


def get_all_watch_progress():
    rows = _get_conn().execute('SELECT video_id, time FROM watch_progress').fetchall()
    return {r['video_id']: r['time'] for r in rows}


def set_watch_progress(vid, t):
    conn = _get_conn()
    with conn:
        if t <= 0:
            conn.execute('DELETE FROM watch_progress WHERE video_id = ?', (vid,))
        else:
            conn.execute(
                'INSERT OR REPLACE INTO watch_progress (video_id, time, updated_at) VALUES (?,?,?)',
                (vid, t, datetime.now(timezone.utc).isoformat()))


def get_continue_watching(limit=12):
    """Videos that are partially watched (>= 30s in, < 95% done), most recent first."""
    rows = _get_conn().execute(
        'SELECT v.*, wp.time AS wp_time FROM watch_progress wp'
        ' JOIN videos v ON v.id = wp.video_id'
        ' WHERE v.ghost = 0 AND v.file_path != \'\''
        ' AND wp.time >= 30 AND (v.duration <= 0 OR wp.time / v.duration < 0.95)'
        ' ORDER BY wp.updated_at DESC LIMIT ?', (limit,)).fetchall()
    return [_row_to_video(r) for r in rows]


def delete_watch_progress(vid):
    conn = _get_conn()
    with conn:
        conn.execute('DELETE FROM watch_progress WHERE video_id = ?', (vid,))


def add_watch_seconds(n):
    today = date.today().isoformat()
    conn = _get_conn()
    with conn:
        conn.execute(
            'INSERT INTO watch_stats (date, seconds_watched) VALUES (?, ?) '
            'ON CONFLICT(date) DO UPDATE SET seconds_watched = seconds_watched + excluded.seconds_watched',
            (today, int(n))
        )


def get_watch_stats():
    today = date.today()
    week_start = (today - timedelta(days=today.weekday())).isoformat()
    month_start = today.replace(day=1).isoformat()
    today_str = today.isoformat()
    row = _get_conn().execute(
        'SELECT'
        '  COALESCE(SUM(CASE WHEN date = ? THEN seconds_watched END), 0),'
        '  COALESCE(SUM(CASE WHEN date >= ? THEN seconds_watched END), 0),'
        '  COALESCE(SUM(CASE WHEN date >= ? THEN seconds_watched END), 0),'
        '  COALESCE(SUM(seconds_watched), 0)'
        ' FROM watch_stats',
        (today_str, week_start, month_start)
    ).fetchone()
    return {
        'today':      row[0],
        'this_week':  row[1],
        'this_month': row[2],
        'all_time':   row[3],
    }


# ── Deleted / skipped IDs ──

def get_deleted_ids():
    return {r[0] for r in _get_conn().execute('SELECT video_id FROM deleted_ids')}


def add_deleted_id(vid):
    conn = _get_conn()
    with conn:
        conn.execute('INSERT OR IGNORE INTO deleted_ids (video_id) VALUES (?)', (vid,))


def remove_deleted_id(vid):
    conn = _get_conn()
    with conn:
        conn.execute('DELETE FROM deleted_ids WHERE video_id = ?', (vid,))


def remove_deleted_ids(vids):
    conn = _get_conn()
    with conn:
        conn.executemany('DELETE FROM deleted_ids WHERE video_id = ?', [(v,) for v in vids])


def get_skipped_ids():
    return {r[0] for r in _get_conn().execute('SELECT video_id FROM skipped_ids')}


def add_skipped_id(vid, reason='', channel_id=''):
    conn = _get_conn()
    now = datetime.now(timezone.utc).isoformat()
    with conn:
        conn.execute(
            'INSERT INTO skipped_ids (video_id, reason, channel_id, created_at) '
            'VALUES (?,?,?,?) ON CONFLICT(video_id) DO UPDATE SET '
            "reason=CASE WHEN excluded.reason != '' THEN excluded.reason ELSE skipped_ids.reason END, "
            "channel_id=CASE WHEN excluded.channel_id != '' THEN excluded.channel_id ELSE skipped_ids.channel_id END, "
            "created_at=CASE WHEN skipped_ids.created_at = '' THEN excluded.created_at ELSE skipped_ids.created_at END",
            (vid, str(reason or '')[:500], channel_id or '', now))


def get_skipped():
    return [dict(r) for r in _get_conn().execute(
        'SELECT video_id, reason, channel_id, created_at FROM skipped_ids '
        'ORDER BY created_at DESC, video_id DESC')]


def unskip_id(vid):
    conn = _get_conn()
    with conn:
        conn.execute('DELETE FROM skipped_ids WHERE video_id = ?', (vid,))


def unskip_reason(prefix):
    conn = _get_conn()
    with conn:
        return conn.execute('DELETE FROM skipped_ids WHERE reason LIKE ?', (prefix + '%',)).rowcount


def unskip_too_long(channel_id=None):
    """Re-allow videos skipped for their length, so the next check judges them again.

    With a channel, only that channel's videos. Without one (the global limit
    changed), every channel's except those with their own limit, which did not change.
    """
    conn = _get_conn()
    with conn:
        if channel_id is not None:
            return conn.execute(
                "DELETE FROM skipped_ids WHERE reason LIKE 'longer than%' AND channel_id = ?",
                (channel_id,)).rowcount
        return conn.execute(
            "DELETE FROM skipped_ids WHERE reason LIKE 'longer than%' AND (channel_id IS NULL "
            "OR channel_id NOT IN (SELECT id FROM channels WHERE max_video_duration IS NOT NULL))"
        ).rowcount


# ─── Failed-download retry queue ─────────────────────────────────────
RETRY_MAX_ATTEMPTS = 6


def _retry_url(stub, vid):
    return stub.get('url') or f'https://www.youtube.com/watch?v={vid}'


def claim_download(vid, channel, stub, priority=None):
    """Mark a job as in-flight *before* starting the worker.

    If the container dies mid-download, init_db() resets the row to 'queued'
    and the scheduler picks it up again. This is what makes the queue
    crash-safe without relying on .part files alone.
    """
    conn = _get_conn()
    now = datetime.now(timezone.utc)
    prio = int(priority if priority is not None else (stub.get('priority') or 0))
    with conn:
        conn.execute(
            'INSERT INTO download_retries'
            ' (video_id, channel_id, url, title, duration, thumbnail, attempts,'
            '  next_attempt, last_error, created_at, state, started_at, priority)'
            ' VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
            ' ON CONFLICT(video_id) DO UPDATE SET'
            '  channel_id=excluded.channel_id, url=excluded.url, title=excluded.title,'
            '  duration=excluded.duration, thumbnail=excluded.thumbnail,'
            '  state=\'downloading\', started_at=excluded.started_at,'
            '  next_attempt=excluded.next_attempt',
            (vid, channel.get('id', ''), _retry_url(stub, vid), stub.get('title', ''),
             int(stub.get('duration') or 0), stub.get('thumbnail', ''), 0,
             (now + timedelta(seconds=3600)).isoformat(), '', now.isoformat(),
             'downloading', now.isoformat(), prio))


def queue_download_retry(vid, channel, stub, error, count_attempt=True, defer_seconds=None):
    """Persist a failed download so it is retried even if a newer video appears.

    ``count_attempt=False`` is used for environmental deferrals (disk full,
    cancelled shutdown) where the job should wait without burning an attempt.
    """
    if is_permanent_error(error):
        clear_download_retry(vid)
        return False
    conn = _get_conn()
    s = get_settings()
    now = datetime.now(timezone.utc)
    with conn:
        row = conn.execute(
            'SELECT attempts FROM download_retries WHERE video_id = ?', (vid,)).fetchone()
        attempts = int(row['attempts'] if row else 0)
        if count_attempt:
            attempts += 1
        if count_attempt and attempts > RETRY_MAX_ATTEMPTS:
            conn.execute('DELETE FROM download_retries WHERE video_id = ?', (vid,))
            logger.error(f"  Giving up on {vid} after {RETRY_MAX_ATTEMPTS} attempts: {error}")
            log_activity('error', 'download',
                         f"Gave up on '{stub.get('title') or vid}' after {RETRY_MAX_ATTEMPTS} attempts",
                         {'video_id': vid, 'channel_id': channel.get('id', ''),
                          'error': str(error)[:300]})
            if s.get('notify_failures', True):
                _send_event_notification(
                    'download_failed', 'Download failed',
                    f"{stub.get('title') or vid} gave up after {RETRY_MAX_ATTEMPTS} attempts: {str(error)[:200]}",
                    {'id': vid, 'channel_id': channel.get('id', ''),
                     'channel_name': channel.get('name', ''),
                     'thumbnail': stub.get('thumbnail', '')})
            return False
        delay = retry_delay(attempts) if count_attempt else int(defer_seconds or 3600)
        next_at = (now + timedelta(seconds=delay)).isoformat()
        prio = int(stub.get('priority') or 0)
        conn.execute(
            'INSERT INTO download_retries'
            ' (video_id, channel_id, url, title, duration, thumbnail, attempts,'
            '  next_attempt, last_error, created_at, state, started_at, priority)'
            ' VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
            ' ON CONFLICT(video_id) DO UPDATE SET'
            '  channel_id=excluded.channel_id, url=excluded.url, title=excluded.title,'
            '  duration=excluded.duration, thumbnail=excluded.thumbnail,'
            '  attempts=excluded.attempts, next_attempt=excluded.next_attempt,'
            '  last_error=excluded.last_error, state=\'queued\', started_at=\'\'',
            (vid, channel.get('id', ''), _retry_url(stub, vid), stub.get('title', ''),
             int(stub.get('duration') or 0), stub.get('thumbnail', ''), attempts,
             next_at, str(error)[:500], now.isoformat(), 'queued', '', prio))
    logger.warning(f"  Queued download retry {attempts}/{RETRY_MAX_ATTEMPTS} for {vid} "
                   f"in {delay // 60} min")
    return True


def defer_download_retry(vid, seconds=3600):
    """Push the next attempt out while keeping the job queued."""
    conn = _get_conn()
    next_at = (datetime.now(timezone.utc) + timedelta(seconds=seconds)).isoformat()
    with conn:
        conn.execute("UPDATE download_retries SET next_attempt = ?, state='queued', started_at='' "
                     "WHERE video_id = ?", (next_at, vid))


def clear_download_retry(vid):
    conn = _get_conn()
    with conn:
        conn.execute('DELETE FROM download_retries WHERE video_id = ?', (vid,))


def get_due_retries(limit=10):
    now = datetime.now(timezone.utc).isoformat()
    return _get_conn().execute(
        "SELECT * FROM download_retries WHERE next_attempt <= ? AND state != 'downloading'"
        ' ORDER BY priority DESC, next_attempt LIMIT ?', (now, limit)).fetchall()


def get_download_queue():
    return [dict(r) for r in _get_conn().execute(
        'SELECT * FROM download_retries ORDER BY '
        "CASE state WHEN 'downloading' THEN 0 ELSE 1 END, priority DESC, next_attempt, created_at")]


def retry_download_now(vid):
    conn = _get_conn()
    with conn:
        row = conn.execute('SELECT 1 FROM download_retries WHERE video_id = ?', (vid,)).fetchone()
        if not row:
            return False
        conn.execute("UPDATE download_retries SET next_attempt = ?, state='queued', "
                     "started_at='', attempts=0 WHERE video_id = ?",
                     (datetime.now(timezone.utc).isoformat(), vid))
    return True


def run_download_now(vid):
    """Move a queued job to the front without resetting its attempt count."""
    conn = _get_conn()
    with conn:
        row = conn.execute(
            'SELECT priority FROM download_retries WHERE video_id = ?', (vid,)).fetchone()
        if not row:
            return False
        conn.execute(
            "UPDATE download_retries SET next_attempt=?, state='queued', started_at='', "
            "priority=? WHERE video_id = ?",
            (datetime.now(timezone.utc).isoformat(),
             max(50, int(row['priority'] or 0)), vid))
    return True


def enqueue_download(stub, channel, priority=10, skip_shorts=False):
    """Queue a manually selected video without going through the channel checker."""
    vid = stub.get('id')
    if not vid:
        return False
    with downloads_lock:
        if vid in active_downloads:
            return False
        active_downloads[vid] = {
            'id': vid, 'title': stub.get('title', ''), 'channel_name': channel.get('name', ''),
            'channel_id': channel.get('id', ''), 'thumbnail': stub.get('thumbnail', ''),
            'duration': stub.get('duration', 0), 'upload_date': '', 'view_count': 0,
            'progress': 0, 'status': 'queued',
            'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0,
        }
    try:
        claim_download(vid, channel, stub, priority=priority)
        quality = channel.get('quality') or get_settings().get('quality', '720')
        get_executor().submit(_worker, stub, channel, quality, skip_shorts, 0)
        return True
    except Exception as e:
        logger.error(f"Could not queue {vid}: {e}")
        remove_dl(vid)
        clear_download_retry(vid)
        return False


def _queue_waiting_reason(row, s, now_iso, free_gb):
    if row.get('state') == 'downloading':
        return 'Downloading now'
    if s.get('downloads_paused'):
        return 'Downloads paused'
    if _quiet_hours_active(s):
        return 'Quiet hours'
    min_free = float(s.get('min_free_gb') or 0)
    if min_free > 0 and free_gb >= 0 and free_gb < min_free:
        return 'Low disk space'
    next_at = row.get('next_attempt') or ''
    if next_at and next_at > now_iso:
        try:
            when = datetime.fromisoformat(next_at.replace('Z', '+00:00'))
            return f"Retry at {when.astimezone().strftime('%H:%M')}"
        except Exception:
            return 'Waiting for retry'
    return 'Queued'


def process_download_retries():
    """Scheduler job: re-queue failed downloads whose backoff has elapsed."""
    if not retry_running.acquire(blocking=False):
        return
    try:
        s = get_settings()
        if s.get('downloads_paused') or _quiet_hours_active(s):
            return
        rows = get_due_retries()
        if not rows:
            return
        quality = s.get('quality', '720')
        skip_shorts = s.get('skip_shorts', True)
        existing = get_existing_video_ids()
        skipped = get_skipped_ids()
        deleted = get_deleted_ids()
        for row in rows:
            vid = row['video_id']
            if vid in existing or vid in skipped or vid in deleted:
                clear_download_retry(vid)
                continue
            ch = get_channel(row['channel_id'])
            if not ch:
                clear_download_retry(vid)
                continue
            if ch.get('enabled') is False:
                continue
            with downloads_lock:
                if vid in active_downloads:
                    continue
                active_downloads[vid] = {
                    'id': vid, 'title': row['title'], 'channel_name': ch['name'],
                    'channel_id': ch['id'], 'thumbnail': row['thumbnail'],
                    'duration': row['duration'], 'upload_date': '', 'view_count': 0,
                    'progress': 0, 'status': 'queued',
                    'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0,
                }
            # Claim before submitting; a crash resets this on next startup.
            stub = {'id': vid, 'url': row['url'], 'title': row['title'],
                    'duration': row['duration'], 'thumbnail': row['thumbnail']}
            claim_download(vid, ch, stub)
            logger.info(f"  Retrying download ({row['attempts']}/{RETRY_MAX_ATTEMPTS}): "
                        f"'{row['title'] or vid}'")
            get_executor().submit(_worker, stub, ch, ch.get('quality') or quality,
                                  skip_shorts, 0)
    finally:
        retry_running.release()


# ─── yt-dlp ─────────────────────────────────────────────────────────

_rate_lock = threading.Lock()
_rate_last_times: dict[int, float] = {}

_hls_semaphore = threading.Semaphore(8)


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


def get_executor():
    global download_executor
    with executor_lock:
        if download_executor is None:
            download_executor = ThreadPoolExecutor(
                max_workers=get_settings().get('max_concurrent', 1))
        return download_executor


def rebuild_executor(n):
    global download_executor
    with executor_lock:
        if download_executor: download_executor.shutdown(wait=False)
        download_executor = ThreadPoolExecutor(max_workers=n)


def set_dl(v, d):
    with downloads_lock: active_downloads[v] = d


def update_dl(v, p):
    with downloads_lock:
        if v in active_downloads: active_downloads[v].update(p)


def remove_dl(v):
    with downloads_lock: active_downloads.pop(v, None); cancelled_downloads.discard(v)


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


def get_channel_info(url):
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
            with yt_dlp.YoutubeDL({**base_opts(), 'extract_flat': True, 'playlist_items': '1',
                                   'ignoreerrors': True}) as ydl:
                return ydl.extract_info(url.rstrip('/') + '/videos', download=False)
        info = _retry(_fetch, label=f'get_channel_info({url})')
        if not info:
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
    except Exception as e:
        logger.error(f"Channel info error: {e}"); return None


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
                                    'ignoreerrors': True,
                                    'playlist_items': f'1-{max_items}'}) as ydl:
                return ydl.extract_info(target, download=False)
        info = _retry(_fetch, label=f'fetch_channel_videos({base})')
        if not info:
            return [], 'YouTube returned no channel data (the channel may be unavailable)'
        for e in ((info or {}).get('entries') or []):
            if e and e.get('id'):
                videos.append({
                    'id': e['id'], 'title': e.get('title', 'Untitled'),
                    'url': e.get('url') or f"https://www.youtube.com/watch?v={e['id']}",
                    'duration': e.get('duration'),
                    'thumbnail': (e.get('thumbnails', [{}])[-1].get('url', '')
                                  if e.get('thumbnails') else ''),
                })
        logger.info(f"  {len(videos)} stubs from {base}")
        return videos, ''
    except Exception as e:
        logger.error(f"Fetch error for {base}: {e}")
        return [], str(e)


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


def max_days_to_dateafter(max_days):
    if not max_days or max_days <= 0:
        return None
    cutoff = datetime.now(timezone.utc) - timedelta(days=int(max_days))
    return cutoff.strftime('%Y%m%d')


def _check_video_age(url, max_days_old):
    """Check video age via yt-dlp (no download).
    Returns (allowed: bool, age_days: float, upload_date_str: str, info: dict|None)
    Cache hits return None for info since the full dict wasn't re-fetched.
    """
    if not max_days_old or max_days_old <= 0:
        return True, 0, '', None

    import re
    vid_match = re.search(r'[?&]v=([^&]+)', url) or re.search(r'youtu\.be/([^?&]+)', url)
    vid_id = vid_match.group(1) if vid_match else url

    with _age_cache_lock:
        if vid_id in _age_cache:
            cached_time, cached_age = _age_cache[vid_id]
            if time.time() - cached_time < 3600:
                allowed = cached_age <= max_days_old
                logger.info(f"  Age CACHED for {vid_id}: {cached_age:.0f}d (max {max_days_old}d) -> {'OK' if allowed else 'SKIP'}")
                return allowed, cached_age, '', None

    _rate_limit(1.5)
    try:
        def _fetch():
            with yt_dlp.YoutubeDL({**base_opts(), 'skip_download': True}) as ydl:
                return ydl.extract_info(url, download=False)
        info = _retry(_fetch, retries=2, delay=3, label=f'age_check({vid_id})')

        upload_date = info.get('upload_date', '') if info else ''  # YYYYMMDD
        if not upload_date or len(upload_date) != 8:
            logger.warning(f"  Could not find upload date for {vid_id}")
            return False, -1, '', None

        dt = datetime.strptime(upload_date, '%Y%m%d').replace(tzinfo=timezone.utc)
        age_days = (datetime.now(timezone.utc) - dt).total_seconds() / 86400
        upload_date_str = f"{upload_date[:4]}-{upload_date[4:6]}-{upload_date[6:]}"

        with _age_cache_lock:
            if len(_age_cache) >= _AGE_CACHE_MAX:
                oldest = sorted(_age_cache.keys(), key=lambda k: _age_cache[k][0])
                for k in oldest[:len(_age_cache) - _AGE_CACHE_MAX + 1]:
                    del _age_cache[k]
            _age_cache[vid_id] = (time.time(), age_days)

        if age_days > max_days_old:
            logger.info(f"  TOO OLD: {age_days:.0f} days > max {max_days_old} days — SKIP")
            return False, age_days, upload_date_str, info
        else:
            logger.info(f"  AGE OK: {age_days:.0f} days <= max {max_days_old} days — ALLOW")
            return True, age_days, upload_date_str, info

    except Exception as e:
        if is_permanent_error(e):
            # Members-only, private, removed: the caller records it as
            # skipped so it is not looked up again on every check.
            raise
        logger.error(f"  Age check error for {vid_id}: {e}")
        return False, -1, '', None


def _safe_filename(title):
    return safe_filename(title)


def _make_match_filter(skip_shorts, max_dur_mins):
    """Return a yt-dlp match_filter callback that rejects unwanted videos.

    Using a callable instead of a filter string means the duration limit is
    enforced against the fully extracted metadata for *every* download path
    (scheduled check, manual browse, one-off URL), not just when the caller
    happened to pass a duration in the stub.
    """
    return make_match_filter(skip_shorts, max_dur_mins, log=logger.info)


def _is_permanent_skip_error(err):
    return is_permanent_error(err)


def _skip_unavailable(stub, channel, err):
    """Record a video that can never be downloaded (members-only, private,
    removed) so checks and the queue stop trying it."""
    vid = stub['id']
    logger.info(f"  SKIP (unavailable): '{stub.get('title') or vid}' — {err}")
    log_activity('warning', 'download',
                 f"Skipped '{stub.get('title') or vid}': {str(err)[:200]}",
                 {'video_id': vid, 'channel_id': channel.get('id', '')})
    add_skipped_id(vid, str(err)[:300], channel.get('id', ''))


SUBTITLE_MAX_ATTEMPTS = 5


def _subtitle_langs():
    s = get_settings()
    langs = [x.strip() for x in str(s.get('subtitle_langs') or 'en').split(',') if x.strip()]
    return langs or ['en']


def enqueue_subtitle_job(vid, url, error=''):
    if not get_settings().get('subtitle_backfill', True):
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
    if not get_settings().get('subtitle_backfill', True):
        return 0
    conn = _get_conn()
    try:
        queued = conn.execute('SELECT COUNT(*) FROM subtitle_jobs').fetchone()[0]
        room = max(0, limit - queued)
        if not room:
            return 0
        rows = conn.execute(
            "SELECT id FROM videos WHERE ghost = 0 AND file_path != '' "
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
    if not get_settings().get('subtitle_backfill', True):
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


def _srt_to_vtt(text):
    """Small SRT → WebVTT converter for uploaded subtitle files."""
    import re
    text = str(text or '').replace('\r\n', '\n').replace('\r', '\n')
    lines = text.split('\n')
    out = ['WEBVTT', '']
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue
        if line.isdigit():
            i += 1
            continue
        if '-->' in line:
            line = re.sub(r'(\d{1,2}:\d{2}:\d{2}),(\d{3})', r'\1.\2', line)
            out.append(line)
            i += 1
            while i < len(lines) and lines[i].strip():
                out.append(lines[i].rstrip())
                i += 1
            out.append('')
        else:
            i += 1
    return '\n'.join(out).rstrip() + '\n'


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


def _worker(stub, channel, quality, skip_shorts, max_days_old):
    vid = stub['id']
    if is_cancelled(vid): remove_dl(vid); return None
    update_dl(vid, {'status': 'starting'})
    # Record the job before any network work so a crash is recoverable.
    claim_download(vid, channel, stub)

    s = get_settings()
    if s.get('downloads_paused') or _quiet_hours_active(s):
        reason = 'downloads are paused' if s.get('downloads_paused') else 'quiet hours'
        logger.info(f"  Deferring '{stub.get('title','')}': {reason}")
        queue_download_retry(vid, channel, stub, f'deferred: {reason}',
                             count_attempt=False, defer_seconds=900)
        log_activity('info', 'download',
                     f"Deferred '{stub.get('title') or vid}': {reason}",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        remove_dl(vid)
        return None

    min_free = float(s.get('min_free_gb') or 0)
    free = _free_gb()
    if min_free > 0 and free >= 0 and free < min_free:
        msg = f'only {free:.1f} GB free (minimum {min_free:g} GB)'
        logger.warning(f"  Disk guard: {msg}; deferring '{stub.get('title','')}'")
        log_activity('warning', 'download',
                     f"Deferred '{stub.get('title') or vid}': {msg}",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        queue_download_retry(vid, channel, stub, f'insufficient disk space: {msg}',
                             count_attempt=False)
        _notify_disk_low(free, min_free)
        remove_dl(vid)
        return None

    stub_dur = stub.get('duration') or 0
    max_dur_mins = effective_max_duration(channel, s)
    if max_dur_mins > 0 and stub_dur > max_dur_mins * 60:
        logger.info(f"  SKIP (>{max_dur_mins}min): '{stub.get('title','')}' ({stub_dur//60}min)")
        log_activity('info', 'download',
                     f"Skipped '{stub.get('title') or vid}': longer than {max_dur_mins} min",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        remove_dl(vid)
        add_skipped_id(vid, f'longer than {max_dur_mins} min ({stub_dur//60} min)',
                       channel.get('id', ''))
        clear_download_retry(vid)
        return None

    logger.info(f"Downloading: '{stub.get('title','')}'")
    log_activity('info', 'download', f"Starting '{stub.get('title') or vid}'",
                 {'video_id': vid, 'channel_id': channel.get('id', '')})
    _rate_limit(2.0)
    safe_ch = "".join(c for c in channel['name'] if c.isalnum() or c in (' ', '-', '_')).strip()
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
        # Duration / Shorts / members-only are enforced by the callable filter.
        'match_filter': _make_match_filter(skip_shorts, max_dur_mins),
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

    # "downloading" comes with the first bytes: until then YouTube is asked what there is.
    update_dl(vid, {'status': 'starting', 'progress': 0})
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
            if _is_permanent_skip_error(e) or 'premieres in' in msg or 'will begin in' in msg:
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
                queue_download_retry(vid, channel, stub, 'Interrupted by shutdown',
                                     count_attempt=False, defer_seconds=60)
                log_activity('info', 'download',
                             f"Paused '{stub.get('title') or vid}' for shutdown",
                             {'video_id': vid, 'channel_id': channel.get('id', '')})
                remove_dl(vid)
                return None
            for root, dirs, files in os.walk(str(DOWNLOADS_DIR / safe_ch)):
                for f in files:
                    if vid in f:
                        try: os.unlink(os.path.join(root, f))
                        except Exception: pass
            log_activity('info', 'download', f"Cancelled '{stub.get('title') or vid}'",
                         {'video_id': vid, 'channel_id': channel.get('id', '')})
            clear_download_retry(vid)
            remove_dl(vid)
            return None
        if _is_permanent_skip_error(last_err):
            _skip_unavailable(stub, channel, last_err)
            clear_download_retry(vid)
            remove_dl(vid)
            return None
        logger.error(f"Download error {stub['url']}: {last_err}")
        log_activity('error', 'download',
                     f"Download failed for '{stub.get('title') or vid}': {str(last_err)[:200]}",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        if not queue_download_retry(vid, channel, stub, last_err):
            # Queue refused it (permanent error). Record why instead of losing it.
            add_skipped_id(vid, str(last_err)[:300], channel.get('id', ''))
        remove_dl(vid)
        return None

    fp = None
    ch_base = DOWNLOADS_DIR / safe_ch
    for root, dirs, files in os.walk(str(ch_base)):
        for f in files:
            if vid in f and f.endswith('.mp4') and not f.endswith('.part'):
                full = Path(root) / f
                fp = str(full.relative_to(DOWNLOADS_DIR))
                break
        if fp:
            break

    if not fp:
        logger.info(f"  No file produced for '{stub.get('title','')}' — skipped")
        log_activity('warning', 'download',
                     f"No file produced for '{stub.get('title') or vid}'",
                     {'video_id': vid, 'channel_id': channel.get('id', '')})
        add_skipped_id(vid, 'no file was produced (filtered or unavailable)',
                       channel.get('id', ''))
        clear_download_retry(vid)
        remove_dl(vid)
        return None

    media_path = DOWNLOADS_DIR / fp
    media_probe = _probe_media(media_path)
    if s.get('verify_downloads', True) and not media_probe:
        logger.error(f"  Integrity check failed for '{stub.get('title','')}' ({fp})")
        log_activity('error', 'download',
                     f"Integrity check failed for '{stub.get('title') or vid}'",
                     {'video_id': vid, 'channel_id': channel.get('id', ''), 'path': fp})
        quarantined = _quarantine_file(media_path)
        queue_download_retry(vid, channel, stub,
                             f'integrity check failed (quarantined {quarantined.name if quarantined else "file"})')
        remove_dl(vid)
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
        'id': meta.get('id', vid),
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
        'is_short': False,
        'height': vid_height,
        'subtitle_path': vtt_fp,
    }
    try:
        add_video(entry)
        # Set explicitly: a re-download replaces the file, so an old mark is stale.
        _set_cover_embedded(entry['id'], cover in ('embedded', 'already'))
        clear_download_retry(vid)
        try:
            _apply_rules_to_video(entry['id'])
        except Exception as e:
            logger.warning(f"  Rules failed for {entry['id']}: {e}")
        if channel.get('notify'):
            threading.Thread(target=_send_notifications, args=(entry, channel), daemon=True).start()
        logger.info(f"Done: {entry['title']} -> {fp}")
        log_activity('success', 'download', f"Downloaded '{entry['title']}'",
                     {'video_id': entry['id'], 'channel_id': channel.get('id', ''),
                      'path': fp, 'height': vid_height})
    except Exception as e:
        # The file is safely on disk; startup scanning will register it, but
        # never leave the job stuck in active_downloads for this process.
        logger.error(f"  Could not register {vid} in the library: {e}")
    finally:
        remove_dl(vid)
    return entry


def _check_stub(stub, max_days_old):
    allowed, age, date_str, info = _check_video_age(stub['url'], max_days_old)
    if info:
        stub = {
            **stub,
            'title': info.get('title') or stub.get('title', ''),
            'duration': info.get('duration') or stub.get('duration', 0),
            'thumbnail': info.get('thumbnail') or stub.get('thumbnail', ''),
        }
    logger.info(f"  Pre-check '{stub.get('title','')}': allowed={allowed} age={age:.0f}d")
    return stub, allowed, age


def _record_channel_result(cid, error=''):
    """Update channel health and optionally auto-pause a repeatedly failing feed."""
    if cid == 'uncategorized':
        return
    conn = _get_conn()
    now = datetime.now(timezone.utc).isoformat()
    try:
        row = conn.execute('SELECT error_count, name FROM channels WHERE id = ?', (cid,)).fetchone()
        if not row:
            return
        if error:
            count = int(row['error_count'] or 0) + 1
            with conn:
                conn.execute('UPDATE channels SET last_checked=?, last_error=?, error_count=? '
                             'WHERE id=?', (now, str(error)[:300], count, cid))
            log_activity('warning', 'channel',
                         f"Channel check failed for '{row['name']}': {str(error)[:200]}",
                         {'channel_id': cid, 'error_count': count})
            s = get_settings()
            if s.get('notify_channel_errors') and count in (3, 10, 25):
                _send_event_notification('channel_error', 'Channel check failing',
                                         f"{row['name']}: {str(error)[:200]}")
            if s.get('auto_pause_failed_channels') and count >= int(s.get('auto_pause_after', 5) or 5):
                with conn:
                    conn.execute('UPDATE channels SET enabled=0 WHERE id=?', (cid,))
                logger.warning(f"  Auto-paused '{row['name']}' after {count} consecutive errors")
                log_activity('error', 'channel',
                             f"Auto-paused '{row['name']}' after {count} failed checks",
                             {'channel_id': cid, 'error_count': count})
                _send_event_notification('channel_paused', 'Channel paused',
                                         f"{row['name']} was paused after {count} failed checks: {str(error)[:200]}")
        else:
            was_failing = bool(row['error_count'])
            with conn:
                conn.execute("UPDATE channels SET last_checked=?, last_error='', error_count=0 "
                             'WHERE id=?', (now, cid))
            if was_failing:
                log_activity('success', 'channel', f"Channel recovered: '{row['name']}'",
                             {'channel_id': cid})
    except Exception as e:
        logger.warning(f"Could not record channel health for {cid}: {e}")


CHANNEL_CHECK_RETRY_MINUTES = 15
CHANNEL_CHECK_RETRY_ATTEMPTS = 2


def _schedule_channel_retry(channel_ids, attempt):
    """Retry transient channel-check failures without waiting for the full interval."""
    if _shutting_down.is_set() or not scheduler.running:
        return
    ids = sorted({str(cid) for cid in channel_ids if cid})
    if not ids or attempt < 1 or attempt > CHANNEL_CHECK_RETRY_ATTEMPTS:
        return
    delay = CHANNEL_CHECK_RETRY_MINUTES * attempt
    run_at = datetime.now(timezone.utc) + timedelta(minutes=delay)
    try:
        scheduler.add_job(
            check_for_new_videos, 'date', run_date=run_at,
            args=[None, ids, attempt], id='chk-retry',
            replace_existing=True, misfire_grace_time=300,
        )
        logger.info(f"Scheduled retry for {len(ids)} failed channel(s) in {delay} min")
        log_activity('info', 'check',
                     f"Retrying {len(ids)} failed channel(s) in {delay} min",
                     {'channel_ids': ids, 'attempt': attempt})
    except Exception as e:
        logger.warning(f"Could not schedule channel check retry: {e}")


def _queue_pending_check(channel_id):
    with _pending_checks_lock:
        _pending_checks.add(channel_id)
    logger.info(f"Check already running; queued a check for {channel_id or 'all channels'}")


def _run_pending_checks():
    with _pending_checks_lock:
        pending = set(_pending_checks)
        _pending_checks.clear()
    if not pending:
        return

    def _run():
        if None in pending:
            check_for_new_videos()
        else:
            for cid in pending:
                check_for_new_videos(cid)
    threading.Thread(target=_run, daemon=True).start()


def _switch_to_latest_when_done(switch):
    """Switch 'all'-mode channels to 'latest' once their backlog is downloaded.

    `switch` maps channel id -> ids queued by the check. This waits in its own
    thread so the check lock is not held for the whole backlog (which blocked
    every other channel's scheduled checks). If the container stops first the
    channel stays in 'all' mode and the next check picks up the rest.
    """
    def _wait():
        pending = {cid: set(ids) for cid, ids in switch.items()}
        while pending:
            with downloads_lock:
                active = set(active_downloads)
            for cid in list(pending):
                if pending[cid] & active:
                    continue
                del pending[cid]
                ch = get_channel(cid)
                if ch and ch.get('download_mode') == 'all' and ch.get('max_days_old', 0) > 0:
                    update_channel(cid, {'download_mode': 'latest'})
                    logger.info(f"  Auto-switched '{ch['name']}' to 'latest' mode")
            if pending:
                time.sleep(5)
    threading.Thread(target=_wait, daemon=True).start()


def check_for_new_videos(channel_id=None, retry_ids=None, retry_attempt=0):
    if not check_running.acquire(blocking=False):
        if not retry_ids:
            _queue_pending_check(channel_id)
        return
    try:
        logger.info("Checking...")
        log_activity('info', 'check',
                     f"Channel check started{f' for {channel_id}' if channel_id else ''}")
        if retry_ids:
            only_channel = False
            check_channels = [get_channel(cid) for cid in retry_ids]
        else:
            only_channel = bool(channel_id)
            check_channels = [get_channel(channel_id)] if only_channel else get_channels()
        s = get_settings()
        quality, skip_shorts = s.get('quality', '720'), s.get('skip_shorts', True)
        recover_days = float(s.get('latest_recover_hours') or 0) / 24.0
        existing = get_existing_video_ids()
        deleted = get_deleted_ids()
        skipped = get_skipped_ids()
        with downloads_lock: dling = set(active_downloads.keys())

        ex = get_executor()
        channels_to_switch = {}
        failed_ids = []

        for ch in check_channels:
            if not ch or ch.get('id') == 'uncategorized':
                continue
            if ch.get('enabled') is False and not only_channel:
                logger.info(f"  {ch['name']}: PAUSED — skipping")
                continue
            precheck_failed = 0
            mode = ch.get('download_mode', 'all')
            max_days = ch.get('max_days_old', 0)
            has_videos = has_channel_videos(ch['id'])
            logger.info(f"  {ch['name']}: mode={mode} max_days={max_days} has_videos={has_videos}")

            if not ch.get('url'):
                _record_channel_result(ch['id'], 'No URL configured')
                continue

            # Repair legacy URLs (watch links, trailing /videos) so the feed
            # fetch does not 404 forever.
            norm = normalize_channel_url(ch['url'])
            if norm is None:
                info = get_channel_info(ch['url'])
                norm = (info or {}).get('url')
                logger.info(f"  Resolved video URL to channel: {norm}")
            if norm is None:
                _record_channel_result(ch['id'], 'Not a channel URL (looks like a video link)')
                continue
            if norm and norm != ch['url']:
                update_channel(ch['id'], {'url': norm})
                ch['url'] = norm

            if mode == 'latest' or (mode == 'all' and has_videos and max_days > 0):
                fetch_count = 1
                if mode == 'latest' and recover_days > 0:
                    # Even when the user keeps the normal fetch count low,
                    # look back a little so a missed upload can be recovered.
                    fetch_count = max(5, min(10, int(s.get('check_fetch_count', 100) or 100)))
            else:
                fetch_count = s.get('check_fetch_count', 100)

            stubs, err = fetch_channel_videos(ch['url'], fetch_count)
            if err:
                _record_channel_result(ch['id'], err)
                failed_ids.append(ch['id'])
                continue
            _record_channel_result(ch['id'], '')

            if mode == 'latest' and stubs and recover_days <= 0:
                stubs = stubs[:1]

            new_stubs = []
            for vs in stubs:
                if vs['id'] not in existing and vs['id'] not in dling \
                   and vs['id'] not in deleted and vs['id'] not in skipped:
                    new_stubs.append(vs)
                    existing.add(vs['id'])

            if not new_stubs:
                logger.info(f"  No new videos for {ch['name']}")
                if mode == 'all' and max_days > 0 and has_videos:
                    channels_to_switch[ch['id']] = []
                continue

            if mode == 'latest' and recover_days > 0:
                # Look back a few uploads and download the newest one inside the
                # recovery window, so a missed upload is not lost forever.
                # Uploads that can never be downloaded (members-only, private)
                # are recorded as skipped and do not use up a look-back slot,
                # so they cannot hide a public upload behind them.
                check_max = recover_days if not max_days else min(max_days, recover_days)
                if check_max <= 0:
                    check_max = recover_days
                allowed_stubs = []
                looked_at = 0
                for vs in new_stubs:
                    if looked_at >= 3:
                        break
                    try:
                        stub, allowed, age = _check_stub(vs, check_max)
                    except Exception as e:
                        if is_permanent_error(e):
                            _skip_unavailable(vs, ch, e)
                            continue
                        looked_at += 1
                        logger.error(f"  Pre-check failed: {e}")
                        continue
                    looked_at += 1
                    if allowed:
                        allowed_stubs.append(stub)
                        logger.info(f"  Latest recovery: downloading '{stub.get('title','')}' "
                                    f"({age:.0f}d old)")
                        break
                    if age > 0 and check_max > 0 and age > check_max:
                        # Candidates are newest-first; everything older is also
                        # outside the recovery window.
                        logger.info(f"  Newest upload is {age:.0f}d old (window "
                                    f"{check_max:.1f}d); no recovery needed")
                        break
                if not allowed_stubs:
                    logger.info(f"  No recoverable recent upload for {ch['name']}")
            elif max_days and max_days > 0:
                logger.info(f"  Pre-checking {len(new_stubs)} videos for age (max {max_days}d)...")
                check_pool = ThreadPoolExecutor(max_workers=min(2, len(new_stubs)))
                check_futures = {
                    check_pool.submit(_check_stub, vs, max_days): vs
                    for vs in new_stubs
                }
                allowed_stubs = []
                for fut, vs in check_futures.items():
                    try:
                        stub, allowed, _age = fut.result(timeout=30)
                        if allowed:
                            allowed_stubs.append(stub)
                    except Exception as e:
                        if is_permanent_error(e):
                            _skip_unavailable(vs, ch, e)
                            continue
                        precheck_failed += 1
                        logger.error(f"  Pre-check failed: {e!r}")
                check_pool.shutdown(wait=False)
                logger.info(f"  {len(allowed_stubs)}/{len(new_stubs)} passed age check")
            else:
                allowed_stubs = new_stubs

            queued_ids = []
            for vs in allowed_stubs:
                with downloads_lock:
                    if vs['id'] in active_downloads:
                        queued_ids.append(vs['id'])
                        continue
                    dling.add(vs['id'])
                    active_downloads[vs['id']] = {
                        'id': vs['id'], 'title': vs.get('title', ''),
                        'channel_name': ch['name'], 'channel_id': ch['id'],
                        'thumbnail': vs.get('thumbnail', ''),
                        'duration': vs.get('duration', 0),
                        'upload_date': '', 'view_count': 0,
                        'progress': 0, 'status': 'queued',
                        'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0,
                    }
                ch_quality = ch.get('quality') or quality
                ex.submit(_worker, vs, ch, ch_quality, skip_shorts, 0)
                queued_ids.append(vs['id'])

            if mode == 'all' and max_days > 0:
                if precheck_failed:
                    # Switching now would skip these for good ('latest' only
                    # looks back a few days); stay in 'all' and retry next check.
                    logger.warning(f"  {precheck_failed} age pre-check(s) failed for "
                                   f"{ch['name']}; staying in 'all' mode")
                else:
                    channels_to_switch[ch['id']] = queued_ids

            time.sleep(3)

        if channels_to_switch:
            _switch_to_latest_when_done(channels_to_switch)

        if failed_ids and not only_channel and retry_attempt < CHANNEL_CHECK_RETRY_ATTEMPTS:
            _schedule_channel_retry(failed_ids, retry_attempt + 1)

        logger.info("Check done.")
        log_activity('info', 'check', 'Channel check finished')
    finally:
        check_running.release()
        _run_pending_checks()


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
            'SELECT id, title FROM videos WHERE ghost = 0'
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


@app.route('/api/channels', methods=['GET'])
def r_channels():
    channels = get_channels()
    if request.args.get('latest') == '1':
        latest = feed.latest_uploads(_get_conn())
        channels = [{**c, 'latest_upload': latest.get(c['id'], '')} for c in channels]
    return jsonify(channels)


@app.route('/api/channels', methods=['POST'])
@require_api_key
def r_add():
    d = _json_object(); url = str(d.get('url') or '').strip()
    if not url: return jsonify({'error': 'URL required'}), 400
    import re as _re
    if not _re.match(r'^https?://', url, _re.I):
        if url.startswith('@'):
            url = 'https://www.youtube.com/' + url
        elif url.lower().startswith(('youtube.com', 'www.youtube.com', 'm.youtube.com')):
            url = 'https://' + url
        else:
            url = 'https://www.youtube.com/' + url
    from urllib.parse import urlparse as _urlparse
    _host = _urlparse(url).hostname or ''
    _yt_hosts = ('youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com')
    if _host not in _yt_hosts:
        return jsonify({'error': 'Only YouTube URLs are supported'}), 400
    info = get_channel_info(url)
    if not info: return jsonify({'error': 'Could not fetch channel.'}), 400
    info['download_mode'] = d.get('download_mode', 'all')
    try:
        info['max_days_old'] = max(0, int(d.get('max_days_old', 0) or 0))
    except (TypeError, ValueError):
        info['max_days_old'] = 0
    info['enabled'] = True
    if channel_exists(info['id']):
        return jsonify({'error': 'Already added'}), 409
    add_channel(info)
    # Check just the new channel (queued if another check is running).
    threading.Thread(target=check_for_new_videos, args=(info['id'],), daemon=True).start()
    return jsonify(info), 201


@app.route('/api/channels/<cid>', methods=['PUT'])
@require_api_key
def r_upd(cid):
    ch = get_channel(cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    updates = dict(request.json or {})
    if 'url' in updates:
        raw = str(updates.get('url') or '').strip()
        if raw:
            norm = normalize_channel_url(raw)
            if norm is None:
                return jsonify({'error': 'That is a video URL; enter the channel URL instead'}), 400
            updates['url'] = norm or raw
    try:
        update_channel(cid, updates)
    except (TypeError, ValueError) as e:
        return jsonify({'error': f'Invalid channel setting: {e}'}), 400
    updated = get_channel(cid)
    if 'max_video_duration' in updates:
        s = get_settings()
        if duration_limit_raised(effective_max_duration(ch, s), effective_max_duration(updated, s)):
            removed = unskip_too_long(cid)
            if removed:
                logger.info(f"Raised the duration limit of '{updated['name']}'; "
                            f"re-queued {removed} previously skipped videos")
    return jsonify(updated)


@app.route('/api/channels/<cid>', methods=['DELETE'])
@require_api_key
def r_del(cid):
    keep_files = request.args.get('keep_files', '').lower() in ('1', 'true', 'yes')
    delete_channel(cid, delete_files=not keep_files)
    return jsonify({'ok': True})


@app.route('/api/videos', methods=['GET'])
def r_vids():
    cid = request.args.get('channel_id')
    include_ghosts = request.args.get('include_ghosts', 'true') == 'true'
    status = request.args.get('status')
    page = max(1, _qint('page', 1))
    # The feed refreshes everything it has loaded (up to 1000) in one request.
    per_page = max(1, min(1000, _qint('per_page', 100)))
    vids, total = get_videos(channel_id=cid, include_ghosts=include_ghosts, page=page, per_page=per_page, status=status)
    return jsonify({'videos': vids, 'total': total, 'page': page, 'per_page': per_page,
                    'pages': max(1, -(-total // per_page))})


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
def r_feed():
    """A list of videos as light cards, filtered and sorted over the whole library."""
    try:
        return jsonify(feed.feed_page(
            _get_conn(), **_feed_filters(request.args),
            sort=request.args.get('sort', 'date'),
            watched=request.args.get('watched', '1') != '0',
            ghosts=request.args.get('ghosts', '1') != '0',
            page=max(1, _qint('page', 1)),
            per_page=max(1, min(200, _qint('per_page', 100)))))
    except ValueError as e:
        return jsonify({'error': str(e)}), 400


@app.route('/api/feed/watched', methods=['POST'])
@require_api_key
def r_feed_watched():
    """Marks everything a feed request covers as watched."""
    given = request.get_json(silent=True)
    if not isinstance(given, dict):  # never "everything" by mistake
        return jsonify({'error': 'Say which videos'}), 400
    try:
        return jsonify({'marked': feed.mark_watched(_get_conn(), **_feed_filters(given))})
    except ValueError as e:
        return jsonify({'error': str(e)}), 400


@app.route('/api/watch/<vid>', methods=['GET'])
def r_watch(vid):
    v = feed.video_page(_get_conn(), vid, int(get_settings().get('new_badge_days', 2)))
    return jsonify(v) if v else (jsonify({'error': 'This video is not in your library.'}), 404)


@app.route('/api/changes', methods=['GET'])
def r_changes():
    """One cheap request that tells the page which lists to load again."""
    conn, s = _get_conn(), get_settings()
    return jsonify({'topics': feed.signatures(conn, s),
                    'counts': feed.counts(conn, int(s.get('new_badge_days', 2))),
                    'downloads': list(get_all_dl().values())})


@app.route('/api/videos/<vid>', methods=['GET'])
def r_vid(vid):
    v = get_video(vid)
    if not v: return jsonify({'error': 'Not found'}), 404
    return jsonify(v)


@app.route('/api/videos/<vid>/subtitle')
def r_subtitle(vid):
    v = get_video(vid)
    if not v or not v.get('subtitle_path'):
        return '', 404
    fp = (DOWNLOADS_DIR / v['subtitle_path']).resolve()
    if not fp.is_relative_to(DOWNLOADS_DIR.resolve()):
        return '', 404
    if not fp.exists():
        return '', 404
    return send_from_directory(str(fp.parent), fp.name, mimetype='text/vtt')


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
def r_subtitle_tracks(vid):
    tracks = _subtitle_tracks(get_video(vid))
    return jsonify([{'lang': t['lang'], 'default': t['default'],
                     'url': f'/api/videos/{vid}/subtitles/{t["lang"]}'} for t in tracks])


@app.route('/api/videos/<vid>/subtitles/<lang>', methods=['GET'])
def r_subtitle_track(vid, lang):
    video = get_video(vid)
    for t in _subtitle_tracks(video):
        if t['lang'] == lang:
            folder = (DOWNLOADS_DIR / video['file_path']).parent.resolve()
            if not folder.is_relative_to(DOWNLOADS_DIR.resolve()):
                break
            return send_from_directory(str(folder), t['file'], mimetype='text/vtt')
    return '', 404


@app.route('/api/videos/<vid>/subtitles', methods=['POST'])
@require_api_key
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
    text = raw.decode('utf-8-sig', 'replace').strip()
    if not text:
        return jsonify({'error': 'Subtitle file is empty'}), 400
    name = (upload.filename or '').lower()
    if name.endswith('.srt'):
        text = _srt_to_vtt(text)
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
    log_activity('success', 'subtitle', f"Uploaded subtitles for '{video['title']}'",
                 {'video_id': vid, 'path': rel})
    return jsonify({'ok': True, 'subtitle_path': rel, 'default': make_default})


@app.route('/api/downloads', methods=['GET'])
def r_dls():
    r = list(get_all_dl().values())
    cid = request.args.get('channel_id')
    if cid: r = [d for d in r if d.get('channel_id') == cid]
    return jsonify(r)


@app.route('/api/downloads/<vid>/cancel', methods=['POST'])
@require_api_key
def r_cancel(vid):
    with downloads_lock:
        if vid in active_downloads:
            cancelled_downloads.add(vid); active_downloads[vid]['status'] = 'cancelling'
            return jsonify({'ok': True})
    return jsonify({'error': 'Not found'}), 404


@app.route('/api/downloads/cancel-all', methods=['POST'])
@require_api_key
def r_cancel_all():
    with downloads_lock:
        for vid in active_downloads:
            cancelled_downloads.add(vid); active_downloads[vid]['status'] = 'cancelling'
    return jsonify({'ok': True})


@app.route('/api/downloads/control', methods=['GET'])
def r_download_control():
    s = get_settings()
    return jsonify({
        'paused': bool(s.get('downloads_paused')),
        'quiet_hours_enabled': bool(s.get('quiet_hours_enabled')),
        'quiet_hours_start': s.get('quiet_hours_start', '23:00'),
        'quiet_hours_end': s.get('quiet_hours_end', '07:00'),
        'quiet_hours_active': _quiet_hours_active(s),
        'rate_limit_kbps': int(s.get('download_rate_limit_kbps') or 0),
    })


@app.route('/api/downloads/pause', methods=['POST'])
@require_api_key
def r_downloads_pause():
    s = get_settings(); s['downloads_paused'] = True; save_settings(s)
    log_activity('info', 'download', 'Downloads paused from the web UI')
    return jsonify({'ok': True, 'paused': True})


@app.route('/api/downloads/resume', methods=['POST'])
@require_api_key
def r_downloads_resume():
    s = get_settings(); s['downloads_paused'] = False; save_settings(s)
    log_activity('info', 'download', 'Downloads resumed from the web UI')
    threading.Thread(target=process_download_retries, daemon=True).start()
    return jsonify({'ok': True, 'paused': False})


@app.route('/api/downloads/queue', methods=['GET'])
def r_dl_queue():
    rows = get_download_queue()
    s = get_settings()
    now_iso = datetime.now(timezone.utc).isoformat()
    free = _free_gb()
    for row in rows:
        row['waiting_reason'] = _queue_waiting_reason(row, s, now_iso, free)
    return jsonify({
        'queue': rows,
        'count': len(rows),
        'max_attempts': RETRY_MAX_ATTEMPTS,
        'paused': bool(s.get('downloads_paused')),
        'quiet_hours_enabled': bool(s.get('quiet_hours_enabled')),
        'quiet_hours_active': _quiet_hours_active(s),
        'rate_limit_kbps': int(s.get('download_rate_limit_kbps') or 0),
    })


@app.route('/api/downloads/queue/<vid>/priority', methods=['PUT'])
@require_api_key
def r_dl_queue_priority(vid):
    try:
        priority = max(0, min(100, int((request.json or {}).get('priority', 0))))
    except Exception:
        return jsonify({'error': 'Invalid priority'}), 400
    conn = _get_conn()
    with conn:
        n = conn.execute('UPDATE download_retries SET priority=? WHERE video_id=?',
                         (priority, vid)).rowcount
    if not n:
        return jsonify({'error': 'Not found'}), 404
    return jsonify({'ok': True, 'priority': priority})


@app.route('/api/downloads/queue/<vid>/run', methods=['POST'])
@require_api_key
def r_dl_queue_run(vid):
    with downloads_lock:
        if vid in active_downloads:
            return jsonify({'error': 'Already downloading'}), 409
    if not run_download_now(vid):
        return jsonify({'error': 'Not found'}), 404
    threading.Thread(target=process_download_retries, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/<vid>/retry', methods=['POST'])
@require_api_key
def r_dl_queue_retry(vid):
    with downloads_lock:
        if vid in active_downloads:
            return jsonify({'error': 'Already downloading'}), 409
    if not retry_download_now(vid):
        return jsonify({'error': 'Not found'}), 404
    threading.Thread(target=process_download_retries, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/<vid>', methods=['DELETE'])
@require_api_key
def r_dl_queue_remove(vid):
    clear_download_retry(vid)
    return jsonify({'ok': True})


@app.route('/api/downloads/queue/retry-all', methods=['POST'])
@require_api_key
def r_dl_queue_retry_all():
    conn = _get_conn()
    now = datetime.now(timezone.utc).isoformat()
    with conn:
        n = conn.execute(
            "UPDATE download_retries SET next_attempt=?, state='queued', started_at='', attempts=0 "
            "WHERE state != 'downloading'",
            (now,)).rowcount
    threading.Thread(target=process_download_retries, daemon=True).start()
    return jsonify({'ok': True, 'queued': n})


@app.route('/api/subtitles/missing', methods=['GET'])
def r_missing_subtitles():
    limit = max(1, min(200, _qint('limit', 50)))
    rows = _get_conn().execute(
        "SELECT id, title, channel_id, channel_name, file_path, subtitle_checked FROM videos "
        "WHERE ghost = 0 AND file_path != '' AND (subtitle_path IS NULL OR subtitle_path = '') "
        'ORDER BY downloaded_at DESC LIMIT ?', (limit,)).fetchall()
    jobs = {r['video_id']: dict(r) for r in _get_conn().execute('SELECT * FROM subtitle_jobs')}
    out = []
    for r in rows:
        d = dict(r)
        d['job'] = jobs.get(r['id'])
        out.append(d)
    return jsonify(out)


@app.route('/api/subtitles/<vid>/retry', methods=['POST'])
@require_api_key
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
def r_skipped_details():
    return jsonify(get_skipped())


@app.route('/api/skipped/<vid>', methods=['DELETE'])
@require_api_key
def r_unskip(vid):
    unskip_id(vid)
    clear_download_retry(vid)
    return jsonify({'ok': True})


@app.route('/api/skipped/unskip-duration', methods=['POST'])
@require_api_key
def r_unskip_duration():
    n = unskip_reason('longer than')
    return jsonify({'ok': True, 'removed': n})


@app.route('/api/skipped/clear', methods=['POST'])
@require_api_key
def r_clear_skipped():
    conn = _get_conn()
    with conn:
        n = conn.execute('DELETE FROM skipped_ids').rowcount
    return jsonify({'ok': True, 'removed': n})


@app.route('/api/downloads/oneoff', methods=['POST'])
@require_api_key
def r_oneoff():
    import re
    url = (request.json or {}).get('url', '').strip()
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
    with downloads_lock:
        if vid_id in active_downloads:
            return jsonify({'error': 'This video is already downloading',
                            'video_id': vid_id}), 409
    remove_deleted_id(vid_id)

    s = get_settings()
    # Fetch metadata up front so the duration limit (and the title/thumbnail)
    # apply to one-off downloads too. Previously the stub had no duration, so
    # the limit was silently bypassed on this path.
    stub = fetch_video_stub(vid_id, url)
    stub['priority'] = 10
    max_dur = int(s.get('max_video_duration', 60) or 0)
    dur = int(stub.get('duration') or 0)
    if max_dur > 0 and dur > max_dur * 60:
        logger.info(f"  SKIP (>{max_dur}min): '{stub.get('title', vid_id)}' ({dur // 60}min)")
        return jsonify({
            'error': f"Video is {dur // 60} min long; the limit is {max_dur} min"
        }), 400

    if not channel_exists('uncategorized'):
        add_channel({'id': 'uncategorized', 'name': 'Uncategorized', 'url': '',
                     'thumbnail': '', 'download_mode': 'all', 'enabled': 1})
    channel = get_channel('uncategorized')
    quality = channel.get('quality') or s.get('quality', '720')
    set_dl(vid_id, {'video_id': vid_id, 'id': vid_id, 'title': stub.get('title', vid_id),
                    'channel_name': 'Uncategorized', 'channel_id': 'uncategorized',
                    'thumbnail': stub.get('thumbnail', ''),
                    'duration': stub.get('duration', 0),
                    'upload_date': '', 'view_count': 0,
                    'status': 'queued', 'progress': 0,
                    'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0})
    get_executor().submit(_worker, stub, channel, quality, False, 0)
    return jsonify({'ok': True, 'video_id': vid_id, 'title': stub.get('title', vid_id)})


@app.route('/api/export', methods=['GET'])
@require_api_key
def r_export():
    data = {
        'version': 1,
        'exported_at': datetime.now(timezone.utc).isoformat(),
        'channels': [c for c in get_channels() if c['id'] != 'uncategorized'],
        'settings': get_settings(),
        'watch_progress': get_all_watch_progress(),
    }
    date_str = datetime.now().strftime('%Y-%m-%d')
    from flask import Response
    return Response(
        json.dumps(data, indent=2),
        mimetype='application/json',
        headers={'Content-Disposition': f'attachment; filename=untube-export-{date_str}.json'},
    )


@app.route('/api/import', methods=['POST'])
@require_api_key
def r_import():
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    try:
        data = json.loads(request.files['file'].read())
    except Exception:
        return jsonify({'error': 'Invalid JSON'}), 400
    if data.get('version') != 1:
        return jsonify({'error': 'Unsupported backup version'}), 400
    imported_channels = 0
    for ch in data.get('channels', []):
        if ch.get('id') and not channel_exists(ch['id']):
            add_channel(ch)
            imported_channels += 1
    if isinstance(data.get('settings'), dict):
        # Same validation as the settings page (an unchecked update allowed
        # e.g. an absolute cookie_file path), applied right away.
        try:
            save_settings(_apply_settings(data['settings'], get_settings()))
        except (TypeError, ValueError) as e:
            return jsonify({'error': f'Invalid setting in backup: {e}'}), 400
    imported_wp = 0
    conn = _get_conn()
    with conn:
        for vid_id, t in (data.get('watch_progress') or {}).items():
            conn.execute('INSERT OR IGNORE INTO watch_progress (video_id, time) VALUES (?, ?)', (vid_id, t))
            imported_wp += 1
    return jsonify({'ok': True, 'imported_channels': imported_channels, 'imported_watch_progress': imported_wp})


@app.route('/api/import/opml', methods=['POST'])
@require_api_key
def r_import_opml():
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
        if channel_exists(cid):
            skipped += 1
            continue
        name = cid
        for outline in root.iter('outline'):
            xml_url = outline.get('xmlUrl', '')
            m = re.search(r'channel_id=([A-Za-z0-9_-]+)', xml_url)
            if m and m.group(1) == cid:
                name = outline.get('text', '') or outline.get('title', '') or cid
                break
        add_channel({'id': cid, 'name': name, 'url': f'https://www.youtube.com/channel/{cid}'})
        imported += 1
    return jsonify({'ok': True, 'imported': imported, 'skipped': skipped, 'total_found': len(channel_ids)})


@app.route('/api/progress/<vid>', methods=['GET'])
def r_wp(vid): return jsonify({'video_id': vid, 'time': get_watch_progress(vid)})


@app.route('/api/progress/<vid>', methods=['PUT'])
@require_api_key
def r_wp_set(vid):
    try:
        t = float(_json_object().get('time', 0) or 0)
    except (TypeError, ValueError):
        return jsonify({'error': 'time must be a number'}), 400
    if t != t or t in (float('inf'), float('-inf')):
        return jsonify({'error': 'time must be a number'}), 400
    set_watch_progress(vid, t)
    return jsonify({'ok': True})


@app.route('/api/progress', methods=['GET'])
def r_wp_all(): return jsonify(get_all_watch_progress())


@app.route('/api/continue', methods=['GET'])
def r_continue(): return jsonify(get_continue_watching())


@app.route('/api/seen', methods=['GET'])
def r_seen_get():
    rows = _get_conn().execute('SELECT video_id FROM seen_videos').fetchall()
    return jsonify([r['video_id'] for r in rows])


@app.route('/api/seen', methods=['POST'])
@require_api_key
def r_seen_post():
    body = request.get_json(silent=True)
    ids = body if isinstance(body, list) else [(body or {}).get('video_id') if isinstance(body, dict) else None]
    ids = [str(i) for i in ids if i]
    conn = _get_conn()
    with conn:
        for vid in ids:
            if vid:
                conn.execute('INSERT OR IGNORE INTO seen_videos (video_id) VALUES (?)', (vid,))
    return jsonify({'ok': True})


@app.route('/api/new-counts', methods=['GET'])
def r_new_counts():
    s = get_settings()
    days = int(s.get('new_badge_days', 2))
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    rows = _get_conn().execute(
        'SELECT channel_id, COUNT(*) AS cnt FROM videos '
        'WHERE ghost = 0 AND downloaded_at > ? '
        'AND id NOT IN (SELECT video_id FROM seen_videos) '
        'GROUP BY channel_id',
        (cutoff,)
    ).fetchall()
    return jsonify({r['channel_id']: r['cnt'] for r in rows})


# Settings that may hold tokens (ntfy topics, Discord/Slack webhook secrets).
SECRET_SETTINGS = ('ntfy_url', 'webhook_url')


def _has_valid_api_key():
    if not API_KEY:
        return True
    key = request.headers.get('X-API-Key', '') or request.args.get('api_key', '')
    return hmac.compare_digest(str(key), str(API_KEY))


@app.route('/api/settings', methods=['GET'])
def r_settings():
    s = get_settings()
    if not _has_valid_api_key():
        # Without the key nothing can be changed anyway, so hide the URLs.
        # The flag tells the save route to ignore these fields if a client
        # sends the masked object back after the key is entered.
        for k in SECRET_SETTINGS:
            if s.get(k):
                s[k] = ''
        s['secrets_hidden'] = True
    return jsonify(s)


@app.route('/api/settings', methods=['PUT'])
@require_api_key
def r_upd_settings():
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        return jsonify({'error': 'JSON object required'}), 400
    try:
        s = _apply_settings(d, get_settings())
    except (TypeError, ValueError) as e:
        return jsonify({'error': f'Invalid setting value: {e}'}), 400
    save_settings(s)
    return jsonify(s)


ACCENTS = ('blue', 'red', 'teal', 'amber', 'violet', 'green', 'pink', 'none', 'custom')


def _apply_settings(d, s):
    """Validate the known keys of `d` into settings `s` (also used by import).

    Unknown keys are ignored. Changing the check interval or concurrency takes
    effect immediately.
    """
    if d.get('secrets_hidden'):
        d = {k: v for k, v in d.items() if k not in SECRET_SETTINGS}
    if 'quality' in d and str(d['quality']) in ('2160', '1440', '1080', '720', '480', '360', 'best'):
        s['quality'] = str(d['quality'])
    if 'skip_shorts' in d: s['skip_shorts'] = bool(d['skip_shorts'])
    if 'check_interval' in d:
        s['check_interval'] = max(1, int(d['check_interval'])); reschedule(s['check_interval'])
    if 'max_concurrent' in d:
        s['max_concurrent'] = max(1, min(10, int(d['max_concurrent']))); rebuild_executor(s['max_concurrent'])
    if 'max_video_duration' in d:
        new_dur = max(0, int(d['max_video_duration']))
        old_dur = int(s.get('max_video_duration', 60) or 0)
        s['max_video_duration'] = new_dur
        if duration_limit_raised(old_dur, new_dur):
            # A higher limit (or none) should re-allow videos that were only
            # skipped for being too long; the next check picks them up.
            removed = unskip_too_long()
            if removed:
                logger.info(f"Raised duration limit; re-queued {removed} previously skipped videos")
    if 'volume' in d:
        s['volume'] = max(0.0, min(1.0, float(d['volume'])))
    if 'autoplay' in d:
        s['autoplay'] = bool(d['autoplay'])
    if 'show_subtitles' in d:
        s['show_subtitles'] = bool(d['show_subtitles'])
    if 'subtitle_lang' in d:
        lang = str(d['subtitle_lang'] or '')[:32]
        s['subtitle_lang'] = ''.join(c for c in lang if c.isalnum() or c in '-_')
    if 'playback_rate' in d:
        try:
            s['playback_rate'] = max(0.25, min(3.0, float(d['playback_rate'])))
        except (TypeError, ValueError):
            pass
    sponsor_enabled = d.get('sponsorblock_enabled', d.get('skip_sponsors'))
    if sponsor_enabled is not None:
        s['sponsorblock_enabled'] = bool(sponsor_enabled)
    sponsor_categories = d.get('sponsorblock_categories', d.get('sponsor_categories'))
    if sponsor_categories is not None:
        s['sponsorblock_categories'] = _normalize_sponsor_categories(sponsor_categories)
    if 'playback_quality' in d:
        s['playback_quality'] = d['playback_quality']
    if 'player_mode' in d and d['player_mode'] in ('default', 'custom'):
        s['player_mode'] = d['player_mode']
    if 'new_badge_days' in d:
        s['new_badge_days'] = max(0, int(d['new_badge_days']))
    if 'feed_filter' in d and d['feed_filter'] in ('All', 'New', 'Today', 'This week', 'Unwatched', 'In progress'):
        s['feed_filter'] = d['feed_filter']
    if 'feed_sort' in d and d['feed_sort'] in ('date', 'views', 'channel'):
        s['feed_sort'] = d['feed_sort']
    if 'ntfy_url' in d:
        s['ntfy_url'] = str(d['ntfy_url']).strip()
    if 'webhook_url' in d:
        s['webhook_url'] = str(d['webhook_url']).strip()
    if 'app_url' in d:
        s['app_url'] = str(d['app_url'] or '').strip()[:300]
    if 'auto_delete_days' in d:
        s['auto_delete_days'] = max(0, int(d['auto_delete_days']))
    if 'feed_add_button' in d:
        s['feed_add_button'] = bool(d['feed_add_button'])
    if 'card_density' in d and d['card_density'] in ('compact', 'comfortable', 'spacious'):
        s['card_density'] = d['card_density']
    if 'view_mode' in d and d['view_mode'] in ('grid', 'list'):
        s['view_mode'] = d['view_mode']
    if 'thumbnail_size' in d and d['thumbnail_size'] in ('small', 'medium', 'large'):
        s['thumbnail_size'] = d['thumbnail_size']
    if 'subtitle_size' in d and d['subtitle_size'] in ('small', 'medium', 'large'):
        s['subtitle_size'] = d['subtitle_size']
    if 'subtitle_bg' in d and d['subtitle_bg'] in ('none', 'semi', 'solid'):
        s['subtitle_bg'] = d['subtitle_bg']
    if 'loop_video' in d:
        s['loop_video'] = bool(d['loop_video'])
    if 'watched_style' in d and d['watched_style'] in ('dim', 'strikethrough', 'normal', 'hidden'):
        s['watched_style'] = d['watched_style']
    if d.get('theme') in ('auto', 'light', 'dark'):
        s['theme'] = d['theme']
    if d.get('accent') in ACCENTS:
        s['accent'] = d['accent']
    if 'accent_custom' in d and re.fullmatch(r'(#[0-9a-fA-F]{6})?', str(d['accent_custom'])):
        s['accent_custom'] = str(d['accent_custom']).lower()
    if d.get('skin') in ('expressive', 'glass', 'dot'):
        s['skin'] = d['skin']
    if 'glass_tint' in d:
        s['glass_tint'] = max(0, min(100, int(d['glass_tint'])))
    if 'glass_colours' in d:
        s['glass_colours'] = bool(d['glass_colours'])
    if 'glass_strength' in d:
        s['glass_strength'] = max(0, min(100, int(d['glass_strength'])))
    if d.get('dot_accent') in ACCENTS:
        s['dot_accent'] = d['dot_accent']
    if 'dot_mono' in d:
        s['dot_mono'] = bool(d['dot_mono'])
    if 'incognito' in d:
        s['incognito'] = bool(d['incognito'])
    if 'check_fetch_count' in d:
        s['check_fetch_count'] = max(1, min(200, int(d['check_fetch_count'])))
    if 'dearrow_enabled' in d:
        s['dearrow_enabled'] = bool(d['dearrow_enabled'])
    if 'dearrow_titles' in d:
        s['dearrow_titles'] = bool(d['dearrow_titles'])
    if 'dearrow_thumbnails' in d:
        s['dearrow_thumbnails'] = bool(d['dearrow_thumbnails'])
    if 'comments_enabled' in d:
        s['comments_enabled'] = bool(d['comments_enabled'])
    if 'smart_retention_days' in d:
        s['smart_retention_days'] = max(0, int(d['smart_retention_days']))
    if 'smart_retention_protect_liked' in d:
        s['smart_retention_protect_liked'] = bool(d['smart_retention_protect_liked'])
    if 'rejected_retention_days' in d:
        s['rejected_retention_days'] = max(0, int(d['rejected_retention_days']))
    if 'playlist_countdown' in d:
        s['playlist_countdown'] = max(0, min(30, int(d['playlist_countdown'])))
    if 'subtitle_langs' in d:
        langs = ','.join(x.strip() for x in str(d['subtitle_langs']).split(',') if x.strip())
        s['subtitle_langs'] = langs or 'en'
    if 'subtitle_backfill' in d:
        s['subtitle_backfill'] = bool(d['subtitle_backfill'])
    if 'latest_recover_hours' in d:
        s['latest_recover_hours'] = max(0, min(24 * 30, int(d['latest_recover_hours'])))
    if 'min_free_gb' in d:
        s['min_free_gb'] = max(0.0, min(10000.0, float(d['min_free_gb'])))
    if 'notify_failures' in d:
        s['notify_failures'] = bool(d['notify_failures'])
    if 'notify_disk' in d:
        s['notify_disk'] = bool(d['notify_disk'])
    if 'notify_channel_errors' in d:
        s['notify_channel_errors'] = bool(d['notify_channel_errors'])
    if 'auto_pause_failed_channels' in d:
        s['auto_pause_failed_channels'] = bool(d['auto_pause_failed_channels'])
    if 'auto_pause_after' in d:
        s['auto_pause_after'] = max(1, min(100, int(d['auto_pause_after'])))
    if 'stale_part_days' in d:
        s['stale_part_days'] = max(0, min(3650, int(d['stale_part_days'])))
    if 'auto_cleanup_parts' in d:
        s['auto_cleanup_parts'] = bool(d['auto_cleanup_parts'])
    if 'codec_preference' in d and d['codec_preference'] in ('compatibility', 'efficiency'):
        s['codec_preference'] = d['codec_preference']
    if 'backup_enabled' in d:
        s['backup_enabled'] = bool(d['backup_enabled'])
    if 'backup_keep' in d:
        s['backup_keep'] = max(1, min(100, int(d['backup_keep'])))
    if 'cookie_file' in d:
        s['cookie_file'] = Path(str(d['cookie_file'])).name or 'cookies.txt'
    if 'downloads_paused' in d:
        s['downloads_paused'] = bool(d['downloads_paused'])
    if 'download_rate_limit_kbps' in d:
        s['download_rate_limit_kbps'] = max(0, min(10_000_000, int(d['download_rate_limit_kbps'] or 0)))
    if 'quiet_hours_enabled' in d:
        s['quiet_hours_enabled'] = bool(d['quiet_hours_enabled'])
    if 'quiet_hours_start' in d:
        s['quiet_hours_start'] = _normalize_hhmm(d['quiet_hours_start'], s.get('quiet_hours_start', '23:00'))
    if 'quiet_hours_end' in d:
        s['quiet_hours_end'] = _normalize_hhmm(d['quiet_hours_end'], s.get('quiet_hours_end', '07:00'))
    if 'verify_downloads' in d:
        s['verify_downloads'] = bool(d['verify_downloads'])
    s.pop('secrets_hidden', None)
    _sync_sponsor_settings(s)
    return s


# ─── Cookies ─────────────────────────────────────────────────────────

@app.route('/api/settings/cookies', methods=['GET'])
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
@require_api_key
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
    log_activity('success', 'settings', 'Cookies file uploaded', {'size': len(raw)})
    return jsonify({'ok': True, 'size': len(raw)})


@app.route('/api/settings/cookies', methods=['DELETE'])
@require_api_key
def r_cookies_delete():
    p = _cookie_path()
    try:
        if p.exists():
            p.unlink()
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    log_activity('info', 'settings', 'Cookies file removed')
    return jsonify({'ok': True})


# ─── Storage, cleanup and backups ────────────────────────────────────

@app.route('/api/storage/status', methods=['GET'])
def r_storage_status():
    try:
        usage = shutil.disk_usage(str(DOWNLOADS_DIR))
        total, used, free = usage.total, usage.used, usage.free
    except Exception:
        total = used = 0
        free = 0
    s = get_settings()
    media_bytes = 0
    try:
        for ch_dir in DOWNLOADS_DIR.iterdir():
            if ch_dir.is_dir():
                media_bytes += sum(f.stat().st_size for f in ch_dir.rglob('*') if f.is_file())
    except Exception:
        pass
    days_until_full = None
    try:
        oldest = _get_conn().execute(
            "SELECT MIN(downloaded_at) FROM videos WHERE ghost = 0 AND downloaded_at != ''"
        ).fetchone()[0]
        if oldest and media_bytes > 0:
            age_days = max(1, (datetime.now(timezone.utc) -
                               datetime.fromisoformat(oldest.replace('Z', '+00:00'))).days)
            per_day = media_bytes / age_days
            if per_day > 0:
                days_until_full = round(free / per_day)
    except Exception:
        pass
    return jsonify({
        'total_gb': round(total / 1024 ** 3, 2),
        'used_gb': round(used / 1024 ** 3, 2),
        'free_gb': round(free / 1024 ** 3, 2),
        'used_pct': round((used / total * 100) if total else 0, 1),
        'media_gb': round(media_bytes / 1024 ** 3, 2),
        'min_free_gb': float(s.get('min_free_gb') or 0),
        'days_until_full': days_until_full,
        'puid': PUID, 'pgid': PGID,
    })


@app.route('/api/storage/retention', methods=['POST'])
@require_api_key
def r_storage_retention():
    _enforce_channel_retention()
    log_activity('info', 'storage', 'Per-channel retention enforced manually')
    return jsonify({'ok': True})


def _extract_video_id_from_name(name):
    import re
    m = re.findall(r'\[([A-Za-z0-9_-]{11})\]', name)
    return m[-1] if m else None


def _scan_cleanup_candidates():
    s = get_settings()
    stale_days = int(s.get('stale_part_days', 14) or 0)
    cutoff = time.time() - stale_days * 86400
    parts = []
    orphans = []
    try:
        db_ids = get_existing_video_ids()
        queued_ids = {r['video_id'] for r in _get_conn().execute('SELECT video_id FROM download_retries')}
        with downloads_lock:
            active = set(active_downloads.keys())
        referenced = db_ids | queued_ids | active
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
        "WHERE ghost = 0 AND file_path != ''"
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


@app.route('/api/library/reconcile', methods=['GET'])
def r_library_reconcile():
    missing, untracked, duplicates = _scan_library_reconcile()
    return jsonify({
        'missing': missing,
        'untracked': untracked,
        'duplicates': duplicates,
    })


@app.route('/api/library/reconcile', methods=['POST'])
@require_api_key
def r_library_reconcile_action():
    action = str((request.json or {}).get('action') or '')
    missing, untracked, duplicates = _scan_library_reconcile()
    if action == 'mark_missing_ghost':
        # The media file is gone; this also clears its leftover subtitles
        # and storyboard the same way every other deletion does.
        for row in missing:
            delete_video(row['id'])
        log_activity('warning', 'storage',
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
        log_activity('success', 'storage',
                     f"Removed {removed} duplicate file(s), freed {round(freed / 1024 ** 3, 2)} GB")
        return jsonify({'ok': True, 'removed': removed, 'freed_bytes': freed})
    return jsonify({'error': 'Unknown action'}), 400


@app.route('/api/storage/cleanup', methods=['GET'])
def r_cleanup_preview():
    parts, orphans = _scan_cleanup_candidates()
    return jsonify({'parts': parts, 'orphans': orphans,
                    'parts_bytes': sum(p['size'] for p in parts),
                    'orphans_bytes': sum(o['size'] for o in orphans)})


@app.route('/api/storage/cleanup', methods=['POST'])
@require_api_key
def r_cleanup_run():
    d = request.json or {}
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
        log_activity('success', 'storage',
                     f"Cleanup removed {removed} file(s), freed {round(freed / 1024 ** 3, 2)} GB",
                     {'removed': removed, 'freed_bytes': freed})
    return jsonify({'ok': True, 'removed': removed, 'freed_bytes': freed})


@app.route('/api/storage/fix-permissions', methods=['POST'])
@require_api_key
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


def _validate_backup_db(path):
    try:
        if not path.exists() or path.stat().st_size < 4096:
            return 'Backup file is missing or empty'
        with open(path, 'rb') as f:
            if f.read(16) != b'SQLite format 3\x00':
                return 'Not a SQLite database'
        # A standalone backup is opened immutable, so checking it does not
        # leave -wal/-shm files behind (backups keep WAL mode). A database
        # with a live WAL (e.g. the running one) must read its WAL too.
        uri = path.resolve().as_posix()
        mode = 'mode=ro' if Path(f'{path}-wal').exists() else 'immutable=1'
        conn = sqlite3.connect(f'file:{uri}?{mode}', uri=True)
        try:
            ok = conn.execute('PRAGMA integrity_check').fetchone()[0]
            if ok != 'ok':
                return f'SQLite integrity check failed: {ok}'
            tables = {r[0] for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            missing = {'channels', 'videos', 'settings'} - tables
            if missing:
                return f"Not an UnTube database (missing: {', '.join(sorted(missing))})"
        finally:
            conn.close()
        return ''
    except Exception as e:
        return str(e)


@app.route('/api/backups', methods=['GET'])
def r_backups():
    backup_dir = DATA_DIR / 'backups'
    out = []
    if backup_dir.exists():
        for p in sorted(backup_dir.glob('db-*.sqlite'), key=lambda x: x.stat().st_mtime, reverse=True):
            out.append({'name': p.name, 'size': p.stat().st_size,
                        'created_at': datetime.fromtimestamp(p.stat().st_mtime, timezone.utc).isoformat()})
    return jsonify(out)


@app.route('/api/backups', methods=['POST'])
@require_api_key
def r_backup_now():
    dest = _backup_db('manual')
    if not dest:
        return jsonify({'error': 'Backup failed'}), 500
    return jsonify({'ok': True, 'name': dest.name, 'size': dest.stat().st_size})


@app.route('/api/backups/restore', methods=['POST'])
@require_api_key
def r_backup_restore():
    with downloads_lock:
        if active_downloads:
            return jsonify({'error': 'Finish or cancel active downloads first'}), 409
    upload = request.files.get('file')
    payload = request.get_json(silent=True) or {}
    name = str(payload.get('name') or request.form.get('name') or '').strip()
    source = None
    uploaded_tmp = None
    if upload is not None:
        uploaded_tmp = DATA_DIR / f'restore-upload-{int(time.time())}.sqlite'
        upload.save(uploaded_tmp)
        source = uploaded_tmp
    elif name:
        if not name.startswith('db-') or not name.endswith('.sqlite') or '/' in name or '\\' in name:
            return jsonify({'error': 'Invalid backup name'}), 400
        backup_dir = (DATA_DIR / 'backups').resolve()
        source = (backup_dir / name).resolve()
        if not source.is_relative_to(backup_dir) or not source.exists():
            return jsonify({'error': 'Backup not found'}), 404
    else:
        return jsonify({'error': 'Choose a backup or upload a database'}), 400

    err = _validate_backup_db(source)
    if err:
        if uploaded_tmp:
            uploaded_tmp.unlink(missing_ok=True)
        return jsonify({'error': err}), 400
    safety = _backup_db('pre-restore')
    if not safety:
        if uploaded_tmp:
            uploaded_tmp.unlink(missing_ok=True)
        return jsonify({'error': 'Could not create a safety backup'}), 500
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
        finally:
            src.close(); dst.close()
        log_activity('warning', 'backup',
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
    finally:
        if uploaded_tmp:
            uploaded_tmp.unlink(missing_ok=True)

    def _restart():
        time.sleep(1.5)
        os._exit(0)
    threading.Thread(target=_restart, daemon=True).start()
    return jsonify({'ok': True, 'restarting': True,
                    'safety_backup': safety.name})


@app.route('/api/backups/<name>', methods=['GET'])
@require_api_key
def r_backup_download(name):
    if not name.startswith('db-') or not name.endswith('.sqlite') or '/' in name or '\\' in name:
        abort(404)
    backup_dir = (DATA_DIR / 'backups').resolve()
    p = (backup_dir / name).resolve()
    if not p.is_relative_to(backup_dir) or not p.exists():
        abort(404)
    return send_from_directory(str(backup_dir), name, as_attachment=True)


@app.route('/api/backups/<name>', methods=['DELETE'])
@require_api_key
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
@require_api_key
def r_playlist_import_preview():
    d = request.json or {}
    url = str(d.get('url') or '').strip()
    try:
        limit = max(1, min(100, int(d.get('limit', 50))))
    except Exception:
        limit = 50
    if not url or not _youtube_host_ok(url):
        return jsonify({'error': 'Enter a YouTube video, playlist, or channel URL'}), 400
    try:
        with yt_dlp.YoutubeDL({
            **base_opts(), 'extract_flat': True, 'ignoreerrors': True,
            'playlist_items': f'1-{limit}',
        }) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as e:
        return jsonify({'error': str(e)[:400]}), 400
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
@require_api_key
def r_playlist_import():
    d = request.json or {}
    videos = d.get('videos') or []
    if not isinstance(videos, list) or not videos:
        return jsonify({'error': 'Select at least one video'}), 400
    if not channel_exists('uncategorized'):
        add_channel({'id': 'uncategorized', 'name': 'Uncategorized', 'url': '',
                     'thumbnail': '', 'download_mode': 'all', 'enabled': 1})
    channel = get_channel('uncategorized')
    s = get_settings()
    max_dur = int(s.get('max_video_duration', 60) or 0)
    existing = get_existing_video_ids()
    skipped_ids = get_skipped_ids()
    deleted = get_deleted_ids()
    queued_ids = {r['video_id'] for r in _get_conn().execute(
        'SELECT video_id FROM download_retries')}
    queued = skipped = failed = 0
    for item in videos[:100]:
        if not isinstance(item, dict):
            failed += 1; continue
        vid = str(item.get('id') or '').strip()
        if not vid or not all(c.isalnum() or c in '_-' for c in vid) or len(vid) != 11:
            failed += 1; continue
        if vid in existing or vid in skipped_ids or vid in deleted or vid in queued_ids:
            skipped += 1; continue
        dur = int(item.get('duration') or 0)
        if max_dur > 0 and dur > max_dur * 60:
            add_skipped_id(vid, f'longer than {max_dur} min ({dur // 60} min)', 'uncategorized')
            skipped += 1; continue
        stub = {
            'id': vid,
            'title': str(item.get('title') or vid)[:500],
            'duration': dur,
            'thumbnail': str(item.get('thumbnail') or ''),
            'url': str(item.get('url') or f'https://www.youtube.com/watch?v={vid}'),
            'priority': 10,
        }
        if enqueue_download(stub, channel, priority=10, skip_shorts=False):
            queued += 1
            queued_ids.add(vid)
        else:
            skipped += 1
    log_activity('success' if queued else 'info', 'download',
                 f"Playlist import queued {queued} video(s)",
                 {'queued': queued, 'skipped': skipped, 'failed': failed})
    return jsonify({'ok': True, 'queued': queued, 'skipped': skipped, 'failed': failed})


@app.route('/api/playlists', methods=['GET'])
def r_playlists():
    conn = _get_conn()
    rows = conn.execute('SELECT * FROM playlists ORDER BY updated_at DESC, name').fetchall()
    result = []
    for row in rows:
        pl = dict(row)
        count = conn.execute('SELECT COUNT(*) FROM playlist_videos WHERE playlist_id = ?', (pl['id'],)).fetchone()[0]
        pl['video_count'] = count
        result.append(pl)
    return jsonify(result)


@app.route('/api/playlists', methods=['POST'])
@require_api_key
def r_create_playlist():
    d = request.json or {}
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    pl_id = f'pl_{int(time.time() * 1000)}'
    now = datetime.now(timezone.utc).isoformat()
    conn = _get_conn()
    conn.execute('INSERT INTO playlists (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
                 (pl_id, name, d.get('description', ''), now, now))
    conn.commit()
    pl = conn.execute('SELECT * FROM playlists WHERE id = ?', (pl_id,)).fetchone()
    return jsonify(dict(pl)), 201


@app.route('/api/playlists/<pl_id>', methods=['PUT'])
@require_api_key
def r_update_playlist(pl_id):
    d = request.json or {}
    conn = _get_conn()
    pl = conn.execute('SELECT * FROM playlists WHERE id = ?', (pl_id,)).fetchone()
    if not pl:
        return jsonify({'error': 'Playlist not found'}), 404
    name = (d.get('name') or pl['name']).strip()
    desc = d.get('description', pl['description'])
    now = datetime.now(timezone.utc).isoformat()
    conn.execute('UPDATE playlists SET name = ?, description = ?, updated_at = ? WHERE id = ?',
                 (name, desc, now, pl_id))
    conn.commit()
    pl = conn.execute('SELECT * FROM playlists WHERE id = ?', (pl_id,)).fetchone()
    return jsonify(dict(pl))


@app.route('/api/playlists/<pl_id>', methods=['DELETE'])
@require_api_key
def r_delete_playlist(pl_id):
    conn = _get_conn()
    conn.execute('DELETE FROM playlists WHERE id = ?', (pl_id,))
    conn.execute('DELETE FROM playlist_videos WHERE playlist_id = ?', (pl_id,))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/playlists/<pl_id>/videos', methods=['GET'])
def r_playlist_videos(pl_id):
    conn = _get_conn()
    pl = conn.execute('SELECT * FROM playlists WHERE id = ?', (pl_id,)).fetchone()
    if not pl:
        return jsonify({'error': 'Playlist not found'}), 404
    rows = conn.execute('''
        SELECT v.*, pv.position, pv.added_at
        FROM playlist_videos pv
        JOIN videos v ON v.id = pv.video_id
        WHERE pv.playlist_id = ?
        ORDER BY pv.position, pv.added_at
    ''', (pl_id,)).fetchall()
    videos = [dict(r) for r in rows]
    return jsonify({'playlist': dict(pl), 'videos': videos})


@app.route('/api/playlists/<pl_id>/videos', methods=['POST'])
@require_api_key
def r_add_to_playlist(pl_id):
    d = request.json or {}
    video_ids = d.get('video_ids', [])
    if not video_ids:
        return jsonify({'error': 'No video IDs provided'}), 400
    conn = _get_conn()
    pl = conn.execute('SELECT * FROM playlists WHERE id = ?', (pl_id,)).fetchone()
    if not pl:
        return jsonify({'error': 'Playlist not found'}), 404
    now = datetime.now(timezone.utc).isoformat()
    max_pos = conn.execute('SELECT COALESCE(MAX(position), -1) FROM playlist_videos WHERE playlist_id = ?', (pl_id,)).fetchone()[0]
    added = 0
    for i, vid in enumerate(video_ids):
        try:
            cur = conn.execute('INSERT OR IGNORE INTO playlist_videos (playlist_id, video_id, position, added_at) VALUES (?, ?, ?, ?)',
                         (pl_id, vid, max_pos + 1 + i, now))
            if cur.rowcount > 0:
                added += 1
        except Exception:
            pass
    conn.execute('UPDATE playlists SET updated_at = ? WHERE id = ?', (now, pl_id))
    conn.commit()
    return jsonify({'ok': True, 'added': added})


@app.route('/api/playlists/<pl_id>/videos/<video_id>', methods=['DELETE'])
@require_api_key
def r_remove_from_playlist(pl_id, video_id):
    conn = _get_conn()
    conn.execute('DELETE FROM playlist_videos WHERE playlist_id = ? AND video_id = ?', (pl_id, video_id))
    conn.execute('UPDATE playlists SET updated_at = ? WHERE id = ?', (datetime.now(timezone.utc).isoformat(), pl_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/playlists/<pl_id>/reorder', methods=['PUT'])
@require_api_key
def r_reorder_playlist(pl_id):
    d = request.json or {}
    order = d.get('order', [])
    if not order:
        return jsonify({'error': 'No order provided'}), 400
    conn = _get_conn()
    now = datetime.now(timezone.utc).isoformat()
    for i, vid in enumerate(order):
        conn.execute('UPDATE playlist_videos SET position = ? WHERE playlist_id = ? AND video_id = ?', (i, pl_id, vid))
    conn.execute('UPDATE playlists SET updated_at = ? WHERE id = ?', (now, pl_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/playlists/for-video/<video_id>', methods=['GET'])
def r_playlists_for_video(video_id):
    conn = _get_conn()
    rows = conn.execute('''
        SELECT p.* FROM playlists p
        JOIN playlist_videos pv ON pv.playlist_id = p.id
        WHERE pv.video_id = ?
        ORDER BY p.name
    ''', (video_id,)).fetchall()
    return jsonify([dict(r) for r in rows])


# ─── Tags ────────────────────────────────────────────────────────────

@app.route('/api/tags', methods=['GET'])
def r_tags():
    conn = _get_conn()
    rows = conn.execute('SELECT * FROM tags ORDER BY name').fetchall()
    result = []
    for row in rows:
        t = dict(row)
        t['video_count'] = conn.execute('SELECT COUNT(*) FROM video_tags WHERE tag_id = ?', (t['id'],)).fetchone()[0]
        t['channel_count'] = conn.execute('SELECT COUNT(*) FROM channel_tags WHERE tag_id = ?', (t['id'],)).fetchone()[0]
        result.append(t)
    return jsonify(result)


@app.route('/api/tags', methods=['POST'])
@require_api_key
def r_create_tag():
    d = request.json or {}
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    color = (d.get('color') or '#6366f1').strip()
    conn = _get_conn()
    try:
        conn.execute('INSERT INTO tags (name, color) VALUES (?, ?)', (name, color))
        conn.commit()
        tag_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
        return jsonify({'ok': True, 'id': tag_id, 'name': name, 'color': color})
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Tag already exists'}), 409


@app.route('/api/tags/<int:tag_id>', methods=['PUT'])
@require_api_key
def r_update_tag(tag_id):
    d = request.json or {}
    conn = _get_conn()
    if 'name' in d:
        conn.execute('UPDATE tags SET name = ? WHERE id = ?', ((d['name'] or '').strip(), tag_id))
    if 'color' in d:
        conn.execute('UPDATE tags SET color = ? WHERE id = ?', ((d['color'] or '').strip(), tag_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/tags/<int:tag_id>', methods=['DELETE'])
@require_api_key
def r_delete_tag(tag_id):
    conn = _get_conn()
    conn.execute('DELETE FROM tags WHERE id = ?', (tag_id,))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/tags', methods=['GET'])
def r_video_tags(vid):
    conn = _get_conn()
    rows = conn.execute('''
        SELECT t.* FROM tags t
        JOIN video_tags vt ON vt.tag_id = t.id
        WHERE vt.video_id = ?
        ORDER BY t.name
    ''', (vid,)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.route('/api/videos/<vid>/tags', methods=['POST'])
@require_api_key
def r_add_video_tag(vid):
    tag_id = (request.json or {}).get('tag_id')
    if not tag_id:
        return jsonify({'error': 'tag_id required'}), 400
    conn = _get_conn()
    conn.execute('INSERT OR IGNORE INTO video_tags (video_id, tag_id) VALUES (?, ?)', (vid, tag_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/tags/<int:tag_id>', methods=['DELETE'])
@require_api_key
def r_remove_video_tag(vid, tag_id):
    conn = _get_conn()
    conn.execute('DELETE FROM video_tags WHERE video_id = ? AND tag_id = ?', (vid, tag_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/tags', methods=['GET'])
def r_channel_tags(cid):
    conn = _get_conn()
    rows = conn.execute('''
        SELECT t.* FROM tags t
        JOIN channel_tags ct ON ct.tag_id = t.id
        WHERE ct.channel_id = ?
        ORDER BY t.name
    ''', (cid,)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.route('/api/channels/<cid>/tags', methods=['POST'])
@require_api_key
def r_add_channel_tag(cid):
    tag_id = (request.json or {}).get('tag_id')
    if not tag_id:
        return jsonify({'error': 'tag_id required'}), 400
    conn = _get_conn()
    conn.execute('INSERT OR IGNORE INTO channel_tags (channel_id, tag_id) VALUES (?, ?)', (cid, tag_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/tags/<int:tag_id>', methods=['DELETE'])
@require_api_key
def r_remove_channel_tag(cid, tag_id):
    conn = _get_conn()
    conn.execute('DELETE FROM channel_tags WHERE channel_id = ? AND tag_id = ?', (cid, tag_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/tags/<int:tag_id>/videos', methods=['GET'])
def r_videos_by_tag(tag_id):
    page = max(1, _qint('page', 1))
    per_page = max(1, min(200, _qint('per_page', 100)))
    conn = _get_conn()
    total = conn.execute('SELECT COUNT(*) FROM video_tags WHERE tag_id = ?', (tag_id,)).fetchone()[0]
    rows = conn.execute('''
        SELECT v.* FROM videos v
        JOIN video_tags vt ON vt.video_id = v.id
        WHERE vt.tag_id = ?
        ORDER BY v.downloaded_at DESC
        LIMIT ? OFFSET ?
    ''', (tag_id, per_page, (page - 1) * per_page)).fetchall()
    return jsonify({'videos': [_row_to_video(r) for r in rows], 'total': total})


# ─── Rules ───────────────────────────────────────────────────────────

@app.route('/api/rules', methods=['GET'])
def r_rules():
    conn = _get_conn()
    rows = conn.execute('SELECT * FROM rules ORDER BY id').fetchall()
    return jsonify([dict(r) for r in rows])


@app.route('/api/rules', methods=['POST'])
@require_api_key
def r_create_rule():
    d = request.json or {}
    name = (d.get('name') or '').strip()
    pattern = (d.get('pattern') or '').strip()
    if not pattern:
        return jsonify({'error': 'Pattern is required'}), 400
    match_type = d.get('match_type', 'contains')
    field = d.get('field', 'title')
    action = d.get('action', 'tag')
    tag_id = d.get('tag_id')
    conn = _get_conn()
    conn.execute(
        'INSERT INTO rules (name, pattern, match_type, field, action, tag_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        (name, pattern, match_type, field, action, tag_id, datetime.now(timezone.utc).isoformat()))
    conn.commit()
    rule_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    return jsonify({'ok': True, 'id': rule_id})


@app.route('/api/rules/<int:rule_id>', methods=['PUT'])
@require_api_key
def r_update_rule(rule_id):
    d = request.json or {}
    conn = _get_conn()
    if 'name' in d:
        conn.execute('UPDATE rules SET name = ? WHERE id = ?', ((d['name'] or '').strip(), rule_id))
    if 'pattern' in d:
        conn.execute('UPDATE rules SET pattern = ? WHERE id = ?', ((d['pattern'] or '').strip(), rule_id))
    if 'match_type' in d:
        conn.execute('UPDATE rules SET match_type = ? WHERE id = ?', (d['match_type'], rule_id))
    if 'field' in d:
        conn.execute('UPDATE rules SET field = ? WHERE id = ?', (d['field'], rule_id))
    if 'action' in d:
        conn.execute('UPDATE rules SET action = ? WHERE id = ?', (d['action'], rule_id))
    if 'tag_id' in d:
        conn.execute('UPDATE rules SET tag_id = ? WHERE id = ?', (d['tag_id'], rule_id))
    if 'enabled' in d:
        conn.execute('UPDATE rules SET enabled = ? WHERE id = ?', (1 if d['enabled'] else 0, rule_id))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/rules/<int:rule_id>', methods=['DELETE'])
@require_api_key
def r_delete_rule(rule_id):
    conn = _get_conn()
    conn.execute('DELETE FROM rules WHERE id = ?', (rule_id,))
    conn.commit()
    return jsonify({'ok': True})


def _apply_rules_to_video(vid):
    conn = _get_conn()
    v = conn.execute('SELECT * FROM videos WHERE id = ?', (vid,)).fetchone()
    if not v:
        return
    rules = conn.execute('SELECT * FROM rules WHERE enabled = 1').fetchall()
    tag_ids, decision = evaluate_rules(rules, v['title'], v['description'])
    for tag_id in tag_ids:
        conn.execute('INSERT OR IGNORE INTO video_tags (video_id, tag_id) VALUES (?, ?)', (vid, tag_id))
    # "keep" beats "reject"; a kept video is simply never rejected by a rule.
    # It does not undo a manual archive.
    if decision == 'reject':
        set_video_status(vid, 'rejected', only_from='active', conn=conn)
    conn.commit()


def _kept_by_rules(rows):
    """IDs among `rows` (with id/title/description) that a "keep" rule protects."""
    rules = _get_conn().execute(
        "SELECT * FROM rules WHERE enabled = 1 AND action = 'keep'").fetchall()
    if not rules:
        return set()
    return {r['id'] for r in rows
            if evaluate_rules(rules, r['title'], r['description'])[1] == 'keep'}


@app.route('/api/rules/apply', methods=['POST'])
@require_api_key
def r_apply_rules():
    conn = _get_conn()
    vids = conn.execute('SELECT id FROM videos WHERE status = ? OR status IS NULL', ('active',)).fetchall()
    count = 0
    for row in vids:
        old_status = conn.execute('SELECT status FROM videos WHERE id = ?', (row['id'],)).fetchone()
        _apply_rules_to_video(row['id'])
        new_status = conn.execute('SELECT status FROM videos WHERE id = ?', (row['id'],)).fetchone()
        if old_status and new_status and old_status['status'] != new_status['status']:
            count += 1
    return jsonify({'ok': True, 'affected': count})


# ─── Archive / Reject ────────────────────────────────────────────────

@app.route('/api/videos/<vid>/archive', methods=['POST'])
@require_api_key
def r_archive_video(vid):
    if not get_video(vid):
        return jsonify({'error': 'Not found'}), 404
    set_video_status(vid, 'rejected')
    return jsonify({'ok': True})


@app.route('/api/videos/rejected', methods=['GET'])
def r_rejected_videos():
    page = max(1, _qint('page', 1))
    per_page = max(1, min(200, _qint('per_page', 100)))
    conn = _get_conn()
    # Deleted (ghost) videos are gone from disk: they cannot be un-rejected
    # or played, so they do not belong in the Rejected list.
    total = conn.execute("SELECT COUNT(*) FROM videos WHERE status = 'rejected' AND ghost = 0").fetchone()[0]
    rows = conn.execute(
        "SELECT * FROM videos WHERE status = 'rejected' AND ghost = 0 "
        "ORDER BY COALESCE(NULLIF(rejected_at, ''), downloaded_at) DESC LIMIT ? OFFSET ?",
        (per_page, (page - 1) * per_page)).fetchall()
    return jsonify({'videos': [_row_to_video(r) for r in rows], 'total': total})


# ─── Watch Later ─────────────────────────────────────────────────────

@app.route('/api/watch-later', methods=['GET'])
def r_watch_later():
    bucket = request.args.get('bucket')
    conn = _get_conn()
    if bucket:
        rows = conn.execute('''
            SELECT v.*, wl.bucket, wl.scheduled_at FROM videos v
            JOIN watch_later wl ON wl.video_id = v.id
            WHERE wl.bucket = ?
            ORDER BY wl.scheduled_at
        ''', (bucket,)).fetchall()
    else:
        rows = conn.execute('''
            SELECT v.*, wl.bucket, wl.scheduled_at FROM videos v
            JOIN watch_later wl ON wl.video_id = v.id
            ORDER BY wl.bucket, wl.scheduled_at
        ''').fetchall()
    return jsonify({'videos': [_row_to_video(r) for r in rows]})


@app.route('/api/watch-later', methods=['POST'])
@require_api_key
def r_add_watch_later():
    d = request.json or {}
    video_id = d.get('video_id', '').strip()
    bucket = d.get('bucket', 'today')
    if not video_id:
        return jsonify({'error': 'video_id required'}), 400
    if bucket not in ('today', 'tonight', 'tomorrow', 'weekend'):
        return jsonify({'error': 'Invalid bucket'}), 400
    conn = _get_conn()
    conn.execute('INSERT OR REPLACE INTO watch_later (video_id, bucket, scheduled_at) VALUES (?, ?, ?)',
                 (video_id, bucket, datetime.now(timezone.utc).isoformat()))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/watch-later/<vid>', methods=['DELETE'])
@require_api_key
def r_remove_watch_later(vid):
    conn = _get_conn()
    conn.execute('DELETE FROM watch_later WHERE video_id = ?', (vid,))
    conn.commit()
    return jsonify({'ok': True})


@app.route('/api/watch-later/clear', methods=['POST'])
@require_api_key
def r_clear_watch_later():
    bucket = (request.json or {}).get('bucket')
    conn = _get_conn()
    if bucket:
        conn.execute('DELETE FROM watch_later WHERE bucket = ?', (bucket,))
    else:
        conn.execute('DELETE FROM watch_later')
    conn.commit()
    return jsonify({'ok': True})


# ─── SponsorBlock ────────────────────────────────────────────────────

@app.route('/api/sponsorblock/<vid>', methods=['GET'])
def r_sponsorblock(vid):
    import urllib.request as _ur
    import urllib.error
    import urllib.parse
    import hashlib
    s = get_settings()
    if not s.get('sponsorblock_enabled'):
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
@require_api_key
def r_test_notifications():
    import urllib.request as _ur
    s = get_settings()
    ntfy_url = (s.get('ntfy_url') or '').strip()
    webhook_url = (s.get('webhook_url') or '').strip()
    # Tapping the test notification should open UnTube, which checks the address.
    link = _app_link(s)
    results = {}

    if ntfy_url:
        try:
            headers = {'Title': 'UnTube test', 'User-Agent': 'UnTube/1.0'}
            if link:
                headers['Click'] = link
            req = _ur.Request(
                ntfy_url,
                data='UnTube test notification'.encode('utf-8'),
                headers=headers,
            )
            _ur.urlopen(req, timeout=10)
            results['ntfy'] = 'ok'
        except Exception as e:
            results['ntfy'] = str(e)

    if webhook_url:
        try:
            body, headers = _webhook_payload(webhook_url, {
                'channel': 'UnTube',
                'title': 'Test notification',
                'type': 'test',
                'url': link,
            })
            req = _ur.Request(webhook_url, data=body, headers=headers)
            _ur.urlopen(req, timeout=10)
            results['webhook'] = 'ok'
        except Exception as e:
            results['webhook'] = str(e)

    if not results:
        return jsonify({'error': 'No notification URLs configured'}), 400
    return jsonify(results)


@app.route('/api/watch-stats', methods=['POST'])
@require_api_key
def r_add_watch_stats():
    body = request.json or {}
    try:
        n = int(body.get('seconds', 0))
    except (TypeError, ValueError):
        return jsonify({'error': 'seconds must be a number'}), 400
    if 0 < n <= 86400:
        add_watch_seconds(n)
    return jsonify({'ok': True})


@app.route('/api/watch-stats', methods=['GET'])
def r_get_watch_stats():
    return jsonify(get_watch_stats())


@app.route('/api/check-now', methods=['POST'])
@require_api_key
def r_check():
    if check_running.locked():
        return jsonify({'ok': True, 'note': 'check already in progress'})
    threading.Thread(target=check_for_new_videos, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/metadata-refresh', methods=['POST'])
@require_api_key
def r_metadata_refresh():
    threading.Thread(target=refresh_all_metadata, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/channels/<cid>/check', methods=['POST'])
@require_api_key
def r_channel_check(cid):
    if cid == 'uncategorized':
        return jsonify({'error': 'Uncategorized is not a channel'}), 400
    ch = get_channel(cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    log_activity('info', 'check', f"Channel check requested for '{ch['name']}'",
                 {'channel_id': cid})
    threading.Thread(target=check_for_new_videos, args=(cid,), daemon=True).start()
    return jsonify({'ok': True, 'channel_id': cid})


@app.route('/api/channels/<cid>/health', methods=['GET'])
def r_channel_health(cid):
    if cid == 'uncategorized':
        return jsonify({'ok': False, 'error': 'Uncategorized is not a channel'}), 400
    ch = get_channel(cid)
    if not ch:
        return jsonify({'error': 'Not found'}), 404
    try:
        url = ch['url']
        norm = normalize_channel_url(url)
        if norm is None:
            info = get_channel_info(url)
        else:
            if norm and norm != url:
                update_channel(cid, {'url': norm})
            info = get_channel_info(ch['url'])
        if not info:
            _record_channel_result(cid, 'Could not reach channel')
            return jsonify({'ok': False, 'error': 'Could not reach channel'})
        if info.get('url') and info['url'] != ch['url']:
            update_channel(cid, {'url': info['url'], 'name': info.get('name') or ch['name'],
                                 'thumbnail': info.get('thumbnail') or ch.get('thumbnail', '')})
        _record_channel_result(cid, '')
        fresh = get_channel(cid) or ch
        return jsonify({'ok': True, 'name': info.get('name'),
                        'subscriber_count': info.get('subscriber_count'),
                        'url': fresh.get('url'), 'last_checked': fresh.get('last_checked'),
                        'error_count': fresh.get('error_count', 0)})
    except Exception as e:
        _record_channel_result(cid, str(e))
        return jsonify({'ok': False, 'error': str(e)})


@app.route('/api/channels/<cid>/browse', methods=['GET'])
def r_browse(cid):
    ch = get_channel(cid)
    if not ch:
        return jsonify({'error': 'Channel not found'}), 404

    max_items = max(1, min(200, _qint('max', 50)))

    if cid == 'uncategorized':
        conn = _get_conn()
        cur = conn.execute('SELECT * FROM videos WHERE channel_id = "uncategorized" AND status != "rejected" ORDER BY upload_date DESC, downloaded_at DESC LIMIT ?', (max_items,))
        videos = [_row_to_video(r) for r in cur.fetchall()]
        for v in videos:
            v['status'] = 'deleted' if v.get('ghost') else 'downloaded'
        return jsonify(videos)

    stubs, _err = fetch_channel_videos(ch['url'], max_items)

    downloaded_ids = get_downloaded_ids_for_channel(cid)
    deleted_ids = get_deleted_ids()
    with downloads_lock:
        downloading_ids = {k for k, v in active_downloads.items() if v.get('channel_id') == cid}

    result = []
    for s in stubs:
        status = 'available'
        if s['id'] in downloading_ids:
            status = 'downloading'
        elif s['id'] in downloaded_ids:
            status = 'downloaded'
        elif s['id'] in deleted_ids:
            status = 'deleted'
        result.append({**s, 'status': status})

    return jsonify(result)


@app.route('/api/videos/<vid>', methods=['DELETE'])
@require_api_key
def r_del_video(vid):
    if not delete_video(vid):
        return jsonify({'error': 'Not found'}), 404
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/remove', methods=['POST'])
@require_api_key
def r_remove_video(vid):
    """Remove a deleted video for good (its grey "Deleted" card goes too)."""
    video = get_video(vid)
    if not video:
        return jsonify({'error': 'Not found'}), 404
    if not video.get('ghost'):
        return jsonify({'error': 'Only deleted videos can be removed'}), 409
    remove_video_record(vid)
    log_activity('info', 'storage', f"Removed '{video.get('title') or vid}' for good",
                 {'video_id': vid, 'channel_id': video.get('channel_id', '')})
    return jsonify({'ok': True})


@app.route('/api/videos/<vid>/restore', methods=['POST'])
@require_api_key
def r_restore_video(vid):
    """Un-reject a rejected video, or re-download a deleted (ghost) one."""
    video = get_video(vid)
    if not video:
        return jsonify({'error': 'Not found'}), 404
    if video.get('status') == 'rejected' and not video.get('ghost'):
        set_video_status(vid, 'active')
        return jsonify({'ok': True})
    if not video.get('ghost'):
        # Still on disk: re-downloading would only create a duplicate file.
        if video.get('status') == 'rejected':
            set_video_status(vid, 'active')
        return jsonify({'ok': True, 'already_downloaded': True})

    # Videos added with "Download URL" live in the Uncategorized channel,
    # which exists only once something was downloaded that way.
    oneoff = video.get('channel_id') == 'uncategorized'
    if oneoff and not channel_exists('uncategorized'):
        add_channel({'id': 'uncategorized', 'name': 'Uncategorized', 'url': '',
                     'thumbnail': '', 'download_mode': 'all', 'enabled': 1})
    ch = get_channel(video.get('channel_id', ''))
    if not ch:
        # Check before changing anything, so a failed restore loses nothing.
        return jsonify({'error': 'Channel not found'}), 404
    with downloads_lock:
        if vid in active_downloads:
            return jsonify({'ok': True, 'already_queued': True})

    # Keep the row (and its playlist/tag/Watch Later links): the download
    # worker upserts it again once the file is back.
    remove_deleted_id(vid)
    if video.get('status') == 'rejected':
        set_video_status(vid, 'active')

    s = get_settings()
    quality = s.get('quality', '720')
    # Like "Download URL", a one-off is downloaded even when it is a Short.
    skip_shorts = False if oneoff else s.get('skip_shorts', True)
    stub = {'id': vid, 'title': video.get('title', vid),
            'url': f"https://www.youtube.com/watch?v={vid}",
            'duration': video.get('duration', 0),
            'thumbnail': video.get('thumbnail', '')}

    set_dl(vid, {
        'id': vid, 'title': stub['title'],
        'channel_name': (video.get('channel_name') or ch['name']) if oneoff else ch['name'],
        'channel_id': ch['id'],
        'thumbnail': stub['thumbnail'], 'duration': stub['duration'],
        'upload_date': video.get('upload_date', ''), 'view_count': 0,
        'progress': 0, 'status': 'queued',
        'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0,
    })
    ch_quality = ch.get('quality') or quality
    get_executor().submit(_worker, stub, ch, ch_quality, skip_shorts, 0)

    return jsonify({'ok': True})


@app.route('/api/videos/download', methods=['POST'])
@require_api_key
def r_manual_download():
    d = _json_object()
    video_ids = [str(v) for v in (d.get('video_ids') or []) if v] if isinstance(d.get('video_ids'), list) else []
    channel_id = d.get('channel_id', '')

    if not video_ids or not channel_id:
        return jsonify({'error': 'video_ids and channel_id required'}), 400

    ch = get_channel(channel_id)
    if not ch:
        return jsonify({'error': 'Channel not found'}), 404

    remove_deleted_ids(video_ids)

    # Only videos still on disk count as existing: the user picked these in
    # Browse, so a deleted (ghost) video is downloaded again.
    existing = get_present_video_ids()
    skipped = get_skipped_ids()
    with downloads_lock:
        active = set(active_downloads)
    s = get_settings()
    skip_shorts = s.get('skip_shorts', True)
    queued = 0

    for vid in video_ids:
        if vid in existing or vid in skipped or vid in active:
            continue
        stub = fetch_video_stub(vid)
        stub['priority'] = 10
        if enqueue_download(stub, ch, priority=10, skip_shorts=skip_shorts):
            queued += 1

    return jsonify({'ok': True, 'queued': queued})


@app.route('/api/deleted', methods=['GET'])
def r_deleted():
    return jsonify(list(get_deleted_ids()))


@app.route('/api/skipped', methods=['GET'])
def r_skipped():
    return jsonify(list(get_skipped_ids()))


@app.route('/api/videos/search', methods=['GET'])
def r_search():
    q = request.args.get('q', '').lower().strip()
    if not q: return jsonify([])
    return jsonify(search_videos(q))


@app.route('/api/videos/<vid>/resolution', methods=['GET'])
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
@require_api_key
def r_import_takeout():
    import csv
    import io
    import re
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    try:
        raw = request.files['file'].read().decode('utf-8')
    except Exception:
        return jsonify({'error': 'Could not read file'}), 400
    channel_ids = set()
    for line in raw.splitlines():
        m = re.search(r'channel/([A-Za-z0-9_-]+)', line)
        if m:
            channel_ids.add(m.group(1))
            continue
        m2 = re.search(r'Channel ID[:\s]+([A-Za-z0-9_-]+)', line)
        if m2:
            channel_ids.add(m2.group(1))
    imported = 0
    skipped = 0
    for cid in channel_ids:
        if channel_exists(cid):
            skipped += 1
            continue
        add_channel({'id': cid, 'name': cid, 'url': f'https://www.youtube.com/channel/{cid}'})
        imported += 1
    return jsonify({'ok': True, 'imported': imported, 'skipped': skipped, 'total_found': len(channel_ids)})


# ─── Smart Retention ────────────────────────────────────────────

def _smart_retention():
    """Archive (reject) videos you finished watching more than N days ago.

    "Watched" matches the feed: progress at 95% or more of the duration, and
    the N days count from when you last watched it. With "protect saved
    videos" on, videos in a playlist or in Watch Later are never archived.
    Videos a "keep" rule matches are never archived either.
    """
    s = get_settings()
    days = s.get('smart_retention_days', 0)
    if not days or days <= 0:
        return
    conn = _get_conn()
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    query = ("SELECT v.id, v.title, v.description FROM videos v "
             "JOIN watch_progress wp ON wp.video_id = v.id "
             "WHERE COALESCE(v.status, 'active') = 'active' AND v.ghost = 0 "
             "AND v.duration > 0 AND wp.time >= v.duration * 0.95 "
             "AND wp.updated_at != '' AND wp.updated_at < ?")
    if s.get('smart_retention_protect_liked', True):
        query += (" AND v.id NOT IN (SELECT video_id FROM playlist_videos)"
                  " AND v.id NOT IN (SELECT video_id FROM watch_later)")
    rows = conn.execute(query, (cutoff,)).fetchall()
    kept = _kept_by_rules(rows)
    ids = [r['id'] for r in rows if r['id'] not in kept]
    if ids:
        n = set_video_status(ids, 'rejected', only_from='active')
        logger.info(f"Smart retention: archived {n} video(s) watched more than {days} days ago")
        log_activity('info', 'retention', f'Smart retention archived {n} watched video(s)')


def _auto_delete_rejected():
    s = get_settings()
    days = s.get('rejected_retention_days', 0)
    if not days or days <= 0:
        return
    conn = _get_conn()
    # Count from when the video was rejected, not from its upload date, so a
    # freshly archived video always gets the full grace period.
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    rows = conn.execute(
        "SELECT id, title FROM videos WHERE status = 'rejected' "
        "AND ghost = 0 AND rejected_at != '' AND rejected_at < ?",
        (cutoff,)
    ).fetchall()
    if not rows:
        return
    deleted = 0
    for row in rows:
        if not delete_video(row['id']):
            continue
        logger.info(f"Rejected retention: deleted '{row['title']}' (rejected more than {days} days ago)")
        deleted += 1
    if deleted:
        logger.info(f"Rejected retention complete: {deleted} video(s) removed")


# ─── Channel Playback Speed ────────────────────────────────────

@app.route('/api/channels/<cid>/speed', methods=['PUT'])
@require_api_key
def r_set_channel_speed(cid):
    d = request.json or {}
    speed = float(d.get('speed', 1.0))
    speed = max(0.25, min(4.0, speed))
    conn = _get_conn()
    conn.execute('UPDATE channels SET playback_speed = ? WHERE id = ?', (speed, cid))
    conn.commit()
    return jsonify({'ok': True, 'speed': speed})


@app.route('/api/channels/<cid>/speed', methods=['GET'])
def r_get_channel_speed(cid):
    ch = get_channel(cid)
    if not ch:
        return jsonify({'speed': 1.0})
    return jsonify({'speed': ch.get('playback_speed', 1.0)})


# ─── Live HLS Transcoding ─────────────────────────────────────────

_hls_procs = {}
_hls_lock = threading.Lock()

HLS_SEG_DURATION = 4
# How far past the encode frontier a request may be before we restart the
# session at the requested segment instead of waiting for ffmpeg to reach it.
HLS_WAIT_AHEAD = 12
# Cached renditions are garbage-collected after this many seconds idle.
HLS_CACHE_TTL = 3 * 3600


def _cleanup_hls():
    import shutil
    now = time.time()
    with _hls_lock:
        for k in list(_hls_procs):
            info = _hls_procs[k]
            # The slot in _hls_semaphore is freed by the session's stderr
            # reader (_drain) when ffmpeg exits; releasing it here as well
            # counted every finished session twice and slowly raised the limit.
            if info['proc'].poll() is not None:
                del _hls_procs[k]          # finished — keep segments as cache
            elif now - info['started'] > 4 * 3600:
                _kill_hls_proc(info['proc'])   # runaway safety net
                del _hls_procs[k]
        active_dirs = {v['dir'] for v in _hls_procs.values()}
    hls_root = DATA_DIR / 'hls'
    if hls_root.exists():
        for d in hls_root.iterdir():
            if str(d) in active_dirs or not d.is_dir():
                continue
            try:
                if now - d.stat().st_mtime > HLS_CACHE_TTL:
                    shutil.rmtree(d, ignore_errors=True)
            except OSError:
                pass


def _kill_hls_proc(proc):
    try:
        proc.kill()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=3)
    except Exception:
        pass


def _hls_seg_ready(hls_dir, seg_num):
    p = Path(hls_dir) / f'seg_{seg_num:05d}.ts'
    try:
        return p.stat().st_size > 0 and not p.with_suffix('.ts.tmp').exists()
    except OSError:
        return False


def _hls_frontier(hls_dir, start_seg):
    """Highest contiguous segment number produced from start_seg onward."""
    n = start_seg
    while _hls_seg_ready(hls_dir, n):
        n += 1
    return n - 1


class HlsBusy(Exception):
    pass


def _start_hls_session(key, src, q, hls_dir, start_seg):
    """(Re)start the transcode session at start_seg. Caller holds _hls_lock."""
    import subprocess
    old = _hls_procs.pop(key, None)
    if old:
        _kill_hls_proc(old['proc'])
    hls_dir.mkdir(parents=True, exist_ok=True)
    start_time = start_seg * HLS_SEG_DURATION
    crf = '23' if q >= 720 else '28'
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error']
    if start_time > 0:
        cmd += ['-ss', str(start_time)]
    cmd += [
        '-i', str(src),
        # Cap at source height so a stale higher-than-source quality
        # setting degrades to a same-size transcode instead of upscaling.
        '-vf', f'scale=-2:min({q}\\,ih)',
        '-c:v', 'libx264', '-preset', 'ultrafast',
        '-tune', 'zerolatency',
        '-force_key_frames', f'expr:gte(t,n_forced*{HLS_SEG_DURATION})',
        '-crf', crf, '-threads', '0',
        '-c:a', 'aac', '-b:a', '96k' if q <= 480 else '128k', '-ac', '2',
        '-f', 'hls',
        '-hls_time', str(HLS_SEG_DURATION),
        '-hls_list_size', '0',
        '-hls_flags', 'independent_segments+temp_file',
        '-hls_segment_filename', str(hls_dir / 'seg_%05d.ts'),
        '-start_number', str(start_seg),
        '-output_ts_offset', str(start_time),
        str(hls_dir / '_live.m3u8')
    ]
    logger.info(f"HLS session [{key}] start at seg {start_seg} (t={start_time}s)")
    # Bounded wait: the caller holds _hls_lock, so blocking here would stall
    # every HLS request (including stop) until some transcode ended. A slot
    # freed by killing the old session above comes back within moments.
    if not _hls_semaphore.acquire(timeout=5):
        raise HlsBusy('Too many transcodes running')
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except Exception:
        _hls_semaphore.release()
        raise
    _hls_procs[key] = {'proc': proc, 'dir': str(hls_dir), 'started': time.time(),
                       'start_seg': start_seg}

    def _drain(p, k, sem):
        for line in p.stderr:
            msg = line.decode('utf-8', errors='replace').rstrip()
            if msg:
                logger.warning(f"HLS [{k}] {msg}")
        sem.release()
    threading.Thread(target=_drain, args=(proc, key, _hls_semaphore), daemon=True).start()
    return proc


@app.route('/api/hls/<vid>/<int:q>/index.m3u8')
def r_hls_playlist(vid, q):
    import subprocess, math
    _cleanup_hls()

    if q not in (360, 480, 720, 1080):
        abort(400)

    video = get_video(vid)
    if not video or not video.get('file_path'):
        abort(404)
    src = DOWNLOADS_DIR / video['file_path']
    if not src.exists():
        abort(404)

    duration = video.get('duration', 0)
    if not duration or duration <= 0:
        try:
            probe = subprocess.run(
                ['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                 '-of', 'csv=p=0', str(src)],
                capture_output=True, timeout=10)
            duration = float(probe.stdout.decode().strip())
        except Exception:
            duration = 3600

    num_segments = math.ceil(duration / HLS_SEG_DURATION)
    m3u8 = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:{}\n'.format(HLS_SEG_DURATION + 1)
    m3u8 += '#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n'
    for i in range(num_segments):
        seg_len = min(HLS_SEG_DURATION, duration - i * HLS_SEG_DURATION)
        m3u8 += f'#EXTINF:{seg_len:.3f},\nseg_{i:05d}.ts\n'
    m3u8 += '#EXT-X-ENDLIST\n'

    # The transcode session starts lazily on the first segment request, so a
    # resume at t=600s spawns ffmpeg directly at that position instead of
    # transcoding from 0. Existing segments are reused as cache.
    from flask import Response
    return Response(m3u8, mimetype='application/vnd.apple.mpegurl', headers={
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
    })


def _serve_segment(hls_dir, segment):
    from flask import Response
    seg_path = Path(hls_dir) / segment
    if not seg_path.exists() or seg_path.stat().st_size == 0:
        abort(404)
    data = seg_path.read_bytes()
    return Response(data, mimetype='video/mp2t', headers={
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
        'Content-Length': str(len(data)),
    })


@app.route('/api/hls/<vid>/<int:q>/<segment>')
def r_hls_segment(vid, q, segment):
    key = f"{vid}_{q}"
    hls_dir = DATA_DIR / 'hls' / key

    if not segment.endswith('.ts'):
        abort(400)
    try:
        seg_num = int(segment.replace('seg_', '').replace('.ts', ''))
    except ValueError:
        abort(400)

    if _hls_seg_ready(hls_dir, seg_num):
        return _serve_segment(str(hls_dir), segment)

    video = get_video(vid)
    if not video or not video.get('file_path'):
        abort(404)
    src = DOWNLOADS_DIR / video['file_path']
    if not src.exists():
        abort(404)

    # Wait for the running session if it will reach this segment soon;
    # otherwise (re)start the session right at the requested segment.
    with _hls_lock:
        pi = _hls_procs.get(key)
        restart = True
        if pi and pi['proc'].poll() is None:
            frontier = _hls_frontier(hls_dir, pi['start_seg'])
            head = frontier if frontier >= pi['start_seg'] else pi['start_seg'] - 1
            if pi['start_seg'] <= seg_num <= head + HLS_WAIT_AHEAD:
                restart = False
        if restart:
            try:
                _start_hls_session(key, src, q, hls_dir, seg_num)
            except HlsBusy:
                logger.warning(f"HLS [{key}]: transcode limit reached")
                abort(503)
            except Exception as e:
                logger.error(f"HLS session start failed [{key}]: {e}")
                abort(500)
        waiting_on = _hls_procs[key]['proc']

    deadline = time.time() + 60
    while time.time() < deadline:
        if _hls_seg_ready(hls_dir, seg_num):
            return _serve_segment(str(hls_dir), segment)
        with _hls_lock:
            pi = _hls_procs.get(key)
            alive = pi is not None and pi['proc'].poll() is None
        if alive and pi['proc'] is not waiting_on:
            # A newer seek replaced the session while we waited. Keep waiting
            # only if the new session will still produce our segment;
            # otherwise the client has abandoned this request — bail out
            # instead of holding the worker for 60s.
            frontier = _hls_frontier(hls_dir, pi['start_seg'])
            head = frontier if frontier >= pi['start_seg'] else pi['start_seg'] - 1
            if pi['start_seg'] <= seg_num <= head + HLS_WAIT_AHEAD:
                waiting_on = pi['proc']
            else:
                abort(409)
        if not alive:
            # Session ended — segment may have been flushed on exit.
            if _hls_seg_ready(hls_dir, seg_num):
                return _serve_segment(str(hls_dir), segment)
            logger.error(f"HLS session died before producing {segment} [{key}]")
            abort(404)
        time.sleep(0.05)

    logger.error(f"HLS timeout waiting for {segment} [{key}]")
    abort(504)


@app.route('/api/hls/<vid>/<int:q>/stop', methods=['POST'])
@require_api_key
def r_hls_stop(vid, q):
    key = f"{vid}_{q}"
    with _hls_lock:
        info = _hls_procs.pop(key, None)
    if info:
        _kill_hls_proc(info['proc'])
    # Segments stay on disk as cache; _cleanup_hls GCs idle renditions.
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
def r_storyboard_meta(vid):
    import json as _json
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
def r_storyboard_img(vid):
    from flask import send_file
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
def r_thumb():
    import urllib.error
    from flask import send_file
    url = request.args.get('url', '').strip()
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
                return send_file(cache_file, mimetype='image/jpeg', max_age=86400)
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
        cache_file.write_bytes(data)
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


def _recently_watched(vid, minutes=10):
    row = _get_conn().execute('SELECT updated_at FROM watch_progress WHERE video_id = ?',
                              (vid,)).fetchone()
    if not row or not row[0]:
        return False
    try:
        when = datetime.fromisoformat(row[0])
        if when.tzinfo is None:
            when = when.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - when < timedelta(minutes=minutes)
    except ValueError:
        return False


def _in_use(vid):
    """Being played, streamed or downloaded right now: leave its file alone."""
    with _hls_lock:
        if any(k.startswith(f'{vid}_') for k in _hls_procs):
            return True
    with downloads_lock:
        if vid in active_downloads:
            return True
    return _recently_watched(vid)


_cover_backfill_lock = threading.Lock()


def _cover_todo():
    return [dict(r) for r in _get_conn().execute(
        "SELECT id FROM videos WHERE ghost = 0 AND file_path != '' "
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
        log_activity('info', 'storage', f'Adding thumbnails to {len(rows)} videos')
        done = failed = later = 0
        for i, row in enumerate(rows, 1):
            if _shutting_down.is_set():
                later += len(rows) - i + 1
                break
            # Re-read: the video may have been deleted since the list was made.
            v = get_video(row['id'])
            if not v or v.get('ghost') or not v.get('file_path'):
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
        log_activity('warning' if failed else 'success', 'storage', msg)
    finally:
        _cover_backfill_lock.release()


@app.route('/api/videos/<vid>/thumb')
def r_video_thumb(vid):
    """A library video's thumbnail: UnTube's own copy, else the YouTube proxy."""
    from flask import send_file, redirect, url_for
    p = _local_thumb_path(vid)
    if p and p.is_file():
        return send_file(p, mimetype='image/jpeg', max_age=86400)
    video = get_video(vid) if p else None
    if video and video.get('thumbnail'):
        return redirect(url_for('r_thumb', url=video['thumbnail']))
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
def r_ytdlp_version():
    return jsonify({'version': _installed_ytdlp_version(),
                    'loaded': getattr(yt_dlp.version, '__version__', 'unknown'),
                    'restart_required': _ytdlp_restart_required})


@app.route('/api/ytdlp/logs', methods=['GET'])
def r_ytdlp_logs():
    since = _qint('since', 0)
    with _log_lock:
        entries = [e for e in _log_buffer if e['i'] > since]
    return jsonify(entries)


_ytdlp_updating = False
_ytdlp_restart_required = False
_ytdlp_update_lock = threading.Lock()


@app.route('/api/ytdlp/update', methods=['POST'])
@require_api_key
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
                log_activity('success', 'system',
                             f'yt-dlp updated to {installed} (loaded {loaded})',
                             {'installed': installed, 'loaded': loaded})
            else:
                _append_log('ERROR', f'=== yt-dlp update failed (exit {result.returncode}) ===')
                log_activity('error', 'system',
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
def r_ytdlp_update_status():
    with _ytdlp_update_lock:
        return jsonify({'updating': _ytdlp_updating,
                        'restart_required': _ytdlp_restart_required,
                        'version': _installed_ytdlp_version()})


@app.route('/healthz')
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
def r_version():
    return jsonify({
        'app': APP_VERSION,
        'schema': SCHEMA_VERSION,
        'ytdlp': _installed_ytdlp_version(),
        'loaded_ytdlp': getattr(yt_dlp.version, '__version__', 'unknown'),
        'uptime_seconds': int(time.time() - START_TIME),
    })


@app.route('/metrics', methods=['GET'])
def r_metrics():
    if os.environ.get('UNTube_METRICS', '0') != '1':
        abort(404)
    conn = _get_conn()
    def scalar(sql, params=()):
        try:
            return conn.execute(sql, params).fetchone()[0] or 0
        except Exception:
            return 0
    videos_active = scalar("SELECT COUNT(*) FROM videos WHERE ghost = 0")
    queue_depth = scalar("SELECT COUNT(*) FROM download_retries WHERE state != 'downloading'")
    active_downloads = len(get_all_dl())
    channel_count = scalar("SELECT COUNT(*) FROM channels WHERE id != 'uncategorized'")
    subtitle_jobs = scalar("SELECT COUNT(*) FROM subtitle_jobs")
    lines = [
        '# HELP untube_videos_active Active library videos',
        '# TYPE untube_videos_active gauge',
        f'untube_videos_active {videos_active}',
        '# HELP untube_queue_depth Queued download jobs',
        '# TYPE untube_queue_depth gauge',
        f'untube_queue_depth {queue_depth}',
        '# HELP untube_active_downloads Active downloads',
        '# TYPE untube_active_downloads gauge',
        f'untube_active_downloads {active_downloads}',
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
    channels = [dict(r) for r in conn.execute(
        "SELECT id, name, enabled, last_checked, last_error, error_count "
        "FROM channels WHERE id != 'uncategorized' ORDER BY name")]
    counts = conn.execute(
        "SELECT "
        "(SELECT COUNT(*) FROM videos WHERE ghost = 0) AS videos, "
        "(SELECT COUNT(*) FROM videos WHERE ghost = 1) AS ghosts, "
        "(SELECT COUNT(*) FROM videos WHERE ghost = 0 AND file_path != '' "
        " AND (subtitle_path IS NULL OR subtitle_path = '')) AS missing_subtitles, "
        "(SELECT COUNT(*) FROM skipped_ids) AS skipped, "
        "(SELECT COUNT(*) FROM download_retries WHERE state != 'downloading') AS queue, "
        "(SELECT COUNT(*) FROM subtitle_jobs) AS subtitle_jobs"
    ).fetchone()
    active = list(get_all_dl().values())
    last_check = max((c.get('last_checked') or '' for c in channels), default='')
    last_activity = conn.execute(
        'SELECT id, ts, level, category, message FROM activity_log ORDER BY id DESC LIMIT 1'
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
    return jsonify({
        'ok': True,
        'generated_at': datetime.now(timezone.utc).isoformat(),
        'channels': {
            'total': len(channels),
            # SQLite returns enabled as 0/1, so use truthiness rather than
            # identity checks (0 is not False).
            'enabled': sum(1 for c in channels if bool(c.get('enabled'))),
            'paused': sum(1 for c in channels if not bool(c.get('enabled'))),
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
            'queue': counts['queue'] if counts else 0,
            'skipped': counts['skipped'] if counts else 0,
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
        'last_activity': dict(last_activity) if last_activity else None,
    })


@app.route('/api/activity', methods=['GET'])
def r_activity():
    try:
        limit = max(1, min(200, _qint('limit', 50)))
    except Exception:
        limit = 50
    category = (request.args.get('category') or '').strip()
    level = (request.args.get('level') or '').strip()
    clauses, params = [], []
    if category:
        clauses.append('category = ?')
        params.append(category)
    if level:
        clauses.append('level = ?')
        params.append(level)
    where = (' WHERE ' + ' AND '.join(clauses)) if clauses else ''
    rows = _get_conn().execute(
        f'SELECT id, ts, level, category, message, meta FROM activity_log{where} '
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
@require_api_key
def r_app_restart():
    with downloads_lock:
        active = len(active_downloads)
    if active:
        return jsonify({'error': f'{active} download(s) in progress; try again when idle'}), 409
    logger.info('Restart requested from the web UI; supervisor will bring the app back up')
    log_activity('info', 'system', 'Restart requested from the web UI')

    def _do_restart():
        time.sleep(1.5)
        os._exit(0)

    threading.Thread(target=_do_restart, daemon=True).start()
    return jsonify({'ok': True})


@app.route('/api/storage', methods=['GET'])
def r_storage():
    sizes = {}
    if DOWNLOADS_DIR.exists():
        for ch_dir in DOWNLOADS_DIR.iterdir():
            if ch_dir.is_dir():
                total = sum(f.stat().st_size for f in ch_dir.rglob('*') if f.is_file())
                sizes[ch_dir.name] = total
    return jsonify(sizes)


@app.route('/media/<path:fp>')
def serve(fp):
    p = (DOWNLOADS_DIR / fp).resolve()
    if not p.is_relative_to(DOWNLOADS_DIR.resolve()):
        abort(403)
    if not p.exists():
        abort(404)
    return send_from_directory(str(p.parent), p.name)


import atexit


def _shutdown_hls():
    import shutil
    with _hls_lock:
        for key, info in list(_hls_procs.items()):
            try: info['proc'].kill()
            except: pass
            try: info['proc'].wait(timeout=3)
            except: pass
            try: shutil.rmtree(info['dir'], ignore_errors=True)
            except: pass
        _hls_procs.clear()
    logger.info("HLS sessions cleaned up on shutdown.")


def _shutdown_db():
    conn = getattr(_local, 'conn', None)
    if conn:
        try:
            conn.close()
        except Exception:
            pass
        _local.conn = None


atexit.register(_shutdown_hls)
atexit.register(_shutdown_db)


def _enforce_channel_retention():
    """Daily per-channel keep-last-N and max-storage enforcement."""
    for ch in get_channels():
        if ch.get('id') == 'uncategorized':
            continue
        keep = int(ch.get('keep_last_n') or 0)
        quota_gb = float(ch.get('max_storage_gb') or 0)
        if keep <= 0 and quota_gb <= 0:
            continue
        rows = _get_conn().execute(
            "SELECT id, title, file_path, subtitle_path, upload_date, downloaded_at "
            "FROM videos WHERE channel_id = ? AND ghost = 0", (ch['id'],)
        ).fetchall()
        if not rows:
            continue
        # Newest first. upload_date is YYYYMMDD and downloaded_at ISO; compare
        # both as YYYYMMDD so videos without an upload date sort correctly
        # (a mixed comparison put them first in line for deletion).
        def _age_key(r):
            if r['upload_date']:
                return str(r['upload_date'])[:8]
            return str(r['downloaded_at'] or '')[:10].replace('-', '')
        rows = sorted(rows, key=_age_key, reverse=True)
        victims = []
        remaining = rows
        if keep > 0:
            victims.extend(rows[keep:])
            remaining = rows[:keep]
        if quota_gb > 0:
            def _size(r):
                try:
                    p = DOWNLOADS_DIR / r['file_path']
                    return p.stat().st_size if p.exists() else 0
                except Exception:
                    return 0
            total = sum(_size(r) for r in remaining)
            for row in reversed(remaining):
                if total <= quota_gb * 1024 ** 3:
                    break
                victims.append(row)
                total -= _size(row)
        removed = 0
        for row in victims:
            if delete_video(row['id']):
                removed += 1
        if removed:
            logger.info(f"Retention removed {removed} video(s) from '{ch['name']}'")
            log_activity('info', 'storage',
                         f"Retention removed {removed} video(s) from '{ch['name']}'",
                         {'channel_id': ch['id'], 'removed': removed,
                          'keep_last_n': keep, 'max_storage_gb': quota_gb})


def _auto_delete_old_videos():
    """Daily job: ghost videos whose downloaded_at age exceeds the effective auto_delete_days threshold."""
    s = get_settings()
    global_days = int(s.get('auto_delete_days', 0) or 0)

    rows = _get_conn().execute(
        'SELECT v.id, v.title, v.downloaded_at, v.channel_id,'
        ' c.auto_delete_days AS ch_days'
        ' FROM videos v LEFT JOIN channels c ON v.channel_id = c.id'
        ' WHERE v.ghost = 0 AND v.file_path != \'\''
    ).fetchall()

    now = datetime.now(timezone.utc)
    deleted = 0
    for row in rows:
        ch_days = row['ch_days']
        effective_days = int(ch_days) if ch_days is not None else global_days
        if effective_days <= 0:
            continue

        dl_at_str = row['downloaded_at']
        if not dl_at_str:
            continue
        try:
            dl_at = datetime.fromisoformat(dl_at_str)
            if dl_at.tzinfo is None:
                dl_at = dl_at.replace(tzinfo=timezone.utc)
        except Exception:
            continue

        age_days = (now - dl_at).total_seconds() / 86400
        if age_days < effective_days:
            continue

        if not delete_video(row['id']):
            continue
        logger.info(f"Auto-deleted '{row['title']}' (age {age_days:.0f}d >= {effective_days}d)")
        deleted += 1

    if deleted:
        logger.info(f"Auto-delete complete: {deleted} video(s) removed")


def _run_analyze():
    _get_conn().execute('ANALYZE')
    logger.info("ANALYZE complete")


def reschedule(mins):
    try: scheduler.remove_job('chk')
    except: pass
    scheduler.add_job(check_for_new_videos, 'interval', minutes=mins, id='chk', replace_existing=True)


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
            _apply_rules_to_video(vid)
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

    def _safe_ch(name):
        return "".join(c for c in name if c.isalnum() or c in (' ', '-', '_')).strip()

    ch_map = {_safe_ch(ch['name']): ch for ch in get_channels()}
    rows = _get_conn().execute('SELECT id, file_path FROM videos').fetchall()
    existing_ids = {r[0] for r in rows}
    known_paths = {r[1] for r in rows if r[1]}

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
        m = re.search(r'\[([A-Za-z0-9_-]+)\]$', mp4.stem)
        name_vid = m.group(1) if m else ''
        if str(rel) in known_paths or (name_vid and name_vid in existing_ids):
            continue

        tags = _read_mp4_tags(mp4)
        # Fall back to the file name: "Title [VID_ID].mp4" or "VID_ID.mp4"
        vid = tags.get('youtube_id', '').strip() or name_vid or mp4.stem

        if not vid or vid in existing_ids:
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

        add_video({
            'id': vid, 'title': title, 'description': '',
            'channel_id': ch['id'], 'channel_name': ch['name'],
            'duration': 0, 'upload_date': upload_date,
            'view_count': 0, 'like_count': 0, 'thumbnail': thumbnail,
            'file_path': str(rel), 'downloaded_at': downloaded_at,
            'is_short': False, 'height': height, 'subtitle_path': vtt_fp,
        })
        existing_ids.add(vid)
        added += 1
        needs_enrichment.append(vid)
        logger.info(f"Scan: registered '{title or vid}' → {rel}")

    logger.info(f"Download scan complete: {added} registered, {no_channel} skipped (no channel match)")

    if needs_enrichment:
        threading.Thread(target=_enrich_scan_videos, args=(needs_enrichment,), daemon=True).start()


def _scheduled_backup():
    if not get_settings().get('backup_enabled', True):
        return
    _backup_db('daily')


def _auto_cleanup_parts():
    """Delete stale .part files so a full disk does not fill with dead fragments."""
    if not get_settings().get('auto_cleanup_parts', True):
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
        days = max(7, int(get_settings().get('stale_part_days') or 0))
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


def _handle_shutdown(signum, frame):
    if _shutting_down.is_set():
        os._exit(0)
    _shutting_down.set()
    logger.info(f"Received signal {signum}; stopping gracefully")
    try:
        log_activity('info', 'system', 'Graceful shutdown started')
    except Exception:
        pass
    with downloads_lock:
        for vid in list(active_downloads.keys()):
            cancelled_downloads.add(vid)
    try:
        scheduler.shutdown(wait=False)
    except Exception:
        pass
    deadline = time.time() + 8
    while time.time() < deadline:
        with downloads_lock:
            if not active_downloads:
                break
        time.sleep(0.25)
    try:
        _shutdown_hls()
    except Exception:
        pass
    os._exit(0)


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, _handle_shutdown)
    signal.signal(signal.SIGINT, _handle_shutdown)
    init_db()
    s = get_settings()
    log_activity('info', 'system', 'UnTube started')
    if not API_KEY:
        logger.warning("UNTube_API_KEY is not set — the API is unauthenticated. "
                       "Set it (or enable nginx basic auth) if this is exposed beyond your LAN.")
    rebuild_executor(s.get('max_concurrent', 1))
    threading.Thread(target=_scan_downloads, daemon=True).start()
    scheduler.start()
    reschedule(s.get('check_interval', 180))
    scheduler.add_job(refresh_all_metadata, 'interval', weeks=1, id='meta_refresh', replace_existing=True)
    scheduler.add_job(_run_analyze, 'interval', weeks=1, id='analyze', replace_existing=True)
    scheduler.add_job(_cleanup_seen_videos, 'interval', days=1, id='seen_cleanup', replace_existing=True)
    scheduler.add_job(_cleanup_thumb_cache, 'interval', days=1, id='thumb_cleanup', replace_existing=True)
    # Thumbnails for videos downloaded before 1.5.8, and any left for later.
    scheduler.add_job(run_cover_backfill, 'interval', days=1, id='cover_backfill',
                      next_run_time=datetime.now() + timedelta(minutes=2), replace_existing=True)
    scheduler.add_job(_auto_delete_old_videos, 'interval', days=1, id='auto_delete', replace_existing=True)
    scheduler.add_job(_enforce_channel_retention, 'interval', days=1, id='channel_retention', replace_existing=True)
    scheduler.add_job(_smart_retention, 'interval', days=1, id='smart_retention', replace_existing=True)
    scheduler.add_job(_auto_delete_rejected, 'interval', days=1, id='rejected_retention', replace_existing=True)
    scheduler.add_job(_cleanup_hls, 'interval', hours=1, id='hls_gc', replace_existing=True)
    scheduler.add_job(process_download_retries, 'interval', minutes=15,
                      id='download_retries', replace_existing=True,
                      next_run_time=datetime.now(timezone.utc) + timedelta(seconds=45))
    scheduler.add_job(process_subtitle_jobs, 'interval', minutes=10,
                      id='subtitle_backfill', replace_existing=True,
                      next_run_time=datetime.now(timezone.utc) + timedelta(minutes=2))
    from apscheduler.triggers.cron import CronTrigger
    scheduler.add_job(_scheduled_backup, CronTrigger(hour=3, minute=30),
                      id='daily_backup', replace_existing=True)
    scheduler.add_job(_auto_cleanup_parts, 'interval', hours=6, id='part_cleanup',
                      replace_existing=True)
    from waitress import serve as waitress_serve
    logger.info("Serving on 0.0.0.0:5000 (waitress)")
    waitress_serve(app, host='0.0.0.0', port=5000, threads=16, channel_timeout=120)
