"""Addresses for a child, and for who looks after one.

Those of a child start with /api/kids and are about nobody but the child that
has it open. Those with /api/children are for a grown-up, about one child.
"""
import json
import logging
import math
import time
from datetime import datetime, timedelta, timezone

from flask import Blueprint, abort, g, jsonify, request, send_file

import access
import checking
import door
import downloads
import faces
import filmkids
import filmrows
import films
import following
import games
import helpers
import kids
import library
import messages
import people
import presents
import schema
import searching
import shelves
import signing
import wishes
from access import asks, level, no, server

addresses = Blueprint('children', __name__)
logger = logging.getLogger(__name__)


@addresses.errorhandler(ValueError)
def not_like_that(e):
    return no(400, str(e))


@addresses.errorhandler(LookupError)
def not_there(e):
    return no(404, 'Not found')


@addresses.errorhandler(signing.Wrong)
def wrong(e):
    return access.wrong(e, 'Wrong PIN.' if 'pin' in _sent() else 'Wrong password.')


def _sent():
    sent = request.get_json(silent=True)
    return sent if isinstance(sent, dict) else {}


# ── For a child ──

def _child():
    """Who asks, when that is a child."""
    if g.role != 'child':
        abort(no(404, 'Not found'))
    return g.person


def _sign(child, now, asks=None):
    asks = asks or wishes.how(g.db, child, now)
    return '-'.join([kids.sign(g.db, child, now), asks['time'], *asks['subjects'], *asks['words']])


def _comes(child):
    """What somebody sent and is still being downloaded: how many, how far, and who from. Not which: only once it is there one knows whether it is for 18 and over."""
    sent = dict(g.db.execute("SELECT video, sent_by FROM library WHERE person = ? AND state = 'wanted' AND sent_at != ''", (child,)).fetchall())
    far = [d for d in server.coming(child) if d['id'] in sent] if sent else []
    runs = any(d['status'] not in ('queued', 'waiting') for d in far) # one that just started is at 1: then the device asks more often
    return {'videos': len(far), 'progress': max(int(runs), round(sum(d['progress'] for d in far) / len(far))), 'from': [people.card(g.db, p)['name'] for p in sorted({p for p in sent.values() if p})]} if far else None


@addresses.get('/api/kids')
@level('child')
def hill():
    child, now = _child(), kids.now()
    s, asks = kids.of(g.db, child), wishes.how(g.db, child, now)
    return jsonify({'who': people.card(g.db, child), **{k: s[k] for k in ('language', 'look', 'aloud')}, 'time': kids.time(g.db, child, now), 'sign': _sign(child, now, asks), 'coming': _comes(child), 'present': presents.how(g.db, child, now), 'games': games.how(g.db, child, now),
                    'asks': asks, 'guardians': [people.card(g.db, p)['name'] for p in kids.guardians(g.db, child)], 'called': {people.card(g.db, p)['name']: word for p, word in kids.called(g.db, child).items()}, 'stays': kids.stays(g.db, child, now), 'channels': kids.channels(g.db, child), 'videos': kids.cards(g.db, child, now),
                    'leave': {'pin': bool(signing.leave_pins(g.db, g.device, child)), 'people': [{k: people.card(g.db, p)[k] for k in ('id', 'name')} for p in _grown_ups() if signing.has_password(g.db, p)]}})


@addresses.get('/api/kids/videos')
@level('child')
def some():
    """Of one channel, only the favourites, what a word finds, or what comes after so many."""
    asked = request.args
    return jsonify(kids.cards(g.db, _child(), kids.now(), asked.get('channel'), bool(asked.get('stars')), q=asked.get('q', ''), only=asked.get('only', ''), start=asked.get('start', 0, int)))


def _done(child):
    return jsonify({'ok': True, 'sign': _sign(child, kids.now())})


@addresses.post('/api/kids/present')
@level('child')
def open_present():
    """Returns what came out of it, as it stands on the hill now."""
    child, now = _child(), kids.now()
    out = set(presents.open_now(g.db, child, now))
    return jsonify({'films': [c for c in kids.cards(g.db, child, now) if c['id'] in out], 'sign': _sign(child, now)})


@addresses.route('/api/kids/videos/<vid>/star', methods=['PUT', 'DELETE'])
@level('child')
def star(vid):
    child = _child()
    kids.star(g.db, child, vid, request.method == 'PUT')
    return _done(child)


@addresses.put('/api/kids/me')
@level('child')
def own_figure():
    child, sent = _child(), _sent()
    people.draw(g.db, child, sent.get('shape'), sent.get('tint'), sent.get('wears') or 'none' if 'wears' in sent else None)
    return _done(child)


@addresses.post('/api/kids/ask')
@level('child')
def ask():
    """For more time, or for something to see. The same again changes nothing."""
    child, sent, now = _child(), _sent(), kids.now()
    if sent.get('time') is True:
        try:
            kind, new = 'time', wishes.ask_time(g.db, child, now)
        except ValueError as e:
            return no(409, str(e))
    elif 'words' in sent:
        kind, new = 'words', wishes.ask_words(g.db, child, sent['words'])
    else:
        kind, new = 'subject', wishes.ask_subject(g.db, child, sent.get('subject'))
    if new:
        messages.wish(g.db, child, kind, new if kind == 'time' else None)
    asks = wishes.how(g.db, child, now)
    return jsonify({'asks': asks, 'sign': _sign(child, now, asks)})


def _number(sent, name):
    n = sent.get(name, 0)
    if isinstance(n, bool) or not isinstance(n, (int, float)) or not math.isfinite(n):
        raise ValueError(f'{name} is a number.')
    return n


