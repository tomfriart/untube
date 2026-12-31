"""Watching together: one shares what plays, the others see the same moment.

A party is only here, in memory, and is over when its host closes the page. Every page asks once a second and tells what
its person did. The player of the host is the clock. Whoever is in has a seat: a secret in the address, which opens what
plays now and nothing else. Everything after coming in goes through /together/, so that one rule in a proxy lets guests in.
"""
import itertools
import math
import re
import secrets
import threading
import time
from types import SimpleNamespace
from urllib.parse import urlsplit

from flask import Blueprint, abort, g, jsonify, request

import conversions
import films
import filmrows
import filmstream
import library
import messages
import people
import signing
from access import here, level, no, server, signing_in, where, wrong

addresses = Blueprint('together', __name__)

MOST = 8  # people in one party
SILENT, GONE, IDLE = 15, 30, 2 * 3600  # seconds after which somebody is not here any more, after which it is over without its host, and after which it is over when nothing plays
AWAY = 120  # instead of GONE, while nobody looks at the page of the host: a browser then lets it speak only once a minute
PARTIES, SEATS = 40, 60
SECRET = re.compile(r'[\w-]{22}', re.ASCII)
DOES = ('play', 'pause', 'jump')

_parties, _lock, _numbers = {}, threading.RLock(), itertools.count(1)
tries = signing.Tries()


def _now():
    return time.monotonic()


def forget():
    with _lock:
        _parties.clear()
    tries.forget()


# ── What there is ──

def _title(film):
    """As the player calls it: an episode with its series."""
    return ': '.join(filter(None, (film['name'], film['title']))) if film['kind'] == 'series' else film['title'] or film['name']


def _shown(conn, person, vid):
    """What somebody shares, when they have it themselves."""
    if not isinstance(vid, str):
        return None
    if v := library.facts(conn, vid):
        mine = v['file_path'] and (not signing_in() or library.may_open(conn, person, v['file_path']))
        return {'id': vid, 'kind': 'video', 'title': v['title'], 'duration': v['duration'] or 0} if mine else None
    if people.sees_films(conn, person) and (film := filmrows.one(conn, vid)):
        return {'id': vid, 'kind': 'film', 'title': _title(film), 'duration': film['duration']}
    return None


def _sit(p, name, how, person=0):
    """A seat for somebody. The lock is held."""
    seat = SimpleNamespace(id=next(p.seat_numbers), key=secrets.token_urlsafe(16), name=name, how=how, person=person, heard=_now(), here=True, uses=None)
    p.seats[seat.key] = seat
    return seat


def _end(p):
    _parties.pop(p.code, None)
    _nobody_uses(p)


def _links(conn):
    return people.server_settings(conn)['together_links']


def _quiet(p, now):
    """For how long the host is not heard, of GONE seconds."""
    return max(0, now - p.host.heard - (AWAY - GONE if p.away else 0))


def _sweep(now):
    for p in list(_parties.values()):
        if _quiet(p, now) > GONE or now - p.moved > IDLE:
            p.size = 0
            _end(p)
            continue
        for seat in p.seats.values():
            if seat.here and seat is not p.host and now - seat.heard > SILENT:
                _leaves(p, seat, 'lost')


def _leaves(p, seat, how):
    seat.here = False
    _uses(p, seat, None)
    _tell(p, seat, how)


def _tell(p, seat, what, **more):
    p.said = {'n': (p.said['n'] if p.said else 0) + 1, 'who': seat.id, 'name': seat.name, 'what': what, **more}


def _many(p):
    return sum(seat.here for seat in p.seats.values())


# ── Starting, and whom one asks ──

def _party(code):
    """The party with this code, or the answer that it is over."""
    _sweep(_now())
    p = _parties.get(code)
    if p and p.person not in people.everyone(g.db):
        _end(p)
        p = None
    return p or abort(no(404, 'It is over.', over=True))


def _link(code):
    """Where others find it. At home one may use an address that works nowhere else: then the one that an admin filled in for messages."""
    base = here()
    return f'{base}/together/{code}' if base.startswith('https:') else messages.app_link(g.db, f'together/{code}') or f'{base}/together/{code}'


@addresses.get('/together/try')
@level('open', key=False)
def link_try():
    """Says that it is UnTube that answers here, and not something in front of it."""
    return jsonify({'links': True})


