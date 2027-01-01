"""Who there is in this UnTube, and the settings: some are the server's, the rest is someone's own."""
import json
import unicodedata

import checking
import library
import schema

DEFAULTS = {
    'quality': '720',
    'skip_shorts': True,
    'check_interval': 180,
    'max_concurrent': 1,
    'max_video_duration': 60,
    'new_badge_days': 2,
    'feed_filter': 'All',
    'feed_sort': 'date',
    'ntfy_url': '',
    'webhook_url': '',
    # Where UnTube is reached from other devices; notifications link here.
    'app_url': '',
    'auto_delete_days': 0,
    'check_fetch_count': 100,
    'downloads_paused': False,
    'download_rate_limit_kbps': 0,
    'quiet_hours_enabled': False,
    'quiet_hours_start': '23:00',
    'quiet_hours_end': '07:00',
    'verify_downloads': True,
    'latest_recover_hours': 72,
    'subtitle_langs': 'en',
    'subtitle_backfill': True,
    'min_free_gb': 5,
    'pieces_folder': '',
    # What converts a film: a graphics card, or the processor. auto is the best one that works.
    'convert_with': 'auto',
    # Whether somebody can share what plays with anyone who has a link.
    'together_links': True,
    'notify_failures': True,
    'notify_disk': True,
    'notify_channel_errors': False,
    'auto_pause_failed_channels': False,
    'auto_pause_after': 5,
    'stale_part_days': 14,
    'auto_cleanup_parts': True,
    'codec_preference': 'compatibility',
    'backup_enabled': True,
    'backup_keep': 7,
    'card_density': 'comfortable',
    'feed_add_button': True,
    'view_mode': 'grid',
    'thumbnail_size': 'medium',
    'subtitle_size': 'medium',
    'subtitle_bg': 'semi',
    'loop_video': False,
    'player_rounded': True,
    'language': 'auto',
    'watched_style': 'dim',
    'theme': 'auto',
    'accent': 'blue',
    'accent_custom': '',
    'skin': 'expressive',
    'glass_tint': 55,
    'glass_colours': True,
    'glass_strength': 60,
    # The colours of the videos in the other themes. How strong is one setting for all three.
    'expressive_colours': False,
    'dot_colours': False,
    'dot_accent': 'none',
    'dot_mono': False,
    'incognito': False,
    'autoplay': True,
    'show_subtitles': False,
    'subtitle_lang': '',
    'playback_rate': 1.0,
    'player_mode': 'custom',
    # Whether the two below say in which quality a video begins. Without it only what somebody chose in the player counts.
    'auto_quality': True,
    # The best quality a video begins in on mobile data; '' is the one on Wi-Fi, which is `playback_quality`.
    'playback_quality_mobile': '',
    # The networks that somebody called Wi-Fi, see network.py.
    'wifi_networks': [],
    'sponsorblock_enabled': False,
    'sponsorblock_categories': 'sponsor,selfpromo,interaction',
    'dearrow_enabled': False,
    'dearrow_titles': True,
    'dearrow_thumbnails': False,
    'comments_enabled': False,
    'smart_retention_days': 0,
    'smart_retention_protect_liked': True,
    'rejected_retention_days': 0,
    'playlist_countdown': 5,
    # What happens at the intro and the ending of an episode: so many seconds to say no, 'now', only a 'button', or 'off'.
    'intro_skip': '5',
    'ending_skip': '5',
    # The best quality any video is stored in; '' means no limit.
    'highest_quality': '',
    # How many days a video nobody keeps stays in the recycle bin.
    'bin_days': 0,
    # Whether checks download one video per person in turn.
    'take_turns': True,
    # Where everybody's messages go; '' while nobody signs in.
    'ntfy_server': '',
    # The most space of somebody new, in GB; 0 is no limit.
    'space_new': 50,
    # The look of the page on which one signs in; '' is what the device used last.
    'door_skin': '',
    'door_theme': 'auto',
    'door_accent': 'violet',
}

# What is the same for everybody. All other names are someone's own, unknown ones too.
SERVER = frozenset('''
    codec_preference check_interval max_concurrent check_fetch_count downloads_paused download_rate_limit_kbps
    quiet_hours_enabled quiet_hours_start quiet_hours_end verify_downloads latest_recover_hours subtitle_langs subtitle_backfill min_free_gb
    notify_failures notify_disk notify_channel_errors auto_pause_failed_channels auto_pause_after stale_part_days auto_cleanup_parts
    backup_enabled backup_keep webhook_url app_url cookie_file highest_quality bin_days take_turns ntfy_server space_new skip_shorts max_video_duration
    door_skin door_theme door_accent pieces_folder convert_with together_links
'''.split())
SPONSOR_CATEGORIES = 'sponsor,selfpromo,interaction'


def everyone(conn):
    return [r[0] for r in conn.execute('SELECT id FROM people ORDER BY id')]


def first_admin(conn):
    """The one who has been an admin for the longest time."""
    return conn.execute("SELECT id FROM people WHERE role = 'admin' ORDER BY admin_since, id LIMIT 1").fetchone()[0]


