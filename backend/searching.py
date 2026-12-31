"""Finding something for a child: in the list of who looks after it, and on YouTube when they want that too."""
import re
import unicodedata

import library

OWN, FOUND = 24, 12  # so many at most
SHORTEST = 60  # seconds
IS_AN_ID = re.compile(r'[A-Za-z0-9_-]{11}')

# What stands in a title about it, in either language; with * at the end it is the beginning of a word. Then what YouTube is asked.
WORDS = {
    'trains': ('train trains trein* locomot* railway* spoorweg* spoorlijn* tram trams metro', 'trains for kids', 'treinen voor kinderen'),
    'sea': ('sea seas ocean* zee zeeen oceaan oceanen fish fishes vis vissen whale* walvis* dolphin* dolfijn* shark* haai haaien reef* strand beach', 'sea animals for kids', 'zeedieren voor kinderen'),
    'space': ('space ruimte ruimtevaart ruimteschip planet* planeet planeten rocket* raket* astronaut* moon maan star stars ster sterren mars', 'space for kids', 'de ruimte voor kinderen'),
    'boats': ('boat* boot boten ship ships schip schepen sail* zeil* harbour* harbor* haven havens ferry veerboot', 'boats and ships for kids', 'boten en schepen voor kinderen'),
    'bikes': ('bike* bicycle* cycling fiets* wielren* mountainbike*', 'bikes for kids', 'fietsen voor kinderen'),
    'plants': ('plant plants planten garden* tuin tuinen tuinier* flower* bloem bloemen tree trees boom bomen forest* bos bossen', 'plants and gardening for kids', 'planten en tuinieren voor kinderen'),
    'music': ('music muziek* song songs lied liedje* zingen sing singing piano guitar* gitaar* drum drums concert*', 'music and songs for kids', 'muziek en liedjes voor kinderen'),
    'cooking': ('cook cooking koken kok recipe* recept* bake baking bakken cake* taart* bread brood pizza* pancake* pannenkoek*', 'cooking with kids', 'koken met kinderen'),
    'surprise': ('', 'fun videos for kids', 'leuke filmpjes voor kinderen'),
}


def _plain(text):
    """Without capitals and accents."""
    return ''.join(c for c in unicodedata.normalize('NFKD', text or '') if not unicodedata.combining(c)).casefold()


def words(subject, language):
    """What to look for when a child asked for this. `own` None: anything."""
    if subject not in WORDS:
        raise ValueError('There is no such subject.')
    here, en, nl = WORDS[subject]
    return {'own': re.compile(r'\b(?:' + '|'.join(w[:-1] + r'\w*' if w.endswith('*') else w for w in here.split()) + r')\b') if here else None, 'youtube': nl if language == 'nl' else en}


def typed(text):
    text = ' '.join(text.split())[:100]
    return {'own': _plain(text).split(), 'youtube': text}


def _fits(own, text):
    return bool(own.search(text)) if isinstance(own, re.Pattern) else bool(own) and all(w in text for w in own)


def finds(text, *where):
    """Whether every word of the text stands in it, whatever the capitals and accents."""
    return all(w in _plain(' '.join(where)) for w in typed(text)['own'])


def own(conn, person, child, asked):
    """Videos that `person` has, those with it in the title first, and whether the child has them."""
    has, first, then = {vid for vid, state in library.states(conn, child).items() if state in library.KEEPS}, [], []
    for r in conn.execute("SELECT v.id, v.title, v.channel_name AS channel, v.duration, v.thumbnail FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND l.state = 'active' AND v.file_path != '' AND NOT v.adult"
                          ' ORDER BY l.placed DESC, v.rowid DESC', (person,)):
        found = {**dict(r), 'there': r['id'] in has}
        if asked['own'] is None:
            if not found['there']:
                first.append(found)
        elif _fits(asked['own'], _plain(r['title'])):
            first.append(found)
        elif _fits(asked['own'], _plain(f"{r['title']} {r['channel']}")):
            then.append(found)
    return [*first, *then][:OWN]


def picture(vid):
    return f'https://i.ytimg.com/vi/{vid}/mqdefault.jpg'


def youtube(asked, fetch, longest, shorts=False):
    """What YouTube finds: no live ones, no Shorts unless they are let in, and nothing longer than so many minutes; 0 is no limit. `fetch(words, how many)` asks it."""
    found = {}
    for e in fetch(asked['youtube'], 2 * FOUND):
        if not e or not e.get('title') or not IS_AN_ID.fullmatch(str(e.get('id'))) or e.get('live_status') in ('is_live', 'is_upcoming', 'post_live'):
            continue
        seconds = int(e.get('duration') or 0)
        if seconds >= (1 if shorts else SHORTEST) and (not longest or seconds <= longest * 60):
            found.setdefault(e['id'], {'id': e['id'], 'title': str(e['title']), 'channel': str(e.get('channel') or e.get('uploader') or ''), 'channel_id': str(e.get('channel_id') or ''), 'duration': seconds, 'thumbnail': picture(e['id'])})
    return list(found.values())[:FOUND]