def _how_it_is(child, vid, now):
    return {'time': kids.time(g.db, child, now), 'goes_on': kids.may_play(g.db, child, vid, now), 'sign': _sign(child, now), 'coming': _comes(child), 'present': presents.how(g.db, child, now), 'games': games.how(g.db, child, now)}


@addresses.get('/api/kids/now')
@level('child')
def how_it_is():
    """One small request that says how much time is left, and whether something changed."""
    return jsonify(_how_it_is(_child(), request.args.get('video', ''), kids.now()))


@addresses.post('/api/kids/playing')
@level('child')
def playing():
    """How far a video is, and for how many seconds it played since the last time."""
    child, sent, now = _child(), _sent(), kids.now()
    place, seconds = _number(sent, 'time'), _number(sent, 'seconds')
    time = kids.played(g.db, child, sent.get('video'), place, seconds, now, _number(sent, 'duration'))
    if not time['left'] and (new := wishes.ask_end(g.db, child, now)):
        messages.wish(g.db, child, 'film', new)
    return jsonify(_how_it_is(child, sent.get('video'), now))


def _plays():
    """The child that asks, when it has games."""
    child = _child()
    if not kids.of(g.db, child)['games']:
        abort(no(404, 'Not found'))
    return child


@addresses.post('/api/kids/games/playing')
@level('child')
def playing_a_game():
    """For how many seconds it played since the last time, and what."""
    child, now, sent = _plays(), kids.now(), _sent()
    if not isinstance(game := sent.get('game', ''), str):
        raise ValueError('Which game?')
    kids.played_a_game(g.db, child, _number(sent, 'seconds'), now, game)
    return jsonify(_how_it_is(child, '', now))


@addresses.post('/api/kids/games/signs')
@level('child')
def letters_and_numbers():
    """`signs`: [[a letter or number, 'know' or 'write', whether it was right at once], …]"""
    games.note(g.db, _plays(), _sent().get('signs'), kids.now())
    return jsonify({'ok': True})


@addresses.get('/api/kids/games/saved')
@level('child')
def saved_games():
    """Where it left its games."""
    return jsonify({'saved': games.saved(g.db, _plays())})


@addresses.put('/api/kids/games/<game>/saved')
@level('child')
def save_a_game(game):
    """`level`, and `state`: whatever the device needs to go on there."""
    child, sent = _plays(), _sent()
    games.save(g.db, child, game, sent.get('level'), sent.get('state'))
    return jsonify({'ok': True})


@addresses.delete('/api/kids/games/<game>/saved')
@level('child')
def forget_a_game(game):
    games.forget(g.db, _plays(), game)
    return jsonify({'ok': True})


@addresses.post('/api/kids/games/<game>')
@level('child')
def finished_a_level(game):
    child, n = _plays(), _sent().get('level')
    if type(n) is not int:
        raise ValueError('Which level?')
    now = kids.now()
    games.finished(g.db, child, game, n, now)
    return jsonify({'games': games.how(g.db, child, now)})


def _drawings(child, at):
    return {'drawings': [{**d, 'picture': f"{at}/{d['id']}/picture"} for d in games.drawings(g.db, child)]}


@addresses.get('/api/kids/drawings')
@level('child')
def own_drawings():
    return jsonify(_drawings(_plays(), '/api/kids/drawings'))


@addresses.post('/api/kids/drawings')
@level('child')
def hang_a_drawing():
    """It hangs with the others. The oldest goes when there are too many."""
    child, sent = _plays(), request.files.get('file')
    data = sent.read(faces.MOST + 1) if sent else b''
    if len(data) > faces.MOST:
        return no(413, 'This drawing is too big.')
    with schema.step(g.db):  # without its picture there is no drawing
        server.own(faces.keep(server.data(), games.name_of_file(games.draw(g.db, child)), data, *DRAWING))
        gone = [d['id'] for d in games.drawings(g.db, child)[games.HANG:]]
        for n in gone:
            games.take_down(g.db, child, n)
    for n in gone:
        faces.drop(server.data(), games.name_of_file(n))
    return jsonify(_drawings(child, '/api/kids/drawings'))


DRAWING = 1200, 900  # as big as one is kept


def _drawing(child, n):
    path = any(d['id'] == n for d in games.drawings(g.db, child)) and faces.find(server.data(), games.name_of_file(n))
    if not path:
        return no(404, 'Not found')
    answer = send_file(path, mimetype='image/jpeg')
    answer.headers['Cache-Control'] = 'private, max-age=31536000, immutable'  # one never changes
    return answer


@addresses.get('/api/kids/drawings/<int:n>/picture')
@level('child')
def own_drawing(n):
    return _drawing(_child(), n)


@addresses.get('/api/kids/videos/<vid>/picture')
@level('child')
def picture_of_a_video(vid):
    if not kids.theirs(g.db, _child(), vid):
        return no(404, 'Not found')
    return server.picture(vid, to_child=True)


@addresses.get('/api/kids/films/<int:n>/picture')
@level('child')
def picture_of_a_film(n):
    return films.picture_of(n) if n in filmkids.given(g.db, _child()) else no(404, 'Not found')


@addresses.get('/api/kids/episodes/<i>/picture')
@level('child')
def picture_of_an_episode(i):
    v = filmkids.theirs(g.db, _child(), i)
    return films.frame(v) if v else no(404, 'Not found')


@addresses.get('/api/kids/channels/<cid>/picture')
@level('child')
def picture_of_a_channel(cid):
    if cid.startswith(shelves.OWN) and cid[len(shelves.OWN):].isdecimal():
        return _own_picture(_child(), int(cid[len(shelves.OWN):]))
    ch = following.channel(g.db, _child(), cid)
    if not ch or not ch['thumbnail']:
        return no(404, 'Not found')
    return server.remote_picture(ch['thumbnail'])


