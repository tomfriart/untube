"""Made-up files the way YouTube has them: the picture and the sound apart, in pieces, with an index at the front. And a YouTube that has them."""
import io
import urllib.error
from urllib.parse import parse_qs, urlsplit

from boxes import find, inside, number
from tests import clips

SECONDS = 23
SHAPE = '+default_base_moof+global_sidx'


def box(kind, *content):
    body = b''.join(content)
    return (8 + len(body)).to_bytes(4, 'big') + kind + body


def _n(value, size=4):
    return value.to_bytes(size, 'big')


def _whole(data, a, z):
    """Each box from `a` to `z` with its head."""
    for kind, _, end in inside(data, a, z):
        yield kind, data[a:end]
        a = end


def _dated(data, seconds):
    """How long it lasts stands in the front, and what it says about its fragments comes before its track."""
    data = bytearray(data); a, z = next(find(data, 0, len(data), b'moov'))
    movie, media = next(find(data, a, z, b'mvhd'))[0], next(find(data, a, z, b'trak', b'mdia', b'mdhd'))[0]; scale = number(data, movie + 12, 4)
    for at, long in ((movie + 16, scale), (next(find(data, a, z, b'trak', b'tkhd'))[0] + 20, scale), (media + 16, number(data, media + 12, 4))):
        data[at:at + 4] = _n(round(seconds * long))
    boxes = dict(_whole(data, a, z))
    return box(b'moov', boxes[b'mvhd'], boxes[b'mvex'], boxes[b'trak'])


def index(scale, first, parts, kind=0):
    """The short form. `parts`: how many bytes and how long. `kind` 1: they are indexes themselves."""
    return box(b'sidx', _n(0), _n(1), _n(scale), _n(first), _n(0), _n(0, 2), _n(len(parts), 2), *(_n(size | kind << 31) + _n(lasts) + _n(9 << 28) for size, lasts in parts))


def _as_there(path, seconds):
    data, out = path.read_bytes(), []
    for kind, whole in _whole(data, 0, len(data)):
        if kind == b'moov':
            whole = _dated(data, seconds)
        elif kind == b'sidx':  # ffmpeg writes the long form
            refs = [(number(whole, at, 4), number(whole, at + 4, 4)) for at in range(40, len(whole), 12)]
            whole = index(number(whole, 16, 4), number(whole, 20, 8), refs)
        elif kind == b'mfra':
            continue
        out.append(whole)
    return b''.join(out)


