"""Addresses of the door: who is here, signing in and out, PINs, and turning all of it on and off."""
import logging
import re
from urllib.parse import urlsplit

from flask import Blueprint, g, jsonify, redirect, request

import access
import away
import kids
import messages
import oidc
import outside
import people
import schema
import signing
from access import level, no

addresses = Blueprint('door', __name__)
logger = logging.getLogger('app')
trips = away.Trips()
said_no = {}  # when it was logged last that a message does not hold
# What the page needs to start in someone's own look.
LOOK = ('theme', 'accent', 'accent_custom', 'skin', 'glass_tint', 'glass_colours', 'glass_strength', 'dot_accent', 'dot_mono', 'expressive_colours', 'dot_colours')
YOU = '#settings/you'
FOR_GROWN_UPS = lambda: no(403, 'A grown-up has to do this.', kids=True)  # noqa: E731
ALWAYS = {'door.turn_on', 'door.turn_off', 'door.leave', 'door.sign_out'}


@addresses.before_request
def only_when_people_sign_in():
    if not g.on and request.method != 'GET' and request.endpoint not in ALWAYS:
        return no(409, 'Nobody signs in here.')


@addresses.errorhandler(signing.Wrong)
def wrong(e):
    return access.wrong(e, 'That name and password do not belong together.' if request.endpoint in ('door.sign_in', 'door.connect') else 'Wrong PIN.' if 'pin' in _sent() else 'Wrong password.')


@addresses.errorhandler(ValueError)
def not_like_that(e):
    return no(400, str(e))


def _sent():
    sent = request.get_json(silent=True)
    return sent if isinstance(sent, dict) else {}


def look(person):
    s = people.settings(g.db, person)
    return {k: s[k] for k in LOOK}


def _digits(person):
    return g.db.execute('SELECT pin_digits FROM people WHERE id = ?', (person,)).fetchone()[0]


def tried_from(person):
    """Where wrong passwords count for someone who signed in on this device before. Not by address: somebody else
    can have the same one, and would make this device wait."""
    return f"device {g.device['id']}" if g.device and person in signing.signed_in_here(g.db, g.device) else access.where()


def _entered(person, stays, device, now, answer=None, proved=True, session=None):
    """Someone typed their password, here or at the service: this browser gets a new cookie."""
    device = device if isinstance(device, dict) else {}
    token = signing.enter(g.db, access.token(), person, stays=stays, name=device.get('name'), kind=device.get('kind'), now=now, proved=proved, session=session)
    answer = answer or jsonify({'ok': True, 'person': person, 'look': look(person)})
    access.keep_cookie(answer, token, stays or bool(g.device and g.device['stays']))
    return answer


def _with_the_service():
    """Only for who typed the right password: it does not open anything here any more."""
    return no(403, f"This is right, but here you sign in with {outside.conf(g.db)['name']}.")


def _a_way_out(child):
    """Nobody gets into a Kids look that nobody can leave: somebody from the service has neither a PIN nor a password at first."""
    if not signing.a_way_out(g.db, g.device, child):
        raise ValueError('Choose a PIN first, under Settings, You. Without one nobody gets out of the Kids look here.')


# ── At the door ──

@addresses.get('/api/door')
@level('open')
def look_at_the_door():
    """Names are only for a device that somebody signed in on."""
    known = g.on and g.device
    s = people.server_settings(g.db)
    service = outside.conf(g.db) if g.on else {'on': False}
    keeper = outside.keeper(g.db) if g.on else None
    own = lambda p: {'outside': outside.account(g.db, p) is not None, 'password': signing.has_password(g.db, p) and keeper in (None, p)} if service['on'] else {}  # noqa: E731
    fixed = people.door_look(s) if g.on else None
    return jsonify({**({'look': fixed} if fixed else {}), **({'outside': {'name': service['name'], **({'only': True} if keeper else {})}} if service['on'] else {}), **({'arrived': back} if service['on'] and (back := _arrived(service)) else {}), 'on': g.on, 'at': 'in' if g.person else 'who' if known else 'sign-in', 'shared': bool(known and g.device['shared']),
                    'always': g.device['always'] if known else None,
                    'people': [{**people.card(g.db, p), 'pin': _digits(p), **own(p)} for p in signing.opens_here(g.db, g.device)] if known else [],
                    'admin': people.card(g.db, people.first_admin(g.db))['name'] if known else ''})