def _grown_ups():
    return [p for p in signing.signed_in_here(g.db, g.device) if people.card(g.db, p)['role'] != 'child']


@addresses.post('/api/kids/leave')
@level('child')
def leave():
    """A grown-up opens the way out, with their own PIN or password, or with the PIN to leave: to who is watching, never into an UnTube."""
    child, sent, now, grown = _child(), _sent(), signing.now(), _grown_ups()
    if 'pin' in sent:
        signing.leave_ok(g.db, g.device, child, sent['pin'], now)
    else:
        person = next((p for p in grown if p == sent.get('person')), None)
        if person is None:
            return no(404, 'Nobody like that signed in on this device.')
        signing.password_ok(g.db, people.card(g.db, person)['name'], sent.get('password'), door.tried_from(person), now)
    signing.leave(g.db, g.device)
    return jsonify({'ok': True, 'at': 'who'})


# ── For who looks after one ──

def _mine(child):
    if not kids.looks_after(g.db, g.person, child):
        abort(no(404, 'Not found'))


def _about(child):
    return jsonify(_all_about(child))


def _all_about(child):
    now, called = kids.now(), kids.called(g.db, child)
    return {**people.card(g.db, child), **kids.of(g.db, child), 'time': kids.time(g.db, child, now), 'space': library.room(g.db, child),
                    'guardians': [{**people.card(g.db, p), 'called': called.get(p, '')} for p in kids.guardians(g.db, child)], 'could': [people.card(g.db, p) for p in _could(child)],
                    'channels': _channels(child), 'own': shelves.all_of(g.db, child), 'wishes': wishes.waiting(g.db, g.person, now, child), 'singles': len(_singles(child)), 'present': presents.waiting(g.db, child), 'films': {'given': len(filmkids.given(g.db, child))} if people.sees_films(g.db, g.person) and films.there() else None,
                    'play': {'played': kids.in_games(g.db, child, now), 'left': kids.to_play(g.db, child, now), 'more': kids.for_games(g.db, child, now), 'games': games.all_of(g.db, child), 'drawings': len(games.drawings(g.db, child))}}


def _could(child):
    """Who may look after it and does not."""
    do = kids.guardians(g.db, child)
    return [p for p in people.everyone(g.db) if p not in do and people.may_look_after(g.db, p)]


def _channels(child):
    """The channels of who asks, and what the child has besides."""
    n = {p: dict(g.db.execute("SELECT channel, COUNT(*) FROM library WHERE person = ? AND state = 'active' GROUP BY channel", (p,)).fetchall()) for p in (g.person, child)}
    given, first, only = {c['id']: c for c in following.channels(g.db, child)}, kids.looks_first(g.db, child), kids.picks(g.db, child)
    all_ = {**{c['id']: c for c in following.channels(g.db, g.person)}, **given}
    return [{'id': cid, 'name': c['name'], 'thumbnail': c['thumbnail'], 'how': 'no' if cid not in given else 'only' if cid in only else 'first' if cid in first else 'all', 'videos': n[child if cid in given else g.person].get(cid, 0),
             **({k: c[k] for k in OPTIONS} if cid in given else {})} for cid, c in all_.items() if cid != 'uncategorized']


@addresses.post('/api/children')
@level('member')
def add():
    """Another child, for who may look after children. It has the space that somebody new gets."""
    if not people.may_look_after(g.db, g.person):
        return no(403, 'An admin says who may add a Kids profile.')
    sent = _sent()
    with schema.step(g.db):
        child = people.create(g.db, sent.get('name'), 'child', space_gb=people.server_settings(g.db)['space_new'])
        kids.add(g.db, child, g.person, sent.get('language'))
    return jsonify({'person': child, 'name': people.card(g.db, child)['name']})


@addresses.put('/api/children/<int:child>/guardians')
@level('member')
def looked_after_by(child):
    """Everybody who looks after a child can say who does, also that it is not them any more."""
    _mine(child)
    who = _sent().get('people')
    if not isinstance(who, list) or any(type(p) is not int for p in who):
        raise ValueError('Choose who looks after the child.')
    kids.looked_after_by(g.db, child, set(who))
    signing.settle(g.db)
    return _about(child) if g.person in who else jsonify({'mine': False})


@addresses.put('/api/children/<int:child>/guardians/<int:person>')
@level('member')
def calls(child, person):
    """What the child calls somebody who looks after it."""
    _mine(child)
    if not kids.looks_after(g.db, person, child):
        abort(no(404, 'Not found'))
    kids.calls(g.db, child, person, _sent().get('called'))
    return _about(child)


@addresses.get('/api/children/<int:child>')
@level('member')
def one(child):
    _mine(child)
    return _about(child)


@addresses.put('/api/children/<int:child>')
@level('member')
def change(child):
    """Any of the minutes, the hours, finishing the last video, the language, reading aloud, and how it is with games."""
    _mine(child)
    kids.change(g.db, child, **_sent())
    return _about(child)


@addresses.post('/api/children/<int:child>/present')
@level('member')
def show_present(child):
    """What is in the present stands on the hill now, without opening it."""
    _mine(child)
    library.unwrap(g.db, child)
    return _about(child)


@addresses.post('/api/children/<int:child>/more')
@level('member')
def more(child):
    _mine(child)
    kids.more(g.db, child, _sent().get('minutes'), kids.now())
    wishes.settled(g.db, child, g.person, 'more', _sent().get('minutes'))
    return _about(child)


@addresses.post('/api/children/<int:child>/reset')
@level('member')
def reset(child):
    """All minutes of today are there again."""
    _mine(child)
    kids.reset(g.db, child, kids.now())
    wishes.settled(g.db, child, g.person, 'more')
    return _about(child)


