"""What the name of a file says: which film or episode it is. Only reads names, never files."""
import datetime
import re
import unicodedata
from collections import Counter, defaultdict
from typing import NamedTuple

YEAR = re.compile(r'(?<![\d])((?:19|20)\d\d)(?![\dp])')
UNTIL = re.compile(r'(?<!\d)(?:19|20)\d\d\s*[-–]\s*$')  # before a year: that one is the last of "1963-1989"
# A number of another site, as Plex, Jellyfin and Emby want it in a name: {tmdb-12}, [tmdbid=12].
ELSEWHERE = re.compile(r'[\[{(]\s*(tmdb|tvdb|imdb)(?:id)?\s*[-=: ]\s*([a-z0-9]*)\s*[\]})]', re.I)
# From here on a name says how the file was made, not what it is called.
MADE = re.compile(r'(?<![a-z0-9])(?:2160p|1440p|1080[pi]|720p|576[pi]|480[pi]|4k|uhd|blu-?ray|bd-?rip|br-?rip|bd-?remux|remux|web-?dl|web-?rip|web(?=[ ._-]+(?:h|x)\.?26)|hdtv|sdtv|pdtv|dvd-?rip|dvd-?r?|dvdscr|hd-?rip|xvid|divx|[xh]\.?26[45]|hevc|'
                  r'aac|ac-?3|dts(?:-hd)?|ddp?5|truehd|\{edition)(?![a-z])', re.I)
EXTRA_FOLDERS = {'sample', 'samples', 'trailer', 'trailers', 'extra', 'extras', 'featurettes', 'behind the scenes', 'deleted scenes', 'interviews', 'bonus', 'shorts', 'scenes'}
EXTRA_FILES = re.compile(r'(?:^|[ ._-])sample$|^sample[ ._-]|-(?:trailer|sample|featurette|behindthescenes|deleted|interview|scene|short|other)\d*$', re.I)
IN_PARTS = re.compile(r'^(.*?)[ ._-]*(?:cd|dis[ck]|part|pt|deel)[ ._-]?(\d{1,2})$', re.I)
CODE = re.compile(r'(?<![a-z0-9])s(\d{1,4})[ ._-]?e(\d{1,4})(?:-?e(\d{1,4})|-(\d{2,4})(?![\dp-]))?(?!\d)', re.I)
CROSS = re.compile(r'(?<!\d)(\d{1,2})x(\d{2,3})(?!\d)')
SEASON = re.compile(r'(?:^|[ ._-])(?:season|seizoen|staffel|saison|reeks|series|s)[ ._-]*(\d{1,4})$', re.I)
SPECIALS = re.compile(r'^(?:specials?|season 0+)$', re.I)
OF_SEASONS = re.compile(r"(?:^|[ ._(\[-])(?:seasons?|seizoen(?:en)?|staffeln?|saisons?|reeks|series|s)[ ._-]*\d{1,4}(?=e\d|[^a-z0-9]|$)|^specials?$", re.I)  # also when it says more than that
NUMBER = (re.compile(r'\[(\d{1,3})\]'), re.compile(r'(?:episode|aflevering|afl|folge|ep)[ ._-]*(\d{1,4})(?!\d)', re.I), re.compile(r'^(\d{1,3})(?=[ ._-]|$)'))


class Episode(NamedTuple):
    show: str
    year: int | None
    season: int
    episode: int | None  # None: it has none, so its name decides its place
    until: int | None  # the last, for a file with several
    name: str
    group: str = ''  # the folder it is in, when that is no season
    front: str = ''  # what its own name says that the series is called
    when: int | None = None  # the year that its own name says, or a folder between it and that of the series
    number: int | None = None  # that of the series on themoviedb.org, when its folder says so


def stem(name):
    return name.rpartition('.')[0] or name


def _tidy(text):
    """As a person would write it."""
    if ' ' not in text.strip():
        text = text.replace('.', ' ')
    text = re.sub(r'[\[{][^\]}]*[\]}]?', ' ', text.replace('_', ' '))
    return re.sub(r'\s+', ' ', text).strip(' -–.,([')


