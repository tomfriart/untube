"""A stand-in for themoviedb.org, with made-up films."""
import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

KEY, TOKEN = 'a' * 32, 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ0ZXN0In0.c2lnbmF0dXJl'
JPEG = b'\xff\xd8\xff\xe0' + b'a picture' * 20
TITLES = {
    'movie': {
        11: {'title': 'The Fox', 'original_title': 'The Fox', 'date': '2001-05-02', 'words': ['de vos'], 'text': 'A fox reads by lamplight.', 'nl': ('De vos', 'Een vos leest.'), 'runtime': 84, 'genres': ['Family', 'Animation'],
             'ages': {'BE': ['6'], 'US': ['PG-13']}, 'poster': '/fox.jpg', 'backdrop': '/foxes.jpg'},
        12: {'title': 'The Fox', 'original_title': 'Le renard', 'date': '1964-01-01', 'text': 'Another fox.', 'runtime': 90, 'genres': [], 'ages': {'US': ['', 'R']}},
        13: {'title': 'Kite: The Return', 'original_title': 'Kite: The Return', 'date': '2005-01-12', 'text': 'Wind.', 'runtime': 101, 'genres': ['Drama'], 'ages': {}, 'poster': '/kite.jpg'},
        14: {'title': 'The Smudgers', 'original_title': 'The Smudgers', 'date': '2011-07-01', 'words': ['de smoezels in de stad'], 'text': 'Blue.', 'nl': ('De smoezels in de stad', 'Blauw.'), 'runtime': 95, 'genres': [], 'ages': {'NL': ['AL']}},
    },
    'tv': {
        21: {'title': 'Harbour', 'original_title': 'Harbour', 'date': '2021-03-01', 'last': '2025-04-01', 'status': 'Returning Series', 'text': 'Two sisters.', 'genres': ['Drama'], 'ages': {'NL': '9'}, 'poster': '/harbour.jpg', 'backdrop': '/sea.jpg',
             'seasons': {1: ['Kelp', 'The storm'], 0: ['Making of']}},
        22: {'title': 'Harbour', 'original_title': 'Harbour', 'date': '1988-03-01', 'last': '1989-04-01', 'status': 'Ended', 'text': 'Old.', 'genres': [], 'ages': {}, 'seasons': {}},
        23: {'title': 'Harbour: The makers talk', 'original_title': 'Harbour: The makers talk', 'date': '2020-11-01', 'last': '2020-12-01', 'status': 'Ended', 'text': 'Talk.', 'genres': [], 'ages': {}, 'seasons': {}},
        24: {'title': 'Velvet Quay', 'original_title': 'Velvet Quay', 'date': '2025-06-05', 'last': '2025-07-01', 'status': 'Ended', 'text': 'For grown-ups.', 'genres': [], 'ages': {}, 'poster': '/velvet.jpg', 'adult': True, 'seasons': {1: ['One']}},
    },
}


def bare(text):
    return ' '.join(re.sub(r'[^\w ]', '', text.lower()).split()) if ' - ' not in text else '?'


