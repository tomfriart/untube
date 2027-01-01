"""Films and series from folders of the server, which are only ever read. For admins, for the members they let in, and for a child what an admin picked for it."""
import hashlib
import json
import os
import re
import subprocess
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import lru_cache, wraps
from pathlib import Path
from urllib.parse import quote

from flask import Blueprint, Response, abort, g, jsonify, request, send_file

import cards
import conversions
import faces
import filmboard
import filmcare
import filmcut
import filmdb
import filmfile
import filmfit
import filmintro
import filmkids
import filmlist
import filmpics
import filmrows
import filmseen
import filmstream
import kids
import people
import pieces
import schema
import speaking
from access import level, no, no_cinema, server

addresses = Blueprint('films', __name__)
MEDIA = Path('/media')  # each folder in it is one that the container was given
PATIENCE = 20  # seconds that somebody waits for subtitles that are inside a film
TAB = re.compile(r'[a-z0-9]{6,20}')

_texts = {}  # what is being taken out of a film
_measuring = threading.Lock()


# ── What is there ──

def there():
    """Whether the container was given a folder with films."""
    return bool(filmlist.folders(MEDIA))


def pictures():
    return Path(server.data()) / 'films'


def look_soon(connect, only=None):
    """In the background. `connect`: gives a connection to the library for that. `only`: the names of some folders."""
    return filmcare.start(connect, MEDIA, pictures(), only)


def intros_soon(connect):
    """In the background: where the intros and endings are, as far as this hour allows."""
    return filmintro.start(connect, MEDIA)


HERE = filmseen.HERE


def _now():
    return datetime.now(timezone.utc)


@addresses.get('/api/films/titles')  # nginx sends /api/films itself on to /api/films/
@level('member', cinema=True)
def listed():
    """All films or all series, or what is in a folder with a place of its own. That is not among the others."""
    own = [p['folder'] for p in filmlist.places(g.db)]
    if 'folder' in request.args:
        return jsonify([filmrows.title(r) for r in filmrows.titles(g.db, g.person, 'f.folder = ?', (request.args['folder'],))])
    kind = 'series' if request.args.get('kind') == 'series' else 'film'
    return jsonify([filmrows.title(r) for r in filmrows.titles(g.db, g.person, 'f.kind = ?', (kind,)) if r['folder'] not in own])


@addresses.get('/api/films/home')
@level('member', cinema=True)
def home():
    """The rows of a page of Cinema: `tab` is home, films or series, or `folder` one with a place of its own."""
    if 'folder' in request.args:
        return jsonify(filmrows.folder(g.db, g.person, _now(), request.args['folder']) or abort(404))
    return jsonify(filmrows.home(g.db, g.person, _now(), request.args.get('tab', 'home')))


@addresses.get('/api/films/find')
@level('member', cinema=True)
def find():
    return jsonify(filmrows.find(g.db, g.person, request.args.get('q', '')[:200]))


@addresses.get('/api/films/any')
@level('member', cinema=True)
def any_one():
    """For who can not choose: something one did not see yet."""
    return jsonify(filmrows.any_one(g.db, g.person, 'series' if request.args.get('kind') == 'series' else 'film', request.args.get('folder')) or abort(404))


# ── Looking for what is new, from a page of Cinema ──

def _part():
    """The folders behind that page: one with a place of its own, or those with films, or with series, among the others."""
    rows, given = {r['name']: r for r in g.db.execute('SELECT * FROM film_folders')}, [filmlist.text(t) for t in filmlist.folders(MEDIA)]
    if 'folder' in request.args:
        return (request.args['folder'],) if request.args['folder'] in given else abort(404)
    kind = 'series' if request.args.get('kind') == 'series' else 'film'
    others = tuple(n for n in given if n not in rows or not filmlist.own_place(rows[n]))
    holds = {r[0] for r in g.db.execute('SELECT DISTINCT folder FROM films WHERE kind = ?', (kind,))}
    return tuple(n for n in others if n not in rows or n in holds or (rows[n]['kind'] == 'films') == (kind == 'film')) or others or abort(404)


