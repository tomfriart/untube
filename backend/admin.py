"""Addresses of the admin pages: who there is, and the settings of the server."""
from flask import Blueprint, abort, g, jsonify, request

import asking
import downloads
import faces
import games
import kids
import library
import messages
import nowplaying
import oidc
import outside
import people
import schema
import settings
import shelves
import signing
import wastebin
import watching
from access import level, no, server

addresses = Blueprint('admin', __name__)


@addresses.errorhandler(ValueError)
def not_like_that(e):
    return no(400, str(e))


@addresses.errorhandler(people.LastAdmin)
def always_one(e):
    return no(409, 'There is always an admin who can sign in. Make somebody else an admin first.')



def _sent():
    sent = request.get_json(silent=True)
    if not isinstance(sent, dict):
        raise ValueError('JSON object required')
    return sent


def _somebody(person):
    """Goes on when this person is there."""
    if person not in people.everyone(g.db):
        abort(no(404, 'This person is not here any more.'))


def _another(person):
    """The same, and it is not who asks."""
    _somebody(person)
    if person == g.person:
        abort(no(409, 'This is for other people. Yours is under Settings, You.'))


def _not_who_keeps_it(person):
    """Without the one who still gets in with a password, everybody would be out when the service does not answer."""
    if person == outside.keeper(g.db):
        abort(no(409, f"{people.card(g.db, person)['name']} is the only one who still gets in with a password. Switch “Name and password” on first, under Sign-in."))


def _role(role):
    if role not in ('member', 'admin'):
        raise ValueError('Choose member or admin.')
    return role


def _cared(child):
    return [people.card(g.db, r[0])['name'] for r in g.db.execute('SELECT person FROM guardians WHERE child = ? ORDER BY person', (child,))]


@addresses.get('/api/admin/people')
@level('admin')
def everyone():
    return jsonify(_rows())


def _rows():
    used, only, first = library.space(g.db), library.only(g.db), people.first_admin(g.db)
    service, accounts = outside.conf(g.db), {r['person']: r['name'] for r in g.db.execute('SELECT person, name FROM accounts')}
    there = lambda p: {'outside': {'name': service['name'], 'as': accounts.get(p['id']), 'group': outside.group_of(g.db, p['id'])}} if service['on'] and p['role'] != 'child' else {}  # noqa: E731
    rows = g.db.execute('SELECT p.id, p.role, p.space_gb, p.quality, p.asks, p.last_here, p.pin_digits, p.password, p.may_look, p.cinema, (SELECT COUNT(*) FROM signins WHERE person = p.id) AS devices FROM people p ORDER BY p.id').fetchall()
    return [{**people.card(g.db, r['id']), **there(r), 'password': bool(r['password']), 'space': {'used': used.get(r['id'], 0), 'most': r['space_gb']}, 'only': only.get(r['id'], 0), 'quality': r['quality'], 'asks': bool(r['asks']),
                     'last_here': r['last_here'], 'devices': r['devices'], 'pin': bool(r['pin_digits']), 'may_look': bool(r['may_look']), 'cinema': bool(r['cinema']), 'first': r['id'] == first, 'cared': _cared(r['id'])} for r in rows]


def _for_what():
    """Where a password of here opens nothing by itself: the service that it connects somebody with."""
    return {'service': outside.conf(g.db)['name']} if outside.keeper(g.db) else {}


@addresses.post('/api/admin/people')
@level('admin')
def add():
    """Somebody new. The password UnTube made up for them is in this answer and nowhere else. A child gets none, and who adds it looks after it."""
    if not g.on:
        return no(409, 'Nobody signs in here.')
    sent = _sent()
    if sent.get('role') == 'child':
        with schema.step(g.db):
            person = people.create(g.db, sent.get('name'), 'child', space_gb=settings.space(sent.get('space_gb')))
            kids.add(g.db, person, g.person, sent.get('language'))
        return jsonify({'ok': True, 'person': person, 'name': people.card(g.db, person)['name']})
    password = signing.made_up()
    with schema.step(g.db):
        person = people.create(g.db, sent.get('name'), _role(sent.get('role')), asks=bool(sent.get('asks')), space_gb=settings.space(sent.get('space_gb')))
        signing.set_password(g.db, person, password, signing.now())
    return jsonify({'ok': True, 'person': person, 'name': people.card(g.db, person)['name'], 'password': password, **_for_what()})


