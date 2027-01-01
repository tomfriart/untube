"""Checking new settings, before they are kept. Nothing here is saved or done."""
import math
import re
from pathlib import Path
from urllib.parse import urlsplit

import cards
import people

SECRET = ('ntfy_url', 'webhook_url')  # these may hold tokens
ACCENTS = ('blue', 'red', 'teal', 'amber', 'violet', 'green', 'pink', 'none', 'custom')
SKIPS = ('5', '3', 'now', 'button', 'off')  # what happens at an intro: so many seconds to say no, at once, only a button, nothing
QUALITIES = ('2160', '1440', '1080', '720', '480', '360')
MOST = 1_000_000  # GB


def clock(value, default='00:00'):
    try:
        parts = str(value or '').strip().split(':')
        h, m = int(parts[0]), int(parts[1])
        if 0 <= h <= 23 and 0 <= m <= 59:
            return f'{h:02d}:{m:02d}'
    except Exception:
        pass
    return default


def space(most):
    if isinstance(most, bool) or not isinstance(most, (int, float)) or not math.isfinite(most) or not 0 <= most <= MOST:
        raise ValueError('The most space is a number of GB, or 0 for no limit.')
    return most


def highest(quality):
    if quality not in ('', *QUALITIES):
        raise ValueError('There is no such quality.')
    return quality


def _server(url):
    """The address of a server, or ''."""
    at = urlsplit(url if isinstance(url, str) else 'x')
    if url != '' and (at.scheme not in ('http', 'https') or not at.netloc):
        raise ValueError('The address of a server starts with https://')
    return url.rstrip('/')


def _days(days):
    if type(days) is not int or not 0 <= days <= 3650:
        raise ValueError('Choose a number of days.')
    return days


def checked(d, s):
    """The settings `s` with the known ones of `d` in them, each made to fit. Unknown names are ignored; a value that can not be raises TypeError or ValueError."""
    s = dict(s)
    if d.get('secrets_hidden'):
        d = {k: v for k, v in d.items() if k not in SECRET}
    if 'quality' in d and str(d['quality']) in ('2160', '1440', '1080', '720', '480', '360', 'best'):
        s['quality'] = str(d['quality'])
    if 'skip_shorts' in d: s['skip_shorts'] = bool(d['skip_shorts'])
    if 'check_interval' in d:
        s['check_interval'] = max(1, int(d['check_interval']))
    if 'max_concurrent' in d:
        s['max_concurrent'] = max(1, min(10, int(d['max_concurrent'])))
    if 'max_video_duration' in d:
        s['max_video_duration'] = max(0, int(d['max_video_duration']))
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
        s['sponsorblock_categories'] = people.sponsor_categories(sponsor_categories)
    if 'playback_quality' in d:
        s['playback_quality'] = d['playback_quality']
    if 'auto_quality' in d:
        s['auto_quality'] = bool(d['auto_quality'])
    if str(d.get('playback_quality_mobile')) in ('', 'original', *QUALITIES):
        s['playback_quality_mobile'] = str(d['playback_quality_mobile'])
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
    if 'player_rounded' in d:
        s['player_rounded'] = bool(d['player_rounded'])
    if d.get('language') in ('auto', 'en', 'nl'):
        s['language'] = d['language']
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
    for k in ('expressive_colours', 'glass_colours', 'dot_colours'):
        if k in d:
            s[k] = bool(d[k])
    if 'glass_strength' in d:
        s['glass_strength'] = max(0, min(100, int(d['glass_strength'])))
    if d.get('dot_accent') in ACCENTS:
        s['dot_accent'] = d['dot_accent']
    if 'dot_mono' in d:
        s['dot_mono'] = bool(d['dot_mono'])
    if d.get('door_skin') in ('', 'expressive', 'glass', 'dot'):
        s['door_skin'] = d['door_skin']
    if d.get('door_theme') in ('auto', 'light', 'dark'):
        s['door_theme'] = d['door_theme']
    if d.get('door_accent') in ACCENTS and d['door_accent'] != 'custom':  # that one belongs to a person
        s['door_accent'] = d['door_accent']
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
    for k in ('intro_skip', 'ending_skip'):
        if str(d.get(k)) in SKIPS:
            s[k] = str(d[k])
    if 'subtitle_langs' in d:
        langs = ','.join(x.strip() for x in str(d['subtitle_langs']).split(',') if x.strip())
        s['subtitle_langs'] = langs or 'en'
    if 'subtitle_backfill' in d:
        s['subtitle_backfill'] = bool(d['subtitle_backfill'])
    if 'latest_recover_hours' in d:
        s['latest_recover_hours'] = max(0, min(24 * 30, int(d['latest_recover_hours'])))
    if 'min_free_gb' in d:
        s['min_free_gb'] = max(0.0, min(10000.0, float(d['min_free_gb'])))
    if 'pieces_folder' in d:
        s['pieces_folder'] = d['pieces_folder']  # pieces.py looks at the folder itself
    if d.get('convert_with') in cards.CHOICES:
        s['convert_with'] = d['convert_with']
    if 'together_links' in d:
        s['together_links'] = bool(d['together_links'])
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
        s['quiet_hours_start'] = clock(d['quiet_hours_start'], s.get('quiet_hours_start', '23:00'))
    if 'quiet_hours_end' in d:
        s['quiet_hours_end'] = clock(d['quiet_hours_end'], s.get('quiet_hours_end', '07:00'))
    if 'verify_downloads' in d:
        s['verify_downloads'] = bool(d['verify_downloads'])
    for name, check in (('highest_quality', highest), ('bin_days', _days), ('take_turns', bool), ('ntfy_server', _server), ('space_new', space)):
        if name in d:
            s[name] = check(d[name])
    s.pop('secrets_hidden', None)
    return people.sync_sponsor(s)