def _looking(part):
    away = {r[0] for r in g.db.execute('SELECT name FROM film_folders WHERE away')}
    return jsonify({**filmcare.about(part), 'away': [n for n in part if n in away], 'wrong': filmcare.conf(g.db)['wrong']})


@addresses.get('/api/films/look')
@level('admin', again=False)
def looking():
    """Whether UnTube is busy with that, how far it is, and what the last time brought."""
    return _looking(_part())


@addresses.post('/api/films/look')
@level('admin', again=False)
def look_here():
    part = _part()
    look_soon(server.connect, part)
    return _looking(part)


def _language():
    return speaking.of(g.db, g.person)


def _about(says):
    """What it is about, in the language of who asks when somebody wrote it."""
    text = json.loads(says).get('text', {})
    return text.get(_language()) or text.get('en') or ''


@addresses.get('/api/films/title/<int:n>')
@level('member', cinema=True)
def title(n):
    r = next(iter(filmrows.titles(g.db, g.person, 'f.id = ?', (n,))), None) or abort(404)
    videos = g.db.execute(f'SELECT v.*, p.time, p.duration, p.seen FROM film_videos v LEFT JOIN film_progress p ON p.video = v.id AND p.person = ? WHERE v.film = ? AND {HERE} ORDER BY {filmseen.ORDER}', (g.person, n)).fetchall()
    on = next(iter(filmseen.going(g.db, g.person, _now(), 'v.film = ?', (n,))), None)
    fresh = next((v for v in videos if not v['seen'] and v['season'] != 0), None) or videos[0]
    language = _language()
    given = lambda child: n in filmkids.given(g.db, child)  # noqa: E731
    return jsonify({**filmrows.title(r), 'children': [{**people.card(g.db, c), 'on': given(c)} for c in kids.children_of(g.db, g.person)], 'text': _about(r['says']), 'known': r['tmdb'] is not None,
                    'videos': [{**filmrows.video(v, language), 'time': v['time'] or 0, 'duration': v['duration'] or 0, 'seen': bool(v['seen'])} for v in videos],
                    'go': {'id': on[0]['id'], 'time': on[1]} if on else {'id': fresh['id'], 'time': 0}})


# ── Which one it is, and what an admin makes of it ──

def _title(n):
    return g.db.execute(f'SELECT f.* FROM films f WHERE f.id = ? AND EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND {HERE})', (n,)).fetchone() or abort(404)


@contextmanager
def _service(needed=True):
    """themoviedb.org, for as long as one question takes. None without a key, when it can do without."""
    key = filmcare.conf(g.db)['key']
    if needed and not key:
        raise ValueError('For this UnTube needs a key of themoviedb.org.')
    service = filmdb.Service(key) if key else None
    try:
        yield service
    finally:
        if service:
            service.close()


def _asks(what):
    """An address that says what went wrong, there or here."""
    @wraps(what)
    def answer(*args, **more):
        try:
            return what(*args, **more)
        except filmdb.Gone:
            return no(400, 'themoviedb.org does not have this one.')
        except filmdb.No as e:
            return no(502, str(e))
        except ValueError as e:
            return no(400, str(e))
    return answer


@addresses.get('/api/films/title/<int:n>/own')
@level('admin', again=False)
def written(n):
    """What the files say of it, and what an admin made of that."""
    f = _title(n)
    own = json.loads(f['own'])
    return jsonify({'name': f['name'], 'year': f['year'], 'key': bool(filmcare.conf(g.db)['key']), 'tmdb': f['tmdb'], 'chosen': bool(f['chosen']), 'poster': 'poster' in own, 'own': {k: v for k, v in own.items() if k != 'poster'}})


@addresses.get('/api/films/title/<int:n>/which')
@level('admin', again=False)
@_asks
def which(n):
    f, q, year = _title(n), request.args.get('q', '').strip()[:200], request.args.get('year', type=int)
    if not q:
        return jsonify([])
    with _service() as service:
        return jsonify(service.hits(f['kind'], q, year, f['name']))