@addresses.put('/api/admin/people/<int:person>')
@level('admin')
def change(person):
    """Any of role, most space, highest quality, whether they ask before the server gets a new channel, whether they may look after children, and whether Cinema is open for them."""
    _somebody(person)
    sent = _sent()
    if sent.keys() & {'role', 'may_look', 'cinema'} and people.card(g.db, person)['role'] == 'child':
        return no(409, 'A Kids profile stays one.')
    if sent.get('role') == 'member' and person == g.person == people.first_admin(g.db):
        return no(409, 'You are the first admin, so you cannot make yourself a member.')
    if sent.get('role') == 'member':
        _not_who_keeps_it(person)
    with schema.step(g.db):
        people.change(g.db, person, **{name: fit(sent[name]) for name, fit in (('role', _role), ('space_gb', settings.space), ('quality', settings.highest), ('asks', bool), ('may_look', bool), ('cinema', bool)) if name in sent})
        if not people.may_look_after(g.db, person) and kids.children_of(g.db, person):
            kids.looks_after_nobody(g.db, person, instead=g.person)
            signing.settle(g.db)
    server.wake()  # with more space something that waits can start
    return jsonify(next(p for p in _rows() if p['id'] == person))


@addresses.post('/api/admin/people/<int:person>/password')
@level('admin')
def new_password(person):
    """For somebody who forgot theirs, in this answer and nowhere else. It signs them out everywhere."""
    _another(person)
    password = signing.made_up()
    signing.set_password(g.db, person, password, signing.now())
    return jsonify({'ok': True, 'person': person, 'name': people.card(g.db, person)['name'], 'password': password, **_for_what()})


def _child(person):
    _somebody(person)
    return people.card(g.db, person)['role'] == 'child'


@addresses.post('/api/admin/people/<int:person>/look-after')
@level('admin')
def look_after(person):
    """Who asks looks after this child too. The others see that on its page."""
    if not _child(person):
        return no(404, 'This is no Kids profile.')
    kids.looked_after_by(g.db, person, {*kids.guardians(g.db, person), g.person})
    return jsonify({'ok': True})


def _pictures_of(child):
    """What the photos of the channels made for this child are called, and its drawings."""
    return [shelves.name_of_file(s['id']) for s in shelves.all_of(g.db, child)] + [games.name_of_file(d['id']) for d in games.drawings(g.db, child)]


@addresses.post('/api/admin/people/<int:person>/member')
@level('admin')
def make_a_member(person):
    """A child that is old enough, with everything it has. Its password is in this answer and nowhere else, and what was open for it closes."""
    if not _child(person):
        return no(409, 'This is no Kids profile.')
    password = signing.made_up()
    with schema.step(g.db):
        own = _pictures_of(person)
        kids.grown(g.db, person)
        signing.set_password(g.db, person, password, signing.now())
        signing.settle(g.db)
    for photo in own:
        faces.drop(server.data(), photo)
    return jsonify({'ok': True, 'person': person, 'name': people.card(g.db, person)['name'], 'password': password, **_for_what()})


@addresses.delete('/api/admin/people/<int:person>/pin')
@level('admin')
def no_pin(person):
    _another(person)
    signing.set_pin(g.db, person, '')
    return jsonify({'ok': True})


@addresses.delete('/api/admin/people/<int:person>/outside')
@level('admin')
def not_connected(person):
    """Not connected to the service any more. Where they came in with it they are out."""
    _another(person)
    if not signing.has_password(g.db, person):
        name = people.card(g.db, person)['name']
        raise ValueError(f'Give {name} a password first. Without one {name} can not get in any more.')
    outside.disconnect(g.db, person, None, signing.now())
    return jsonify({'ok': True})


