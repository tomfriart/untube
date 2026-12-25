"""Signing in with authentik, or another service with OpenID Connect: what is kept of the service, which group gives which role, and who somebody is there."""
import json
from datetime import datetime, timezone
from urllib.parse import urlsplit

import people
import schema
import signing

AT_FIRST = {'on': False, 'address': '', 'issuer': '', 'client': '', 'secret': '', 'name': 'authentik', 'groups': [{'name': 'untube-admins', 'role': 'admin'}, {'name': 'untube-members', 'role': 'member'}], 'others': '', 'new': True, 'only': 0}  # `only`: the one admin who still gets in with a password, 0 when everybody does
NOT_YET = 'Fill in the address of authentik and the client ID first.'
CONFIGURATION = '/.well-known/openid-configuration'
BACK, OUT = '/signed-in', '/signed-out'  # where it sends people back to, and where it says that a session is over


# ── The service ──

def conf(conn):
    """All that is known of it, with the secret. Not among the settings of the server, because pages get those."""
    row = conn.execute("SELECT value FROM settings WHERE key = 'outside'").fetchone()
    return {**AT_FIRST, **(json.loads(row[0]) if row else {})}


def shown(c):
    """For a page: whether there is a secret, not which."""
    return {**{k: v for k, v in c.items() if k != 'only'}, 'secret': bool(c['secret'])}


def same(issuer):
    """An address as it is compared: with or without its last slash is the same."""
    return issuer.rstrip('/')


def _line(text, most=200):
    if not isinstance(text, str) or len(text) > most:
        raise ValueError('This is not one line of text.')
    return ' '.join(text.split())


def _issuer(text):
    text = _line(text, 500)
    text = text[:-len(CONFIGURATION)] + '/' if text.endswith(CONFIGURATION) else text
    if text:
        try:
            at = urlsplit(text)
            fits = at.scheme in ('http', 'https') and at.hostname and '@' not in at.netloc and not at.query and not at.fragment
        except ValueError:
            fits = False
        if not fits:
            raise ValueError('The address starts with https:// and is the one that is called “OpenID Configuration Issuer” there.')
    return text


def _address(text):
    """One of UnTube itself, so without anything behind it. '': whichever one somebody is at."""
    text = _line(text, 500)
    if not text:
        return ''
    try:
        at = urlsplit(text)
        fits = at.scheme in ('http', 'https') and at.hostname and '@' not in at.netloc and at.path in ('', '/', BACK, OUT) and not at.query and not at.fragment and at.port != 0
    except ValueError:
        fits = False
    if not fits:
        raise ValueError('This is the address that you open UnTube with, such as https://untube.example.com.')
    return f"{at.scheme}://{at.netloc.lower().removesuffix(':443' if at.scheme == 'https' else ':80')}"


def _name(text):
    name = _line(text)
    if not 0 < len(name) <= 40:
        raise ValueError('Choose a name of 1 to 40 characters for the button.')
    return name


def _groups(groups):
    if not isinstance(groups, list) or not all(isinstance(g, dict) and g.get('role') in ('member', 'admin') for g in groups):
        raise ValueError('A group gives the role member or admin.')
    return [{'name': name, 'role': role} for name, role in {_line(g.get('name')): g['role'] for g in groups}.items() if name][:100]


def _others(role):
    if role not in ('', 'member'):
        raise ValueError('Everyone else gets no access, or is a member.')
    return role


def _keep(conn, c):
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('outside', ?)", (json.dumps(c),))


FITS = {'on': bool, 'address': _address, 'issuer': _issuer, 'client': _line, 'secret': _line, 'name': _name, 'groups': _groups, 'others': _others, 'new': bool}


def save(conn, values):
    """Some of it; the rest stays. ValueError: what can not be."""
    was, new, another = conf(conn), {k: fit(values[k]) for k, fit in FITS.items() if k in values}, False
    if same(new.get('issuer', was['issuer'])) != same(was['issuer']):  # whoever is there now must not get what belongs to another
        new['secret'], new['on'], another = new.get('secret', ''), new.get('on', False), True
    elif not new.get('secret'):
        new.pop('secret', None)
    c = {**was, **new}
    if c['on'] and not (c['issuer'] and c['client']):
        raise ValueError(NOT_YET)
    if not c['on']:
        c['only'] = 0  # everybody has their password back, and nobody loses it by surprise when it is on again
    with schema.step(conn):
        _keep(conn, c)
        if another:  # its sessions have names of their own
            conn.execute("UPDATE signins SET session = '' WHERE session IS NOT NULL")
            conn.execute("DELETE FROM settings WHERE key = 'outside_heard'")
    return c


# ── Names and passwords of here ──

def keeper(conn):
    """The one admin whose password still opens UnTube, or None when everybody's does. It is everybody's too when nobody could get in any more without the service."""
    c = conf(conn)
    if not (c['on'] and c['only']):
        return None
    row = conn.execute("SELECT id FROM people WHERE id = ? AND role = 'admin' AND password != ''", (c['only'],)).fetchone()
    return row and row[0]


def password_counts(conn, person):
    return keeper(conn) in (None, person)


def only_one(conn, person):
    """From now on people sign in with the service, and only this admin with a password too. None: everybody with a password can."""
    with schema.step(conn):
        c = conf(conn)
        if person is not None:
            if not c['on']:
                raise ValueError(f"Switch {c['name']} on first.")
            if not account(conn, person):
                raise ValueError(f"Connect your own account first, under Settings, You. Then it is certain that signing in with {c['name']} works.")
            if not signing.has_password(conn, person):
                raise ValueError(f"Choose a password first, under Settings, You. It is for when {c['name']} does not answer.")
        _keep(conn, {**c, 'only': person or 0})