@addresses.post('/api/children/<int:child>/stop')
@level('member')
def stop(child):
    _mine(child)
    kids.stop(g.db, child, kids.now())
    wishes.settled(g.db, child, g.person, 'no')
    return _about(child)


@addresses.put('/api/children/<int:child>/pin')
@level('member')
def leave_pin(child):
    _mine(child)
    signing.set_leave_pin(g.db, child, _sent().get('pin'))
    return _about(child)


ASKS_FIRST = 'New videos ask an admin first.'
NO_ANSWER = 'YouTube does not answer. Try again in a moment.'
OWN = ('notify', 'in_feed', 'playback_speed', 'download_mode')  # wishes for a channel that a child does not take over
OPTIONS = ('keep_last_n', 'max_storage_gb', 'skip_shorts')  # what is set for a channel of a child


@addresses.put('/api/children/<int:child>/channels/<cid>')
@level('member')
def give(child, cid):
    """'all': the child gets what who asks has of this channel, and what comes. What they threw away does not come.
    'first': only `videos` of it, and what comes waits until somebody looked at it.
    'only': what somebody picks, and nothing comes by itself. What it had stays."""
    _mine(child)
    sent = _sent()
    how, picked = sent.get('how', 'all'), _picked(sent) if 'videos' in sent else None
    if how not in ('all', 'first', 'only'):
        raise ValueError('There is no such way.')
    if not _known_here(child, cid):
        return no(404, 'Not found')
    wish, gone = following.channel(g.db, g.person, cid), []
    with schema.step(g.db):
        new = wish and following.follow(g.db, child, {'id': cid, 'enabled': wish['enabled']})
        if new:
            longest = wish['max_video_duration'] if wish['max_video_duration'] is not None else people.settings(g.db, g.person)['max_video_duration']
            following.change(g.db, child, cid, {**{k: wish[k] for k in following.WISHES if k not in OWN}, 'max_video_duration': longest})
        kids.only_picked(g.db, child, cid, how == 'only')
        if how != 'only':
            kids.look_first(g.db, child, cid, how == 'first')
        has, mine = library.states(g.db, child), library.states(g.db, g.person, cid)
        if how == 'all':
            library.take(g.db, child, cid, [vid for vid, state in mine.items() if state == 'active' and vid not in has])
        elif how == 'first' and (new or picked is not None):
            gone = _exactly(child, cid, picked or ())
        for vid, state in mine.items():
            if state not in ('active', 'wanted'):
                library.skip(g.db, child, vid, cid, 'not in the list it came from')
    if gone:
        server.tidy(gone)
    return _about(child)


@addresses.post('/api/children/<int:child>/channels')
@level('member')
def give_one_of_its_own(child):
    """A channel of YouTube that only the child has, of which somebody picks the videos. One that it has already stays as it is."""
    _mine(child)
    url = _sent().get('url')
    if not isinstance(url, str) or not url.strip():
        raise ValueError('Which channel?')
    if asks():
        return no(409, ASKS_FIRST)
    try:
        found = server.channel(url.strip()[:300])
    except helpers.NoAnswer:
        return no(502, NO_ANSWER)
    if not found:
        return no(400, 'There is no such channel on YouTube.')
    with schema.step(g.db):
        if following.follow(g.db, child, found):
            kids.only_picked(g.db, child, found['id'], True)
    return jsonify({'channel': found['id'], 'child': _about(child).get_json()})


def _their_channel(child, cid):
    """A channel that the child has. LookupError: it has not."""
    _mine(child)
    ch = cid != 'uncategorized' and following.channel(g.db, child, cid)
    if not ch:
        raise LookupError(cid)
    return ch


@addresses.get('/api/children/<int:child>/channels/<cid>/browse')
@level('member')
def browse(child, cid):
    """Everything a channel has on YouTube, and what the child has of it."""
    ch = _their_channel(child, cid)
    most, start = request.args.get('max', 100, type=int), request.args.get('from', 0, type=int)
    found = server.browse(ch, ' '.join(request.args.get('q', '').split())[:100], max(1, min(200, most)), max(0, start), 'shorts' in request.args)
    if found is None:
        return no(502, NO_ANSWER)
    has = {r['video']: r for r in g.db.execute(f"SELECT video, state, channel FROM library WHERE person = ? AND state IN {_HAS[:-1]}, 'wanted')", (child,))}

    def status(vid):
        line = has.get(vid)
        return 'available' if not line else 'single' if line['channel'] == 'uncategorized' else {'active': 'downloaded', 'waiting': 'waiting', 'wanted': 'downloading'}[line['state']]
    return jsonify(_to_watch([{**v, 'status': status(v['id'])} for v in found]))


@addresses.post('/api/children/<int:child>/channels/<cid>/picked')
@level('member')
def pick_some(child, cid):
    """More videos of a channel: those that are in the list of who asks at once, the others once they are downloaded."""
    _their_channel(child, cid)
    videos, longest = _sent().get('videos'), _longest()
    if not isinstance(videos, list) or not 0 < len(videos) <= 200 or not all(isinstance(v, dict) and isinstance(v.get('id'), str) for v in videos):
        raise ValueError('Which videos?')
    has, mine = library.states(g.db, child), library.states(g.db, g.person)
    here = {v['id'] for v in videos if mine.get(v['id']) == 'active' or has.get(v['id']) in library.KEEPS}
    far = [v for v in videos if v['id'] not in here]
    if not all(searching.IS_AN_ID.fullmatch(v['id']) for v in far):
        raise ValueError('Which videos?')
    if far and asks():
        return no(409, ASKS_FIRST)
    done = {'given': 0, 'coming': 0, 'too_long': 0}
    with schema.step(g.db):
        following.change(g.db, child, cid, {'max_video_duration': longest})
        for v in videos:
            vid, line = v['id'], library.line(g.db, child, v['id'])
            if line and line['state'] in library.KEEPS:
                done['given'] += library.under(g.db, child, vid, cid)
            elif vid in here:
                library.take(g.db, child, cid, [vid], looked=True)
                library.show(g.db, child, vid)  # whoever picks a video for 18 and over has decided about it
                done['given'] += 1
            else:
                stub = _stub(v)
                if checking.refusal(stub, {'id': 'uncategorized', 'max_video_duration': longest}, {}):
                    done['too_long'] += 1
                    continue
                now = downloads.want(g.db, child, _wanted(vid, stub), cid, downloads.BY_HAND)
                done['given' if now == 'active' else 'coming'] += 1
    if done['coming']:
        server.wake()
    return jsonify(done)