@addresses.post('/api/door/sign-in')
@level('open')
def sign_in():
    sent, now = _sent(), signing.now()
    person = signing.password_ok(g.db, sent.get('name'), sent.get('password'), access.where(), now)
    if not outside.password_counts(g.db, person):
        return _with_the_service()
    return _entered(person, sent.get('stays') is True, sent.get('device'), now)


@addresses.post('/api/door/open')
@level('open')
def open_as():
    """With a PIN, or with the password, and only for who signed in on this device before. A child they look after opens with a tap."""
    sent, now = _sent(), signing.now()
    if not g.device:
        return no(401, 'Sign in first.', door='sign-in')
    person = next((p for p in signing.opens_here(g.db, g.device) if p == sent.get('person')), None)
    if person is None:
        return no(404, 'Nobody like that signed in on this device.')
    child = people.card(g.db, person)['role'] == 'child'
    if child or 'pin' in sent:
        if child:
            _a_way_out(person)
        else:
            signing.pin_ok(g.db, g.device, person, sent['pin'], now)
        signing.open_as(g.db, g.device, person, now)
        return jsonify({'ok': True, 'person': person, 'look': look(person)})
    signing.password_ok(g.db, people.card(g.db, person)['name'], sent.get('password'), tried_from(person), now)
    if not outside.password_counts(g.db, person):
        return _with_the_service()
    return _entered(person, False, g.device, now)


# ── With authentik ──

def _short(device):
    """What a device says it is. Anybody can leave this here, so it is never long."""
    return {k: device[k][:60] for k in ('name', 'kind') if isinstance(device, dict) and isinstance(device.get(k), str)}


def _arrived(service):
    """How it went at the service, for the page: that somebody is in only once."""
    token = access.away_token()
    got = trips.arrived(token, signing.now())
    if not got or 'for' in got:
        return None
    if got['what'] == 'in':
        trips.forget(token)
        return {**got, 'look': look(got['person'])} if got['person'] == g.person else None
    if got['what'] == 'first':
        same = outside.called_the_same(g.db, got['who'])
        return {'what': 'first', 'as': got['who']['username'], 'name': got['who']['name'] or got['who']['username'], 'new': service['new'], **({'same': same} if same else {})}
    return got


def _away(service, again, behind='', other=False, **more):
    """Where to go to sign in with the service, and this browser remembers that it left. `behind`: where in UnTube that began; `other`: with another account than the one that is open there."""
    here = access.here()
    at = service['address'] or here
    if at != here:  # the service knows only that one, and only there this browser remembers that it left
        return jsonify({'to': f'{at}/{behind}'})
    try:
        to, trip = oidc.begin(service, at + outside.BACK, again=again, other=other)
    except oidc.Trouble as e:
        logger.warning('Signing in with %s: %s', service['name'], e)
        return no(502, f"{service['name']} does not answer.")
    answer = jsonify({'to': to})
    access.keep_away_cookie(answer, trips.leave(access.away_token(), {**trip, 'behind': behind, **more}, signing.now()), trips.KEPT)
    return answer


@addresses.post('/api/door/away')
@level('open')
def go_away():
    """`other`: with another account than the one that is open there."""
    service, sent = outside.conf(g.db), _sent()
    if not service['on']:
        return _off()
    if g.role == 'child':
        return FOR_GROWN_UPS()
    # Somebody signed in on this device before: an open session there must not be enough for whoever holds it now.
    other = sent.get('other') is True
    return _away(service, bool(g.device) or other, other=other, stays=sent.get('stays') is True, device=_short(sent.get('device')))