def unconnected(conn):
    """The names of who does not sign in with it yet."""
    return [r[0] for r in conn.execute("SELECT name FROM people WHERE role != 'child' AND id NOT IN (SELECT person FROM accounts) ORDER BY id")]


# ── What it says by itself ──

def heard(conn):
    """When it said something here last, or ''."""
    row = conn.execute("SELECT value FROM settings WHERE key = 'outside_heard'").fetchone()
    return row[0] if row else ''


def over(conn, said, now):
    """A session there is over, so it is here too. Who signed in with a password of here has nothing to do with it."""
    with schema.step(conn):
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('outside_heard', ?)", (now.isoformat(),))
        if said['session']:
            signing.out_of_session(conn, said['session'])
        elif (person := person_of(conn, said['issuer'], said['subject'])) is not None:
            signing.out_of_all_sessions(conn, person, datetime.fromtimestamp(said['at'], timezone.utc))


# ── Roles ──

def role_of(c, groups):
    """What these groups make of somebody. The highest counts; '' is no access."""
    given = {g['role'] for g in c['groups'] if g['name'] in groups}
    return 'admin' if 'admin' in given else 'member' if 'member' in given else c['others']


def _via(c, groups):
    """The group that gives somebody their role; '' when it is none of them."""
    role = role_of(c, groups)
    return next((g['name'] for g in c['groups'] if g['role'] == role and g['name'] in groups), '')


def group_of(conn, person):
    """The group somebody has their role from, '' as everyone else there. None: it is not known, or the role is chosen here."""
    c, row = conf(conn), conn.execute('SELECT via FROM accounts WHERE person = ?', (person,)).fetchone()
    via = row and row['via']
    follows = via is not None and person != people.first_admin(conn) and role_of(c, [via]) == people.card(conn, person)['role']
    return via if follows else None


def keep_role(conn, person, role):
    """The role follows the group, but never of the first admin nor of who keeps a password for all, and one who can sign in with a password always stays one."""
    with schema.step(conn):
        if role == people.card(conn, person)['role'] or person == people.first_admin(conn) or role != 'admin' and person == keeper(conn):
            return
        others = conn.execute("SELECT 1 FROM people WHERE role = 'admin' AND name != '' AND password != '' AND id != ?", (person,)).fetchone()
        if role == 'admin' or others:
            people.change(conn, person, role=role)


# ── Who is who ──

def person_of(conn, issuer, subject):
    row = conn.execute('SELECT person FROM accounts WHERE issuer = ? AND subject = ?', (same(issuer), subject)).fetchone()
    return row and row[0]


def account(conn, person):
    """How somebody is called there, and since when; None when they are not connected."""
    row = conn.execute('SELECT name, since FROM accounts WHERE person = ?', (person,)).fetchone()
    return row and dict(row)


def connect(conn, who, person, now):
    """From now on this account of the service opens this person's UnTube."""
    with schema.step(conn):
        if people.card(conn, person)['role'] == 'child':
            raise ValueError('A Kids profile does not sign in.')
        had, has = person_of(conn, who['issuer'], who['subject']), account(conn, person)
        if had not in (None, person):
            raise ValueError('This account belongs to somebody else here already.')
        if has and had is None:
            raise ValueError(f'{people.card(conn, person)["name"]} is connected to another account already.')
        via = _via(conf(conn), who['groups']) if 'groups' in who else None
        conn.execute('INSERT INTO accounts (issuer, subject, person, name, since, via) VALUES (?,?,?,?,?,?) ON CONFLICT (issuer, subject) DO UPDATE SET name = excluded.name, via = excluded.via', (same(who['issuer']), who['subject'], person, who['username'], now.isoformat(), via))


def disconnect(conn, person, device, now):
    """What came in with that account is out, because it can have been the wrong one. This device stays."""
    with schema.step(conn):
        conn.execute('DELETE FROM accounts WHERE person = ?', (person,))
        conn.execute('UPDATE signins SET session = NULL WHERE device = ? AND person = ?', (device and device['id'], person))
        signing.out_of_all_sessions(conn, person, now)


def called_the_same(conn, who):
    """The name of somebody here who may well be the one who came back: they can still be connected."""
    for text in (who['name'], who['username']):
        person = people.by_name(conn, text)
        if person is not None and people.card(conn, person)['role'] != 'child' and not account(conn, person):
            return people.card(conn, person)['name']
    return None


def _free(conn, who):
    """A name nobody has yet. Whoever has it already is not taken over."""
    first = ''
    for text in (who['name'], who['username']):
        try:
            name = people.name_of(text[:40])
        except ValueError:
            continue
        if people.by_name(conn, name) is None:
            return name
        first = first or name
    first, n = first or 'Somebody', 2
    if people.by_name(conn, first) is None:
        return first
    while people.by_name(conn, f'{first[:35]} {n}') is not None:
        n += 1
    return f'{first[:35]} {n}'


def make(conn, who, role, now):
    """Somebody new, without a password."""
    with schema.step(conn):
        person = people.create(conn, _free(conn, who), role, space_gb=people.server_settings(conn)['space_new'])
        connect(conn, who, person, now)
    return person