def _stub(sent):
    """What is known of a video that is not here: as it was found, or else YouTube is asked."""
    title, seconds = sent.get('title'), sent.get('duration')
    if isinstance(title, str) and title.strip():
        if type(seconds) is int and seconds > 0:
            return {'title': title.strip()[:300], 'duration': seconds}
        if sent.get('short') is True:  # YouTube does not say how long those are; the download looks once more
            return {'title': title.strip()[:300], 'duration': 0, 'short': True}
    return server.stub(sent.get('id') or sent.get('video'))


def _wanted(vid, stub):
    return {**stub, 'id': vid, 'url': f"https://www.youtube.com/{'shorts/' if stub.get('short') else 'watch?v='}{vid}", 'thumbnail': searching.picture(vid)}


def _known_here(child, cid):
    """Whether it is a channel of who asks or of the child."""
    return cid != 'uncategorized' and any(following.channel(g.db, p, cid) for p in (g.person, child))


def _picked(sent):
    picked = sent.get('videos')
    if not isinstance(picked, list) or not all(isinstance(vid, str) for vid in picked):
        raise ValueError('Which videos?')
    return set(picked)


def _to_pick(child, cid):
    """What who asks has of a channel and what the child has of it, the newest first."""
    rows = g.db.execute(f"""SELECT v.id, v.title, v.thumbnail, v.duration, v.adult, c.state FROM videos v
        LEFT JOIN library m ON m.video = v.id AND m.person = :person AND m.channel = :cid AND m.state = 'active' LEFT JOIN library c ON c.video = v.id AND c.person = :child
        WHERE v.file_path != '' AND (m.video IS NOT NULL OR c.channel = :cid AND c.state IN {_HAS})
        ORDER BY CASE WHEN v.upload_date != '' THEN substr(v.upload_date, 1, 8) ELSE replace(substr(v.downloaded_at, 1, 10), '-', '') END DESC, v.rowid DESC""", {'person': g.person, 'child': child, 'cid': cid})
    return [{**{k: r[k] for k in ('id', 'title', 'thumbnail', 'duration')}, 'adult': bool(r['adult']), 'there': r['state'] == 'active', 'waits': r['state'] == 'waiting'} for r in rows.fetchall()]


_HAS = "('active', 'waiting')"


def _exactly(child, cid, picked):
    """The child has exactly these of a channel. The others do not come later either; what waits for an answer still does. Returns what it had until now."""
    there, gone = _to_pick(child, cid), []
    # Whoever picks a video for 18 and over has decided about it.
    library.take(g.db, child, cid, [v['id'] for v in there if v['id'] in picked and not v['there'] and not v['waits']], looked=True)
    for v in reversed(there):
        if v['id'] in picked:
            library.show(g.db, child, v['id'])
        elif v['there']:
            gone.append(v['id'])
        elif not v['waits']:
            library.skip(g.db, child, v['id'], cid, 'not picked')
    library.remove(g.db, child, gone)
    shelves.nowhere(g.db, child, gone)
    return gone


@addresses.get('/api/children/<int:child>/channels/<cid>/videos')
@level('member')
def to_pick_from(child, cid):
    _mine(child)
    return jsonify(_to_watch(_to_pick(child, cid))) if _known_here(child, cid) else no(404, 'Not found')


@addresses.put('/api/children/<int:child>/channels/<cid>/videos')
@level('member')
def pick(child, cid):
    _mine(child)
    picked = _picked(_sent())
    if cid == 'uncategorized' or not following.channel(g.db, child, cid):
        return no(404, 'Not found')
    with schema.step(g.db):
        gone = _exactly(child, cid, picked)
    server.tidy(gone)
    return _about(child)


@addresses.put('/api/children/<int:child>/channels/<cid>/options')
@level('member')
def options(child, cid):
    """How many videos the child keeps of a channel, how much space they may take (0 is no limit), and whether it goes without its Shorts."""
    _mine(child)
    sent = _sent()
    kinds = {'keep_last_n': (int,), 'max_storage_gb': (int, float), 'skip_shorts': (bool,)}
    if not sent or not sent.keys() <= set(OPTIONS) or any(type(v) not in kinds[k] or not 0 <= v < math.inf for k, v in sent.items()):
        raise ValueError('Choose a number.')
    if cid == 'uncategorized' or not following.channel(g.db, child, cid):
        return no(404, 'Not found')
    following.change(g.db, child, cid, sent)
    return _about(child)


@addresses.post('/api/children/<int:child>/videos/<vid>')
@level('member')
def judge(child, vid):
    """Somebody looked at a new video: the child gets it, or not. `done` is false when somebody else was first."""
    _mine(child)
    what = _sent().get('answer')
    done = wishes.judge(g.db, child, vid, g.person, what) == 'done'
    if done and what == 'skip':
        server.tidy([vid])
    return jsonify({'done': done})


@addresses.delete('/api/children/<int:child>/channels/<cid>')
@level('member')
def take_away(child, cid):
    _mine(child)
    server.remove_channel(child, cid)
    return _about(child)