def _called(text):
    """(name, year) out of the name of a file or folder."""
    text = ELSEWHERE.sub(' ', text).strip() or text
    latest = datetime.date.today().year + 1
    years = [m for m in YEAR.finditer(text) if m.start() > 0 and int(m[1]) <= latest and not UNTIL.search(text[:m.start()])]
    made = MADE.search(text)
    if made:
        years = [m for m in years if m.start() < made.start()] or years[:1]
    if years:
        name = _tidy(text[:years[-1].start()])
        if name:
            return name, int(years[-1][1])
    return _tidy(text[:made.start()] if made and made.start() else text) or text, None


def number(text):
    """The number of themoviedb.org in a name, or None."""
    return next((int(m[2]) for m in ELSEWHERE.finditer(text) if m[1].lower() == 'tmdb' and re.fullmatch('[1-9][0-9]{0,8}', m[2])), None)


def film_number(parts):
    """That of a film. A folder with several films can have the number of all of them together."""
    said = number(stem(parts[-1]))
    return said or (number(parts[-2]) if len(parts) > 1 and plain(_called(parts[-2])[0]) == plain(film(parts)[0]) else None)


def film(parts):
    """(name, year). The folder of a film is mostly named with more care than its file."""
    name, year = _called(stem(parts[-1]))
    if len(parts) == 1:
        return name, year
    folder, its = _called(parts[-2])
    if its and re.search(r'\d{4}\s*-\s*\d{4}', parts[-2]):
        its = None  # a collection
    if year and year != its:
        return name, year
    return (folder, its) if its else (name if len(name) > len(folder) and plain(folder) in plain(name) else folder, year)


def parts_of(stems):
    """{stem: number} for a film that is cut in parts. One "Part 2" alone is just called that."""
    found = {}
    for stem in stems:
        if m := IN_PARTS.match(stem):
            found.setdefault(m[1].lower(), {})[stem] = int(m[2])
    return {stem: k for same in found.values() if len(same) > 1 for stem, k in same.items()}


def extra(parts):
    return any(p.lower() in EXTRA_FOLDERS for p in parts[1:-1]) or (not CODE.search(parts[-1]) and bool(EXTRA_FILES.search(stem(parts[-1]))))


def _after(text):
    """The name of an episode: what follows its number, until how the file was made."""
    made = MADE.search(text)
    return _tidy(re.sub(r'\s+(?:proper|repack|real)$', '', text[:made.start()] if made else text, flags=re.I))


def _season(folder):
    """The season that a folder says it is, or None."""
    return 0 if SPECIALS.match(folder) else int(m[1]) if (m := SEASON.search(folder)) else None


def _front(said):
    """(name, year) of the series, as the name of a file has it before the number of the episode; ('', None) when it does not."""
    code = CODE.search(said) or CROSS.search(said)
    return _called(said[:code.start()]) if code and _tidy(said[:code.start()]) else ('', None)


def homes(paths):
    """For each file in a folder with series: which of its folders says of which series it is. Mostly the first. One further in, when that is a series of its own: "Harbour/Harbour (2005)/Season 1", "Crime/Harbour/Season 1"."""
    fronts, whole, beside, episodes, ends = defaultdict(Counter), set(), defaultdict(set), Counter(), []
    for p in paths:
        end = next((k for k in range(1, len(p) - 1) if OF_SEASONS.search(p[k])), len(p) - 1)  # from there on it is a season, or the file itself
        ends.append(end)
        for k in range(1, end):
            folder = tuple(p[:k + 1])
            if front := plain(_front(stem(p[-1]))[0]):
                fronts[folder][front] += 1
            episodes[folder] += bool(CODE.search(p[-1]) or CROSS.search(p[-1]))
            if end < len(p) - 1:
                whole.add(folder)
                beside[folder[:-1]].add(folder)

    def own(folder):
        (name, year), above = _called(folder[-1]), {plain(_called(f)[0]) for f in folder[:-1]}
        name, said, numbered = plain(name), next((f for f, _ in fronts[folder].most_common(1)), ''), number(folder[-1]) is not None
        dated = year is not None and (folder in whole or re.search(r'[(\[]\s*\d{4}', folder[-1]) is not None)  # not "Daily 2021"
        if MADE.match(folder[-1]):
            return False
        if said == name:
            return name not in above or numbered or dated
        return said not in above and (folder in whole or episodes[folder] > 1) and (numbered or dated or folder in whole and len(beside[folder[:-1]]) > 1)
    known = {folder: own(folder) for folder in {tuple(p[:k + 1]) for p, end in zip(paths, ends) for k in range(1, end)}}
    return [next((k for k in range(end - 1, 0, -1) if known[tuple(p[:k + 1])]), 0) for p, end in zip(paths, ends)]