@addresses.get('/signed-in')
@level('open')
def signed_in():
    """Where the service sends people back to. The page itself asks the door how it went, so that no code stays in the address."""
    answer, now, token = redirect('/', 303), signing.now(), access.away_token()
    answer.headers['Cache-Control'] = 'no-store'
    service = outside.conf(g.db)
    trip = trips.back(token, request.args.get('state'), now)
    own = trip and trip.get('for')
    if not g.on or not service['on'] and own != 'try' or g.role == 'child':
        return answer
    if own:
        arrived, answer.location = _back(service, trip, now, answer), '/' + trip['behind']
    elif trip:
        arrived = _came_back(service, trip, now, answer)
    elif g.person or trips.arrived(token, now):  # the same address again
        return answer
    else:  # another browser than the one that left, or much too late
        arrived = {'what': 'failed', 'why': 'lost'}
    access.keep_away_cookie(answer, trips.arrive(token, arrived, now), trips.KEPT)
    return answer


def _came_back(service, trip, now, answer):
    try:
        who = oidc.finish(service, trip, request.args)
    except oidc.Trouble as e:
        logger.warning('Signing in with %s: %s', service['name'], e)
        return {'what': 'down'} if e.what == 'down' else {'what': 'failed', 'why': e.what}
    role, person = outside.role_of(service, who['groups']), outside.person_of(g.db, who['issuer'], who['subject'])
    if not role:
        return {'what': 'no-access', 'as': who['username']}
    if person is None:
        return {'what': 'first', 'who': who, 'stays': trip['stays'], 'device': trip['device']}
    with schema.step(g.db):
        outside.connect(g.db, who, person, now)  # how they are called there can change
        outside.keep_role(g.db, person, role)
    _entered(person, trip['stays'], trip['device'], now, answer, proved=who['fresh'], session=who['session'])
    return {'what': 'in', 'person': person}


# ── There and back for somebody who is in ──

def _asked_there(service, trip):
    """(who came back, their role). ValueError: why it did not go, for the page."""
    try:
        who = oidc.finish(service, trip, request.args)
    except oidc.Trouble as e:
        logger.warning('Signing in with %s: %s', service['name'], e)
        raise ValueError(str(e) if trip['for'] == 'try' else f"{service['name']} does not answer." if e.what == 'down' else f"{service['name']} let you through without asking who you are. Sign out there, and try again." if e.what == 'again'
                         else 'That did not work. An admin finds the reason under Admin, System, Log.') from None
    role = outside.role_of(service, who['groups'])
    if not role and trip['for'] != 'try':
        raise ValueError(f"{who['username']} has no access to UnTube in {service['name']}.")
    return who, role


def _connected(service, trip, now, answer):
    """From now on they sign in with that account too."""
    who, role = _asked_there(service, trip)
    with schema.step(g.db):
        outside.connect(g.db, who, g.person, now)
        outside.keep_role(g.db, g.person, role)


def _proved(service, trip, now, answer):
    """They typed their password there a moment ago, so it is them."""
    (who, role), person = _asked_there(service, trip), trip['person']
    if outside.person_of(g.db, who['issuer'], who['subject']) != person:
        raise ValueError(f"You signed in there as {who['username']}, and that is another account than yours.")
    with schema.step(g.db):
        outside.connect(g.db, who, person, now)
        outside.keep_role(g.db, person, role)
    if g.person:
        signing.prove(g.db, g.device, now)
        signing.goes_on(g.db, g.device, person, who['session'])
    else:  # signing in there ended the session from before, and the message about that was here first
        _entered(person, trip['stays'], trip['device'], now, answer, session=who['session'])


def _tried(service, trip, now, answer):
    """An admin wants to see what comes back. Nothing changes."""
    who, role = _asked_there(service, trip)
    return {'as': who['username'], 'groups': who['groups'], 'role': role}


OWN = {'connect': _connected, 'prove': _proved, 'try': _tried}


def _back(service, trip, now, answer):
    """How it went, for the page where it began."""
    went = {'for': trip['for'], 'person': trip['person'], 'bad': ''}
    if g.person != trip['person'] and (g.person or trip['for'] != 'prove'):
        return {**went, 'bad': 'Somebody else had UnTube open by then.'}
    try:
        return {**went, **(OWN[trip['for']](service, trip, now, answer) or {})}
    except ValueError as e:
        return {**went, 'bad': str(e)}