def _picture(high, seconds):
    whole = clips.clip(f'whole-{high}-{seconds}.mp4', seconds, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-bf', 2, '-force_key_frames', '0,5.2,10.4,14.8,20', '-g', 900, '-sc_threshold', 0, '-an', picture=f'testsrc2=s={high * 16 // 9}x{high}:r=25')
    path = clips.HOME / f'picture-{high}-{seconds}.mp4'
    if not path.exists():
        clips.ffmpeg('-i', whole, '-c', 'copy', '-movflags', f'+frag_keyframe+delay_moov{SHAPE}', path)
    return path


def picture(high=180, seconds=SECONDS):
    """H.264 with B-frames; its pieces last 5.2, 5.2, 4.4, 5.2 and 3 seconds."""
    return _as_there(_picture(high, seconds), seconds)


def _sound(tone, seconds):
    path = clips.HOME / f'sound-{tone}-{seconds}.mp4'
    if not path.exists():
        clips.ffmpeg('-f', 'lavfi', '-i', f'sine=f={tone}:r=44100', '-t', seconds, '-c:a', 'aac', '-b:a', '64k', '-frag_duration', 10_000_000, '-movflags', f'+empty_moov{SHAPE}', path)
    return path


def sound(tone=300, seconds=SECONDS):
    """AAC in pieces of ten seconds."""
    return _as_there(_sound(tone, seconds), seconds)


def long_form(high=180, tone=None):
    """The same as ffmpeg wrote it: with the long index, and the track in front."""
    return (_sound(tone, SECONDS) if tone else _picture(high, SECONDS)).read_bytes()


# ── YouTube itself ──

HOST = 'https://rr1---sn-made-up.googlevideo.com/videoplayback'
TRAIN = 'KelpTrain_1'
ROLLS = 'WEBVTT\nKind: captions\nLanguage: en\n\n' + ''.join(f'00:00:0{n}.000 --> 00:00:0{n + 2}.000 align:start position:0%\nline {n}\nline <c>{n + 1}</c>\n\n' for n in range(1, 7))
CALM = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nThe train leaves at low tide.\n\n'


class YouTube:
    """Answers the way yt-dlp and the servers with the files do, and remembers what it was asked."""

    def __init__(self, now):
        self.now, self.asked, self.sent, self.wrong = now, [], [], []
        self.files = {'134': picture(90), '137': picture(), '140-0': sound(600), '140-1': sound(300), 'en': ROLLS.encode(), 'fr': CALM.encode()}
        self.info = {'id': TRAIN, 'title': 'The train through the kelp', 'channel': 'Tidewatch', 'channel_id': 'UCtidewatch0000000000000', 'duration': SECONDS, 'description': 'Low tide.\n0:00 Leaving\n0:12 Under water', 'view_count': 1234, 'like_count': 56,
                     'upload_date': '20261201', 'live_status': 'not_live', 'thumbnail': 'https://i.ytimg.com/vi/KelpTrain_1/maxresdefault.jpg'}

    def formats(self):
        """The ones with a file, among all the others that YouTube has."""
        wide = {'134': (640, 360, 'avc1.4D401E'), '137': (1920, 1080, 'avc1.640028')}
        yield {'format_id': 'sb0', 'protocol': 'mhtml', 'url': 'https://i.ytimg.com/sb/board.jpg', 'vcodec': 'none', 'acodec': 'none'}
        yield {'format_id': '140-drc', 'protocol': 'https', 'url': self.at('140-drc'), 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'language': 'en-US', 'language_preference': 10}
        yield {'format_id': '251-1', 'protocol': 'https', 'url': self.at('251'), 'vcodec': 'none', 'acodec': 'opus', 'language': 'en-US', 'language_preference': 10}
        yield {'format_id': '18', 'protocol': 'https', 'url': self.at('18'), 'vcodec': 'avc1.42001E', 'acodec': 'mp4a.40.2', 'width': 640, 'height': 360}
        yield {'format_id': '399', 'protocol': 'https', 'url': self.at('399'), 'vcodec': 'av01.0.08M.08', 'acodec': 'none', 'width': 1920, 'height': 1080, 'container': 'mp4_dash'}
        yield {'format_id': '136', 'protocol': 'm3u8_native', 'url': 'https://manifest.googlevideo.com/api/manifest/hls_playlist', 'vcodec': 'avc1.4D401F', 'acodec': 'none', 'width': 1280, 'height': 720}
        for number in self.files:
            kind = number.split('-')[0]
            if kind in wide:
                width, height, codec = wide[kind]; yield {'format_id': number, 'protocol': 'https', 'url': self.at(number), 'http_headers': {'User-Agent': 'a browser'}, 'vcodec': codec, 'acodec': 'none', 'width': width, 'height': height, 'container': 'mp4_dash'}
            elif kind == '140':
                language, preference = {'140-0': ('de-DE', -1), '140-1': ('en-US', 10), '140-2': ('en-US', -10)}.get(number, (None, -1)); yield {'format_id': number, 'protocol': 'https', 'url': self.at(number), 'http_headers': {'User-Agent': 'a browser'}, 'vcodec': 'none', 'acodec': 'mp4a.40.2', 'language': language, 'language_preference': preference, 'container': 'm4a_dash'}

    def at(self, number):
        return f'{HOST}?expire={int(self.now() + 6 * 3600)}&itag={number}&turn={len(self.asked)}'

    def look(self, vid):
        self.asked.append(vid)
        if self.wrong and isinstance(self.wrong[0], str):
            raise RuntimeError(self.wrong.pop(0))
        return {**self.info, 'formats': list(self.formats()), 'requested_subtitles': {lang: {'ext': 'vtt', 'url': f'https://www.youtube.com/api/timedtext?v={vid}&lang={lang}&fmt=vtt'} for lang in ('en', 'fr')} | {'es': {'ext': 'json3', 'url': 'https://www.youtube.com/api/timedtext?lang=es'}}}

    def open(self, request, timeout):
        """For urlopen."""
        assert timeout <= 20 and len(self.sent) < 500, 'It waits too long, or goes on asking'
        wants, asked = request.get_header('Range'), parse_qs(urlsplit(request.full_url).query)
        self.sent.append((asked.get('itag', asked.get('lang'))[0], wants, request.full_url))
        if self.wrong:
            wrong = self.wrong.pop(0)
            if isinstance(wrong, int):
                raise urllib.error.HTTPError(request.full_url, wrong, 'No', None, None)
            if isinstance(wrong, bytes):
                return io.BytesIO(wrong)
            raise wrong
        data = self.files[self.sent[-1][0]]
        if wants:
            a, z = map(int, wants.removeprefix('bytes=').split('-')); data = data[a:z + 1]
        return io.BytesIO(data)
