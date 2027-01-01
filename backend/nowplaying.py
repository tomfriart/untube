"""Who watches what at this moment, for the admins.

A page that plays something says so every few seconds. That is only here, in memory: nothing of it is written down,
and what is over is forgotten. In Incognito a page says nothing, and what it said before that does not count any more.
"""
import math
import re
import threading
import time
from urllib.parse import quote

from flask import Blueprint, abort, g, jsonify, request

import cardload
import conversions
import convertlog
import direct
import filmrows
import filmstream
import library
import people
from access import level, no, signing_in

addresses = Blueprint('nowplaying', __name__)

PLAYS, RESTS = 45, 600  # so many seconds after the last word it is over: a device that sleeps says nothing, and one that is paused says it once
EACH = 6  # at most, of one person
TAB = re.compile(r'[0-9a-z]{8,12}')

_plays, _lock = {}, threading.Lock()  # (person, tab): what it said last


def _now():
    return time.time()


def forget():
    with _lock:
        _plays.clear()


def how_many():
    return len(_plays)


# ── What a page says ──

def _number(sent, name, whole=False):
    n = sent.get(name, 0)
    if isinstance(n, bool) or not isinstance(n, int if whole else (int, float)) or not math.isfinite(n) or n < 0:
        raise ValueError(f'{name} is a number.')
    return n


def _said(sent):
    if not isinstance(sent, dict) or not isinstance(video := sent.get('video'), str) or not 0 < len(video) <= 64:
        raise ValueError('Which video?')
    return {'video': video, 'at': _number(sent, 'time'), 'duration': _number(sent, 'duration'), 'made': _number(sent, 'made', True), 'paused': sent.get('paused') is True}


def _sweep(now):
    for key in [k for k, p in _plays.items() if now - p['heard'] > (RESTS if p['paused'] else PLAYS)]:
        del _plays[key]


def _tab(tab):
    return (g.person, tab) if TAB.fullmatch(tab) else abort(404)


@addresses.put('/api/now/<tab>')
@level('child')
def plays(tab):
    key, now = _tab(tab), _now()
    try:
        said = _said(request.get_json(silent=True))
    except ValueError as e:
        return no(400, str(e))
    if not signing_in() or people.settings(g.db, g.person)['incognito']:
        return stopped(tab)
    with _lock:
        _sweep(now)
        since = _plays[key]['since'] if key in _plays else now
        _plays[key] = {**said, 'heard': now, 'since': since, 'device': {'name': g.device['name'], 'kind': g.device['kind']} if g.device else None}
        for old in sorted((k for k in _plays if k[0] == g.person), key=lambda k: _plays[k]['heard'])[:-EACH]:
            del _plays[old]
    return jsonify({'ok': True})


@addresses.delete('/api/now/<tab>')
@level('child')
def stopped(tab):
    with _lock:
        _plays.pop(_tab(tab), None)
    return jsonify({'ok': True})


# ── What the admins see ──

def shows(conn, vid):
    """Whether somebody watches this at this moment, as the admins see it."""
    with _lock:
        _sweep(_now())
        by = {person for (person, _), p in _plays.items() if p['video'] == vid}
    return any(not people.settings(conn, person)['incognito'] for person in by & set(people.everyone(conn)))


def _what(conn, person, p):
    """Its title and picture, and how it gets there; None when there is no such video."""
    how = {'how': 'made' if p['made'] else 'copy', 'chip': False}
    if v := library.facts(conn, p['video']):
        return {**how, 'chip': bool(p['made']) and conversions.by_chip(p['video'], p['made'], person), 'title': v['title'], 'of': v['channel_name'],
                'thumbnail': f"/api/admin/videos/{quote(p['video'], safe='')}/thumb"}  # its own picture, also of what is gone from YouTube
    if film := filmrows.one(conn, p['video']):
        return {**how, 'title': film['title'], 'of': film['name'], 'thumbnail': '', 'film': film, 'chip': bool(p['made']) and filmstream.by_chip(person, p['video'])}
    if v := direct.told(p['video']):
        return {**how, 'how': 'direct', 'title': v['title'], 'of': v['channel_name'], 'thumbnail': v['thumbnail']}
    return None


def _at(p, now):
    at = p['at'] if p['paused'] else p['at'] + now - p['heard']
    return min(at, p['duration']) if p['duration'] else at


@addresses.get('/api/now/card')
@level('admin', again=False)
def card():
    """How busy the graphics card is that converts, while somebody looks at it. `now`: what converts at this moment, '' when nothing has to."""
    chip, busy = filmstream.chip(), conversions.converting() | filmstream.converting()
    return jsonify({**cardload.of(chip), 'now': next((by for by in ('chip', 'processor') if by in busy), '')} if chip else {'name': None, 'every': cardload.EVERY, 'n': 0, 'points': []})


@addresses.get('/api/now/converting')
@level('admin', again=False)
def converting():
    return jsonify(convertlog.lines())


@addresses.get('/api/now')
@level('admin', again=False)
def everybody():
    now = _now()
    with _lock:
        _sweep(now)
        found = sorted(_plays.items(), key=lambda kept: kept[1]['since'])
    there, shown = set(people.everyone(g.db)), []
    for (person, tab), p in found:
        if person not in there or people.settings(g.db, person)['incognito'] or not (what := _what(g.db, person, p)):
            continue
        shown.append({'id': f'{person}-{tab}', 'who': people.card(g.db, person), 'at': _at(p, now), **{k: p[k] for k in ('duration', 'made', 'paused', 'device')}, **what})
    chip = filmstream.chip() if any(w['chip'] for w in shown) else None
    return jsonify({'plays': shown, 'chip': chip and chip['name'], 'most': filmstream.MOST})