@addresses.get('/api/together/way')
@level('member')
def way():
    """Whether a link comes through to UnTube at the address that an admin filled in, as far as that can be seen from here."""
    base = messages.app_link(g.db)
    return jsonify({'links': {True: 'kept out', False: 'fine', None: 'unknown'}[messages.links_kept_out(base) if base else None], 'at': urlsplit(base).netloc.lower()})


def _asked(ids):
    if not isinstance(ids, list) or ids and not signing_in():
        raise ValueError('Choose who may watch along.')
    there = set(people.everyone(g.db))
    if any(type(i) is not int or i == g.person or i not in there or people.card(g.db, i)['role'] == 'child' for i in ids):
        raise ValueError('Choose who may watch along.')
    return list(dict.fromkeys(ids))


@addresses.post('/api/together')
@level('member')
def start():
    """`{video, asked: [people], link, password, may, name}`. The name only while nobody signs in. What this person shared before is over."""
    said = request.get_json(silent=True)
    said = said if isinstance(said, dict) else {}
    link, password = said.get('link') is True, said.get('password')
    try:
        asked = _asked(said.get('asked', []))
        name = people.card(g.db, g.person)['name'] if signing_in() else people.name_of(said.get('name'))
    except ValueError as e:
        return no(400, str(e))
    if not asked and not link:
        return no(400, 'Choose who may watch along.')
    if link and not _links(g.db):
        return no(403, 'An admin switched links off.')
    video = _shown(g.db, g.person, said.get('video'))
    if not video:
        return no(404, 'You do not have this video.')
    password = signing.kept_as(password.strip()[:60]) if link and isinstance(password, str) and password.strip() else ''
    with _lock:
        now = _now()
        _sweep(now)
        for old in [p for p in _parties.values() if p.person == g.person]:
            _end(old)
        if len(_parties) >= PARTIES:
            return no(503, 'There are too many at this moment. Try again later.')
        p = SimpleNamespace(code=secrets.token_urlsafe(16), number=next(_numbers), person=g.person, seats={}, seat_numbers=itertools.count(1), out=set(), asked=asked, link=link, password=password, may=said.get('may') is not False,
                            video=video, at=0, since=now, paused=True, waits=False, rate=1, looking=False, turn=1, begun=now, moved=now, said=None, size=0, away=False)
        p.host = _sit(p, name, 'host', g.person if signing_in() else 0)
        _parties[p.code] = p
    if asked:
        messages.along(g.db, g.person, asked)
    return jsonify({'code': p.code, 'seat': p.host.key, 'link': _link(p.code) if link else ''})


def invited(conn, person):
    """Who asks this person to watch along, as long as they are not there."""
    with _lock:
        now = _now()
        _sweep(now)
        return [{'code': p.code, 'from': people.card(conn, p.person), 'video': p.video, 'since': round(now - p.begun)} for p in _parties.values()
                if person in p.asked and not any(seat.here and seat.person == person for seat in p.seats.values())]


@addresses.post('/api/together/<code>/in')
@level('member')
def join(code):
    """Somebody of UnTube who was asked."""
    with _lock:
        p = _party(code)
        if g.person not in p.asked:
            abort(no(404, 'It is over.', over=True))
        seat = next((s for s in p.seats.values() if s.person == g.person), None)
        if not (seat and seat.here) and _many(p) >= MOST:
            return no(409, 'There is no room any more.', full=True)
        if seat:  # the page before this one
            _uses(p, seat, None)
            del p.seats[seat.key]
        seat = _sit(p, people.card(g.db, g.person)['name'], 'member', g.person)
        _tell(p, seat, 'in')
        return jsonify({'seat': seat.key})


@addresses.delete('/api/together/<code>')
@level('member')
def not_now(code):
    with _lock:
        p = _party(code)
        p.asked = [i for i in p.asked if i != g.person]
    return jsonify({'ok': True})


# ── By the link ──

def _open(code):
    """A party that has a link, for who is not in yet."""
    p = _party(code)
    return p if p.link and _links(g.db) else abort(no(404, 'It is over.', over=True))


def _face(seat, conn, own):
    """How somebody is drawn. Only who uses UnTube may load the photo of somebody else."""
    card = people.card(conn, seat.person) if seat.person and seat.person in people.everyone(conn) else None
    return {'shape': card['shape'] if card else '', 'tint': card['tint'] if card else 0, 'draw': seat.person or 100 + seat.id, 'photo': card['photo'] if card and own else 0, 'person': seat.person if own else 0}


