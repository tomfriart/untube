"""Films and series from folders of the server, which are only ever read. For now for admins only, and for a child what an admin picked for it."""
import hashlib
import json
import os
import re
import subprocess
import threading
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

from flask import Blueprint, Response, abort, g, jsonify, request, send_file

import filmcare
import filmcut
import filmdb
import filmfile
import filmfit
import filmkids
import filmlist
import filmpics
import filmrows
import filmseen
import filmstream
import kids
import people
import pieces
import speaking
from access import level, no, server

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


def look_soon(connect):
    """In the background. `connect`: gives a connection to the library for that."""
    return filmcare.start(connect, MEDIA, pictures())


HERE = filmseen.HERE


def _now():
    return datetime.now(timezone.utc)


@addresses.get('/api/films/titles')  # nginx sends /api/films itself on to /api/films/
@level('admin', again=False)
def listed():
    """All films or all series, or what is in a folder with a place of its own. That is not among the others."""
    own = [p['folder'] for p in filmlist.places(g.db)]
    if 'folder' in request.args:
        return jsonify([filmrows.title(r) for r in filmrows.titles(g.db, g.person, 'f.folder = ?', (request.args['folder'],))])
    kind = 'series' if request.args.get('kind') == 'series' else 'film'
    return jsonify([filmrows.title(r) for r in filmrows.titles(g.db, g.person, 'f.kind = ?', (kind,)) if r['folder'] not in own])


@addresses.get('/api/films/home')
@level('admin', again=False)
def home():
    """The rows of a page of Cinema: `tab` is home, films or series, or `folder` one with a place of its own."""
    if 'folder' in request.args:
        return jsonify(filmrows.folder(g.db, g.person, _now(), request.args['folder']) or abort(404))
    return jsonify(filmrows.home(g.db, g.person, _now(), request.args.get('tab', 'home')))


@addresses.get('/api/films/find')
@level('admin', again=False)
def find():
    return jsonify(filmrows.find(g.db, g.person, request.args.get('q', '')[:200]))


@addresses.get('/api/films/any')
@level('admin', again=False)
def any_one():
    """For who can not choose: something one did not see yet."""
    return jsonify(filmrows.any_one(g.db, g.person, 'series' if request.args.get('kind') == 'series' else 'film', request.args.get('folder')) or abort(404))


def _about(says):
    """What it is about, in the language of who asks when somebody wrote it."""
    text = json.loads(says).get('text', {})
    return text.get(speaking.of(g.db, g.person)) or text.get('en') or ''


@addresses.get('/api/films/title/<int:n>')
@level('admin', again=False)
def title(n):
    r = next(iter(filmrows.titles(g.db, g.person, 'f.id = ?', (n,))), None) or abort(404)
    videos = g.db.execute(f'SELECT v.*, p.time, p.duration, p.seen FROM film_videos v LEFT JOIN film_progress p ON p.video = v.id AND p.person = ? WHERE v.film = ? AND {HERE} ORDER BY {filmseen.ORDER}', (g.person, n)).fetchall()
    on = next(iter(filmseen.going(g.db, g.person, _now(), 'v.film = ?', (n,))), None)
    fresh = next((v for v in videos if not v['seen'] and v['season'] != 0), None) or videos[0]
    given = lambda child: n in filmkids.given(g.db, child)  # noqa: E731
    return jsonify({**filmrows.title(r), 'children': [{**people.card(g.db, c), 'on': given(c)} for c in kids.children_of(g.db, g.person)], 'text': _about(r['says']), 'known': r['tmdb'] is not None,
                    'videos': [{**filmrows.video(v), 'time': v['time'] or 0, 'duration': v['duration'] or 0, 'seen': bool(v['seen'])} for v in videos],
                    'go': {'id': on[0]['id'], 'time': on[1]} if on else {'id': fresh['id'], 'time': 0}})


# ── How far one is ──

def _said():
    said = request.get_json(silent=True)
    return said if isinstance(said, dict) else {}


@addresses.put('/api/films/<i>/progress')
@level('admin', again=False)
def progress(i):
    try:
        filmseen.save(g.db, g.person, i, _said().get('time'), _said().get('duration'), _now())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    except LookupError:
        abort(404)
    return jsonify({'ok': True})


@addresses.put('/api/films/seen')
@level('admin', again=False)
def seen():
    """`{videos: [ids], on}`"""
    try:
        filmseen.mark(g.db, g.person, _said().get('videos'), _said().get('on'), _now())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    return jsonify({'ok': True})


@addresses.delete('/api/films/going/<int:n>')
@level('admin', again=False)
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
@level('admin', again=False)
def picture(name):
    return _shown(pictures() / name) if filmpics.NAME.fullmatch(name) else abort(404)


@addresses.get('/api/films/pictures/small/<name>')
@level('admin', again=False)
def small_picture(name):
    try:
        path, small = filmpics.small(pictures(), name) if filmpics.NAME.fullmatch(name) else abort(404)
    except OSError:
        abort(404)
    return _shown(path, FOREVER if small else 'private, max-age=3600')