def _off():
    return no(409, 'Nobody signs in here like that.')


@addresses.post('/api/me/outside')
@level('member', again=True)
def connect_me():
    """It always asks who one is there: with an open session of somebody else this would connect the wrong one."""
    service = outside.conf(g.db)
    return _away(service, True, YOU, other=True, **{'for': 'connect'}, person=g.person) if service['on'] else _off()


@addresses.post('/api/door/prove/away')
@level('member')
def prove_there():
    """`at`: the page to come back to."""
    service, at = outside.conf(g.db), _sent().get('at')
    if not service['on']:
        return _off()
    if not outside.account(g.db, g.person):
        return no(409, f"Your account here is not connected to {service['name']}.")
    behind = at if isinstance(at, str) and re.fullmatch(r'#[\w/?=&%.:~+-]{0,300}', at, re.ASCII) else ''
    return _away(service, True, behind, **{'for': 'prove'}, person=g.person, stays=bool(g.device and g.device['stays']), device=_short(g.device))


@addresses.post('/api/admin/sign-in/try')
@level('admin')
def try_it():
    """Also before it is switched on."""
    service = outside.conf(g.db)
    if not (service['issuer'] and service['client']):
        raise ValueError(outside.NOT_YET)
    try:
        oidc.check(service['issuer'])
    except oidc.Trouble as e:
        return no(502, str(e))
    return _away(service, False, '#admin/sign-in', **{'for': 'try'}, person=g.person)


@addresses.get('/api/me/outside')
@level('member')
def how_it_went():
    """Whether somebody is back from it, said once. `for`: what they went there for."""
    token = access.away_token()
    got = trips.arrived(token, signing.now()) or {}
    back = got.get('for') == request.args.get('for', 'connect') and got['person'] == g.person
    if back:
        trips.forget(token)
    return jsonify({'back': back, **({k: v for k, v in got.items() if k not in ('for', 'person')} if back else {'bad': ''})})


@addresses.delete('/api/me/outside')
@level('member', again=True)
def disconnect_me():
    if not outside.password_counts(g.db, g.person):
        raise ValueError(f"Here everybody signs in with {outside.conf(g.db)['name']}. Without it you can not get in any more.")
    if not signing.has_password(g.db, g.person):
        raise ValueError('Choose a password first. Without one you can not get in any more.')
    outside.disconnect(g.db, g.person, g.device, signing.now())
    return jsonify({'ok': True})


def _first_time():
    """(who came back for the first time, their role), or an answer that says no."""
    service, got = outside.conf(g.db), trips.arrived(access.away_token(), signing.now())
    role = got and got['what'] == 'first' and service['on'] and outside.role_of(service, got['who']['groups'])
    return (got, role) if role else (None, no(409, 'This took too long. Begin again.'))


@addresses.post('/api/door/connect')
@level('open')
def connect():
    """Who came back has a name and a password here: from now on both open the same UnTube."""
    if g.role == 'child':
        return FOR_GROWN_UPS()
    got, role = _first_time()
    if not got:
        return role
    sent, now = _sent(), signing.now()
    person = signing.password_ok(g.db, sent.get('name'), sent.get('password'), access.where(), now)
    with schema.step(g.db):
        outside.connect(g.db, got['who'], person, now)
        outside.keep_role(g.db, person, role)
    trips.forget(access.away_token())
    return _entered(person, got['stays'], got['device'], now, session=got['who']['session'])


@addresses.post('/api/door/new')
@level('open')
def somebody_new():
    if g.role == 'child':
        return FOR_GROWN_UPS()
    got, role = _first_time()
    if not got:
        return role
    if not outside.conf(g.db)['new']:
        return no(403, 'An admin has to add you first.')
    now = signing.now()
    person = outside.make(g.db, got['who'], role, now)
    trips.forget(access.away_token())
    return _entered(person, got['stays'], got['device'], now, proved=got['who']['fresh'], session=got['who']['session'])