@addresses.get('/api/films/title/<int:n>/posters')
@level('admin', again=False)
@_asks
def posters(n):
    f = _title(n)
    if f['tmdb'] is None:
        return jsonify([])
    with _service() as service:
        return jsonify(service.posters(f['kind'], f['tmdb']))


@addresses.get('/api/films/posters/<name>')
@level('admin', again=False)
def poster_there(name):
    """A small picture from there to choose by: the browser itself asks nobody but UnTube."""
    if not filmdb.called('w185', f'/{name}'):
        abort(404)
    try:
        with _service() as service:
            data = service.picture('w185', f'/{name}')
    except (filmdb.No, ValueError):
        abort(404)
    if not data.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n')):
        abort(404)
    return Response(data, mimetype='image/png' if name.endswith('png') else 'image/jpeg', headers={'Cache-Control': 'private, max-age=86400'})


@addresses.put('/api/films/title/<int:n>')
@level('admin', again=False)
@_asks
def correct(n):
    """`{which}`: its number there, null for none of them, or 'auto'. `{own: {title, year, text}}`. `{poster}`: a file from there, or '' for the one that belongs to it."""
    said = _said()
    _title(n)
    if 'which' in said:
        number = said['which']
        if not (number is None or number == 'auto' or type(number) is int and number > 0):
            raise ValueError('There is nothing to change.')
        with _service(number is not None) as service:
            filmdb.one(g.db, service, pictures(), MEDIA, n, number, _now())
    elif 'poster' in said:
        with _service(bool(said['poster'])) as service:
            filmdb.poster(g.db, n, pictures(), service, f"/{said['poster']}" if said['poster'] else None)
    elif filmdb.write(g.db, n, said.get('own')):
        with _service(False) as service:
            if service:
                filmdb.again(g.db, service, pictures(), n, _now())
    return jsonify({'ok': True})


@addresses.put('/api/films/title/<int:n>/poster')
@level('admin', again=False)
@_asks
def own_poster(n):
    _title(n)
    sent = request.files.get('file')
    data = sent.read(faces.MOST + 1) if sent else b''
    if len(data) > faces.MOST:
        return no(413, 'Choose a picture of at most 10 MB.')
    filmdb.poster(g.db, n, pictures(), data=data)
    return jsonify({'ok': True})


# ── How far one is ──

def _said():
    said = request.get_json(silent=True)
    return said if isinstance(said, dict) else {}


@addresses.put('/api/films/<i>/progress')
@level('member', cinema=True)
def progress(i):
    try:
        filmseen.save(g.db, g.person, i, _said().get('time'), _said().get('duration'), _now())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except LookupError:
        abort(404)
    if filmintro.unknown(g.db, i):  # this season goes first
        intros_soon(server.connect)
    return jsonify({'ok': True})


@addresses.put('/api/films/seen')
@level('member', cinema=True)
def seen():
    """`{videos: [ids], on}`"""
    try:
        filmseen.mark(g.db, g.person, _said().get('videos'), _said().get('on'), _now())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    return jsonify({'ok': True})


@addresses.delete('/api/films/going/<int:n>')
@level('member', cinema=True)
def leave_out(n):
    return jsonify({'ok': True}) if filmseen.leave_out(g.db, g.person, n) else abort(404)


FOREVER = 'private, max-age=31536000, immutable'


def _shown(path, how=FOREVER):
    try:
        answer = send_file(path)
    except OSError:
        abort(404)
    answer.headers['Cache-Control'] = how
    return answer


@addresses.get('/api/films/pictures/<name>')
@level('member', cinema=True)
def picture(name):
    return _shown(pictures() / name) if filmpics.NAME.fullmatch(name) else abort(404)


@addresses.get('/api/films/pictures/small/<name>')
@level('member', cinema=True)
def small_picture(name):
    try:
        path, small = filmpics.small(pictures(), name) if filmpics.NAME.fullmatch(name) else abort(404)
    except OSError:
        abort(404)
    return _shown(path, FOREVER if small else 'private, max-age=3600')


