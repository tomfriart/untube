"""What is in a file with a film: picture, sounds, subtitles, chapters, and where it can be cut. Only ever reads."""
import json
import re
import struct
import subprocess

FILMS = ('.mkv', '.mp4', '.m4v', '.mov', '.avi', '.webm', '.ts', '.m2ts', '.mpg', '.mpeg', '.wmv', '.flv')
HDR = ('smpte2084', 'arib-std-b67')
# Subtitles that are text; the others are pictures of text.
TEXT = ('subrip', 'ass', 'ssa', 'mov_text', 'webvtt', 'text')
H264 = {'Constrained Baseline': '42E0', 'Baseline': '4200', 'Main': '4D40', 'Extended': '5800', 'High': '6400', 'High 10': '6E00', 'High 4:2:2': '7A00', 'High 4:4:4 Predictive': 'F400'}
# As files say a language: with two letters, with three, or in full.
LANGUAGES = {'dut': 'nl', 'nld': 'nl', 'dutch': 'nl', 'nederlands': 'nl', 'vls': 'nl', 'eng': 'en', 'english': 'en', 'fre': 'fr', 'fra': 'fr', 'french': 'fr', 'ger': 'de', 'deu': 'de', 'german': 'de',
             'spa': 'es', 'spanish': 'es', 'ita': 'it', 'italian': 'it', 'por': 'pt', 'jpn': 'ja', 'japanese': 'ja', 'chi': 'zh', 'zho': 'zh', 'kor': 'ko', 'swe': 'sv', 'nor': 'no', 'nob': 'no', 'dan': 'da', 'fin': 'fi',
             'pol': 'pl', 'rus': 'ru', 'tur': 'tr', 'ara': 'ar', 'gre': 'el', 'ell': 'el', 'cze': 'cs', 'ces': 'cs', 'hun': 'hu', 'rum': 'ro', 'ron': 'ro', 'ukr': 'uk', 'heb': 'he', 'hin': 'hi', 'ice': 'is', 'isl': 'is'}
KINDS = {'hi': 'hi', 'sdh': 'hi', 'cc': 'hi', 'forced': 'forced', 'foreign': 'forced'}


def language(said):
    said = (said or '').lower().split('-')[0]
    return '' if said in ('und', 'mul', 'zxx', 'mis') else LANGUAGES.get(said, said if re.fullmatch('[a-z]{2}', said) else '')


def _number(text, default=0.0):
    try:
        return float(text)
    except (TypeError, ValueError):
        return default


def _ratio(text):
    a, _, b = (text or '').partition(':')
    a, b = _number(a), _number(b)
    return a / b if a > 0 and b > 0 else 1


def _picture_says(s, depth):
    """As a browser wants to hear it, to say whether it can; '' when none can."""
    codec, profile, high = s['codec_name'], s.get('profile', ''), int(s.get('level') or 0)
    if codec == 'h264' and profile in H264 and high > 0:
        return f'avc1.{H264[profile]}{high:02X}'
    if codec == 'hevc' and profile in ('Main', 'Main 10') and high > 0:
        return f'hvc1.{1 if profile == "Main" else 2}.{6 if profile == "Main" else 4}.L{high}.B0'
    if codec == 'vp9' and profile in ('Profile 0', 'Profile 2'):
        return f'vp09.{"02" if depth > 8 else "00"}.{high if high > 0 else 41}.{depth:02d}'
    if codec == 'av1' and profile == 'Main' and high >= 0:
        return f'av01.0.{high:02d}M.{depth:02d}'
    return ''


def _picture(s):
    pixels = s.get('pix_fmt', '')
    depth = 12 if '12' in pixels.replace('yuv', '').replace('nv12', '') else 10 if '10' in pixels else 8
    width, height = int(s.get('width') or 0), int(s.get('height') or 0)
    dolby = next((int(x.get('dv_profile') or 0) for x in s.get('side_data_list', []) if 'DOVI' in str(x.get('side_data_type'))), 0)
    return {'codec': s['codec_name'], 'width': width, 'height': height, 'shape': width * _ratio(s.get('sample_aspect_ratio')) / height if height else 0,
            'depth': depth, 'hdr': s.get('color_transfer') in HDR, 'dolby': dolby, 'says': _picture_says(s, depth)}


def _sound(n, s):
    codec, tags = s.get('codec_name', ''), s.get('tags', {})
    says = 'mp4a.40.2' if codec == 'aac' else 'opus' if codec == 'opus' else ''
    return {'n': n, 'codec': codec, 'channels': int(s.get('channels') or 0), 'lang': language(tags.get('language')), 'title': tags.get('title', '')[:80], 'says': says}