# ── Channels made for it ──

@addresses.post('/api/children/<int:child>/own')
@level('member')
def make_own(child):
    """Answers with the child, and in `made` with the number of the new channel."""
    _mine(child)
    n = shelves.make(g.db, child, _sent())
    return jsonify({**_all_about(child), 'made': n})


@addresses.put('/api/children/<int:child>/own/<int:n>')
@level('member')
def change_own(child, n):
    _mine(child)
    shelves.change(g.db, child, n, _sent())
    return _about(child)


@addresses.delete('/api/children/<int:child>/own/<int:n>')
@level('member')
def delete_own(child, n):
    _mine(child)
    shelves.delete(g.db, child, n)
    faces.drop(server.data(), shelves.name_of_file(n))
    return _about(child)


def _own_picture(child, n):
    path = shelves.of(g.db, child, n)['photo'] and faces.find(server.data(), shelves.name_of_file(n))
    if not path:
        return no(404, 'Not found')
    answer = send_file(path, mimetype='image/jpeg')
    answer.headers['Cache-Control'] = 'private, max-age=31536000, immutable'  # its number is in the address
    return answer


@addresses.get('/api/children/<int:child>/own/<int:n>/picture')
@level('member')
def own_picture(child, n):
    _mine(child)
    return _own_picture(child, n)