@addresses.post('/signed-out')
@level('open')
def signed_out():
    """The service itself says that a session there is over ("back-channel logout"). Anybody can send something here; only what the service signed counts."""
    service = outside.conf(g.db)
    if not g.on or not service['on']:
        return no(404, 'Not found')
    try:
        said = oidc.over(service, request.form.get('logout_token'))
    except oidc.Trouble as e:
        if oidc.clock() >= said_no.get('until', 0):  # once a minute: the log is short, and anybody can come here
            said_no['until'] = oidc.clock() + 60
            logger.warning('Signing out from %s: %s', service['name'], e)
        return no(503 if e.what == 'down' else 400, 'This does not hold.')
    outside.over(g.db, said, signing.now())
    answer = jsonify({'ok': True})
    answer.headers['Cache-Control'] = 'no-store'
    return answer


@addresses.delete('/api/door/arrived')
@level('open')
def give_up():
    trips.forget(access.away_token())
    return jsonify({'ok': True})


@addresses.put('/api/door/always')
@level('member')
def always():
    """This device opens by itself for one child that who asks looks after; null: not any more."""
    child = _sent().get('person')
    if not g.device or child is not None and child not in kids.children_of(g.db, g.person):
        return no(404, 'Not found')
    if child is not None:
        _a_way_out(child)
    signing.always(g.db, g.device, child)
    return jsonify({'ok': True})


@addresses.post('/api/door/leave')
@level('open')
def leave():
    if g.role == 'child':
        return FOR_GROWN_UPS()
    if g.device:
        signing.leave(g.db, g.device)
    return jsonify({'ok': True, 'at': 'who' if g.device else 'sign-in'})


@addresses.post('/api/door/sign-out')
@level('open')
def sign_out():
    if g.role == 'child':
        return FOR_GROWN_UPS()
    if g.device and not g.person:
        return no(401, 'Sign in first.', door='who')
    return access.sign_out()


@addresses.post('/api/door/prove')
@level('member')
def prove():
    now = signing.now()
    signing.password_ok(g.db, people.card(g.db, g.person)['name'], _sent().get('password'), tried_from(g.person), now)
    if not outside.password_counts(g.db, g.person) and outside.account(g.db, g.person):
        return _with_the_service()
    if g.device:
        signing.prove(g.db, g.device, now)
    return jsonify({'ok': True})


# ── Turning it on and off ──

def _messages_through(ntfy_url):
    """The server where everybody gets their messages: the one that is used already."""
    return messages.origin(ntfy_url) or 'https://ntfy.sh'


@addresses.post('/api/several')
@level('admin')
def turn_on():
    """The first admin gets a name and a password, and this browser is signed in. Every other one has to."""
    if g.on:
        return no(409, 'People sign in here already.')
    if g.elsewhere:  # its orders would be refused from then on, also the one to turn it off
        return no(403, access.UNKNOWN)
    sent, now, person = _sent(), signing.now(), g.person
    with schema.step(g.db):
        people.rename(g.db, person, sent.get('name'))
        signing.set_password(g.db, person, sent.get('password'), now)
        mine = people.settings(g.db, person)
        people.save_settings(g.db, person, {**mine, 'ntfy_server': _messages_through(mine['ntfy_url'])})
        access.turn(g.db, True)
        return _entered(person, True, sent.get('device'), now)


@addresses.delete('/api/several')
@level('admin')
def turn_off():
    if len(people.everyone(g.db)) > 1:
        return no(409, 'Remove the other people first.')
    with schema.step(g.db):
        signing.forget_all(g.db)
        messages.turn(g.db, g.person, False)
        people.save_settings(g.db, g.person, {**people.settings(g.db, g.person), 'ntfy_server': '', 'bin_days': 0, 'highest_quality': ''})
        people.change(g.db, g.person, space_gb=0, quality='')  # no page shows any of these to who is alone
        outside.only_one(g.db, None)
        access.turn(g.db, False)
    answer = jsonify({'ok': True})
    access.drop_cookie(answer)
    return answer
