"""Small, dependency-free helpers shared by the UnTube backend.

Keeping these separate from app.py makes them easy to unit test without
starting Flask, the scheduler, or opening the database.
"""
import csv
import glob
import html
import re
from urllib.parse import urlparse


# ── Filenames ────────────────────────────────────────────────────────

def safe_filename(title, max_chars=80):
    safe = re.sub(r'[^\w\s\-]', '', title or '', flags=re.UNICODE)
    safe = re.sub(r'\s+', ' ', safe).strip()
    return safe[:max_chars] if safe else 'video'


# One half of a download that was cut short, or the video without its last step: yt-dlp goes on with it, or leaves it where it is.
HALF = re.compile(r'(^[\w-]{11}|\])\.(temp|f[\w-]+)\.mp4$')


# ── Error classification ─────────────────────────────────────────────

# Errors that will not resolve themselves by retrying. Keep these specific:
# a generic "video unavailable" can be geo/transient, so it is not included.
PERMANENT_ERROR_MARKERS = (
    'premium',
    'paid',
    'purchase',
    'members-only',
    'members only',
    'join this channel',
    'does not pass filter',
    'did not pass filter',
    'private video',
    'removed by the uploader',
    'account associated with this video',
    'video has been removed',
    'this video is private',
    'copyright claim',
    'video is longer than',
    'video is a short',
)


def is_permanent_error(err):
    msg = str(err or '').lower()
    return any(marker in msg for marker in PERMANENT_ERROR_MARKERS)


class NoAnswer(Exception):
    """YouTube could not be reached, or did not want to answer. That says nothing about what it was asked for."""


def is_not_there(err):
    """Whether YouTube says that there is no such page, or no such channel."""
    return bool(re.search(r'HTTP Error 404|does not exist|does not have a|has been terminated', str(err))) or is_permanent_error(err)


def plain_error(err):
    """What went wrong, as a person reads it: without the colours of a terminal, which part of yt-dlp says it about which video, and what a programmer sees of it."""
    said = re.sub(r'\x1b\[[\d;]*m', '', str(err) or (repr(err) if isinstance(err, Exception) else ''))
    return re.sub(r'^ERROR: (\[[\w:+-]+\] (\S+: )?)?(?=\S)|\s*\(caused by .*', '', said, flags=re.S).strip()


# ── Retry scheduling ─────────────────────────────────────────────────

def retry_delay(attempt, base=30 * 60, cap=12 * 3600):
    """Delay before the next attempt (attempt is 1-based)."""
    if attempt < 1:
        attempt = 1
    return min(base * (2 ** (attempt - 1)), cap)


# ── Channel URLs ─────────────────────────────────────────────────────

def channels_in(text):
    """The channels in somebody's subscriptions out of Google Takeout, in that order, each with its name or ''. Google makes a table of them, and made a page of links before. A plain list of addresses will do too."""
    there = re.compile(r'channel/([A-Za-z0-9_-]+)')
    names = {cid: html.unescape(name) for cid, name in re.findall(there.pattern + r'[^<>]*>([^<]*)</a>', text)}
    if not names:
        try:
            for row in csv.reader(text.replace('\0', '').splitlines()):
                for cell in row:
                    if found := there.search(cell):
                        names.setdefault(found[1], next((c for c in reversed(row) if c not in (cell, found[1])), ''))
        except csv.Error:
            pass  # no table
    return {cid: '' if '/' in names.get(cid, '') else names.get(cid, '').strip() for cid in re.findall(there.pattern + r'|Channel ID[:\s]+([A-Za-z0-9_-]+)', text) for cid in [cid[0] or cid[1]]}


_VIDEO_PATHS = ('/watch', '/shorts/', '/embed/', '/live/', '/clip/')
_TAB_SUFFIXES = ('/videos', '/shorts', '/streams', '/featured', '/playlists', '/community')


