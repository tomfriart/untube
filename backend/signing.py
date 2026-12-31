"""Signing in: passwords, PINs, wrong tries, devices, and passes for a TV.

A device is a browser with a cookie. Here is only a hash of that cookie, and
the days, hours and minutes after which it does not count any more. Every
moment is handed in, so nothing has to wait to be tested.
"""
import hashlib
import json
import hmac
import re
import secrets
import threading
import unicodedata
from base64 import urlsafe_b64encode
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from functools import cache
from pathlib import Path

from werkzeug.security import check_password_hash, generate_password_hash

import kids
import people
import schema

STAYS, SESSION = timedelta(days=90), timedelta(hours=12)
# For how many minutes nothing may be touched. `who`: then a shared device asks who is watching. `password`: then an admin is asked for it again. 0 is never.
IDLE, SO_LONG = {'who': 30, 'password': 15}, (0, 5, 15, 30, 60, 120, 240, 720)
HALF_DAY = 12 * 3600
KINDS = ('phone', 'tablet', 'computer')
METHOD = 'scrypt:32768:8:1'


class Wrong(Exception):
    """A wrong password or PIN: how many tries are left, or how many seconds to wait."""

    def __init__(self, left=0, wait=0):
        super().__init__(left, wait)
        self.left, self.wait = left, wait


# ── Wrong tries ──

class Tries:
    """Five wrong ones, then waiting: 30 seconds, and twice as long after each one more, up to 15 minutes."""
    FREE, FIRST, LONGEST, KEPT, MOST = 5, 30, 900, timedelta(days=1), 10_000

    def __init__(self):
        self.seen, self.lock = {}, threading.Lock()

    def forget(self, key=None):
        with self.lock:
            self.seen.clear() if key is None else self.seen.pop(key, None)

    @contextmanager
    def one(self, key, now):
        """One try. It counts as wrong from the start, so that many at once are no way round; without an error it was right."""
        with self.lock:
            count, last, until = self.seen.pop(key, (0, now, now))
            if now - last > self.KEPT:
                count, until = 0, now
            if now < until:
                self.seen[key] = count, last, until
                raise Wrong(0, round((until - now).total_seconds()))
            count += 1
            wait = min(self.FIRST * 2 ** min(count - self.FREE, 10), self.LONGEST) if count >= self.FREE else 0
            self.seen[key] = count, now, now + timedelta(seconds=wait)
            while len(self.seen) > self.MOST:
                del self.seen[next(iter(self.seen))]  # the one from longest ago
        try:
            yield
        except Wrong:
            raise Wrong(max(self.FREE - count, 0), wait) from None
        self.forget(key)


tries = Tries()
_working = threading.BoundedSemaphore(2)  # each check takes 32 MB for a moment


def _hash(secret):
    with _working:
        return generate_password_hash(secret, METHOD)


def _fits(kept, secret):
    with _working:
        return check_password_hash(kept, secret)


@cache
def _nobody():
    return _hash(secrets.token_hex())


# ── Passwords and PINs ──

def kept_as(password):
    """A password that is not of a person, as it is kept."""
    return _hash(_password(password))


def is_right(kept, password):
    return _fits(kept, _password(password))


def _password(text):
    return unicodedata.normalize('NFC', text) if isinstance(text, str) else ''


def set_password(conn, person, password, now, but=None):
    """A new password. It signs this person out everywhere, `but` not on that device."""
    if people.card(conn, person)['role'] == 'child':
        raise ValueError('A Kids profile has no password.')
    password = _password(password)
    if len(password) < 8:
        raise ValueError('Choose a password of at least 8 characters.')
    kept = _hash(password)
    with schema.step(conn):
        conn.execute('UPDATE people SET password = ?, password_at = ? WHERE id = ?', (kept, now.isoformat(), person))
        sign_out_everywhere(conn, person, but)


def password_ok(conn, name, password, where, now):
    """The person with this name and password. A name that is not there takes as long and answers the same."""
    name = name if isinstance(name, str) else ''
    person = people.by_name(conn, name)
    kept = person and conn.execute('SELECT password FROM people WHERE id = ?', (person,)).fetchone()[0]
    with tries.one((people.alike(name)[:100], where, kept), now):  # a new password starts anew
        if not _fits(kept or _nobody(), _password(password)) or not kept:
            raise Wrong
    return person