@addresses.get('/api/films/stills/<name>')
@level('admin', again=False)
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
    """A wide picture of a film or series, for a child and for who looks after it: under one address, whatever is known of it."""
    f = g.db.execute('SELECT backdrop FROM films WHERE id = ?', (n,)).fetchone()
    if f and f['backdrop']:
        return _shown(pictures() / f['backdrop'], 'private, max-age=86400')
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
    unknown = conn.execute(f"SELECT count(*) FROM films f WHERE f.tmdb IS NULL AND f.asked != '' AND EXISTS (SELECT 1 FROM film_videos v WHERE v.film = f.id AND {HERE})").fetchone()[0]
    return {'folders': [{'name': r['name'], 'kind': r['kind'], 'chosen': bool(r['chosen']), 'shown': filmlist.own_place(r), 'away': bool(r['away']), **{k: count[r['name']][k] if r['name'] in count else 0 for k in ('films', 'series', 'episodes')}}
                        for r in conn.execute('SELECT * FROM film_folders ORDER BY name')],
            'given': there(), 'looked': c['looked'], 'key': bool(c['key']), 'wrong': c['wrong'], 'unknown': unknown, 'now': dict(filmcare.state)}


@addresses.get('/api/admin/films')
@level('admin')
def overview():
    return jsonify(_overview())


@addresses.put('/api/admin/films')
@level('admin')
def change():
    """`{key}`, `{folder, kind}` with '' for the kind that UnTube finds itself, or `{folder, shown}` with the name of its own place in the menu."""
    said = request.get_json(silent=True) or {}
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
    if g.role == 'member':
        abort(no(403, 'This is for admins.'))


def _may(i):
    """An admin has all of them, and a child what it was given, as long as there is time."""
    _who()
    return g.role == 'admin' or kids.may_play(g.db, g.person, i, kids.now())


def film(i):
    if not _may(i):
        abort(404)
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


def _named(i):
    """What it is called when it plays, and of which film or series it is."""
    r = g.db.execute('SELECT v.*, f.kind, f.title, f.name AS its, f.backdrop, f.says AS all_says FROM film_videos v JOIN films f ON f.id = v.film WHERE v.id = ?', (i,)).fetchone()
    v, whole = filmrows.video(r), r['title'] or r['its']
    number = f"S{v['season']} E{v['episode']}" if v['season'] is not None else ''
    after = filmseen.following(g.db, r)
    about = v['text'] if r['kind'] == 'series' else _about(r['all_says'])
    return {'of': r['film'], **{k: v[k] for k in ('season', 'part', 'episode', 'until', 'still')}, 'backdrop': r['backdrop'], 'text': about, 'time': filmseen.of(g.db, g.person, i)['time'], 'next': after and {k: x for k, x in filmrows.video(after).items() if k in ('id', 'season', 'part', 'episode', 'until', 'title', 'still')}, 'title': ', '.join(filter(None, (whole, f"part {v['episode']}" if v['episode'] else ''))) if r['kind'] == 'film' else v['title'] or number, 'series': whole if r['kind'] == 'series' else '', 'number': number}


@addresses.get('/api/films/<i>')
@level('child')
def one(i):
    f = film(i)
    info = f.info
    return jsonify({'id': i, **_named(i), 'duration': info['duration'], 'box': info['box'], 'picture': info['picture'], 'sounds': info['sounds'], 'chapters': info['chapters'],
                    'subtitles': subtitles(f), 'sizes': sizes(info['picture']), 'copies': bool(filmstream.starts(f, 0)), 'chip': bool(filmstream.chip())})


@addresses.get('/api/films/<i>/file')
@level('child')
def the_file(i):
    """Says whether; nginx, which asks with X-Files-At, sends the file itself."""
    path = film(i).path
    if at := request.headers.get('X-Files-At'):
        answer = Response(headers={'X-Accel-Redirect': at + quote(os.fsencode(path.relative_to(MEDIA)))})
        del answer.headers['Content-Type']
    else:
        answer = send_file(path, conditional=True)
    answer.headers['Cache-Control'] = 'private, no-cache'
    return answer


# ── In pieces ──

def _asked(i, tab, size, sound):
    f = film(i)
    if not TAB.fullmatch(tab) or size not in (0, *filmstream.BOX) or sound >= max(1, len(f.info['sounds'])):
        abort(404)
    return f, f'{g.person}-{tab}', (size, sound)


def _folder():
    return pieces.root(g.db, server.data()) / 'films'


def _piece(what, *args):
    try:
        path = what(_folder(), *args)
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
    begins = filmstream.starts(f, how[0])
    if not begins:
        abort(415)
    return Response(filmcut.playlist(begins, f.info['duration'], f'?from={_from():g}'), mimetype='application/vnd.apple.mpegurl', headers={'Cache-Control': 'no-store'})


@addresses.get('/api/films/<i>/<tab>/<int:size>-<int:sound>/begin.mp4')
@level('child')
def beginning(i, tab, size, sound):
    """`from`: where somebody starts, so what is made for this is the first piece they need."""
    f, key, how = _asked(i, tab, size, sound)
    return _piece(filmstream.beginning, key, f, how, filmcut.at(filmstream.starts(f, how[0]), _from()))


@addresses.get('/api/films/<i>/<tab>/<int:size>-<int:sound>/<int:n>.m4s')
@level('child')
def piece(i, tab, size, sound, n):
    return _piece(filmstream.piece, *_order(_asked(i, tab, size, sound)), n)


def _order(asked):
    f, key, how = asked
    return key, f, how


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
    """The file with these subtitles; None while they are being taken out."""
    folder = pieces.root(g.db, server.data()) / 'texts' / f.id
    path = folder / f'{n}.vtt'
    if path.exists():
        return path
    work = _texts.get(f.id)
    if work is None:
        def run():
            try:
                _take_out(f, folder)
            finally:
                _texts.pop(f.id, None)
        work = _texts[f.id] = threading.Thread(target=run, daemon=True)
        work.start()
    work.join(PATIENCE)
    if path.exists():
        return path
    return None if work.is_alive() else abort(404)


@addresses.get('/api/films/<i>/subtitles/<key>.vtt')
@level('child')
def text(i, key):
    f = film(i)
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
