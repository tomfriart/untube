"""Addresses of the door: who is here, signing in and out, PINs, and turning all of it on and off."""
from urllib.parse import urlsplit

from flask import Blueprint, g, jsonify, request

import access
import kids
import messages
import people
import schema
import signing
from access import level, no

addresses = Blueprint('door', __name__)
# What the page needs to start in someone's own look.
LOOK = ('theme', 'accent', 'accent_custom', 'skin', 'glass_tint', 'glass_colours', 'glass_strength', 'dot_accent', 'dot_mono', 'expressive_colours', 'dot_colours')
FOR_GROWN_UPS = lambda: no(403, 'A grown-up has to do this.', kids=True)  # noqa: E731
ALWAYS = {'door.turn_on', 'door.turn_off', 'door.leave', 'door.sign_out'}


@addresses.before_request
def only_when_people_sign_in():
    if not g.on and request.method != 'GET' and request.endpoint not in ALWAYS:
        return no(409, 'Nobody signs in here.')


@addresses.errorhandler(signing.Wrong)
def wrong(e):
    return access.wrong(e, 'That name and password do not belong together.' if request.endpoint == 'door.sign_in' else 'Wrong PIN.' if 'pin' in _sent() else 'Wrong password.')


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


def _entered(person, stays, device, now):
    """Someone typed their password: this browser gets a new cookie."""
    device = device if isinstance(device, dict) else {}
    token = signing.enter(g.db, access.token(), person, stays=stays, name=device.get('name'), kind=device.get('kind'), now=now)
    answer = jsonify({'ok': True, 'person': person, 'look': look(person)})
    access.keep_cookie(answer, token, stays or bool(g.device and g.device['stays']))
    return answer


# ── At the door ──

@addresses.get('/api/door')
@level('open')
def look_at_the_door():
    """Names are only for a device that somebody signed in on."""
    known = g.on and g.device
    s = people.server_settings(g.db)
    fixed = {k: s['door_' + k] for k in ('skin', 'theme', 'accent')} if g.on and s['door_skin'] else None
    return jsonify({**({'look': fixed} if fixed else {}), 'on': g.on, 'at': 'in' if g.person else 'who' if known else 'sign-in', 'shared': bool(known and g.device['shared']),
                    'always': g.device['always'] if known else None,
                    'people': [{**people.card(g.db, p), 'pin': _digits(p)} for p in signing.opens_here(g.db, g.device)] if known else [],
                    'admin': people.card(g.db, people.first_admin(g.db))['name'] if known else ''})


@addresses.post('/api/door/sign-in')
@level('open')
def sign_in():
    sent, now = _sent(), signing.now()
    person = signing.password_ok(g.db, sent.get('name'), sent.get('password'), access.where(), now)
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
        if not child:
            signing.pin_ok(g.db, g.device, person, sent['pin'], now)
        signing.open_as(g.db, g.device, person, now)
        return jsonify({'ok': True, 'person': person, 'look': look(person)})
    signing.password_ok(g.db, people.card(g.db, person)['name'], sent.get('password'), tried_from(person), now)
    return _entered(person, False, g.device, now)


@addresses.put('/api/door/always')
@level('member')
def always():
    """This device opens by itself for one child that who asks looks after; null: not any more."""
    child = _sent().get('person')
    if not g.device or child is not None and child not in kids.children_of(g.db, g.person):
        return no(404, 'Not found')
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
    if g.device:
        signing.prove(g.db, g.device, now)
    return jsonify({'ok': True})


# ── Turning it on and off ──

def _messages_through(ntfy_url):
    """The server where everybody gets their messages: the one that is used already."""
    try:
        at = urlsplit(ntfy_url)
        host = at.netloc.rpartition('@')[2]
        return f'{at.scheme}://{host}' if at.scheme in ('http', 'https') and host else 'https://ntfy.sh'
    except ValueError:
        return 'https://ntfy.sh'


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
        access.turn(g.db, False)
    answer = jsonify({'ok': True})
    access.drop_cookie(answer)
    return answer