def episode(parts):
    """What a file in a folder with series is; None when nothing says to which series it belongs."""
    said = stem(parts[-1])
    code = CODE.search(said) or CROSS.search(said)
    if len(parts) > 1:
        show, year = _called(parts[0])
    elif code and code.start():
        show, year = _called(said[:code.start()])
    else:
        return None
    (front, when), its = _front(said), number(parts[0])
    when = when or next((y for f in parts[-2:0:-1] if (y := _called(f)[1])), None)
    if code:
        k, until = int(code[2]), next((int(x) for x in code.groups()[2:] if x), 0)
        return Episode(show, year, int(code[1]), k, max(k, until), _after(said[code.end():]), front=front, when=when, number=its)
    season = _season(parts[-2]) if len(parts) > 2 else None
    if season is not None:
        for how in NUMBER:
            if m := how.search(said):
                return Episode(show, year, season, int(m[1]), int(m[1]), _after(said[m.end():]), when=when, number=its)
    return loose(parts)


def loose(parts):
    """A file whose place among the others is that of its name."""
    show, year = _called(parts[0])
    return Episode(show, year, 0, None, None, _after(stem(parts[-1])) or stem(parts[-1]), _tidy(parts[1]) if len(parts) > 2 else '', number=number(parts[0]))


def kind(paths):
    """What a folder holds: films, series, or a folder for each series without numbers."""
    if not paths:
        return 'films'
    numbered = sum(bool(CODE.search(p[-1]) or CROSS.search(p[-1]) or (len(p) > 2 and _season(p[-2]) is not None)) for p in paths)
    if numbered * 2 > len(paths):
        return 'series'
    many = {}
    for p in paths:
        many[tuple(p[:-1])] = many.get(tuple(p[:-1]), 0) + 1
    together = sum(k for folder, k in many.items() if folder and k > 1)
    dated = sum(film(p)[1] is not None for p in paths)
    return 'each' if together * 2 > len(paths) and dated * 2 < len(paths) else 'films'


# ── Comparing ──

def plain(name):
    """The same for names that differ only in how they are written."""
    name = unicodedata.normalize('NFKD', name.lower().replace('&', ' and '))
    name = re.sub(r"[’'`]", '', ''.join(c for c in name if not unicodedata.combining(c)))
    words = re.sub(r'[\W_]+', ' ', name).split()
    if len(words) > 1 and words[-1] in ('the', 'a', 'an', 'de', 'het', 'een'):
        words = words[-1:] + words[:-1]
    return unicodedata.normalize('NFC', ' '.join(words[1:] if len(words) > 1 and words[0] in ('the', 'a', 'an') else words))


QUALITY = re.compile(r'(?<![a-z0-9])(?:(2160p|4k|uhd)|(1080[pi])|(720p)|(576[pi]|480[pi]|dvd(?:-?rip|-?r)?|xvid|divx))(?![a-z0-9])', re.I)


def quality(path):
    """2160, 1080, 720 or 480, as a name says; 0 when it does not."""
    m = QUALITY.search(path)
    return next(q for q, said in zip((2160, 1080, 720, 480), m.groups()) if said) if m else 0


def bare(text):
    """As one types it: without accents and capitals."""
    return ''.join(c for c in unicodedata.normalize('NFKD', text.casefold()) if not unicodedata.combining(c))


def by_name(title):
    """For sorting titles: The, A, An, De, Het and Een do not count."""
    return order(re.sub(r'^(?:the|an?|de|het|een) (?=\S)', '', bare(title)))


def order(name):
    """For sorting as a person does: 9 before 10."""
    return [(0, int(x), '') if x.isdecimal() else (1, 0, x) for x in re.split(r'(\d+)', name.casefold()) if x]