def normalize_channel_url(url):
    """Return a canonical channel URL, or None when this is a video URL.

    Accepts @handles, bare youtube.com URLs, /@handle/videos, /channel/UC...,
    /c/name, /user/name, and strips tab suffixes. An empty string is returned
    for an empty input.
    """
    url = (url or '').strip()
    if not url:
        return ''
    if url.startswith('@'):
        return 'https://www.youtube.com/' + url
    if re.fullmatch(r'UC[A-Za-z0-9_-]{22}', url):
        return 'https://www.youtube.com/channel/' + url
    if not re.match(r'^https?://', url, re.I):
        if url.lower().startswith(('youtube.com', 'www.youtube.com', 'm.youtube.com')):
            url = 'https://' + url
        elif url.lower().startswith('youtu.be/'):
            url = 'https://' + url
        else:
            return url

    p = urlparse(url)
    host = (p.netloc or '').lower()
    if host.startswith('www.'):
        host = host[4:]
    if host == 'youtu.be':
        return None
    if host not in ('youtube.com', 'm.youtube.com', 'music.youtube.com'):
        return url

    path = (p.path or '').rstrip('/')
    low = path.lower()
    if low.startswith('/watch') or any(low.startswith(x) for x in _VIDEO_PATHS):
        return None
    for suffix in _TAB_SUFFIXES:
        if low.endswith(suffix):
            path = path[:-len(suffix)]
            low = path.lower()
            break
    if path in ('', '/', '/feed'):
        return 'https://www.youtube.com'
    return 'https://www.youtube.com' + path


# ── Longest video ──────────────────────────────────────────────────

def effective_max_duration(channel, settings):
    """Longest video to download for a channel, in minutes; 0 means no limit.

    A channel's own limit (0 included) wins; without one (None) the channel
    follows the global setting, which defaults to 60.
    """
    own = (channel or {}).get('max_video_duration')
    limit = settings.get('max_video_duration', 60) if own is None else own
    return max(0, int(limit or 0))


def duration_limit_raised(old, new):
    """True when changing a duration limit (minutes, 0 = no limit) lets longer videos through."""
    if not old:
        return False
    return not new or new > old


# ── Subtitles ────────────────────────────────────────────────────────

def subtitle_glob_pattern(base_path):
    """Glob pattern for subtitles next to a video, safe for '[id]' names."""
    return glob.escape(str(base_path)) + '*.vtt'


_LANG_RE = re.compile(r'^[A-Za-z0-9_-]{1,32}$')


def subtitle_lang(video_stem, vtt_name):
    """Language code of a subtitle file named '<video_stem>.<lang>.vtt'.

    Returns '' for a bare '<video_stem>.vtt' and None when the file does not
    belong to the video or the code contains anything unexpected.
    """
    if not vtt_name.endswith('.vtt') or not vtt_name.startswith(video_stem):
        return None
    middle = vtt_name[len(video_stem):-len('.vtt')]
    if middle == '':
        return ''
    if not middle.startswith('.'):
        return None
    lang = middle[1:]
    return lang if _LANG_RE.match(lang) else None


# ── Rules ────────────────────────────────────────────────────────────

def rule_matches(rule, title, description):
    """Does a rule (dict-like: pattern, match_type, field) match a video?"""
    title = title or ''
    description = description or ''
    field = rule['field']
    if field == 'title':
        text = title
    elif field == 'description':
        text = description
    else:  # 'both'
        text = f'{title}\n{description}'
    pattern = rule['pattern'] or ''
    if rule['match_type'] == 'regex':
        try:
            return re.search(pattern, text, re.IGNORECASE) is not None
        except re.error:
            return False
    return pattern.lower() in text.lower()


def evaluate_rules(rules, title, description):
    """Apply all enabled rules to one video.

    Returns (tag_ids, decision) where decision is 'keep', 'reject' or None.
    A matching "keep" rule always wins over a matching "reject" rule, no
    matter in which order the rules were created.
    """
    tag_ids, keep, reject = [], False, False
    for rule in rules:
        if not rule_matches(rule, title, description):
            continue
        action = rule['action']
        if action == 'tag' and rule['tag_id']:
            tag_ids.append(rule['tag_id'])
        elif action == 'keep':
            keep = True
        elif action == 'reject':
            reject = True
    return tag_ids, ('keep' if keep else 'reject' if reject else None)


# ── HTTP headers ─────────────────────────────────────────────────────

def header_value(text):
    """Make text safe for an HTTP header value.

    Python's http.client only accepts Latin-1 in headers and raises on
    anything else (an em dash, emoji, CJK). Non-ASCII text is sent as an
    RFC 2047 encoded word, which ntfy decodes back to UTF-8.
    """
    import base64
    s = ' '.join(str(text or '').split())  # also drops CR/LF (header injection)
    try:
        s.encode('ascii')
        return s
    except UnicodeEncodeError:
        return '=?UTF-8?B?' + base64.b64encode(s.encode('utf-8')).decode('ascii') + '?='


def safe_folder(name):
    """The folder of a channel."""
    return ''.join(c for c in name if c.isalnum() or c in (' ', '-', '_')).strip()
