"""What themoviedb.org says of the films and series: titles, texts, ages and pictures.

It hears a name and a year, and nothing else. Its rules: nothing is kept for longer than six months without asking again,
and pages that show something of it say so. See https://www.themoviedb.org/api-terms-of-use
"""
import difflib
import hashlib
import http.client
import json
import os
import re
import subprocess
import time
import urllib.parse
from datetime import timedelta
from pathlib import Path

import filmnames
import schema

HOST, PICTURES = 'https://api.themoviedb.org/3', 'https://image.tmdb.org/t/p'
AGAIN, NO_LONGER = timedelta(days=150), timedelta(days=180)
NOT_FOUND, NOT_YET = timedelta(days=30), timedelta(days=7)  # until it is asked again for a title, or a new episode, that it did not know
AT_ONCE = 18  # seasons in one question
LARGEST = 6_000_000  # bytes of a picture
KIND = {'film': 'movie', 'series': 'tv'}
SIZES = {'poster': 'w500', 'backdrop': 'w1280'}
BESIDE = {'poster': ('poster', 'folder', 'cover', 'movie', 'show'), 'backdrop': ('fanart', 'backdrop', 'background')}
# From which age, by the countries that say it best for a family here.
COUNTRIES = ('BE', 'NL', 'DE', 'GB', 'US', 'FR')
AGES = {'AL': 0, 'TP': 0, 'U': 0, 'G': 0, 'TV-Y': 0, 'TV-G': 0, 'TV-Y7': 7, 'PG': 9, 'TV-PG': 10, '12A': 12, 'PG-13': 13, 'TV-14': 14, 'R': 16, 'TV-MA': 16, 'NC-17': 18, 'R18': 18}


class No(Exception):
    """There is no answer; says why, for a person to read. Never with the address, as the key is in it."""


class Gone(No):
    pass


def fits(key):
    """The API key or the read access token, whichever somebody has; '' is none."""
    text = ' '.join(key.split()) if isinstance(key, str) else None
    text = text.removeprefix('Bearer ') if text else text
    if text == '' or text and (re.fullmatch('[0-9a-f]{32}', text) or re.fullmatch(r'eyJ[\w-]+\.[\w-]+\.[\w-]+', text) and len(text) < 2000):
        return text
    raise ValueError('This is no key of themoviedb.org. It has 32 letters and numbers; the long read access token is fine too.')


class _Line:
    """One connection that stays open for all questions. It does not follow an answer that sends it elsewhere, so the key goes nowhere else."""
    def __init__(self):
        self.to, self.open = None, None

    def close(self):
        if self.open:
            self.open.close()
        self.to = self.open = None

    def _once(self, url, headers, most):
        u = urllib.parse.urlsplit(url)
        if self.to != (u.scheme, u.netloc):
            self.close()
            self.open = (http.client.HTTPSConnection if u.scheme == 'https' else http.client.HTTPConnection)(u.netloc, timeout=15)
            self.to = u.scheme, u.netloc
        self.open.request('GET', f'{u.path}?{u.query}' if u.query else u.path, headers=headers)
        r = self.open.getresponse()
        data = r.read(most + 1)
        if r.will_close or not r.isclosed():  # more than anybody wants
            self.close()
        return r.status, r.headers.get('Retry-After', ''), data

    def fetch(self, url, headers, most):
        lost = False
        for _ in range(5):
            try:
                code, wait, data = self._once(url, headers, most)
            except (OSError, ValueError, http.client.HTTPException):
                self.close()
                if not lost:  # it may have been closed there since the last question
                    lost = True
                    continue
                raise No('themoviedb.org can not be reached.') from None
            if code == 200:
                return data
            if code == 429:
                time.sleep(min(30, int(wait)) if wait.isdecimal() else 2)
                continue
            if code == 401:
                raise No('themoviedb.org does not accept this key.')
            raise (Gone if code == 404 else No)(f'themoviedb.org gave no answer (error {code}).')
        raise No('themoviedb.org is too busy.')


def _year(date):
    return int(date[:4]) if isinstance(date, str) and re.match(r'\d{4}-', date) else None