def _shuffled(path):
    """Whether the pictures have their times in the order in which they are stored, not in which they are shown. A player can put that right; a browser shows it as it is."""
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-threads', '2', '-select_streams', 'V:0', '-read_intervals', '%+#40', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return False
    times = [_number(t.strip(','), None) for t in r.stdout.split()]
    return any(b < a for a, b in zip(times, times[1:]) if None not in (a, b))


def probe(path):
    """None when it is no film, or can not be read."""
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-show_chapters', '-of', 'json', str(path)], capture_output=True, timeout=30)
        said = json.loads(r.stdout or b'{}')
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    of = {kind: [s for s in said.get('streams', []) if s.get('codec_type') == kind and s.get('codec_name')] for kind in ('video', 'audio', 'subtitle')}
    picture = next((s for s in of['video'] if not s.get('disposition', {}).get('attached_pic')), None)
    if picture is None:
        return None
    subtitles = [{'n': n, 'lang': language(s.get('tags', {}).get('language')), 'title': s.get('tags', {}).get('title', '')[:80], 'text': s['codec_name'] in TEXT, 'forced': bool(s.get('disposition', {}).get('forced'))}
                 for n, s in enumerate(of['subtitle'])]
    chapters = [{'time': round(_number(c.get('start_time')), 3), 'label': (c.get('tags', {}).get('title') or f'Chapter {n}')[:120]} for n, c in enumerate(said.get('chapters', []), 1)]
    looks = _picture(picture)
    shuffled = bool(looks['says']) and _shuffled(path)
    if shuffled:
        looks['says'] = ''
    return {'duration': _number(said.get('format', {}).get('duration')), 'shuffled': shuffled, 'box': str(path).rpartition('.')[2].lower(), 'picture': looks,
            'sounds': [_sound(n, s) for n, s in enumerate(of['audio'])], 'inside': subtitles, 'chapters': chapters if len(chapters) > 1 else []}


# ── Where an mkv can be cut ──
# It is made of items in items, and lists its keyframes near its end ("Cues").
SEGMENT, SEEK_HEAD, SEEK, SEEK_ID, SEEK_AT, INFO, SCALE, TRACKS, TRACK, TRACK_N, TRACK_KIND, CLUSTER, CUES, POINT, TIME, AT, AT_TRACK = (
    0x18538067, 0x114D9B74, 0x4DBB, 0x53AB, 0x53AC, 0x1549A966, 0x2AD7B1, 0x1654AE6B, 0xAE, 0xD7, 0x83, 0x1F43B675, 0x1C53BB6B, 0xBB, 0xB3, 0xB7, 0xF7)
LONGEST_LIST = 32_000_000


def _size(data, at, whole=False):
    """A number as an mkv writes it, and where it ends."""
    first = data[at]
    n = 9 - first.bit_length() if first else 99
    if n > 8 or at + n > len(data):
        raise ValueError('no number')
    value = int.from_bytes(data[at:at + n], 'big')
    return value if whole else value & ((1 << 7 * n) - 1), at + n


def _items(data, at=0, end=None):
    end = len(data) if end is None else min(end, len(data))
    while at < end:
        kind, at = _size(data, at, whole=True)
        size, at = _size(data, at)
        yield kind, at, at + size
        at += size


def _whole(data, at, end):
    return int.from_bytes(data[at:min(end, at + 8)], 'big')


PICTURE, SUBTITLES = 1, 17


def _first_part(head, start):
    """What stands before the film itself: the unit of time, the kind of each track, and where the list is."""
    scale, tracks, where, at = 1_000_000, {}, None, start
    while at < len(head):
        begins = at
        kind, at = _size(head, at, whole=True)
        size, at = _size(head, at)
        if kind == CLUSTER:
            break
        if kind == SEEK_HEAD:
            for k, a, z in _items(head, at, at + size):
                if k == SEEK:
                    said = {k2: _whole(head, a2, z2) for k2, a2, z2 in _items(head, a, z)}
                    if said.get(SEEK_ID) == CUES and SEEK_AT in said:
                        where = start + said[SEEK_AT]
        elif kind == INFO:
            scale = next((_whole(head, a, z) for k, a, z in _items(head, at, at + size) if k == SCALE), scale)
        elif kind == TRACKS and not tracks:
            for k, a, z in _items(head, at, at + size):
                said = {k2: _whole(head, a2, z2) for k2, a2, z2 in _items(head, a, z) if k2 in (TRACK_N, TRACK_KIND)} if k == TRACK else {}
                if TRACK_N in said:
                    tracks[said[TRACK_N]] = said.get(TRACK_KIND)
        elif kind == CUES:
            where = begins
        at += size
    return scale, tracks, where