class Standin:
    """`asked`: what was asked. `answers`: {part of a path: (code, body, headers)}, each used once, or always with `stuck`."""
    def __init__(self):
        self.asked, self.answers, self.stuck, self.lines, me = [], {}, None, 0, self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *_): pass

            def setup(self):
                me.lines += 1
                super().setup()

            def do_GET(self):
                url = urlsplit(self.path); q = {k: v[0] for k, v in parse_qs(url.query).items()}
                me.asked.append((url.path, {k: v for k, v in q.items() if k != 'api_key'}))
                code, body, more = me.stuck or next((me.answers.pop(p) for p in list(me.answers) if p in url.path), None) or me.answer(url.path, q, self.headers)
                body = body if isinstance(body, bytes) else json.dumps(body).encode()
                self.send_response(code)
                for k, v in {'Content-Length': len(body), **more}.items(): self.send_header(k, str(v))
                self.end_headers(); self.wfile.write(body)
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.host = f'http://127.0.0.1:{self.server.server_port}'

    def close(self):
        self.server.shutdown(); self.server.server_close()

    def searched(self):
        return [q for p, q in self.asked if '/search/' in p]

    def answer(self, path, q, headers):
        if path.startswith('/t/p/'):
            return (200, JPEG, {}) if path.endswith('.jpg') else (404, b'', {})
        if q.get('api_key') != KEY and headers.get('Authorization') != f'Bearer {TOKEN}':
            return 401, {'status_code': 7, 'status_message': 'Invalid API key'}, {}
        _, kind, *rest = path.removeprefix('/3').split('/')
        if kind == 'configuration':
            return 200, {'images': {}}, {}
        if kind == 'search':
            kind, word, year = rest[0], bare(q['query']), q.get('year') or q.get('first_air_date_year')
            hits = [self.short(kind, i, t) for i, t in TITLES[kind].items() if any(word in bare(x) for x in (t['title'], t['original_title'], *t.get('words', ()))) and (not year or t['date'][:4] == year) and (q.get('include_adult') == 'true' or not t.get('adult'))]
            return 200, {'page': 1, 'results': hits, 'total_results': len(hits)}, {}
        t = TITLES[kind].get(int(rest[0]))
        if t and rest[1:] == ['images']:
            return 200, {'posters': [{'file_path': p} for p in (t.get('poster'), '/other.jpg', '/../bad.jpg', '/third.jpg') if p]}, {}
        if t and q.get('language') == 'nl':  # of the episodes only the first one was put in Dutch
            whole = self.whole(kind, int(rest[0]), t, q.get('append_to_response', '').split(','))
            return 200, {k: {'episodes': [{**e, 'name': f"Aflevering {e['episode_number']}", 'overview': f"{e['name']}, in het Nederlands." if e['episode_number'] == 1 else ''} for e in v['episodes']]} if k.startswith('season/') else v for k, v in whole.items()}, {}
        return (200, self.whole(kind, int(rest[0]), t, q.get('append_to_response', '').split(',')), {}) if t else (404, {'status_code': 34}, {})

    @staticmethod
    def short(kind, i, t):
        names = ('title', 'original_title', 'release_date') if kind == 'movie' else ('name', 'original_name', 'first_air_date')
        return {'id': i, 'adult': bool(t.get('adult')), 'overview': t['text'], 'popularity': 100 - i, 'original_language': 'en', 'poster_path': t.get('poster'), **dict(zip(names, (t['title'], t['original_title'], t['date'])))}

    def whole(self, kind, i, t, more):
        got = {**self.short(kind, i, t), 'genres': [{'id': 1, 'name': g} for g in t['genres']], 'poster_path': t.get('poster'), 'backdrop_path': t.get('backdrop')}
        nl = t.get('nl', ('', ''))
        got['translations'] = {'translations': [{'iso_639_1': 'nl', 'iso_3166_1': 'NL', 'data': {'title' if kind == 'movie' else 'name': nl[0], 'overview': nl[1]}}]}
        if kind == 'movie':
            return {**got, 'runtime': t['runtime'], 'release_dates': {'results': [{'iso_3166_1': c, 'release_dates': [{'certification': a} for a in ages]} for c, ages in t['ages'].items()]}}
        got.update(status=t['status'], last_air_date=t['last'], content_ratings={'results': [{'iso_3166_1': c, 'rating': a} for c, a in t['ages'].items()]})
        for part in more:
            n = part.removeprefix('season/')
            if n.isdigit() and int(n) in t['seasons']:
                got[part] = {'episodes': [{'episode_number': k, 'season_number': int(n), 'name': name, 'overview': f'{name}.', 'air_date': '2021-03-01', 'still_path': f'/s{n}e{k}.jpg', 'runtime': 44} for k, name in enumerate(t['seasons'][int(n)], 1)]}
        return got