def has_password(conn, person):
    return bool(conn.execute('SELECT password FROM people WHERE id = ?', (person,)).fetchone()[0])


def set_pin(conn, person, digits):
    """4 to 6 digits, or '' for none."""
    if people.card(conn, person)['role'] == 'child':
        raise ValueError('A Kids profile has no PIN.')
    kept = _pin(digits)
    with schema.step(conn):
        conn.execute('UPDATE people SET pin = ?, pin_digits = ? WHERE id = ?', (kept, len(digits), person))


def may_have_a_first_pin(conn, person, now):
    """Somebody new from the service has neither a password nor a PIN. For the first minutes they choose one without being asked who they are: there is nothing here yet to ask for."""
    row = conn.execute('SELECT password, pin, added FROM people WHERE id = ?', (person,)).fetchone()
    return not row['password'] and not row['pin'] and bool(row['added']) and now - _moment(row['added']) < timedelta(minutes=10)


def set_leave_pin(conn, child, digits):
    """What grown-ups type to get out of the Kids look; '' for none."""
    kept = _pin(digits)
    with schema.step(conn):
        conn.execute('UPDATE kids SET leave_pin = ?, leave_digits = ? WHERE person = ?', (kept, len(digits), child))


def _pin(digits):
    if not isinstance(digits, str) or not re.fullmatch(r'([0-9]{4,6})?', digits):
        raise ValueError('A PIN has 4 to 6 digits.')
    return _hash(digits) if digits else ''


def pin_ok(conn, device, person, digits, now):
    """Whether this PIN opens that profile on this device. LookupError: that person never signed in on it."""
    _signed_in(conn, device, person)
    kept = conn.execute('SELECT pin FROM people WHERE id = ?', (person,)).fetchone()[0]
    with tries.one((device['id'], person, kept), now):
        if not _fits(kept or _nobody(), digits if isinstance(digits, str) else '') or not kept:
            raise Wrong


def leave_pins(conn, device, child):
    """What opens the way out of the Kids look: the PINs of who signed in on this device, and the one for leaving. Each with whose it is; that last one is nobody's."""
    own = conn.execute("SELECT id, pin FROM people JOIN signins ON person = id WHERE device = ? AND pin != ''", (device['id'],)).fetchall()
    return [tuple(r) for r in own] + [(None, r[0]) for r in conn.execute("SELECT leave_pin FROM kids WHERE person = ? AND leave_pin != ''", (child,))]


def a_way_out(conn, device, child):
    """Whether somebody could get out of the Kids look on this device: with a PIN, or with a password."""
    return bool(leave_pins(conn, device, child)) or any(has_password(conn, p) for p in signed_in_here(conn, device))


def leave_ok(conn, device, child, digits, now):
    """Whose PIN it is; None for the one that is only for leaving."""
    kept = leave_pins(conn, device, child)
    with tries.one((device['id'], 'leave', tuple(kept)), now):
        # All of them are tried, so that the time it takes says nothing.
        fits = [_fits(pin, digits if isinstance(digits, str) else '') for _, pin in kept or [(None, _nobody())]]
        if not any(fits) or not kept:
            raise Wrong
        return kept[fits.index(True)][0]


@cache
def words():
    return (Path(__file__).parent / 'words.txt').read_text().split()


def made_up():
    """A password to read out: "kettle-harbour-52-moss"."""
    a, b, c = (secrets.choice(words()) for _ in range(3))
    return f'{a}-{b}-{secrets.randbelow(90) + 10}-{c}'


# ── Devices ──