@addresses.delete('/api/admin/people/<int:person>/devices')
@level('admin')
def no_devices(person):
    _another(person)
    signing.sign_out_everywhere(g.db, person)
    return jsonify({'ok': True})


@addresses.delete('/api/admin/people/<int:person>')
@level('admin')
def remove(person):
    """What only they had goes to the bin. What they watch at this moment is left until the bin is looked at again."""
    _another(person)
    _not_who_keeps_it(person)
    with schema.step(g.db):
        watched = watching.open_now(g.db, person)
        kids.looks_after_nobody(g.db, person, instead=g.person)
        signing.sign_out_everywhere(g.db, person)
        own = _pictures_of(person)
        had, stop = people.remove(g.db, person)
    for photo in (person, *own):
        faces.drop(server.data(), photo)
    server.stop(person, stop)
    server.tidy([vid for vid in had if vid not in watched])
    return jsonify({'ok': True})


# ── Storage ──

@addresses.get('/api/admin/storage')
@level('admin')
def storage():
    """Who uses how much. Titles only of what several people have, and never who they are."""
    stored = library.stored(g.db)
    parts = stored['people']
    disk = server.disk(sum(parts.values()) + stored['bin']['bytes'])
    return jsonify({**{k: disk[k] for k in ('free', 'total', 'days_until_full')}, **stored, 'people': [{**people.card(g.db, p), 'bytes': parts[p]} for p in sorted(parts)], 'several': library.several(g.db)})


@addresses.get('/api/admin/bin')
@level('admin')
def in_the_bin():
    return jsonify(wastebin.inside(g.db, people.server_settings(g.db)['bin_days']))


def _gone():
    return no(404, 'This video is not in the bin any more.')


@addresses.post('/api/admin/bin/<vid>')
@level('admin')
def take_out(vid):
    """It comes into the list of who asks, without a download."""
    if not downloads.take_out(g.db, g.person, vid):
        return _gone()
    server.sort_in(g.person, vid)
    return jsonify({'ok': True})


@addresses.delete('/api/admin/bin')
@addresses.delete('/api/admin/bin/<vid>')
@level('admin')
def delete_now(vid=None):
    """What is being watched stays, and goes when its days are over."""
    inside = library.stored(g.db)['bin']['videos']
    if vid is not None and not any(v['id'] == vid for v in wastebin.inside(g.db, 0)):
        return _gone()
    return jsonify({'ok': True, 'deleted': (n := len(server.empty(None if vid is None else [vid]))), 'left': max(0, inside - n)})


@addresses.get('/api/admin/videos/<vid>/thumb')
@level('admin', again=False)
def picture(vid):
    """The pictures on these pages and of what plays now, also of what is not in one's own list. Of nothing else."""
    return server.picture(vid) if library.on_storage(g.db, vid) or nowplaying.shows(g.db, vid) else no(404, 'This picture is not here.')


# ── Downloads ──

@addresses.get('/api/admin/downloads')
@level('admin')
def on_the_way():
    """What runs and what waits, for everybody: how many want it, never who."""
    return jsonify({'queue': server.waiting(), 'max_attempts': downloads.TRIES})


@addresses.put('/api/admin/downloads')
@level('admin')
def all_again():
    if _sent().get('do') != 'again':
        raise ValueError('Choose again.')
    n = downloads.retry_all(g.db, None)
    server.wake()
    return jsonify({'ok': True, 'queued': n})


@addresses.put('/api/admin/downloads/<vid>')
@level('admin')
def steer(vid):
    """Before others, once more from the start, or how urgent it is."""
    sent = _sent()
    do, priority = sent.get('do'), sent.get('priority')
    if do in ('first', 'again'):
        done = downloads.hurry(g.db, None, vid, again=do == 'again')
    elif isinstance(priority, int):
        done = downloads.prioritise(g.db, None, vid, max(0, min(100, int(priority))))
    else:
        raise ValueError('Choose first, again or a priority.')
    if not done:
        return no(409, 'This is being downloaded already.') if library.wanted_by(g.db, vid) else no(404, 'This is not on the list any more.')
    server.wake()
    return jsonify({'ok': True})