@addresses.get('/api/films/stills/<name>')
@level('member', cinema=True)
def still(name):
    """One picture of an episode: its id, a dot, and which file it was made of."""
    i, _, changed = name.partition('.')
    v = g.db.execute(f'SELECT * FROM film_videos v WHERE v.id = ? AND {HERE}', (i,)).fetchone()
    return frame(v) if v and str(v['changed']) == changed else abort(404)


def frame(v):
    """One picture out of a film or episode."""
    key = filmcare.conf(g.db)['key']
    try:
        path = filmpics.still(pictures(), MEDIA, v, filmdb.Service(key) if key else None)
    except filmpics.Busy:
        abort(503)
    except OSError:
        abort(404)
    return _shown(path) if path else abort(404)


def picture_of(n):
    """A wide picture of a film or series, for a child and for who looks after it: under one address, whatever is known of it. Small when ?w= asks for no more."""
    f = g.db.execute('SELECT backdrop FROM films WHERE id = ?', (n,)).fetchone()
    if f and f['backdrop']:
        path = pictures() / f['backdrop']
        try:
            return _shown(filmpics.small(pictures(), f['backdrop'])[0] if request.args.get('w') in ('360', '720') else path, 'private, max-age=86400')
        except FileNotFoundError:
            abort(404)
    v = g.db.execute(f'SELECT * FROM film_videos v WHERE v.film = ? AND {HERE} ORDER BY {filmseen.ORDER} LIMIT 1', (n,)).fetchone()
    return frame(v) if v else abort(404)


def measure():
    """In the background: how long everything is that a child was given."""
    def run():
        with _measuring:
            filmkids.lengths(server.connect(), MEDIA)
    threading.Thread(target=run, daemon=True).start()


# ── For admins ──

def _overview():
    c, conn = filmcare.conf(g.db), g.db
    count = {r['folder']: r for r in conn.execute(f"""SELECT f.folder, count(DISTINCT CASE WHEN f.kind = 'film' THEN f.id END) AS films, count(DISTINCT CASE WHEN f.kind = 'series' THEN f.id END) AS series,
        sum(f.kind = 'series') AS episodes FROM films f JOIN film_videos v ON v.film = f.id AND {HERE} GROUP BY f.folder""")}
    done, all_ = filmintro.count(conn)
    unknown = conn.execute(f"SELECT count(*) FROM films f WHERE f.tmdb IS NULL AND f.asked != '' AND EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND {HERE})").fetchone()[0]
    return {'folders': [{'name': r['name'], 'kind': r['kind'], 'chosen': bool(r['chosen']), 'shown': filmlist.own_place(r), 'away': bool(r['away']), **{k: count[r['name']][k] if r['name'] in count else 0 for k in ('films', 'series', 'episodes')}}
                        for r in conn.execute('SELECT * FROM film_folders ORDER BY name')],
            'given': there(), 'looked': c['looked'], 'key': bool(c['key']), 'wrong': c['wrong'], 'unknown': unknown, 'now': dict(filmcare.state), 'intros': {'on': c['intros'], 'busy': filmintro.busy(), 'all': c['intros_all'], 'done': done, 'of': all_}}


@addresses.get('/api/admin/films')
@level('admin')
def overview():
    return jsonify(_overview())


@addresses.put('/api/admin/films')
@level('admin')
def change():
    """`{key}`, `{intros}` for looking where those are, `{intros_all}` for all of them now, `{folder, kind}` with '' for the kind that UnTube finds itself, or `{folder, shown}` with the name of its own place in the menu."""
    said = request.get_json(silent=True)
    if not isinstance(said, dict):
        return jsonify({'error': 'Say what to change.'}), 400
    if what := next((k for k in ('intros', 'intros_all') if k in said), None):
        yes = said[what]
        if not isinstance(yes, bool):
            return jsonify({'error': 'Choose yes or no.'}), 400
        filmcare.save(g.db, **({'intros': yes} if yes and what == 'intros' else {'intros': True, 'intros_all': True} if yes else {what: False, 'intros_all': False}))
        if yes:
            intros_soon(server.connect)
        return jsonify(_overview())
    try:
        if 'key' in said:
            filmcare.set_key(g.db, said['key'])
        if 'shown' in said:
            filmlist.show(g.db, str(said.get('folder')), said['shown'])
            return jsonify(_overview())
        if 'folder' in said:
            filmlist.choose(g.db, str(said['folder']), said.get('kind'))
    except (ValueError, filmdb.No) as e:
        return jsonify({'error': str(e)}), 400
    look_soon(server.connect)
    return jsonify(_overview())


