"""Watching a video directly from YouTube, without downloading it first.

Its pieces come through this server, which puts the picture and the sound together. Nothing is converted, and nothing is kept on the disk.
"""
import logging
import re
import threading
import time
import urllib.request
from collections import OrderedDict
from functools import lru_cache
from http.client import HTTPException
from io import BytesIO
from urllib.parse import parse_qs, urlsplit

from flask import Blueprint, Response, abort, g, jsonify, send_file

import filmcut
import joining
import library
import subtitles
from access import asks, level, no, server
from children import ASKS_FIRST
from helpers import is_permanent_error
from searching import IS_AN_ID

logger = logging.getLogger(__name__)
addresses = Blueprint('direct', __name__)

# YouTube's numbers for its files: H.264 and AAC, which everything plays. Where a size has two, the last one has more pictures a second.
SIZES = {'160': 144, '133': 240, '134': 360, '135': 480, '136': 720, '298': 720, '137': 1080, '299': 1080}
SOUND = '140'
NUMBER = re.compile(r'(\d+)(?:-\d+)?')  # and which of those with this number
FILES, WORDS = '.googlevideo.com', '.youtube.com'  # where they are
FRONT = 64 * 1024  # bytes; an index is seldom longer
AT_ONCE = 5 * 1024 * 1024  # YouTube sends what is longer much slower
PATIENCE = 15  # seconds
KEPT, LONGEST, SPARE = 30, 6 * 3600, 600  # so many videos, for so many seconds: the addresses of their files work for about six hours
TOO_SOON = 60  # seconds within which it does not help to ask for other addresses
SOUNDS = 3  # pieces; each goes with several pieces of the picture

NOT_NOW = 'YouTube did not answer. Try again in a moment.'
HIDDEN = 'YouTube does not show this video to everybody. It may be private, for members, or gone.'
LIVE = 'This video has not begun yet, or is live now. You can watch it here when it is over.'
OFTEN = 'YouTube lets this server wait, because it was asked too often. Try again later.'

_videos, _question = OrderedDict(), threading.Lock()  # what YouTube said lately, the last one at the end


class No(Exception):
    """Why it can not be watched."""
    def __init__(self, code, why):
        super().__init__(why)
        self.code, self.why = code, why


class Refused(Exception):
    """YouTube does not accept this address any more."""


@addresses.errorhandler(No)
def _said(e):
    return no(e.code, e.why)


def _now():
    return time.time()


def forget():
    _videos.clear()


# ── What YouTube has ──

def _fetch(url, home, headers=(), size=None):
    """What is at this address, tried once more when the line breaks, but not when it was asked too often. `size`: so many bytes have to come."""
    at = urlsplit(url)
    if at.scheme != 'https' or not (at.hostname or '').endswith(home):
        raise ValueError('This is no address of YouTube')
    for last in (False, True):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=dict(headers)), timeout=PATIENCE) as answer:
                got = answer.read()
            if size in (None, len(got)):
                return got
        except (OSError, HTTPException) as e:
            if getattr(e, 'code', None) in (403, 410):
                raise Refused from e
            if last or getattr(e, 'code', None) == 429:
                raise
    raise ValueError('Not all of it came')


class File:
    """The picture or the sound of a video."""
    def __init__(self, f):
        self.url, self.headers, self.lang, self.original = f['url'], f.get('http_headers') or {}, f.get('language') or '', (f.get('language_preference') or 0) >= 10
        self.lock, self.front, self.kept = threading.Lock(), None, lru_cache(SOUNDS)(self.piece)

    def _bytes(self, a, z, all_of_it=True):
        return b''.join(_fetch(self.url, FILES, {**self.headers, 'Range': f'bytes={b}-{e - 1}'}, e - b if all_of_it else None) for b, e in ((b, min(b + AT_ONCE, z)) for b in range(a, z, AT_ONCE)))

    def track(self):
        """Its front, with the index."""
        with self.lock:
            needed = FRONT
            while not self.front:
                data = self._bytes(0, needed, all_of_it=False)
                found = joining.index(data)
                if isinstance(found, joining.Track):
                    self.front = found
                elif len(data) < needed:
                    raise ValueError('This file stops in its index')
                needed = found
            return self.front

    def piece(self, n):
        return self._bytes(*self.track().places[n])


class Video:
    """What YouTube said about one, as far as it is needed."""
    def __init__(self, vid, info):
        files = [(number[1], f) for f in info.get('formats') or [] if f.get('protocol') == 'https' and (number := NUMBER.fullmatch(str(f.get('format_id'))))]
        self.pictures = {size: File(f) for number, size in SIZES.items() for n, f in files if n == number}
        sounds = {}
        for f in sorted((f for n, f in files if n == SOUND), key=lambda f: (-(f.get('language_preference') or 0), f.get('language') or '')):
            sounds.setdefault(f.get('language'), File(f))
        self.sounds = list(sounds.values())
        self.words = {lang: s['url'] for lang, s in (info.get('requested_subtitles') or {}).items() if s.get('ext') == 'vtt'}
        self.since = _now()
        self.until = min([self.since + LONGEST, *(int(t) for f in [*self.pictures.values(), *self.sounds] for t in parse_qs(urlsplit(f.url).query).get('expire', []))]) - SPARE
        self.about = {
            'id': vid, 'title': info.get('title') or vid, 'channel_id': info.get('channel_id') or '', 'channel_name': info.get('channel') or info.get('uploader') or '', 'duration': int(info.get('duration') or 0),
            'view_count': info.get('view_count') or 0, 'like_count': info.get('like_count') or 0, 'upload_date': info.get('upload_date') or '', 'description': info.get('description') or '', 'thumbnail': info.get('thumbnail') or '',
            'sizes': sorted(self.pictures, reverse=True), 'sounds': [{'lang': s.lang, 'original': s.original} for s in self.sounds], 'subtitles': [{'lang': lang, 'url': f'/api/direct/{vid}/subtitles/{lang}'} for lang in self.words],
        }