class Service:
    def __init__(self, key):
        self._key = key
        self._api, self._images = _Line(), _Line()

    def close(self):
        self._api.close()
        self._images.close()

    def _ask(self, path, **what):
        token = self._key.startswith('eyJ')
        url = f'{HOST}{path}?' + urllib.parse.urlencode({**what, **({} if token else {'api_key': self._key})})
        try:
            said = json.loads(self._api.fetch(url, {'Accept': 'application/json', **({'Authorization': f'Bearer {self._key}'} if token else {})}, 20_000_000))
        except ValueError:
            said = None
        if not isinstance(said, dict):
            raise No('themoviedb.org gave an answer that can not be read.')
        return said

    def try_it(self):
        self._ask('/configuration')

    def picture(self, size, path):
        return self._images.fetch(f'{PICTURES}/{size}{path}', {}, LARGEST)

    # ── Which one it is ──

    def _search(self, kind, name, year=None):
        when = {('year' if kind == 'film' else 'first_air_date_year'): str(year)} if year else {}
        hits = self._ask(f'/search/{KIND[kind]}', query=name.replace(' - ', ' '), **when, include_adult='false').get('results') or []
        return [{'id': h['id'], 'year': _year(h.get('release_date') or h.get('first_air_date')), 'names': [filmnames.plain(h.get(k) or '') for k in ('title', 'name', 'original_title', 'original_name') if h.get(k)]} for h in hits if isinstance(h.get('id'), int)]

    def find(self, kind, name, year=None):
        """Its number, or None when that is not clear enough."""
        own = filmnames.plain(name)

        def alike(h):
            return any(own == n or own and (own in n or n in own) and min(len(own), len(n)) > 3 or difflib.SequenceMatcher(None, own, n).ratio() > .85 for n in h['names'])
        if year:
            hits = self._search(kind, name, year)
            # It also finds a title in another language, and then does not say that this is why.
            same = next((h for h in hits if own in h['names']), None) or next(filter(alike, hits), None) or (hits[0] if hits and (len(hits) == 1 or len(own.split()) > 1) else None)
            if same:
                return same['id']
            return next((h['id'] for h in self._search(kind, name) if h['year'] and abs(h['year'] - year) <= 1 and alike(h)), None)
        hits = self._search(kind, name)
        same = next((h for h in hits if own in h['names']), None) or (hits[0] if len(hits) == 1 and (alike(hits[0]) or len(own.split()) > 1) else None)
        return same and same['id']

    # ── What it says of it ──

    def about(self, kind, number, seasons=()):
        path, seasons, got, episodes = f'/{KIND[kind]}/{number}', list(seasons), None, {}
        while got is None or seasons:
            now, seasons = seasons[:AT_ONCE], seasons[AT_ONCE:]
            said = self._ask(path, append_to_response=','.join([*(['release_dates' if kind == 'film' else 'content_ratings', 'translations'] if got is None else []), *(f'season/{n}' for n in now)]))
            got = got or said
            for n in now:
                for e in (said.get(f'season/{n}') or {}).get('episodes') or []:
                    episodes[n, e.get('episode_number')] = {k: v for k, v in {'title': e.get('name'), 'text': e.get('overview'), 'date': e.get('air_date'), 'minutes': e.get('runtime'), 'still': e.get('still_path')}.items() if v}
        name = 'title' if kind == 'film' else 'name'
        nl = next((t['data'] for t in (got.get('translations') or {}).get('translations') or [] if t.get('iso_639_1') == 'nl'), {})
        says = {'title': {'en': got.get(name), 'nl': nl.get(name), 'own': got.get(f'original_{name}')}, 'text': {'en': got.get('overview'), 'nl': nl.get('overview')},
                'genres': [g['name'] for g in got.get('genres') or []], 'from': _year(got.get('release_date') or got.get('first_air_date')), 'minutes': got.get('runtime'),
                'to': _year(got.get('last_air_date')), 'ended': got.get('status') in ('Ended', 'Canceled') if kind == 'series' else None}
        says = {k: {l: x for l, x in v.items() if x} if isinstance(v, dict) else v for k, v in says.items() if v not in (None, '')}
        rated = {r['iso_3166_1']: [x.get('certification') for x in r['release_dates']] if kind == 'film' else [r.get('rating')] for r in (got.get('release_dates' if kind == 'film' else 'content_ratings') or {}).get('results') or []}
        return {'says': says, 'age': age(rated), 'poster': got.get('poster_path'), 'backdrop': got.get('backdrop_path'), 'episodes': episodes}