@addresses.get('/api/admin/cards')
@level('admin')
def graphics():
    """The graphics cards of the server, and what converts now."""
    if not conversions.converts():
        filmstream.look_again()
    now = filmstream.chip()
    return jsonify({'chosen': people.server_settings(g.db)['convert_with'], 'now': now and {'maker': now['maker'], 'name': now['name']}, 'cards': cards.look()})


@addresses.post('/api/admin/films/look')
@level('admin')
def look_now():
    look_soon(server.connect)
    return jsonify(_overview())


# ── One film ──

@lru_cache(300)
def _read(film, path, changed, size):
    """What is in the file, as long as it does not change."""
    info = filmfile.probe(path)
    if info is None or not info['duration']:
        raise ValueError('This can not be read')
    return filmstream.Film(film, Path(path), info, [] if info['shuffled'] else filmfile.keyframes(path))


def _who():
    if g.role != 'child' and not people.sees_films(g.db, g.person):
        abort(no_cinema())


def _may(i):
    """Whoever Cinema is open for has all of them, and a child what it was given, as long as there is time."""
    _who()
    return g.role != 'child' or kids.may_play(g.db, g.person, i, kids.now())


def film(i):
    return found(i) if _may(i) else abort(404)


def found(i):
    """The same, when somebody else says who may see it: together.py."""
    r = g.db.execute(f'SELECT v.path FROM film_videos v WHERE v.id = ? AND {HERE}', (i,)).fetchone() or abort(404)
    path = MEDIA / os.fsdecode(r['path'])
    try:
        st = os.stat(path)
    except OSError:
        abort(404)
    try:
        return _read(i, path, st.st_mtime_ns, st.st_size)
    except ValueError:
        abort(415)


def sizes(picture):
    """What is worth making of it: nothing that comes out as large as a size below it."""
    return [s for s, (w, h) in ((1080, (1280, 720)), (720, (854, 480))) if picture['width'] > w or picture['height'] > h] + [480]


def _key(name):
    return 'b' + hashlib.sha1(os.fsencode(name)).hexdigest()[:8]


def subtitles(f):
    """Those beside a film first: they are there at once."""
    return [{'key': _key(s['name']), 'lang': s['lang'], 'title': '', 'kind': s['kind']} for s in filmfile.beside(f.path)] + [
        {'key': f'i{s["n"]}', 'lang': s['lang'], 'title': s['title'], 'kind': 'forced' if s['forced'] else ''} for s in f.info['inside'] if s['text']]


FAR = 600  # seconds


def _moved(i, all_of_them):
    """With how far somebody moved each by hand. The file is as it was: the player moves the lines."""
    by_hand = {r['key']: r for r in g.db.execute('SELECT key, by, speed FROM film_fits WHERE video = ?', (i,))}
    return [{**s, 'by': by_hand[s['key']]['by'] if s['key'] in by_hand else 0, 'speed': by_hand[s['key']]['speed'] if s['key'] in by_hand else ''} for s in all_of_them]


@addresses.put('/api/films/<i>/subtitles/<key>')
@level('member', cinema=True)
def move(i, key):
    """`{by, speed}`, for everybody who watches it: a file with the wrong times is wrong for all."""
    by, speed = _said().get('by'), _said().get('speed')
    if isinstance(by, bool) or not isinstance(by, (int, float)) or not -FAR <= by <= FAR or speed not in ('', 'faster', 'slower'):
        return jsonify({'error': 'These times can not be used.'}), 400
    if key not in [s['key'] for s in subtitles(film(i))]:
        abort(404)
    with schema.step(g.db):
        g.db.execute('DELETE FROM film_fits WHERE video = ? AND key = ?', (i, key))
        if by or speed:
            g.db.execute('INSERT INTO film_fits (video, key, by, speed) VALUES (?, ?, ?, ?)', (i, key, round(by, 2), speed))
    return jsonify({'ok': True})