def _why(error):
    """In words for whoever wants to watch it."""
    said = str(error).lower()
    if 'not a bot' in said or 'too many requests' in said:
        return No(429, OFTEN)  # which no player tries again by itself
    if 'premieres in' in said or 'live event will begin' in said:
        return No(409, LIVE)
    if is_permanent_error(error) or 'video unavailable' in said or 'confirm your age' in said:
        return No(404, HIDDEN)
    return No(502, NOT_NOW)


def _video(vid, instead_of=None):
    """`instead_of`: what YouTube said before, with addresses that do not work any more."""
    if not IS_AN_ID.fullmatch(vid):
        abort(404)
    if asks():
        raise No(409, ASKS_FIRST)
    if known := _known(vid, instead_of):
        return known
    with _question:  # one at a time
        if known := _known(vid, instead_of):
            return known
        try:
            info = server.look(vid)
        except Exception as e:
            logger.warning(f'YouTube was asked for {vid} and gave no video: {e}')
            raise _why(e) from e
        if info.get('live_status') in ('is_live', 'is_upcoming'):
            raise No(409, LIVE)
        video = _videos[vid] = Video(vid, info)
        server.saw([{'id': vid, 'title': video.about['title'], 'url': f'https://www.youtube.com/watch?v={vid}', 'duration': video.about['duration'], 'thumbnail': video.about['thumbnail']}])
        while len(_videos) > KEPT:
            _videos.popitem(last=False)
        return video


def told(vid):
    """What YouTube said about it lately; None when it was not asked."""
    video = _videos.get(vid)
    return video and video.about


def _known(vid, instead_of):
    video = _videos.get(vid)
    if not video or video is instead_of or _now() >= video.until:
        return None
    _videos.move_to_end(vid)
    return video


# ── Watching it ──

def _from(vid, size, sound, make):
    """What `make` makes of these two files. When YouTube does not accept their addresses any more it is asked for others, unless it gave them just now."""
    video = _video(vid)
    while True:
        if size not in video.pictures or sound and sound >= len(video.sounds):
            abort(404)
        try:
            return make(video.pictures[size], video.sounds[sound] if video.sounds else None)
        except Refused as e:
            if _now() - video.since < TOO_SOON:
                raise No(502, NOT_NOW) from e
            video = _video(vid, instead_of=video)
        except (OSError, HTTPException, ValueError) as e:
            logger.warning(f'{vid} did not come from YouTube: {e}')
            raise No(502, NOT_NOW) from e


def _sent(data):
    # As a file, or waitress puts what is longer than 1 MB on the disk first.
    answer = send_file(BytesIO(data), mimetype='video/mp4', conditional=False, etag=False)
    answer.headers['Cache-Control'] = 'no-store'
    return answer


@addresses.get('/api/direct/<vid>')
@level('member')
def about(vid):
    if (library.line(g.db, g.person, vid) or {}).get('state') in library.THERE:
        return jsonify({'there': True, 'file': library.facts(g.db, vid)['file_path']})
    return jsonify(_video(vid).about)


@addresses.get('/api/direct/<vid>/<int:size>-<int:sound>/index.m3u8')
@level('member')
def listed(vid, size, sound):
    track = _from(vid, size, sound, lambda picture, _: picture.track())
    *starts, end = (t / track.scale for t in track.starts)
    return Response(filmcut.playlist(starts, end), mimetype='application/vnd.apple.mpegurl', headers={'Cache-Control': 'no-store'})


@addresses.get('/api/direct/<vid>/<int:size>-<int:sound>/begin.mp4')
@level('member')
def beginning(vid, size, sound):
    return _sent(_from(vid, size, sound, lambda picture, heard: joining.beginning(picture.track(), heard and heard.track())))


@addresses.get('/api/direct/<vid>/<int:size>-<int:sound>/<int:n>.m4s')
@level('member')
def piece(vid, size, sound, n):
    def make(picture, heard):
        track, beside = picture.track(), heard and heard.track()
        if n >= len(track.places):
            abort(404)
        return joining.piece(n, track, picture.piece(n), beside, [heard.kept(m) for m in joining.goes_with(track, beside, n)] if heard else ())
    return _sent(_from(vid, size, sound, make))


@addresses.get('/api/direct/<vid>/subtitles/<lang>')
@level('member')
def words(vid, lang):
    url = _video(vid).words.get(lang)
    if not url:
        abort(404)
    try:
        said = _fetch(url, WORDS).decode('utf-8', 'replace')
    except (OSError, HTTPException, ValueError, Refused) as e:
        logger.warning(f'The subtitles of {vid} did not come from YouTube: {e}')
        raise No(502, NOT_NOW) from e
    return Response(subtitles.readable(said) or said, mimetype='text/vtt', headers={'Cache-Control': 'no-store'})