def add(conn, name, role='member'):
    with schema.step(conn):
        person = conn.execute('INSERT INTO people (name, role, admin_since, added) VALUES (?,?,?,?)',
                              (name, role, schema.now() if role == 'admin' else '', schema.now())).lastrowid
        if role == 'child':  # so children who are added after each other differ
            conn.execute('UPDATE people SET tint = (id * 3 + 2) % 8 WHERE id = ?', (person,))
        return person


def create(conn, name, role, *, asks=False, space_gb=0):
    """Somebody new, as an admin wants it. With the second person two settings of the server begin to matter."""
    name = name_of(name)
    with schema.step(conn):
        if by_name(conn, name) is not None:
            raise ValueError('There is somebody with this name already.')
        if len(everyone(conn)) == 1:
            _for_several(conn)
        person = add(conn, name, role)
        conn.execute('UPDATE people SET asks = ?, space_gb = ? WHERE id = ?', (asks, space_gb, person))
    return person


class LastAdmin(Exception):
    """Nobody would be left who can look after this UnTube."""


def can_sign_in_admins(conn):
    """How many admins have a name and a password."""
    return conn.execute("SELECT COUNT(*) FROM people WHERE role = 'admin' AND name != '' AND password != ''").fetchone()[0]


def change(conn, person, *, role=None, **limits):
    """What an admin decides about someone: the role, and any of space_gb, quality, asks, may_look and cinema."""
    with schema.step(conn):
        if role and role != card(conn, person)['role']:
            conn.execute('UPDATE people SET role = ?, admin_since = ? WHERE id = ?', (role, schema.now() if role == 'admin' else '', person))
            if not can_sign_in_admins(conn):
                raise LastAdmin
            conn.execute("UPDATE people SET may_look = 1 WHERE id = ? AND role = 'member' AND id IN (SELECT person FROM guardians)", (person,))  # goes on looking after them
        for name in ('space_gb', 'quality', 'asks', 'may_look', 'cinema'):
            if name in limits:
                conn.execute(f'UPDATE people SET {name} = ? WHERE id = ?', (limits[name], person))


def asks_first(conn, person):
    return bool(conn.execute('SELECT asks FROM people WHERE id = ?', (person,)).fetchone()[0])


def may_look_after(conn, person):
    """Whether this person may look after children: every admin, and a member who was allowed to."""
    row = conn.execute('SELECT role, may_look FROM people WHERE id = ?', (person,)).fetchone()
    return bool(row) and (row['role'] == 'admin' or row['role'] == 'member' and bool(row['may_look']))


def sees_films(conn, person):
    """Whether Cinema is open for this person: for every admin, and for a member whom an admin let in."""
    row = conn.execute('SELECT role, cinema FROM people WHERE id = ?', (person,)).fetchone()
    return bool(row) and (row['role'] == 'admin' or row['role'] == 'member' and bool(row['cinema']))


def remove(conn, person):
    """Takes someone out of everything. Returns the videos they had, and the downloads that run for nobody now."""
    with schema.step(conn):
        had = library.states(conn, person)
        stop = [vid for vid, state in had.items() if state == 'wanted' and library.unwish(conn, person, vid) == 'stop']
        conn.execute('DELETE FROM people WHERE id = ?', (person,))  # every line that names them goes with this one
        if not can_sign_in_admins(conn):
            raise LastAdmin
    return list(had), stop


BIN_DAYS = 7


def _for_several(conn):
    """No download gets better than what the first admin has now, and what nobody keeps stays a while. Neither when it was chosen before."""
    s, admin = server_settings(conn), first_admin(conn)
    chosen = [r[0] for r in conn.execute('SELECT quality FROM subscriptions WHERE person = ? AND quality IS NOT NULL', (admin,))]
    highest = s['highest_quality'] or checking.best_quality([(q, '') for q in [settings(conn, admin)['quality'], *chosen]], '')
    save_settings(conn, admin, {**settings(conn, admin), 'highest_quality': highest, 'bin_days': s['bin_days'] or BIN_DAYS})


# ── Names and pictures ──

def name_of(text):
    """A name as it is kept: one line of 1 to 40 characters."""
    text = unicodedata.normalize('NFC', text) if isinstance(text, str) else ''
    name = ' '.join(''.join(c for c in text if unicodedata.category(c) != 'Cc' or c.isspace()).split())
    if not 0 < len(name) <= 40 or not alike(name):
        raise ValueError('Choose a name of 1 to 40 characters.')
    return name


def alike(name):
    """What two names that are the same have in common, whatever the capitals and the way they are typed."""
    text = unicodedata.normalize('NFKC', unicodedata.normalize('NFKC', name).casefold())
    return ' '.join(''.join(c for c in text if unicodedata.category(c) not in ('Cc', 'Cf') or c.isspace()).split())


def by_name(conn, name):
    wanted = alike(name)
    return next((r[0] for r in conn.execute('SELECT id, name FROM people ORDER BY id') if wanted and alike(r[1]) == wanted), None)