def _hashed(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _moment(text):
    return datetime.fromisoformat(text)


def _over(row, now):
    return now - _moment(row['used']) > STAYS if row['stays'] else now - _moment(row['made']) > SESSION


def _signed_in(conn, device, person):
    if not conn.execute('SELECT 1 FROM signins WHERE device = ? AND person = ?', (device['id'], person)).fetchone():
        raise LookupError(f'{person} never signed in on device {device["id"]}')


def signed_in_here(conn, device):
    return [r[0] for r in conn.execute('SELECT person FROM signins WHERE device = ? ORDER BY person', (device['id'],))]


_CHILD = "(SELECT 1 FROM people p WHERE p.id = devices.always AND p.role = 'child')"


def _not_always(conn, device, person):
    """Somebody wants to be somebody else on this device: no other grown-up is always in on it any more. For a child it goes on opening by itself."""
    conn.execute(f'UPDATE devices SET always = NULL WHERE id = ? AND always IS NOT ? AND NOT EXISTS {_CHILD}', (device, person))


def opens_here(conn, device):
    """Whose UnTube can be opened on a device: who signed in on it, and the children they look after."""
    grown = signed_in_here(conn, device)
    return [*grown, *sorted({child for person in grown for child in kids.children_of(conn, person)})]


def _here(conn, person, now):
    conn.execute('UPDATE people SET last_here = MAX(last_here, ?) WHERE id = ?', (now.isoformat(), person))


def enter(conn, token, person, *, stays, name, kind, now, proved=True, session=None):
    """Someone signed in. `proved`: with a password that was typed just now. `session`: what the service calls the one they came with; None with a password of here. Returns the new cookie of this device; the one it had (`token`) is over once this one arrives."""
    there, fresh, at = find(conn, token, now), secrets.token_urlsafe(32), now.isoformat()
    name = ' '.join(str(name or '').split())[:60]
    kind = kind if kind in KINDS else 'computer'
    with schema.step(conn):
        if there:
            conn.execute('UPDATE devices SET hash_before = ?, hash = ?, stays = MAX(stays, ?), made = ?, name = ?, kind = ? WHERE id = ?', (_hashed(token), _hashed(fresh), int(bool(stays)), at, name, kind, there['id']))
            device = there['id']
        else:
            device = conn.execute('INSERT INTO devices (hash, key, name, kind, stays, made, used) VALUES (?,?,?,?,?,?,?)',
                                  (_hashed(fresh), secrets.token_hex(32), name, kind, int(bool(stays)), at, at)).lastrowid
        conn.execute('INSERT OR REPLACE INTO signins (device, person, since, session) VALUES (?,?,?,?)', (device, person, at, session))
        conn.execute('UPDATE devices SET person = ?, used = ?, proved = ?, shared = MAX(shared, (SELECT COUNT(*) > 1 FROM signins WHERE device = devices.id)) WHERE id = ?', (person, at, at if proved else '', device))
        _not_always(conn, device, person)
        _here(conn, person, now)
    return fresh


def idle_minutes(conn):
    row = conn.execute("SELECT value FROM settings WHERE key = 'idle'").fetchone()
    try:
        kept = json.loads(row[0]) if row else {}
    except ValueError:
        kept = {}
    kept = kept if isinstance(kept, dict) else {}
    return {k: kept[k] if _so_long(kept.get(k)) else v for k, v in IDLE.items()}


def _so_long(minutes):
    return type(minutes) is int and minutes in SO_LONG


def set_idle_minutes(conn, sent):
    new = {k: sent[k] for k in IDLE if k in sent}
    if not all(map(_so_long, new.values())):
        raise ValueError('Choose one of the times in the list.')
    with schema.step(conn):
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('idle', ?)", (json.dumps({**idle_minutes(conn), **new}),))


def find(conn, token, now, idle=None):
    """The device with this cookie, or None. Its `person` is None when it has to ask who is watching.

    `idle`: for how many seconds nothing was touched and no video played, as the
    page says. Only that counts as use; without it nothing is known, as for a
    piece of a video. `proved`: a password was typed, and it was used since.
    `renew`: the first use of this day, so its cookie can stay as long again.
    The answer with a new cookie can get lost. The one before then still leads to
    "Who's watching?", to nothing else.
    """
    if not token:
        return None
    row = conn.execute('SELECT * FROM devices WHERE hash = ?', (_hashed(token),)).fetchone()
    late = row is None
    if late:
        row = conn.execute('SELECT * FROM devices WHERE hash_before = ?', (_hashed(token),)).fetchone()
    if not row:
        return None
    if _over(row, now):
        with schema.step(conn):
            conn.execute('DELETE FROM devices WHERE id = ?', (row['id'],))
        return None
    d = {**{k: row[k] for k in ('id', 'key', 'person', 'shared', 'always', 'name', 'kind', 'stays')}, 'renew': False}
    if late:
        return {**d, 'person': None, 'proved': False}
    if row['hash_before']:
        with schema.step(conn):
            conn.execute("UPDATE devices SET hash_before = '' WHERE id = ?", (row['id'],))
    was, most = _moment(row['used']), idle_minutes(conn)
    # Never asked for the pages of an admin; for one's own password and PIN it still counts.
    d['proved'] = bool(row['proved']) and now - was < timedelta(minutes=most['password'] or IDLE['password'])
    if most['who'] and (d['shared'] or d['always']) and d['person'] not in (None, d['always']) and now - was >= timedelta(minutes=most['who']):
        d.update(person=d['always'], proved=False)  # mostly nobody
    if (d['person'], d['proved']) != (row['person'], bool(row['proved'])):
        with schema.step(conn):
            conn.execute("UPDATE devices SET person = ?, proved = CASE WHEN ? THEN proved ELSE '' END WHERE id = ? AND used = ?", (d['person'], d['proved'], d['id'], row['used']))
    if idle is not None and d['person']:
        try:
            used = now - timedelta(seconds=max(float(idle), 0))
        except (TypeError, ValueError, OverflowError):
            used = was
        if used - was >= timedelta(minutes=1):
            with schema.step(conn):
                conn.execute('UPDATE devices SET used = MAX(used, ?) WHERE id = ?', (used.isoformat(), d['id']))
                _here(conn, d['person'], used)
            d['renew'] = bool(d['stays']) and used.date() > was.date()
    return d


def open_as(conn, device, person, now):
    """Opens the UnTube of someone who signed in on this device before, or of a child they look after."""
    if person not in opens_here(conn, device):
        raise LookupError(f'{person} can not be opened on device {device["id"]}')
    with schema.step(conn):
        # Still there: this comes from the one before, and the new cookie never arrived.
        conn.execute("UPDATE devices SET hash = hash_before, hash_before = '' WHERE id = ? AND hash_before != ''", (device['id'],))
        # Where a child gets in it asks who is watching from then on, so a child never ends up with a grown-up by itself.
        conn.execute("UPDATE devices SET person = ?, used = ?, proved = '', shared = CASE WHEN EXISTS (SELECT 1 FROM people WHERE id = ? AND role = 'child') THEN MAX(shared, 2) ELSE shared END WHERE id = ?", (person, now.isoformat(), person, device['id']))
        _not_always(conn, device['id'], person)
        _here(conn, person, now)


def leave(conn, device):
    """Back to "Who's watching?", and from then on this device asks that by itself too."""
    with schema.step(conn):
        conn.execute("UPDATE devices SET person = NULL, proved = '', shared = MAX(shared, 2) WHERE id = ?", (device['id'],))
        _not_always(conn, device['id'], None)


def always(conn, device, child):
    """This device opens for that child by itself, when UnTube is opened anew and after half an hour without use. None: it does not."""
    if child is not None and child not in opens_here(conn, device):
        raise LookupError(f'{child} can not be opened on device {device["id"]}')
    with schema.step(conn):
        conn.execute('UPDATE devices SET always = ? WHERE id = ?', (child, device['id']))


def settle(conn):
    """After it changed who looks after whom: a device shows nobody any more who can not be opened on it."""
    may = lambda who: f'(EXISTS (SELECT 1 FROM signins s WHERE s.device = devices.id AND s.person = {who}) OR EXISTS (SELECT 1 FROM signins s JOIN guardians g ON g.person = s.person WHERE s.device = devices.id AND g.child = {who}))'  # noqa: E731
    with schema.step(conn):
        conn.execute(f"UPDATE devices SET person = NULL, proved = '' WHERE person IS NOT NULL AND NOT {may('devices.person')}")
        conn.execute(f'UPDATE devices SET always = NULL WHERE always IS NOT NULL AND NOT {may("devices.always")}')


def share(conn, device, person, others):
    """Somebody says whether this device asks who is watching, or always opens for them. Returns how it is noted: `shared`, `always`."""
    with schema.step(conn):
        if others:
            conn.execute('UPDATE devices SET shared = MAX(shared, 2) WHERE id = ?', (device['id'],))  # 1 is because of a second person
            _not_always(conn, device['id'], None)
        else:
            alone = conn.execute('SELECT COUNT(*) FROM signins WHERE device = ?', (device['id'],)).fetchone()[0] == 1
            conn.execute('UPDATE devices SET shared = ?, always = ? WHERE id = ?', (0 if alone else device['shared'], None if alone else person, device['id']))
    return dict(conn.execute('SELECT shared, always FROM devices WHERE id = ?', (device['id'],)).fetchone())


def prove(conn, device, now):
    with schema.step(conn):
        conn.execute('UPDATE devices SET proved = ?, used = MAX(used, ?) WHERE id = ?', (now.isoformat(), now.isoformat(), device['id']))


def goes_on(conn, device, person, session):
    """Who came in with the service signed in there again: from now on it is that session which can end."""
    with schema.step(conn):
        conn.execute('UPDATE signins SET session = ? WHERE device = ? AND person = ? AND session IS NOT NULL', (session, device['id'], person))


def sign_out(conn, device, person):
    """Takes someone off a device. True when nobody is left on it, so it is gone."""
    with schema.step(conn):
        conn.execute('DELETE FROM signins WHERE device = ? AND person = ?', (device['id'], person))
        left = conn.execute('SELECT COUNT(*) FROM signins WHERE device = ?', (device['id'],)).fetchone()[0]
        if not left:
            conn.execute('DELETE FROM devices WHERE id = ?', (device['id'],))
        else:
            still = opens_here(conn, device)  # a child of who left does not stay open either
            conn.execute(f"UPDATE devices SET person = NULL, proved = '' WHERE id = ? AND person NOT IN ({', '.join(map(str, still))})", (device['id'],))
            if left == 1:
                conn.execute('UPDATE devices SET shared = 0 WHERE id = ? AND shared = 1', (device['id'],))  # 2 is somebody's own choice
            settle(conn)
    return not left


def sign_out_everywhere(conn, person, but=None):
    with schema.step(conn):
        for d in devices(conn, person):
            if not but or d['id'] != but['id']:
                sign_out(conn, d, person)


def _out(conn, signins):
    with schema.step(conn):
        for device, person in signins.fetchall():
            sign_out(conn, {'id': device}, person)


def out_of_session(conn, session):
    """Signs out where somebody came in with this session of the service."""
    _out(conn, conn.execute('SELECT device, person FROM signins WHERE session = ?', (session,)))


def out_of_all_sessions(conn, person, until):
    """Signs somebody out where they came in with the service, up to that moment. Two clocks may differ a little."""
    _out(conn, conn.execute('SELECT device, person FROM signins WHERE person = ? AND session IS NOT NULL AND since <= ?', (person, (until + timedelta(minutes=1)).isoformat())))


def nobody_in(conn):
    """Every device has to sign in again."""
    conn.execute('DELETE FROM signins')
    conn.execute('DELETE FROM devices')


def forget_all(conn):
    """No devices, names, passwords and PINs any more."""
    with schema.step(conn):
        nobody_in(conn)
        conn.execute("UPDATE people SET name = '', password = '', password_at = '', pin = '', pin_digits = 0")


def devices(conn, person):
    """Where someone is signed in, the one used last first."""
    return [dict(r) for r in conn.execute('SELECT id, name, kind, used, shared FROM devices WHERE id IN (SELECT device FROM signins WHERE person = ?) ORDER BY used DESC, id DESC', (person,))]


# ── A pass for a TV, which has no cookie ──

def _signature(device, half, person, vid):
    text = f"{device['id']}.{half}.{person}.{vid}"
    return urlsafe_b64encode(hmac.new(device['key'].encode(), text.encode(), hashlib.sha256).digest()).decode().rstrip('=')


def make_pass(device, person, vid, now):
    """Opens one video for 12 to 24 hours. It stays the same for half a day, so the address of a playing video does too."""
    half = int(now.timestamp()) // HALF_DAY
    return f"{device['id']}.{half}.{person}.{_signature(device, half, person, vid)}"


def read_pass(conn, text, vid, now):
    """Whose pass this is, or None when it does not (or no longer) open this video."""
    parts = re.fullmatch(r'([0-9]{1,12})\.([0-9]{1,12})\.([0-9]{1,12})\.([\w-]{43})', text or '', re.ASCII)
    if not parts:
        return None
    device, half, person = map(int, parts.groups()[:3])
    if int(now.timestamp()) // HALF_DAY - half not in (0, 1):
        return None
    row = conn.execute('SELECT * FROM devices WHERE id = ? AND id IN (SELECT device FROM signins WHERE person = ?)', (device, person)).fetchone()
    return person if row and not _over(row, now) and hmac.compare_digest(parts[4], _signature(row, half, person, vid)) else None


def now():
    return datetime.now(timezone.utc)