def _named(i):
    """What it is called when it plays, and of which film or series it is."""
    r = g.db.execute('SELECT v.*, f.kind, f.title, f.name AS its, f.backdrop, f.says AS all_says FROM film_videos v JOIN films f ON f.id = v.film WHERE v.id = ?', (i,)).fetchone()
    v, whole = filmrows.video(r, _language()), r['title'] or r['its']
    number = f"S{v['season']} E{v['episode']}" if v['season'] is not None else ''
    after = filmseen.following(g.db, r)
    about = v['text'] if r['kind'] == 'series' else _about(r['all_says'])
    return {'of': r['film'], **{k: v[k] for k in ('season', 'part', 'episode', 'until', 'still')}, 'backdrop': r['backdrop'], 'text': about, 'time': filmseen.of(g.db, g.person, i)['time'], 'next': after and {k: x for k, x in filmrows.video(after).items() if k in ('id', 'season', 'part', 'episode', 'until', 'title', 'still')}, 'title': ', '.join(filter(None, (whole, f"part {v['episode']}" if v['episode'] else ''))) if r['kind'] == 'film' else v['title'] or number, 'series': whole if r['kind'] == 'series' else '', 'number': number}


@addresses.get('/api/films/<i>')
@level('child')
def one(i):
    f = film(i)
    return jsonify({'id': i, **_named(i), **for_player(f), 'skips': [] if g.role == 'child' else filmintro.skips(g.db, i, f.info)})


def for_player(f):
    """What a player has to know of the file."""
    info = f.info
    return {**{k: info[k] for k in ('duration', 'box', 'picture', 'sounds', 'chapters')}, 'subtitles': _moved(f.id, subtitles(f)), 'sizes': sizes(info['picture']), 'copies': bool(filmstream.starts(f, 0)), 'chip': bool(filmstream.chip())}


@addresses.get('/api/films/<i>/file')
@level('child')
def the_file(i):
    return sent(film(i))


def sent(f):
    """Says whether; nginx, which asks with X-Files-At, sends the file itself."""
    path = f.path
    if 'X-Files-At' in request.headers:
        answer = Response(headers={'X-Accel-Redirect': '/films/' + quote(os.fsencode(path.relative_to(MEDIA)))})
        del answer.headers['Content-Type']
    else:
        answer = send_file(path, conditional=True)
    answer.headers['Cache-Control'] = 'private, no-cache'
    return answer


# ── Small pictures of all of it ──

def _changed(f):
    try:
        return os.stat(f.path).st_mtime_ns
    except OSError:
        abort(404)


@addresses.get('/api/films/<i>/board')
@level('child')
def board(i):
    """What to show beside the line while somebody drags along it. `more`: it is still being made, and this question keeps that going."""
    f = film(i)
    got, more = filmboard.of(pictures(), f, _changed(f))
    if not got:
        return jsonify({'more': more})
    step = got.pop('step')
    return jsonify({**got, 'url': f'/api/films/{i}/board.webp?step={step}&of={_changed(f)}', 'more': more})


@addresses.get('/api/films/<i>/board.webp')
@level('child')
def board_picture(i):
    f = film(i)
    step = request.args.get('step', 1, int)
    path = filmboard.file(pictures(), f, _changed(f), step if step in filmboard.STEPS else 1)
    return _shown(path) if path.is_file() and path.stat().st_size else abort(404)


# ── In pieces ──

def _asked(i, tab, size, sound):
    f = film(i)
    return f, f'{g.person}-{tab}', how_of(f, tab, size, sound)


def how_of(f, tab, size, sound):
    if not TAB.fullmatch(tab) or size not in (0, *filmstream.BOX) or sound >= max(1, len(f.info['sounds'])):
        abort(404)
    return size, sound


def _folder():
    return pieces.root(g.db, server.data()) / 'films'


def _piece(what, *args, **more):
    try:
        path = what(_folder(), *args, **more)
        answer = send_file(path, mimetype='video/mp4', conditional=False, etag=False)
    except filmstream.No as e:
        abort(e.code)
    except FileNotFoundError:
        abort(409)  # somebody jumped just now
    answer.headers['Cache-Control'] = 'no-store'
    return answer