def rename(conn, person, name):
    name = name_of(name)
    with schema.step(conn):
        if by_name(conn, name) not in (None, person):
            raise ValueError('There is somebody with this name already.')
        conn.execute('UPDATE people SET name = ? WHERE id = ?', (name, person))


SHAPES = ('', 'circle', 'c4', 'c6', 'c9', 'c12', 'sun', 'clover', 'sq')  # those of channel pictures; '' follows the number of the person


# What a child gives its own figure, as in web/src/kids/looks.ts; '' is nothing, or the ordinary mouth.
HATS = ('', 'cap', 'crown', 'party', 'wizard', 'bow', 'chef', 'pirate')
MOUTHS = ('', 'grin', 'tongue', 'ooh', 'teeth', 'cat', 'smirk', 'moustache')
TOYS = ('', 'ball', 'balloon', 'teddy', 'wand', 'car', 'flower', 'rocket')


def draw(conn, person, shape, tint, wears=None):
    """The picture of someone without a photo. `wears`: 'hat/mouth/toy', or None to leave that as it is."""
    if shape not in SHAPES or type(tint) is not int or not 0 <= tint < 8:
        raise ValueError('There is no such picture.')
    if wears is not None:
        parts = wears.split('/') if isinstance(wears, str) else ()
        if len(parts) != 3 or any(p not in known for p, known in zip(parts, (HATS, MOUTHS, TOYS))):
            raise ValueError('There is no such picture.')
    with schema.step(conn):
        conn.execute('UPDATE people SET shape = ?, tint = ? WHERE id = ?', (shape, tint, person))
        if wears is not None:
            conn.execute('UPDATE people SET wears = ? WHERE id = ?', (wears if any(parts) else '', person))


def card(conn, person):
    """What everybody may see of someone."""
    card = dict(conn.execute('SELECT id, name, role, shape, tint, photo, wears FROM people WHERE id = ?', (person,)).fetchone())
    if not card['wears']:
        del card['wears']
    return card


def quality(conn, person):
    """The highest quality someone may have; '' follows the server."""
    return conn.execute('SELECT quality FROM people WHERE id = ?', (person,)).fetchone()[0]


def highest(conn, person):
    """The same after what the server allows; '' is no limit."""
    best = checking.best_quality([('best', quality(conn, person))], server_settings(conn)['highest_quality'])
    return '' if best == 'best' else best


# ── Settings ──

def sponsor_categories(value):
    """A stable list of SponsorBlock categories, with commas."""
    if not isinstance(value, (list, tuple, set)):
        raw = str(value or '').strip()
        value = _read(raw, list) or raw.split(',')
    return ','.join(dict.fromkeys(str(c).strip() for c in value if str(c).strip())) or SPONSOR_CATEGORIES


def sync_sponsor(s):
    """Keeps the older names of the SponsorBlock settings in step."""
    s['sponsorblock_categories'] = sponsor_categories(s.get('sponsorblock_categories'))
    s['sponsor_categories'] = s['sponsorblock_categories'].split(',')
    s['skip_sponsors'] = bool(s.get('sponsorblock_enabled'))
    return s


def _read(text, kind=dict):
    try:
        found = json.loads(text)
    except (TypeError, ValueError):
        return kind()
    return found if isinstance(found, kind) else kind()


def _of_the_server(conn):
    row = conn.execute("SELECT value FROM settings WHERE key = 'settings'").fetchone()
    return _read(row[0]) if row else {}


def server_settings(conn):
    return {**{k: v for k, v in DEFAULTS.items() if k in SERVER}, **_of_the_server(conn)}


def door_look(server):
    """How an admin wants a page to look that nobody signed in on, if they chose something."""
    return {k: server['door_' + k] for k in ('skin', 'theme', 'accent')} if server['door_skin'] else None


def settings(conn, person):
    """All settings as this person has them."""
    own = split(_read(conn.execute('SELECT settings FROM people WHERE id = ?', (person,)).fetchone()[0]))[1]
    s = {**DEFAULTS, **_of_the_server(conn), **own}
    if 'sponsorblock_enabled' not in own and 'skip_sponsors' in own:
        s['sponsorblock_enabled'] = bool(own['skip_sponsors'])
    if 'sponsorblock_categories' not in own and 'sponsor_categories' in own:
        s['sponsorblock_categories'] = own['sponsor_categories']
    return sync_sponsor(s)


def split(s):
    """(the server's, someone's own)"""
    return {k: v for k, v in s.items() if k in SERVER}, {k: v for k, v in s.items() if k not in SERVER}


def save_server(conn, values):
    """Some settings of the server; the others stay."""
    with schema.step(conn):
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('settings', ?)", (json.dumps({**_of_the_server(conn), **values}),))


def save_settings(conn, person, s, *, server=True):
    """Puts every setting where it belongs. The server's settings that are not in `s` stay; without `server` all of them do."""
    shared, own = split(s)
    with schema.step(conn):
        if server:
            save_server(conn, shared)
        conn.execute('UPDATE people SET settings = ? WHERE id = ?', (json.dumps(own), person))