@addresses.get('/together/<code>/about')
@level('open', key=False)
def about(code):
    with _lock:
        p = _open(code)
        return jsonify({'from': {'name': p.host.name, **_face(p.host, g.db, False)}, 'password': bool(p.password), **({} if p.password else {'video': p.video}), **({'look': look} if signing_in() and (look := people.door_look(people.server_settings(g.db))) else {})})


@addresses.post('/together/<code>/in')
@level('open', key=False)
def come_in(code):
    said = request.get_json(silent=True)
    said = said if isinstance(said, dict) else {}
    p = _open(code)
    try:
        name = people.name_of(said.get('name'))
    except ValueError as e:
        return no(400, str(e))
    if p.password:
        try:
            with tries.one((code, where()), signing.now()):
                if not signing.is_right(p.password, said.get('password')):
                    raise signing.Wrong
        except signing.Wrong as e:
            return wrong(e, 'This is not the password.')
    with _lock:
        p = _open(code)
        if any(seat.here and people.alike(seat.name) == people.alike(name) for seat in p.seats.values()):
            return no(409, 'Somebody here has this name already.')
        if _many(p) >= MOST or len(p.seats) >= SEATS:
            return no(409, 'There is no room any more.', full=True)
        seat = _sit(p, name, 'guest')
        _tell(p, seat, 'in')
        return jsonify({'seat': seat.key})


# ── Whoever is in ──

def _seat(code, key):
    p = _party(code)
    if key in p.out:
        abort(no(403, 'You were taken out.', out=True))
    seat = p.seats.get(key)
    if not seat or seat.how == 'guest' and not _links(g.db):
        abort(no(404, 'It is over.', over=True))
    return p, seat


def _at(p, now):
    """The moment where it is now."""
    at = p.at if p.paused or p.waits or p.looking else p.at + (now - p.since) * p.rate
    return round(min(at, p.video['duration'] or at), 2)


def _state(p, seat, now):
    own = seat.how != 'guest' and signing_in()
    people_ = [{'id': s.id, 'name': s.name, 'how': s.how, **_face(s, g.db, own)} for s in p.seats.values() if s.here]
    waiting = {i for i in p.asked if not any(s.here and s.person == i for s in p.seats.values())} if seat is p.host else ()
    return {'t': now, 'n': p.turn, 'video': p.video, 'at': _at(p, now), 'paused': p.paused, 'waits': p.waits, 'rate': p.rate, 'looking': p.looking, 'quiet': int(_quiet(p, now)), 'may': p.may, 'you': seat.id, 'host': p.host.id,
            'people': people_, 'said': p.said, **({'asked': [people.card(g.db, i) for i in people.everyone(g.db) if i in waiting]} if seat is p.host else {})}


def _number(sent, name, low, high):
    n = sent.get(name)
    return n if isinstance(n, (int, float)) and not isinstance(n, bool) and math.isfinite(n) and low <= n <= high else None


def _runs(p, now, at, paused=None):
    p.at, p.since = min(at, p.video['duration'] or at), now
    if paused is not None:
        p.paused = paused


def _host_says(p, sent, now):
    """What plays at the host. Until the host heard what somebody else did, it is of before that."""
    if sent.get('video') != p.video['id']:
        video = _shown(g.db, p.person, sent.get('video'))
        if video:
            p.size = 0
            _nobody_uses(p)
            p.video, p.looking, p.waits, p.rate = video, False, False, _number(sent, 'rate', .25, 4) or p.rate
            _runs(p, now, _number(sent, 'at', 0, 1e6) or 0, sent.get('paused') is True)
            p.turn, p.moved = p.turn + 1, now
            _tell(p, p.host, 'video')
        elif not p.looking:
            p.at, p.looking, p.turn = _at(p, now), True, p.turn + 1
            _tell(p, p.host, 'looking')
        return
    at = _number(sent, 'at', 0, 1e6)
    if p.looking:
        p.looking, p.turn = False, p.turn + 1
    elif sent.get('n') != p.turn:
        return
    if at is not None:
        _runs(p, now, at, sent.get('paused') is True)
        p.waits, p.rate, p.size = sent.get('waits') is True, _number(sent, 'rate', .25, 4) or p.rate, _number(sent, 'size', 0, 9999) or 0
        if not p.paused:
            p.moved = now