def age(rated):
    """From which age, when {country: [what it says]}; None when nobody says."""
    for country in COUNTRIES:
        ages = [int(x) if x.isdecimal() else AGES.get(x) for x in rated.get(country) or [] if x]
        if known := [a for a in ages if a is not None]:
            return max(known)
    return None


# ── Into the database ──

def _title(name, titles):
    """A film keeps the name in the language that its files have; only then it is written as it should be."""
    own = filmnames.plain(name)
    return next((titles[k] for k in ('en', 'nl', 'own') if titles.get(k) and filmnames.plain(titles[k]) == own), titles.get('en') or titles.get('own') or name)


def choose(conn, film, number):
    """An admin says which one it is; None is none of them."""
    with schema.step(conn):
        _forget(conn, 'f.id = ?', (film,))
        if not conn.execute("UPDATE films SET tmdb = ?, chosen = 1, asked = '' WHERE id = ?", (number, film)).rowcount:
            raise ValueError('This film is not there.')


def _forget(conn, which, args):
    conn.execute(f"UPDATE film_videos SET says = '{{}}' WHERE film IN (SELECT f.id FROM films f WHERE {which})", args)
    conn.execute(f"UPDATE films AS f SET says = '{{}}', title = '', age = NULL, poster = '', backdrop = '', asked = '' WHERE {which}", args)


def _waiting(conn, now):
    """The films to ask for: new ones, those of which there are new episodes, and those it was asked long ago."""
    ago = lambda t: (now - t).isoformat()  # noqa: E731
    return conn.execute("""SELECT f.*, EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND v.gone = '' AND v.says = '{}' AND v.season IS NOT NULL AND (v.added > f.asked OR (v.added > ? AND f.asked < ?))) AS more
        FROM films f WHERE EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND v.gone = '') AND NOT (f.chosen AND f.tmdb IS NULL)
        AND (f.asked = '' OR f.asked < ? OR (f.tmdb IS NULL AND f.asked < ?) OR (f.tmdb IS NOT NULL AND more)) ORDER BY f.asked, f.added DESC""", (ago(timedelta(days=60)), ago(NOT_YET), ago(AGAIN), ago(NOT_FOUND))).fetchall()


def _ask_for(conn, service, f, now):
    number, videos = f['tmdb'], conn.execute('SELECT id, season, episode FROM film_videos WHERE film = ?', (f['id'],)).fetchall()
    seasons = sorted({v['season'] for v in videos if v['season'] is not None})
    got = None
    if number:
        try:
            got = service.about(f['kind'], number, seasons)
        except Gone:  # two became one there
            number = None
    if got is None:
        number = service.find(f['kind'], f['name'], f['year'])
        got = service.about(f['kind'], number, seasons) if number else {'says': {}, 'age': None, 'episodes': {}}
    says = {**got['says'], **{k: got[k] for k in SIZES if got.get(k)}}
    with schema.step(conn):
        conn.execute('UPDATE films SET tmdb = ?, title = ?, says = ?, age = ?, asked = ? WHERE id = ?', (number, _title(f['name'], says['title']) if number else '', json.dumps(says, ensure_ascii=False), got['age'], now.isoformat(), f['id']))
        conn.executemany('UPDATE film_videos SET says = ? WHERE id = ?', [(json.dumps(got['episodes'].get((v['season'], v['episode']), {}), ensure_ascii=False), v['id']) for v in videos])


def fill(conn, service, folder, media, now, told=lambda done, of: None):
    """Asks what is not known yet, one after the other. Returns why it stopped, or ''. `service`: None without a key."""
    folder.mkdir(parents=True, exist_ok=True)
    wrong = ''
    try:
        waiting = _waiting(conn, now) if service else []
        for n, f in enumerate(waiting):
            told(n, len(waiting))
            _ask_for(conn, service, f, now)
        if service:
            _pictures(conn, service, folder, told)
    except No as e:
        wrong = str(e)
    with schema.step(conn):
        _forget(conn, "f.tmdb IS NOT NULL AND f.asked != '' AND f.asked < ?", ((now - NO_LONGER).isoformat(),))
    _own_pictures(conn, folder, media, told)
    _tidy(conn, folder)
    return wrong


# ── Pictures ──

def called(size, path):
    """The name of the file for a picture of themoviedb.org, or ''."""
    return f'{size}-{path[1:]}' if isinstance(path, str) and re.fullmatch(r'/[\w-]{1,80}\.(?:jpg|png)', path, re.A) else ''