def _listed(path, kind_of):
    """What an mkv lists of the tracks of a kind: {track: moments in seconds}. Of a film the pictures at which it can be cut, of subtitles each line."""
    try:
        with open(path, 'rb') as file:
            head = file.read(1_500_000)
            start = next((a for k, a, _ in _items(head) if k == SEGMENT), None)
            if start is None:
                return {}
            scale, tracks, where = _first_part(head, start)
            wanted = [n for n, kind in tracks.items() if kind == kind_of]
            if where is None or not wanted:
                return {}
            file.seek(where)
            begin = file.read(12)
            kind, at = _size(begin, 0, whole=True)
            size, at = _size(begin, at)
            if kind != CUES or size > LONGEST_LIST:
                return {}
            file.seek(where + at)
            data = file.read(size)
        found = {n: set() for n in wanted}
        for kind, a, z in _items(data):
            if kind != POINT:
                continue
            time, mine = None, []
            for k, a2, z2 in _items(data, a, z):
                if k == TIME:
                    time = _whole(data, a2, z2)
                elif k == AT:
                    mine += [n for k3, a3, z3 in _items(data, a2, z2) if k3 == AT_TRACK and (n := _whole(data, a3, z3)) in found]
            for n in mine if time is not None else ():
                found[n].add(round(time * scale / 1e9, 6))
        return {n: sorted(times) for n, times in found.items()}
    except (OSError, ValueError, IndexError, struct.error):
        return {}


def keyframes(path):
    """The moments at which an mkv can be cut; [] when it does not say."""
    return next(iter(_listed(path, PICTURE).values()), [])


def spoken(path):
    """When the lines begin of the subtitles inside a film, for each of them; also of those that are pictures."""
    return [times for times in _listed(path, SUBTITLES).values() if times]


# ── Subtitles beside it ──

def beside(path):
    """The files with subtitles next to a film, that begin with its name. The forced ones, for what is said in another language, come last."""
    stem, found = path.stem.lower(), []
    try:
        names = [p.name for p in path.parent.iterdir()]
    except OSError:
        return []
    for name in names:
        low = name.lower()
        if not low.endswith('.srt') or not (low[:-4] == stem or low.startswith(stem + '.')):
            continue
        words = [w for w in low[len(stem):-4].split('.') if w]
        kind = next((KINDS[w] for w in words[-2:] if w in KINDS and not (w == 'hi' and len(words) == 1)), '')
        lang = next((x for w in words if (x := language(w)) and not (w == 'hi' and kind == 'hi')), '')
        found.append({'name': name, 'lang': lang, 'kind': kind})
    return sorted(found, key=lambda s: (s['kind'] == 'forced', s['lang'], s['kind'] != '', s['name']))


MOMENT = r'(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?'
TIMES = re.compile(rf'^\s*{MOMENT}\s*-->\s*{MOMENT}.*$')


def read(data):
    """The text in a file with subtitles, in whatever character set."""
    for how in ('utf-16',) if data[:2] in (b'\xff\xfe', b'\xfe\xff') else ('utf-8-sig', 'cp1252'):
        try:
            return data.decode(how)
        except UnicodeDecodeError:
            continue
    return data.decode('latin-1')


def lines(data):
    """What an .srt says: [(from, to, text)], in seconds."""
    out, rows = [], read(data).replace('\r\n', '\n').replace('\r', '\n').split('\n')
    for n, line in enumerate(rows):
        m = TIMES.match(line)
        if not m:
            continue
        begin, end = (int(h or 0) * 3600 + int(i) * 60 + int(s) + int((ms or '').ljust(3, '0')) / 1000 for h, i, s, ms in (m.groups()[:4], m.groups()[4:]))
        said = []
        for below in rows[n + 1:]:
            if not below.strip():
                break
            said.append(below.strip().replace('-->', '→'))
        if said:
            out.append((begin, end, '\n'.join(said)))
    return out


def _moment(t):
    ms = max(0, round(t * 1000))
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}'


def vtt(said, change=(1, 0)):
    """As a browser reads it. `change`: (speed, by), for subtitles that were made for another version."""
    speed, by = change
    if isinstance(said, bytes):
        said = lines(said)
    return ('WEBVTT\n\n' + '\n'.join(f'{_moment(a * speed + by)} --> {_moment(b * speed + by)}\n{text}\n' for a, b, text in said if b * speed + by > 0))
