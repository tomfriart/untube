"""Addresses of what people share without seeing each other's lists: what becomes of a file when somebody lets go of it, what is here already, and sending a video."""
from flask import Blueprint, g, jsonify, request

import following
import kids
import library
import people
import rules
from access import asks, level, no, signing_in

addresses = Blueprint('sharing', __name__)


def _days():
    """How long the bin keeps a file that nobody has any more; 0 is not at all."""
    return int(people.server_settings(g.db)['bin_days'])



def on_the_card(channel):
    return {k: channel[k] for k in ('id', 'name', 'thumbnail')}


@addresses.get('/api/channels/look')
@level('member')
def look():
    """The channel behind a link, if it is here and has something for who looks. YouTube is not asked. For who asks an admin first a channel nobody follows is a new one."""
    found = following.by_link(g.db, request.args.get('url', '')) if signing_in() else None
    if not found:
        return jsonify({})
    mine = following.channel(g.db, g.person, found['id']) is not None
    there = 0 if mine or asks() and not following.followers(g.db, found['id']) else len(library.ready(g.db, g.person, found['id'], people.settings(g.db, g.person)))
    return jsonify({**on_the_card(found), 'there': there, 'mine': mine} if mine or there else {})


@addresses.get('/api/videos/<vid>/kept')
@level('member')
def video_kept(vid):
    """What happens to its file when who asks removes it. Whether, and never by whom."""
    if not library.video(g.db, g.person, vid):
        return no(404, 'Not found')
    return jsonify({'others': library.shared(g.db, g.person, [vid]) > 0, 'days': _days()})


@addresses.get('/api/channels/<cid>/kept')
@level('member')
def channel_kept(cid):
    """The same for all videos somebody has of a channel."""
    if not following.channel(g.db, g.person, cid):
        return no(404, 'Not found')
    own = [vid for vid, state in library.states(g.db, g.person, cid).items() if state in library.THERE]
    return jsonify({'videos': len(own), 'others': library.shared(g.db, g.person, own), 'days': _days()})


MOST = 200  # letters in a note


@addresses.post('/api/videos/<vid>/send')
@level('member')
def send(vid):
    """Who sends does not learn whether the other had it."""
    said = request.get_json(silent=True)
    said = said if isinstance(said, dict) else {}
    to, note = said.get('to'), said.get('note') or ''
    child = type(to) is int and kids.looks_after(g.db, g.person, to)
    if type(to) is not int or to == g.person or to not in people.everyone(g.db) or people.card(g.db, to)['role'] == 'child' and not child:
        return no(400, 'Choose who gets it.')
    if not isinstance(note, str) or len(note.strip()) > MOST:
        return no(400, f'A note has at most {MOST} characters.')
    mine = library.video(g.db, g.person, vid)
    if not mine or mine['ghost']:
        return no(404, 'Not found')
    if library.send(g.db, g.person, to, vid, '' if child else note.strip()) and not child:  # who can not read a note yet
        rules.apply(g.db, to, vid)  # their tags; somebody wants them to see it, so no rule refuses it
    return jsonify({'ok': True})


@addresses.delete('/api/sent/<vid>')
@level('member')
def opened(vid):
    library.opened(g.db, g.person, vid)
    return jsonify({'ok': True})
