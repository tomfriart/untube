"""Addresses of what belongs to who asks: name and picture, PIN and password, devices, space, and all of it in one file."""
import hashlib
import json
import time
from datetime import datetime

from flask import Blueprint, Response, abort, g, jsonify, request, send_file

import access
import asking
import faces
import filmlist
import films
import kids
import library
import messages
import outside
import people
import schema
import signing
import takeout
from access import level, no

addresses = Blueprint('mine', __name__)


@addresses.before_request
def only_when_people_sign_in():
    if not g.on and request.method != 'GET':
        return no(409, 'Nobody signs in here.')


@addresses.errorhandler(ValueError)
def not_like_that(e):
    return no(400, str(e))


def _sent():
    sent = request.get_json(silent=True)
    return sent if isinstance(sent, dict) else {}


# ── Who I am ──

def _there():
    """Who I am at the service that people can sign in with; nothing while there is none."""
    service = outside.conf(g.db)
    if not (g.on and service['on']) or g.role == 'child':
        return {}
    is_ = outside.account(g.db, g.person)
    return {'outside': {'name': service['name'], 'as': is_ and is_['name'], 'since': is_ and is_['since'], **({} if outside.password_counts(g.db, g.person) else {'only': True})}}


def _about_me():
    row, most = g.db.execute('SELECT asks, password_at, pin_digits FROM people WHERE id = ?', (g.person,)).fetchone(), signing.idle_minutes(g.db)
    return {**people.card(g.db, g.person), **_there(), 'pin': row['pin_digits'], 'asks': bool(row['asks']), 'password_at': row['password_at'], 'shared': bool(g.device and g.device['shared']), 'always': g.device and g.device['always'],
            'may_look': people.may_look_after(g.db, g.person), 'idle': most['who'], 'language': (kids.of(g.db, g.person) if g.role == 'child' else people.settings(g.db, g.person))['language'], **({} if g.role == 'child' else {'again': most['password']}),
            **({'films': True, 'shelves': filmlist.places(g.db)} if people.sees_films(g.db, g.person) and films.there() else {}),
            'others': [] if g.role == 'child' else [people.card(g.db, p) for p in people.everyone(g.db) if p != g.person],
            'children': [people.card(g.db, p) for p in kids.children_of(g.db, g.person)]}


def signature():
    """A short text that differs when what `/api/me` answers did."""
    return hashlib.blake2b(json.dumps(_about_me()).encode(), digest_size=8).hexdigest()


@addresses.get('/api/me')
@level('child')
def me():
    return jsonify(_about_me())


@addresses.put('/api/me')
@level('member')
def change_me():
    """Any of name, shape, tint, and whether this device asks who is watching."""
    sent = _sent()
    with schema.step(g.db):
        if 'name' in sent:
            people.rename(g.db, g.person, sent['name'])
        if 'shape' in sent or 'tint' in sent:
            now = people.card(g.db, g.person)
            people.draw(g.db, g.person, sent.get('shape', now['shape']), sent.get('tint', now['tint']))
        if 'shared' in sent:
            if not g.device:
                raise ValueError('This is no device.')
            g.device.update(signing.share(g.db, g.device, g.person, bool(sent['shared'])))
    return jsonify(_about_me())


@addresses.put('/api/me/pin')
@level('member')
def my_pin():
    if not access.sure() and not signing.may_have_a_first_pin(g.db, g.person, signing.now()):
        return access.ask_again()
    signing.set_pin(g.db, g.person, _sent().get('pin'))
    return jsonify({'ok': True, 'pin': _about_me()['pin']})


@addresses.put('/api/me/password')
@level('member', again=True)
def my_password():
    signing.set_password(g.db, g.person, _sent().get('password'), signing.now(), but=g.device)
    return jsonify({'ok': True})


# ── A photo ──

def _photo(number):
    with schema.step(g.db):
        g.db.execute('UPDATE people SET photo = ? WHERE id = ?', (number, g.person))
    return jsonify(_about_me())


@addresses.put('/api/me/photo')
@level('member')
def my_photo():
    """Each gets a number that was never there before, so no browser goes on showing the old one."""
    sent = request.files.get('file')
    data = sent.read(faces.MOST + 1) if sent else b''
    if len(data) > faces.MOST:
        return no(413, 'Choose a picture of at most 10 MB.')
    access.server.own(faces.keep(access.server.data(), g.person, data))
    return _photo(max(people.card(g.db, g.person)['photo'] + 1, time.time_ns() // 1_000_000))


@addresses.delete('/api/me/photo')
@level('member')
def no_photo():
    faces.drop(access.server.data(), g.person)
    return _photo(0)


@addresses.get('/api/people/<int:person>/face')
@level('open')
def face(person):
    """For everybody who is signed in, and at the door of a device where that person signed in."""
    known = g.person or g.device and g.db.execute('SELECT 1 FROM signins WHERE device = ? AND person = ?', (g.device['id'], person)).fetchone()
    there = known and g.db.execute('SELECT 1 FROM people WHERE id = ? AND photo > 0', (person,)).fetchone()
    path = there and faces.find(access.server.data(), person)
    if not path:
        abort(404)
    answer = send_file(path, mimetype='image/jpeg')
    answer.headers['Cache-Control'] = 'private, max-age=31536000, immutable'  # its number is in the address
    return answer


# ── My devices ──

@addresses.get('/api/me/devices')
@level('member')
def my_devices():
    return jsonify([{**d, 'shared': bool(d['shared']), 'this': bool(g.device and d['id'] == g.device['id'])} for d in signing.devices(g.db, g.person)])


@addresses.delete('/api/me/devices/<int:device>')
@level('member')
def sign_out_there(device):
    there = next((d for d in signing.devices(g.db, g.person) if d['id'] == device), None)
    if not there:
        return no(404, 'You are not signed in there any more.')
    if g.device and device == g.device['id']:
        return access.sign_out()
    signing.sign_out(g.db, there, g.person)
    return jsonify({'ok': True})


# ── What I have ──

@addresses.get('/api/me/space')
@level('member')
def my_space():
    return jsonify({**library.room(g.db, g.person), 'videos': library.biggest(g.db, g.person, 50)})


@addresses.get('/api/me/data')
@level('member')
def my_data():
    return Response(json.dumps(takeout.of(g.db, g.person), indent=2, ensure_ascii=False), mimetype='application/json',
                    headers={'Content-Disposition': f'attachment; filename=untube-{datetime.now():%Y-%m-%d}.json'})


# ── Messages on my phone ──

@addresses.get('/api/me/messages')
@level('member')
def my_messages():
    return jsonify({**messages.about(g.db, g.person), 'missed': messages.missed(g.db, g.person, own=True)})


@addresses.put('/api/me/messages')
@level('member')
def turn_messages():
    if _sent().get('on') and not messages.about(g.db, g.person)['server']:
        return no(409, 'An admin has to choose a server for messages first.')
    messages.turn(g.db, g.person, bool(_sent().get('on')))
    return my_messages()


@addresses.post('/api/me/messages')
@level('member')
def try_messages():
    result = messages.try_it(g.db, g.person)
    if not result:
        return no(409, 'Turn it on first.')
    return jsonify({'ok': True}) if result == 'ok' else no(502, result)


@addresses.get('/api/me/requests')
@level('member')
def asked():
    return jsonify(asking.mine(g.db, g.person))