@addresses.put('/api/children/<int:child>/own/<int:n>/picture')
@level('member')
def new_own_picture(child, n):
    _mine(child)
    was, sent = shelves.of(g.db, child, n)['photo'], request.files.get('file')
    data = sent.read(faces.MOST + 1) if sent else b''
    if len(data) > faces.MOST:
        return no(413, 'Choose a picture of at most 10 MB.')
    server.own(faces.keep(server.data(), shelves.name_of_file(n), data))
    shelves.photo(g.db, child, n, max(was + 1, time.time_ns() // 1_000_000))
    return _about(child)


@addresses.delete('/api/children/<int:child>/own/<int:n>/picture')
@level('member')
def no_own_picture(child, n):
    _mine(child)
    shelves.photo(g.db, child, n, 0)
    faces.drop(server.data(), shelves.name_of_file(n))
    return _about(child)


@addresses.get('/api/children/<int:child>/own/<int:n>/videos')
@level('member')
def in_own(child, n):
    _mine(child)
    shelves.of(g.db, child, n)
    return jsonify({'videos': [v for v in _singles(child) if n in v['own']]})


@addresses.route('/api/children/<int:child>/own/<int:n>/videos/<vid>', methods=['PUT', 'DELETE'])
@level('member')
def in_or_out(child, n, vid):
    """One that the child has or gets. Taken out, it still has it."""
    _mine(child)
    if request.method == 'DELETE':
        shelves.take_out(g.db, child, n, vid)
    elif (library.line(g.db, child, vid) or {}).get('state') in library.KEEPS:
        shelves.put(g.db, child, n, vid)
    else:
        return no(404, 'Not found')
    return jsonify({'ok': True})


# ── Its games ──

@addresses.put('/api/children/<int:child>/games/<game>')
@level('member')
def change_a_game(child, game):
    """`on`: whether the child has it. `level`: the one that is open."""
    _mine(child)
    sent = _sent()
    games.change(g.db, child, game, on=sent.get('on'), level=sent.get('level'))
    return _about(child)


@addresses.put('/api/children/<int:child>/games')
@level('member')
def change_all_games(child):
    """`level`: from which one all of them go on."""
    _mine(child)
    games.begin_all_at(g.db, child, _sent().get('level'))
    return _about(child)


@addresses.post('/api/children/<int:child>/games/more')
@level('member')
def more_for_games(child):
    """Minutes for games alone, whatever the rest of the day says."""
    _mine(child)
    minutes = _sent().get('minutes')
    kids.more_games(g.db, child, minutes, kids.now())
    wishes.settled(g.db, child, g.person, 'games', minutes)
    return _about(child)


@addresses.delete('/api/children/<int:child>/games/more')
@level('member')
def no_more_for_games(child):
    _mine(child)
    kids.no_more_games(g.db, child, kids.now())
    return _about(child)


@addresses.get('/api/children/<int:child>/games/how')
@level('member')
def how_the_games_go(child):
    _mine(child)
    return jsonify(games.how_it_goes(g.db, child, kids.now()))


@addresses.get('/api/children/<int:child>/puzzle')
@level('member')
def pictures_to_puzzle(child):
    _mine(child)
    return jsonify({'pictures': games.to_puzzle(g.db, child)})


@addresses.put('/api/children/<int:child>/puzzle')
@level('member')
def choose_for_puzzle(child):
    _mine(child)
    games.choose_for_puzzle(g.db, child, _sent().get('videos'))
    return pictures_to_puzzle(child)


@addresses.get('/api/children/<int:child>/drawings')
@level('member')
def drawings_of(child):
    _mine(child)
    return jsonify(_drawings(child, f'/api/children/{child}/drawings'))


@addresses.get('/api/children/<int:child>/drawings/<int:n>/picture')
@level('member')
def drawing_of(child, n):
    _mine(child)
    return _drawing(child, n)


@addresses.delete('/api/children/<int:child>/drawings/<int:n>')
@level('member')
def take_down(child, n):
    _mine(child)
    games.take_down(g.db, child, n)
    faces.drop(server.data(), games.name_of_file(n))
    return drawings_of(child)


# ── Its questions ──

@addresses.get('/api/children/wishes')
@level('member')
def questions():
    return jsonify({'waiting': wishes.waiting(g.db, g.person, kids.now()), 'answered': wishes.answered(g.db, g.person)})


@addresses.post('/api/children/wishes/<int:wish>')
@level('member')
def answer(wish):
    """More time, or no. Something to see is answered by sending it."""
    sent = _sent(); what = sent.get('answer')
    if what not in ('more', 'games', 'end', 'no'):
        raise ValueError('There is no such answer.')
    return jsonify({'done': wishes.answer(g.db, wish, g.person, what, kids.now(), sent.get('minutes', wishes.MORE)) == 'done'})


@addresses.post('/api/answer/try')
@level('open', anywhere=True)
def answer_try():
    """Says that it is UnTube that answers here, and not something in front of it."""
    return jsonify({'answers': True})


@addresses.post('/api/answer/<code>/<what>')
@level('open', anywhere=True)
def answer_from_a_message(code, what):
    """A button in a message. The code says which question it is and who answers: a phone has no cookie, and the page of ntfy in a browser is another website."""
    done = wishes.answer_with(g.db, code, what, kids.now()) == 'done'
    r = jsonify({'done': True} if done else {'error': 'This was answered already, or the day is over.'})
    r.headers['Access-Control-Allow-Origin'] = '*'
    return r, 200 if done else 409


# ── Single videos ──

def _to_watch(videos):
    """With the file of each, for who looks after the child to watch it; '' when there is none for them."""
    files = library.files(g.db, g.person, [v['id'] for v in videos])
    return [{**v, 'file': files.get(v['id'], '')} for v in videos]


def _singles(child):
    """What it has besides its channels, also what is on its way, the newest first; and what somebody put in one. `own`: in which of those made for it. `under`: the YouTube channel it was put under, '' for none, and None when it came with its channel."""
    own = shelves.holding(g.db, child)
    rows = g.db.execute(f"""SELECT l.video AS id, COALESCE(NULLIF(v.title, ''), d.title, l.video) AS title, COALESCE(NULLIF(v.thumbnail, ''), d.thumbnail, '') AS thumbnail, COALESCE(v.duration, d.duration, 0) AS duration,
            COALESCE(v.channel_name, '') AS channel, CASE WHEN l.channel = 'uncategorized' THEN '' WHEN {library.ATTACHED} THEN l.channel END AS under, l.state, l.state = 'active' AND l.wrapped AS wrapped, v.duration > 0 AND COALESCE(p.time, 0) >= v.duration * {kids.WATCHED} AS watched
        FROM library l LEFT JOIN videos v ON v.id = l.video LEFT JOIN downloads d ON d.video_id = l.video LEFT JOIN watch_progress p ON p.person = l.person AND p.video_id = l.video
        WHERE l.person = ? AND l.state IN ('active', 'waiting', 'wanted') AND (l.channel = 'uncategorized' OR l.sent_at != '' OR {library.SHELVED} OR {library.ATTACHED}) ORDER BY l.since DESC, l.rowid DESC""", (child,))
    return _to_watch([{**dict(r), 'watched': bool(r['watched']), 'wrapped': bool(r['wrapped']), 'own': own.get(r['id'], [])} for r in rows.fetchall()])


def _longest():
    return int(people.settings(g.db, g.person)['max_video_duration'] or 0)


def _looks_for(child):
    subject, text = request.args.get('subject'), request.args.get('q')
    if subject is None and text is None:
        raise ValueError('Say what to look for.')
    return searching.typed(text) if subject is None else searching.words(subject, kids.of(g.db, child)['language'])


def _where(child, videos):
    """`stands`: the channel under which the child has it, '' when it has not. `fixed`: it came with that channel, so it stays there."""
    has = {r['video']: r for r in g.db.execute(f"SELECT l.video, l.channel, l.channel != 'uncategorized' AND NOT {library.ATTACHED} AS fixed FROM library l WHERE l.person = ? AND l.state IN ('wanted', 'active', 'rejected', 'waiting') AND l.video IN (SELECT value FROM json_each(?))",
                                               (child, json.dumps([v['id'] for v in videos])))}
    return [{**v, 'stands': has[v['id']]['channel'] if v['id'] in has else '', 'fixed': v['id'] in has and bool(has[v['id']]['fixed'])} for v in videos]


@addresses.get('/api/children/<int:child>/find')
@level('member')
def find(child):
    _mine(child)
    return jsonify(_to_watch(_where(child, searching.own(g.db, g.person, child, _looks_for(child)))))


@addresses.get('/api/children/<int:child>/find/youtube')
@level('member')
def find_on_youtube(child):
    _mine(child)
    looks_for = _looks_for(child)
    if asks():
        return no(409, ASKS_FIRST)
    if not looks_for['youtube']:
        return jsonify([])
    try:
        found = searching.youtube(looks_for, server.search, _longest(), shorts=not people.settings(g.db, g.person)['skip_shorts'])
    except Exception as e:
        logger.warning(f'YouTube was searched and did not answer: {e}')
        return no(502, 'YouTube did not answer. Try again in a moment.')
    has = library.states(g.db, child)
    return jsonify(_to_watch(_where(child, [{**v, 'there': has.get(v['id']) in library.KEEPS} for v in found])))


@addresses.get('/api/children/<int:child>/videos')
@level('member')
def singles(child):
    _mine(child)
    return jsonify({'videos': _singles(child)})


@addresses.post('/api/children/<int:child>/videos')
@level('member')
def send_one(child):
    """One of who asks, or one of YouTube, which is downloaded for the child. With `wish` it answers that question, with `own` it goes in that channel made for the child, with `under` below that one of YouTube."""
    _mine(child)
    sent = _sent()
    vid = sent.get('video')
    if not isinstance(vid, str) or not vid:
        raise ValueError('Which video?')
    own = sent.get('own')
    if own is not None:
        shelves.of(g.db, child, own if type(own) is int else 0)
    under = sent.get('under')
    if under is not None:
        _their_channel(child, under if isinstance(under, str) else '')
    mine, answers = library.video(g.db, g.person, vid), any(w['id'] == sent.get('wish') for w in wishes.waiting(g.db, g.person, kids.now(), child) if w['kind'] != 'new')
    before = library.line(g.db, child, vid) or {}
    if (own is not None or under is not None) and before.get('state') in ('active', 'wanted'):
        pass  # it has that one already, or gets it
    elif mine and not mine['ghost']:
        library.send(g.db, g.person, child, vid, '', asked=answers)
    elif asks() or not searching.IS_AN_ID.fullmatch(vid):  # not even whether it is here for somebody else
        return no(404, 'Not found')
    else:
        too_long = _fetch(child, vid, sent, answers)
        if too_long:
            return no(400, too_long)
    if own is not None:
        shelves.put(g.db, child, own, vid)
    if under is not None and not library.attach(g.db, child, vid, under, new=before.get('state') not in library.KEEPS) and before['channel'] != under:
        return no(409, 'This video came with its own channel already.')
    if answers:
        wishes.answer(g.db, sent['wish'], g.person, 'sent', kids.now())
    return jsonify({'ok': True})


def _fetch(child, vid, sent, asked):
    """Returns why not, if it is too long for who sends it; that limit is the one of the child's single videos too."""
    stub, longest, of = _stub(sent), _longest(), sent.get('channel')
    if checking.refusal(stub, {'id': 'uncategorized', 'max_video_duration': longest}, {}):
        return f"Video is {int(stub['duration']) // 60} min long; the limit is {longest} min"
    with schema.step(g.db):
        cid = of if isinstance(of, str) and following.channel(g.db, child, of) else following.singles(g.db, child)['id']  # one the child has
        following.change(g.db, child, cid, {'max_video_duration': longest})
        downloads.want(g.db, child, _wanted(vid, stub), cid, downloads.BY_HAND)
        library.sent(g.db, g.person, child, vid, asked=asked)
    server.wake()
    return ''


@addresses.delete('/api/children/<int:child>/videos/<vid>')
@level('member')
def take_one_back(child, vid):
    _mine(child)
    if (library.line(g.db, child, vid) or {}).get('state') not in library.KEEPS:
        return no(404, 'Not found')
    with schema.step(g.db):
        runs = downloads.cancel(g.db, child, vid) == 'stop'
        library.remove(g.db, child, [vid])
        shelves.nowhere(g.db, child, [vid])
    if runs:
        server.stop(child, [vid])
    server.tidy([vid])
    return jsonify({'ok': True})


@addresses.put('/api/children/<int:child>/videos/<vid>/channel')
@level('member')
def put_under(child, vid):
    """A single video goes under a YouTube channel of the child, or out of it again with ''."""
    _mine(child)
    cid = _sent().get('channel')
    if not isinstance(cid, str):
        raise ValueError('Which channel?')
    if cid:
        _their_channel(child, cid)
    else:
        cid = following.singles(g.db, child)['id']
    return jsonify({'ok': True}) if library.attach(g.db, child, vid, cid) else no(404, 'Not found')


@addresses.get('/api/children/<int:child>/videos/<vid>/thumb')
@level('member')
def picture_of_theirs(child, vid):
    """Of what the child has or had: it need not stand in one's own list."""
    _mine(child)
    return server.picture(vid) if library.line(g.db, child, vid) else no(404, 'Not found')


@addresses.get('/api/children/<int:child>/watched')
@level('member')
def watched(child):
    """What it watched in the last seven days, each video at the last time."""
    _mine(child)
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    videos = _to_watch([dict(r) for r in g.db.execute('SELECT v.id, v.title, v.thumbnail, p.updated_at AS at, p.time, v.duration FROM watch_progress p JOIN videos v ON v.id = p.video_id'
                                            ' WHERE p.person = ? AND p.updated_at > ? ORDER BY p.updated_at DESC LIMIT 100', (child, since))])
    return jsonify(sorted(videos + filmkids.watched(g.db, child, since), key=lambda v: datetime.fromisoformat(v['at']).timestamp(), reverse=True)[:100])


# ── Films and series ──

FACTS = ('id', 'kind', 'title', 'also', 'year', 'age', 'minutes', 'videos', 'seasons', 'poster')


@addresses.get('/api/children/<int:child>/films')
@level('member', cinema=True)
def films_to_pick(child):
    """Everything there is, and what of it the child has. `may`: whether who asks picks them; that is for an admin."""
    _mine(child)
    given = filmkids.given(g.db, child)
    return jsonify({'may': g.role == 'admin', 'titles': [{**{k: t[k] for k in FACTS}, 'on': t['id'] in given} for t in map(filmrows.title, filmrows.titles(g.db, child))]})


@addresses.put('/api/children/<int:child>/films/<int:n>')
@level('admin', again=False)
def pick_a_film(child, n):
    _mine(child)
    on = _sent().get('on')
    if type(on) is not bool:
        raise ValueError('Choose yes or no.')
    filmkids.give(g.db, child, n, on)
    if on:
        films.measure()
    return jsonify({'on': on, 'given': len(filmkids.given(g.db, child))})


@addresses.get('/api/children/<int:child>/films/<i>/picture')
@level('member')
def picture_of_what_it_watched(child, i):
    _mine(child)
    v = g.db.execute('SELECT v.*, f.kind FROM film_progress p JOIN film_videos v ON v.id = p.video JOIN films f ON f.id = v.film WHERE p.person = ? AND v.id = ?', (child, i)).fetchone()
    return no(404, 'Not found') if not v else films.picture_of(v['film']) if v['kind'] == 'film' else films.frame(v)