def _from():
    seconds = request.args.get('from', 0, type=float)
    return seconds if 0 <= seconds < 1e6 else 0


@addresses.get('/api/films/<i>/<tab>/<int:size>-<int:sound>/index.m3u8')
@level('child')
def playlist(i, tab, size, sound):
    f, _, how = _asked(i, tab, size, sound)
    return list_of(f, how)


def list_of(f, how):
    begins = filmstream.starts(f, how[0])
    if not begins:
        abort(415)
    return Response(filmcut.playlist(begins, f.info['duration'], f'?from={_from():g}'), mimetype='application/vnd.apple.mpegurl', headers={'Cache-Control': 'no-store'})


@addresses.get('/api/films/<i>/<tab>/<int:size>-<int:sound>/begin.mp4')
@level('child')
def beginning(i, tab, size, sound):
    """`from`: where somebody starts, so what is made for this is the first piece they need."""
    f, key, how = _asked(i, tab, size, sound)
    return begin_of(key, f, how)


def begin_of(key, f, how, **more):
    return _piece(filmstream.beginning, key, f, how, filmcut.at(filmstream.starts(f, how[0]), _from()), **more)


@addresses.get('/api/films/<i>/<tab>/<int:size>-<int:sound>/<int:n>.m4s')
@level('child')
def piece(i, tab, size, sound, n):
    f, key, how = _asked(i, tab, size, sound)
    return piece_of(key, f, how, n)


def piece_of(key, f, how, n, **more):
    return _piece(filmstream.piece, key, f, how, n, **more)


@addresses.post('/api/films/stop/<tab>')
@level('child')
def stop(tab):
    _who()
    filmstream.stop(f'{g.person}-{tab}')
    return jsonify({'ok': True})


# ── Subtitles ──

def _take_out(f, folder):
    """All text that is inside a film, in one go: the whole file has to be read for it."""
    folder.mkdir(parents=True, exist_ok=True)
    wanted = [s['n'] for s in f.info['inside'] if s['text']]
    out = [a for n in wanted for a in ('-map', f'0:s:{n}', '-c:s', 'webvtt', '-f', 'webvtt', str(folder / f'{n}.new'))]
    subprocess.run(['nice', '-n', '10', 'ffmpeg', '-hide_banner', '-v', 'error', '-nostdin', '-y', '-i', str(f.path), *out], capture_output=True, timeout=1800)
    for n in wanted:
        if (folder / f'{n}.new').exists():
            os.replace(folder / f'{n}.new', folder / f'{n}.vtt')


def _inside(f, n):
    """The file with these subtitles; None while they are being taken out. Another file of the same film says something else."""
    key = f'{f.id}.{_changed(f)}'
    folder = pieces.root(g.db, server.data()) / 'texts' / key
    path = folder / f'{n}.vtt'
    if path.exists():
        return path
    work = _texts.get(key)
    if work is None:
        def run():
            try:
                _take_out(f, folder)
            finally:
                _texts.pop(key, None)
        work = _texts[key] = threading.Thread(target=run, daemon=True)
        work.start()
    work.join(PATIENCE)
    if path.exists():
        return path
    return None if work.is_alive() else abort(404)


@addresses.get('/api/films/<i>/subtitles/<key>.vtt')
@level('child')
def text(i, key):
    return text_of(film(i), key)


def text_of(f, key):
    if key not in [s['key'] for s in subtitles(f)]:
        abort(404)
    if key[0] == 'b':
        name = next(s['name'] for s in filmfile.beside(f.path) if _key(s['name']) == key)
        try:
            said = filmfit.fitted(f.path, (f.path.parent / name).read_bytes())
        except OSError:
            abort(404)
    else:
        path = _inside(f, int(key[1:]))
        if path is None:
            return Response(status=503, headers={'Retry-After': '5'})
        said = path.read_bytes()
    return Response(said, mimetype='text/vtt', headers={'Cache-Control': 'private, no-cache'})