def _does(p, seat, did, now):
    """Somebody pressed something. What they may not do, or what is about another video, does nothing."""
    what, at = did.get('what'), _number(did, 'at', 0, 1e6)
    if what in DOES and at is not None and (seat is p.host or p.may) and did.get('video') == p.video['id'] and not p.looking:
        _runs(p, now, at, {'play': False, 'pause': True}.get(what))
        p.waits, p.turn, p.moved = False, p.turn + 1, now
        _tell(p, seat, what, at=p.at)
    elif seat is not p.host:
        return
    elif what == 'may' and isinstance(did.get('may'), bool):
        p.may = did['may']
        _tell(p, seat, what, may=p.may)
    elif what == 'remove' and (gone := next((s for s in p.seats.values() if s.id == did.get('who') and s is not p.host), None)):
        _uses(p, gone, None)
        del p.seats[gone.key]
        p.out.add(gone.key)
        p.asked = [i for i in p.asked if i != gone.person]
        _tell(p, gone, 'taken')


@addresses.post('/together/<code>/<key>/now')
@level('open', key=False)
def now(code, key):
    """Every page once a second. The host: `{n, video, at, paused, waits, rate, size, away}`. Everybody: `did`, when somebody did something. The answer is how it is now."""
    sent = request.get_json(silent=True)
    sent = sent if isinstance(sent, dict) else {}
    with _lock:
        p, seat = _seat(code, key)
        now = _now()
        if not seat.here:
            if _many(p) >= MOST:
                return no(409, 'There is no room any more.', full=True)
            seat.here = True
            _tell(p, seat, 'in')
        seat.heard = now
        if seat is p.host:
            p.away = sent.get('away') is True
        did = sent.get('did')
        if isinstance(did, dict):
            _does(p, seat, did, now)
        elif seat is p.host and 'video' in sent:
            _host_says(p, sent, now)
        return jsonify(_state(p, seat, now))


@addresses.post('/together/<code>/<key>/out')
@level('open', key=False)
def out(code, key):
    """Somebody closes the page. The host takes everybody along."""
    with _lock:
        p, seat = _seat(code, key)
        if seat is p.host:
            _end(p)
        elif seat.here:
            _leaves(p, seat, 'out')
    return jsonify({'ok': True})


# ── What a seat opens ──
#
# What plays now, and nothing else. A smaller size is made once: on the key of the host, who may be watching in that size
# too, and for a film in the stream of the host when it is the same one.

def _uses(p, seat, what):
    """What somebody watches that is made for it: ('video', which, size) or ('film', key of the stream). What nobody watches any more ends. The lock is held."""
    before, seat.uses = seat.uses, what
    if before and before != what:
        _free(p, before)


def _nobody_uses(p):
    used = {seat.uses for seat in p.seats.values() if seat.uses}
    for seat in p.seats.values():
        seat.uses = None
    for what in used:
        _free(p, what)


def _free(p, what):
    if any(seat.uses == what for seat in p.seats.values()):
        return
    if what[0] == 'film':
        filmstream.stop(what[1])
    elif what[1:] != (p.video['id'], p.size):  # the host goes on with it
        conversions.stop(*what[1:], p.person)


def needs(person, vid, size):
    """Whether others still watch what this person does not need any more."""
    with _lock:
        for p in _parties.values():
            if p.person == person and p.video['id'] == vid:
                p.size = 0 if p.size == size else p.size
                return any(seat.uses == ('video', vid, size) for seat in p.seats.values())
    return False


def _opens(code, key, vid, kind=None):
    """The party and the seat, when this is what plays, and the host still has it."""
    with _lock:
        p, seat = _seat(code, key)
        if vid != p.video['id'] or kind and p.video['kind'] != kind or not _shown(g.db, p.person, vid):
            abort(404)
        return p, seat


def _picture(p):
    if p.video['kind'] == 'video':
        return server.picture(p.video['id'], to_child=True)
    film = filmrows.one(g.db, p.video['id']) or abort(404)
    return films.picture_of(film['of'])


@addresses.get('/api/together/<code>/picture')
@level('member')
def picture_for_asked(code):
    p = _party(code)
    return _picture(p) if g.person in p.asked else abort(404)


@addresses.get('/together/<code>/picture')
@level('open', key=False)
def picture_by_link(code):
    p = _open(code)
    return abort(404) if p.password else _picture(p)