@addresses.delete('/api/admin/downloads/<vid>')
@level('admin')
def stop(vid):
    """Nobody gets it. A check can bring it back, as after cancelling."""
    was = downloads.stop(g.db, vid)
    if not was:
        return no(404, 'This is not on the list any more.')
    if was == 'stop':
        server.stop(None, [vid])
    server.tidy([vid])
    return jsonify({'ok': True})


# ── Settings of the server ──

@addresses.get('/api/admin/settings')
@level('admin', key=True)
def the_settings():
    return jsonify(people.server_settings(g.db))


@addresses.put('/api/admin/settings')
@level('admin')
def change_settings():
    server.change_settings(people.split(_sent())[0])
    return jsonify(people.server_settings(g.db))


@addresses.get('/api/admin/ntfy')
@level('admin', key=True)
def ntfy():
    """Whether there is an access token, never which one."""
    return jsonify(messages.about_token(g.db))


@addresses.put('/api/admin/ntfy')
@level('admin')
def ntfy_token():
    messages.set_token(g.db, _sent().get('token'))
    return ntfy()


@addresses.get('/api/admin/answers')
@level('admin')
def answers():
    """Whether the buttons in a message come through to UnTube, as far as that can be seen from here."""
    base = messages.app_link(g.db)
    return jsonify({'answers': 'no address' if not base else {True: 'kept out', False: 'fine', None: 'unknown'}[messages.kept_out(base)]})


# ── Without use ──

@addresses.get('/api/admin/idle')
@level('admin')
def idle():
    """After how many minutes a shared device asks who is watching, and an admin is asked for the password again."""
    return jsonify(signing.idle_minutes(g.db))


@addresses.put('/api/admin/idle')
@level('admin')
def change_idle():
    signing.set_idle_minutes(g.db, _sent())
    return idle()


# ── Signing in with authentik ──

def _outside():
    keeper = outside.keeper(g.db)
    return jsonify({**outside.shown(outside.conf(g.db)), 'heard': outside.heard(g.db), 'passwords': keeper is None, 'keeper': people.card(g.db, keeper)['name'] if keeper else '', 'unconnected': outside.unconnected(g.db)})


@addresses.get('/api/admin/sign-in')
@level('admin')
def signing_in():
    return _outside()


@addresses.put('/api/admin/sign-in')
@level('admin')
def change_signing_in():
    sent = _sent()
    turned_on = sent.get('on') is True and not outside.conf(g.db)['on']
    c = outside.save(g.db, {**sent, 'on': False} if turned_on else sent)
    if turned_on:
        if c['issuer'] and c['client']:
            try:  # nobody gets a button that leads nowhere
                oidc.check(c['issuer'])
            except oidc.Trouble as e:
                return no(502, str(e))
        outside.save(g.db, {'on': True})
    if type(sent.get('passwords')) is bool:
        outside.only_one(g.db, None if sent['passwords'] else g.person)
    return _outside()


# ── Questions ──

@addresses.get('/api/admin/requests')
@level('admin')
def questions():
    return jsonify({'waiting': asking.waiting(g.db), 'answered': asking.answered(g.db)})


@addresses.post('/api/admin/requests/<int:request_id>')
@level('admin')
def answer(request_id):
    what, one = _sent().get('answer'), asking.one(g.db, request_id)
    if not one:
        return no(404, 'This question is not here any more.')
    if not isinstance(what, str) or what not in asking.ANSWERS[one['kind']]:
        raise ValueError('Choose ' + ' or '.join(asking.ANSWERS[one['kind']]) + '.')
    done = asking.answer(g.db, request_id, g.person, what)
    if not done:
        first = asking.one(g.db, request_id)
        return no(409, 'Somebody answered this already.', by=first['by'], answer=first['answer'])
    server.follow_up(done)
    return jsonify({'ok': True})