def _write(path, data):
    new = path.with_name(path.name + '.new')
    new.write_bytes(data)
    os.replace(new, path)


def _pictures(conn, service, folder, told):
    todo = [(f['id'], what, called(size, json.loads(f['says']).get(what)), json.loads(f['says']).get(what)) for f in conn.execute("SELECT id, says, poster, backdrop FROM films WHERE says != '{}'").fetchall()
            for what, size in SIZES.items() if (name := called(size, json.loads(f['says']).get(what))) and (f[what] != name or not (folder / name).exists())]
    for n, (film, what, name, path) in enumerate(todo):
        told(n, len(todo))
        if not (folder / name).exists():
            try:
                data = service.picture(SIZES[what], path)
            except Gone:
                continue
            if len(data) > LARGEST or not data.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n')):
                continue
            _write(folder / name, data)
        with schema.step(conn):
            conn.execute(f'UPDATE films SET {what} = ? WHERE id = ?', (name, film))


def _made(source, wide, seconds=None):
    """A picture in JPEG, or None. What comes in can be anything."""
    at = ['-ss', f'{seconds:.1f}'] if seconds else []
    try:
        r = subprocess.run(['nice', '-n', '10', 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', *at, '-i', str(source), '-map', '0:V:0', '-frames:v', '1', '-vf', f"scale='min({wide},iw*sar)':-2,setsar=1", '-c:v', 'mjpeg', '-q:v', '4', '-f', 'image2pipe', '-'],
                           capture_output=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout if r.stdout.startswith(b'\xff\xd8\xff') else None


def _beside(path, tops):
    """{poster: file, backdrop: file} that lie with a film, or with the series that a file is of."""
    found = {}
    for at in [path.parent, *(p for p in path.parents if p.parent in tops and p != path.parent)]:
        try:
            files = {p.name.lower(): p for p in at.iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp') and not p.is_symlink()}
        except OSError:
            continue
        for what, names in BESIDE.items():
            for name in (*names, *(f'{path.stem.lower()}-{n}' for n in names)):
                for end in ('.jpg', '.jpeg', '.png', '.webp'):
                    if name + end in files:
                        found.setdefault(what, files[name + end])
    return found


def _own_pictures(conn, folder, media, told):
    """For what themoviedb.org has no picture of: one that lies beside the film, or one out of it. Each file is tried once."""
    todo = conn.execute("""SELECT f.*, v.path, v.changed FROM films f JOIN film_videos v ON v.id = (SELECT v.id FROM film_videos v WHERE v.film = f.id AND v.gone = '' ORDER BY v.season IS NULL, v.season = 0, v.season, v.part, v.episode LIMIT 1)
        WHERE f.poster = '' AND f.backdrop = ''""").fetchall()
    for n, f in enumerate(todo):
        told(n, len(todo))
        says, path = json.loads(f['says']), Path(media) / os.fsdecode(f['path'])
        if says.get('tried') == f['changed']:
            continue
        got = {what: _made(p, 500 if what == 'poster' else 1280) for what, p in _beside(path, {p for p in Path(media).iterdir()}).items()}
        if not any(got.values()):
            got = {'backdrop': _made(path, 1280, _somewhere(path))}
        names = {what: f'own-{hashlib.sha1(data).hexdigest()[:20]}.jpg' for what, data in got.items() if data}
        for what, name in names.items():
            _write(folder / name, got[what])
        with schema.step(conn):
            conn.execute('UPDATE films SET poster = ?, backdrop = ?, says = ? WHERE id = ?', (names.get('poster', ''), names.get('backdrop', ''), json.dumps({**says, 'tried': f['changed']}, ensure_ascii=False), f['id']))


def _somewhere(path):
    """After the titles at the beginning, and before anything that gives the end away."""
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, timeout=30)
        return float(r.stdout) * .12
    except (OSError, ValueError, subprocess.SubprocessError):
        return 0


def _tidy(conn, folder):
    """Pictures that nothing uses any more."""
    used = {r[0] for r in conn.execute('SELECT poster FROM films UNION SELECT backdrop FROM films')}
    for p in folder.iterdir():
        if p.is_file() and p.name not in used and re.match(r'(?:own|w\d+)-', p.name):
            p.unlink(missing_ok=True)