@addresses.get('/together/<code>/<key>/video')
@level('open', key=False)
def video(code, key):
    """What the player has to know. `mine`: this person has it too, so how far they are is kept with their own."""
    with _lock:
        p, seat = _seat(code, key)
        now = p.video
    _opens(code, key, now['id'])
    if now['kind'] == 'film':
        return jsonify({**now, **films.for_player(films.found(now['id'])), 'mine': bool(seat.person) and people.sees_films(g.db, seat.person)})
    v = library.facts(g.db, now['id'])
    mine = seat.person and g.db.execute("SELECT 1 FROM library WHERE person = ? AND video = ? AND state = 'active'", (seat.person, now['id'])).fetchone()
    return jsonify({**now, 'of': v['channel_name'], **{k: v[k] for k in ('height', 'codec')}, 'subtitles': [{'key': t['lang'], 'lang': t['lang'], 'default': t['default']} for t in server.texts(v)], 'mine': bool(mine)})


@addresses.get('/together/<code>/<key>/<vid>/picture')
@level('open', key=False)
def picture(code, key, vid):
    return _picture(_opens(code, key, vid)[0])


@addresses.get('/together/<code>/<key>/<vid>/file')
@level('open', key=False)
def file(code, key, vid):
    p, _ = _opens(code, key, vid)
    return films.sent(films.found(vid)) if p.video['kind'] == 'film' else server.sent(library.facts(g.db, vid)['file_path'])


@addresses.get('/together/<code>/<key>/<vid>/subtitles/<which>.vtt')
@level('open', key=False)
def text(code, key, vid, which):
    p, _ = _opens(code, key, vid)
    return films.text_of(films.found(vid), which) if p.video['kind'] == 'film' else server.text(library.facts(g.db, vid), which)


@addresses.post('/together/<code>/<key>/<vid>/stop')
@level('open', key=False)
def stop(code, key, vid):
    """Somebody watches another size from now on, or nothing."""
    with _lock:
        p, seat = _seat(code, key)
        _uses(p, seat, None)
    return jsonify({'ok': True})


@addresses.get('/together/<code>/<key>/<vid>/<int:size>/index.m3u8')
@level('open', key=False)
def smaller(code, key, vid, size):
    _opens(code, key, vid, 'video')
    return server.smaller(library.facts(g.db, vid), size) if size in conversions.SIZES else abort(400)


@addresses.get('/together/<code>/<key>/<vid>/<int:size>/seg_<int:n>.ts')
@level('open', key=False)
def smaller_piece(code, key, vid, size, n):
    if size not in conversions.SIZES:
        abort(400)
    p, seat = _opens(code, key, vid, 'video')
    with _lock:
        _uses(p, seat, ('video', vid, size))
    return server.smaller_piece(library.facts(g.db, vid), size, p.person, n)


def _stream(code, key, vid, tab, size, sound):
    """The film, and which stream of it is for this seat."""
    p, seat = _opens(code, key, vid, 'film')
    f = films.found(vid)
    how = films.how_of(f, tab, size, sound)
    of_host = filmstream.shared(f'{p.person}-', vid, how)
    own = f'party{p.number}-{size}-{sound}'
    with _lock:
        _uses(p, seat, None if of_host else ('film', own))
    return of_host or own, f, how


@addresses.get('/together/<code>/<key>/<vid>/<tab>/<int:size>-<int:sound>/index.m3u8')
@level('open', key=False)
def film_list(code, key, vid, tab, size, sound):
    _opens(code, key, vid, 'film')
    f = films.found(vid)
    return films.list_of(f, films.how_of(f, tab, size, sound))


@addresses.get('/together/<code>/<key>/<vid>/<tab>/<int:size>-<int:sound>/begin.mp4')
@level('open', key=False)
def film_begin(code, key, vid, tab, size, sound):
    return films.begin_of(*_stream(code, key, vid, tab, size, sound), many=True)


@addresses.get('/together/<code>/<key>/<vid>/<tab>/<int:size>-<int:sound>/<int:n>.m4s')
@level('open', key=False)
def film_piece(code, key, vid, tab, size, sound, n):
    return films.piece_of(*_stream(code, key, vid, tab, size, sound), n, many=True)


@addresses.after_request
def not_kept(answer):
    answer.headers.setdefault('Cache-Control', 'no-store')
    return answer
