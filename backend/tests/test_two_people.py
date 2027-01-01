"""Nobody sees or changes anything of somebody else."""
import inspect
import io
import json
import re
import unittest
from datetime import date, datetime, timezone
from unittest import mock

import access
import asking
import downloads
import feed
import filmkids
import filmrows
import filmseen
import following
import games
import library
import messages
import kit
import people
import playlists
import rules
import shelves
import signing
import watching

backend = kit.backend

# Addresses that are not asked here, and why.
NOT_HERE = {
    '/media/<path:fp>': 'hands out a file; see test_playing', '/api/together/<code>/picture': 'a picture; see test_together',
    '/api/people/<int:person>/face': 'a picture; see test_mine', '/api/videos/<vid>/thumb': 'a picture', '/api/children/<int:child>/videos/<vid>/thumb': 'a picture; see test_children', '/api/children/<int:child>/own/<int:n>/picture': 'a picture; see test_shelves', '/api/children/<int:child>/drawings/<int:n>/picture': 'a picture; see test_games', '/api/videos/<vid>/storyboard': 'pictures', '/api/videos/<vid>/storyboard.jpg': 'a picture',
    '/api/videos/<vid>/subtitles/<lang>': 'a file', '/api/hls/<vid>/<int:q>/index.m3u8': 'the video', '/api/hls/<vid>/<int:q>/<segment>': 'the video',
    **{f'/api/direct/<vid>/{rest}': 'comes from YouTube, the same for everybody; see test_direct' for rest in ('subtitles/<lang>', *('<int:size>-<int:sound>/' + x for x in ('index.m3u8', 'begin.mp4', '<int:n>.m4s')))},
    '/api/thumb': 'a picture from YouTube', '/api/channels/<cid>/browse': 'asks YouTube', '/api/channels/<cid>/health': 'asks YouTube',
    **{f'/api/films/<i>{rest}': 'a film, for admins only; see test_films' for rest in ('', '/board', '/board.webp', '/file', '/subtitles/<key>.vtt', *('/<tab>/<int:size>-<int:sound>/' + x for x in ('index.m3u8', 'begin.mp4', '<int:n>.m4s')))},
    **{path: 'a picture; see test_filmkids' for path in ('/api/kids/films/<int:n>/picture', '/api/kids/episodes/<i>/picture', '/api/children/<int:child>/films/<i>/picture')},
    '/api/films/title/<int:n>': 'a film, for admins only; see test_films', '/api/films/pictures/<name>': 'a picture; see test_films', '/api/films/pictures/small/<name>': 'a picture; see test_filmpics', '/api/films/stills/<name>': 'a picture; see test_filmpics',
    '/api/ytdlp/latest': 'asks the internet', '/api/ytdlp/logs': 'technical, about the server',
    '/api/sponsorblock/<vid>': 'asks the internet', '/api/dearrow/<vid>': 'asks the internet', '/api/comments/<vid>': 'asks the internet',
    '/api/backups/<name>': 'the whole library as a file; for admins from stage 2 on',
}
# Functions that are about everybody or about nobody.
FOR_ALL = {feed: set(), messages: {'origin', 'about_token', 'set_token', 'to_admins', 'wish', 'new_ones', 'about_server', 'disk_low', 'try_webhook', 'app_link', 'kept_out', 'links_kept_out'}, asking: {'waiting', 'how_many', 'answered', 'one', 'learn', 'answer', 'expire'}, watching: {'recently', 'clean'}, filmseen: {'following'}, filmrows: {'title', 'video', 'names', 'one'}, playlists: set(), rules: set(), following: {'by_link', 'facts', 'followers', 'to_check', 'record', 'forget_unused'},
           downloads: {'rows', 'due', 'take', 'takers', 'put_off', 'give_up', 'skip', 'recover', 'revive', 'arrive', 'stop'},
           library: {'at', 'wanted_by', 'remove_for_all', 'store', 'facts', 'owners', 'settle', 'space', 'only', 'full', 'stored', 'several', 'on_storage'}}


class ThreePeopleTests(unittest.TestCase):
    """Everybody has something in every table, with a word and a number that nobody else may see."""
    MARKS = {'a': ('ZZROBIN', 9999999), 'b': ('ZZNOOR', 7777777), 'c': ('ZZSAM', 8888888)}

    def setUp(self):
        self.conn = kit.empty_library(self)
        people.rename(self.conn, 1, 'ZZROBIN')
        self.who = {'a': 1, 'b': people.add(self.conn, 'ZZNOOR'), 'c': people.add(self.conn, 'ZZSAM')}
        self.lists, self.wishes, self.own, self.children = {}, {}, {}, {x: people.add(self.conn, f'{word}_JUNIOR', 'child') for x, (word, _) in self.MARKS.items()}
        for x in self.who:
            following.follow(self.conn, self.who[x], {'id': 'UCall', 'name': 'All', 'url': 'https://www.youtube.com/@all'})
            kit.video(self.conn, 'shared', self.who[x], title='For all', channel_id='UCall', duration=100)
        kit.film(self.conn, 1, 'f1'); kit.film(self.conn, 2, 'f2')
        for x in self.who:
            self.give_everything(x)
        self.conn.commit()

    def give_everything(self, x):
        who, (word, number), conn = self.who[x], self.MARKS[x], self.conn
        signing.set_password(conn, who, f'the password of {word}', signing.now()); signing.set_pin(conn, who, '1234')
        people.save_settings(conn, who, {'subtitle_lang': word, 'auto_delete_days': number}, server=False)
        following.follow(conn, who, {'id': 'UC' + x, 'name': f'{word} channel', 'url': f'https://www.youtube.com/@{word}'})
        for cid in ('UCall', 'UC' + x):
            following.change(conn, who, cid, {'max_days_old': number, 'enabled': False, 'quality': word})
        watching.set_time(conn, who, 'shared', number)
        watching.later(conn, who, 'shared', 'today')
        watching.saw(conn, who, 'shared')
        watching.add_seconds(conn, who, number)

        self.lists[x] = playlists.make(conn, who, f'{word} list', word)['id']
        playlists.put_in(conn, who, self.lists[x], ['shared'])
        tag = rules.make_tag(conn, who, f'{word} tag', word)
        rules.make_rule(conn, who, name=f'{word} rule', pattern='for all', tag_id=tag)
        rules.apply(conn, who, 'shared')
        rules.tag_channel(conn, who, 'UCall', tag)
        backend.log_activity(who, 'info', 'storage', f"Removed '{word}' for good", {'who': word})

        kit.video(conn, x + '-own', who, channel_id='UC' + x, title=f'{word} only theirs', file_path=f'{word} channel/{x}-own.mp4')
        kit.video(conn, x + '-gone', who, 'removed', channel_id='UCall', title=f'{word} deleted')
        kit.video(conn, x + '-done', who, channel_id='UCall', title=f'{word} done'); watching.set_time(conn, who, x + '-done', 300)
        kit.want({'id': 'coming', 'title': 'Coming'}, 'UCall', person=who)
        kit.want({'id': x + '-wants', 'title': f'{word} wants it'}, 'UC' + x, person=who)
        library.skip(conn, who, x + '-long', 'UCall', f'longer than {number} min')
        n = conn.execute('INSERT INTO devices (hash, key, name, person, made, used) VALUES (?,?,?,?,?,?)', (word + '-key', word + '-key', f"{word}'s phone", who, kit.ago(days=3), kit.ago(minutes=1))).lastrowid
        kit.fill(conn, 'signins', {'device': n, 'person': who, 'since': kit.ago(days=3)})
        kit.fill(conn, 'accounts', {'issuer': 'https://auth.example.com', 'subject': word + '-key', 'person': who, 'name': word, 'since': kit.ago(days=3)})
        kit.fill(conn, 'requests', {'person': who, 'kind': 'channel', 'subject': f'{word} wants this', 'made': kit.ago(days=1)})
        kit.fill(conn, 'kids', {'person': self.children[x], 'last_video': word, 'school': number})
        kit.fill(conn, 'guardians', {'child': self.children[x], 'person': who})
        self.wishes[x] = conn.execute('INSERT INTO requests (person, kind, subject, made) VALUES (?,?,?,?)', (self.children[x], 'subject', f'{word} JUNIOR', kit.ago(days=1))).lastrowid
        kit.fill(conn, 'answer_codes', {'code': f'code of {x}', 'request': self.wishes[x], 'person': who})
        kit.fill(conn, 'requests', {'person': self.children[x], 'kind': 'subject', 'subject': f'{word} JUNIOR before', 'made': kit.ago(days=2), 'answer': 'no', 'answered': kit.ago(days=1), 'answered_by': who})
        kit.video(conn, x + '-kid', self.children[x], channel_id='uncategorized', title=f'{word} JUNIOR'); watching.set_time(conn, self.children[x], x + '-kid', 50)
        self.own[x] = shelves.make(conn, self.children[x], {'name': f'{word} trains', 'drawing': 'trains'}); shelves.put(conn, self.children[x], self.own[x], x + '-kid')
        games.change(conn, self.children[x], 'pairs', level=7); games.add_seconds(conn, self.children[x], number, date.today(), 'pairs'); games.note(conn, self.children[x], [['b', 'know', x == 'Sam']] * (3 + who), datetime.now()); games.draw(conn, self.children[x]); games.choose_for_puzzle(conn, self.children[x], [x + '-kid']); games.save(conn, self.children[x], 'pairs', 7, {'by': word})
        filmseen.save(conn, who, 'f1', 100 + who, 5000, datetime.now(timezone.utc)); filmseen.mark(conn, self.children[x], ['f2'], True, datetime.now(timezone.utc)); filmkids.give(conn, self.children[x], 2, True)

    def theirs(self, x):
        return [x + end for end in ('-own', '-gone', '-wants', '-long', '-done', '-kid')]

    def secrets(self, x):
        """What must not be in an answer to x."""
        return re.compile('|'.join(['scrypt:', '-key', *(str(m) for y, marks in self.MARKS.items() if y != x for m in marks)]))

    def ways(self):
        """(who, a browser, headers): alone, as before, and everybody signed in."""
        yield 'a', kit.client(), kit.KEY
        access.turn(self.conn, True)
        for x, (word, _) in self.MARKS.items():
            yield x, kit.client(word, proved=True), {}

    def paths(self, rule, ids):
        paths = ['']
        for part in re.split(r'(<[^>]+>)', rule):
            paths = [p + str(i) for p in paths for i in (ids[part.strip('<>').split(':')[-1]] if part.startswith('<') else (part,))]
        return paths

    def test_no_answer_shows_another_person(self):
        ids = {'name': ['fox.jpg'], 'vid': ['shared', 'coming', *self.theirs('a'), *self.theirs('b'), *self.theirs('c')], 'cid': ['UCall', 'UCa', 'UCb', 'UCc'], 'video_id': ['shared'], 'child': list(self.children.values()), 'n': list(self.own.values())}
        addresses = [p for rule in backend.app.url_map.iter_rules() if 'GET' in rule.methods and rule.rule not in NOT_HERE and not rule.rule.startswith('/together/') for p in self.paths(rule.rule, ids)]
        # What is under /together/ belongs to who has a seat, and shows what somebody shares: test_together.
        addresses += ['/api/feed' + q for q in ('?list=later', '?list=rejected', '?list=continue', '?filter=New', '?q=zz', *[f'?list=playlist:{pl}' for pl in self.lists.values()], *[f'?channel_id=UC{x}' for x in self.MARKS])]
        for x, client, headers in self.ways():
            asked, own = 0, 0
            for path in addresses:
                with self.subTest(f'{x} {path}'):
                    r = client.get(path, headers=headers)
                    text = r.get_data(as_text=True)
                    if x == 'a' and path in ('/api/admin/downloads', '/api/admin/requests'):  # the titles of everybody are what it is for; that no name stands there: test_admin
                        continue
                    if path in ('/api/me', '/api/door', '/api/admin/people', '/api/admin/storage'):  # the names of who lives here are no secret
                        text = re.sub(r'"(name|admin)":"\w+"|"cared":\[[^]]*\]', '', text)
                    if path.startswith('/api/children/'):  # nor is who may look after a child
                        text = re.sub(r'"could":\[[^]]*\]', '', text)
                    self.assertLess(r.status_code, 500)
                    self.assertNotRegex(text, self.secrets(x))
                    asked += r.status_code == 200; own += self.MARKS[x][0] in text
            self.assertGreater((asked, own), (40, 10))  # and one's own is there

    # Addresses that change something and are not asked here, and why.
    NOT_CHANGED = {'/api/app/restart': 'stops the server', '/api/ytdlp/update': 'asks the internet', '/api/notifications/test': 'sends a message', '/api/backups/restore': 'tested with the backups',
                   '/api/settings/cookies': 'a file of the server', '/api/channels': 'asks YouTube', '/api/playlists/import/preview': 'asks YouTube', '/api/playlists/import': 'asks YouTube',
                   '/api/storage/fix-permissions': 'the disk', '/api/metadata-refresh': 'asks YouTube', '/api/check-now': 'asks YouTube', '/api/channels/<cid>/check': 'asks YouTube',
                   '/api/library/reconcile': 'the repair of a missing file is for everybody',
                   '/api/several': 'test_door', '/api/door/leave': 'test_door; ends this test', '/api/door/sign-out': 'test_door; ends this test'}

    def rows_of(self, x):
        who, rows = self.who[x], {}
        for (table,) in self.conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall():
            columns = {r[1] for r in self.conn.execute(f'PRAGMA table_info({table})')}
            where = ('person IN (SELECT child FROM guardians WHERE person = :who)' if table == 'kids' else 'person = :who OR person IN (SELECT child FROM guardians WHERE person = :who)' if table in ('requests', 'library', 'watch_progress', 'shelves', 'games', 'play_stats', 'drawings', 'game_days', 'game_signs', 'game_saves', 'puzzle_pictures') else 'shelf IN (SELECT id FROM shelves WHERE person IN (SELECT child FROM guardians WHERE person = :who))' if table == 'shelf_videos' else 'person = :who' if 'person' in columns else 'id = :who' if table == 'people' else 'playlist_id IN (SELECT id FROM playlists WHERE person = :who)' if 'playlist_id' in columns else
                     'tag_id IN (SELECT id FROM tags WHERE person = :who)' if 'tag_id' in columns else '')
            if where:
                rows[table] = sorted(map(repr, map(tuple, self.conn.execute(f'SELECT * FROM {table} WHERE {where}', {'who': who}))))
        mine = [r[0] for r in self.conn.execute("SELECT v.file_path FROM library l JOIN videos v ON v.id = l.video WHERE l.person = ? AND v.file_path != ''", (who,))]
        return {**rows, 'files': sorted(p for p in mine if (backend.DOWNLOADS_DIR / p).exists()), 'downloads': [r['video_id'] for r in downloads.own_rows(self.conn, who)]}

    def test_nothing_i_do_changes_another_person(self):
        """Every address that changes something, called with the ids of the others, more than once and after each other."""
        for way in range(4):
            if way:
                self.doCleanups(); self.setUp()
            for n, (x, client, headers) in enumerate(self.ways()):
                if n == way:
                    self.change_everything(x, client, headers, least=60 if x == 'a' else 45)

    def change_everything(self, x, client, headers, least):
        backend._tidy()
        others = [y for y in self.MARKS if y != x]
        before = {y: self.rows_of(y) for y in others}
        for y in others:
            self.assertEqual({t for t, rows in before[y].items() if not rows}, set())  # something in every table
        y = others[0]
        body = {'video_id': 'shared', 'video_ids': ['shared', y + '-own'], 'channel_id': 'UCall', 'channel_ids': ['UCall', 'UC' + y], 'time': 5, 'bucket': 'today', 'name': 'Mine now', 'color': '#00bcd4',
                'pattern': 'all', 'action': 'reject', 'enabled': True, 'priority': 1, 'speed': 2, 'seconds': 9, 'quality': '480', 'max_days_old': 1, 'days': 1, 'url': f'https://youtu.be/{y}-own',
                'feed_filter': 'New', 'channels': [{'id': 'UC' + y, 'name': 'x', 'url': 'https://www.youtube.com/@x'}], 'auto_delete_days': 1, 'keep_last_n': 1, 'person': self.who[y], 'video': y + '-kid', 'answer': 'no', 'to': self.children[y], 'videos': ['f1', 'f2'], 'on': True, 'duration': 5000}
        numbers = lambda table: [str(r[0]) for r in self.conn.execute(f'SELECT id FROM {table} WHERE person != ?', (self.who[x],))]  # noqa: E731
        ids = {'name': ['fox.jpg'], 'code': [f'code of {y}' for y in others], 'what': ['no', '15'], 'game': ['pairs'], 'key': ['s1'], 'i': ['f1', 'f2'], 'vid': ['shared', 'coming', *(v for y in others for v in self.theirs(y))], 'video_id': ['shared', y + '-own'], 'cid': ['UCall', *('UC' + y for y in others)], 'pl_id': [self.lists[y] for y in others],
               'child': [str(self.children[y]) for y in others], 'wish': [self.wishes[y] for y in others], 'n': [self.own[y] for y in others], 'tag_id': numbers('tags'), 'request_id': numbers('requests'), 'rule_id': numbers('rules'), 'name': ['db-none.sqlite'], 'q': ['720'], 'tab': ['tabtab12'], 'person': [str(self.who[y]) for y in others], 'device': [str(r[0]) for r in self.conn.execute('SELECT device FROM signins WHERE person != ?', (self.who[x],))]}
        asked = 0
        self.addCleanup(kit.forget, *ids['vid'], *self.theirs(x))
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=lambda vid, *_: {'id': vid, 'title': vid, 'duration': 60}), mock.patch.object(backend, 'seed_subtitle_jobs', return_value=0):
            for rule in sorted(backend.app.url_map.iter_rules(), key=lambda r: ('DELETE' in r.methods, r.rule)):
                for method in sorted(rule.methods & {'POST', 'PUT', 'DELETE'}):
                    if rule.rule in self.NOT_CHANGED and not (method == 'DELETE' and rule.rule == '/api/channels/<cid>'):
                        continue
                    if x == 'a' and rule.rule.startswith(('/api/admin/people/', '/api/admin/downloads', '/api/admin/requests/')):
                        continue  # what these are for
                    for path in self.paths(rule.rule, ids):
                        with self.subTest(f'{x} {method} {path}'):
                            form = {'file': (io.BytesIO(json.dumps({'version': 1, **body, 'settings': {'quality': '480'}}).encode()), 'x.json')}
                            kw = {'data': form, 'content_type': 'multipart/form-data'} if '/import' in path or path.endswith('/subtitles') else {'json': body}
                            r = client.open(path, method=method, headers=headers, **kw)
                            self.assertLess(r.status_code, 500, r.get_data(as_text=True)[:300])
                            backend._tidy()
                            for y in others:
                                self.assertEqual(self.rows_of(y), before[y])
                            asked += r.status_code < 300
        self.assertGreater(asked, least)

    def test_the_log_names_nobody(self):
        """A log is read by whoever looks after the server, and it is passed on when something is wrong."""
        stubs = [{'id': v, 'title': f'Video {v}', 'duration': 300, 'url': f'https://youtu.be/{v}', 'thumbnail': ''} for v in ('new-one', 'new-two', 'a-gone')]
        for x, who in self.who.items():  # numbers that are nowhere by chance
            following.change(self.conn, who, 'UCall', {'max_days_old': 0, 'enabled': True, 'quality': '480', 'notify': True})
        kit.fill(self.conn, 'people', {'id': 7654321, 'name': 'ZZFOURTH', 'role': 'member', 'added': kit.ago()}); self.conn.commit()
        following.follow(self.conn, 7654321, {'id': 'UCall', 'name': 'All', 'url': 'https://www.youtube.com/@all', 'download_mode': 'all'})
        people.save_settings(self.conn, 7654321, {'auto_delete_days': 1, 'smart_retention_days': 1, 'rejected_retention_days': 1}, server=False)
        for vid, state in (('f-old', 'active'), ('f-no', 'rejected')):
            kit.video(self.conn, vid, 7654321, state, channel_id='UCall', downloaded_at=kit.ago(days=60), added=kit.ago(days=60), placed=kit.ago(days=60), since=kit.ago(days=60))
        access.turn(self.conn, True)
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, None)), mock.patch.object(backend.time, 'sleep'), self.assertLogs(level='DEBUG') as log:
            backend.check_for_new_videos(); backend.check_for_new_videos('UCall', person=7654321)
            backend._auto_delete_old_videos(); backend._auto_delete_rejected(); backend._smart_retention(); backend._enforce_channel_retention(); backend._tidy()
            client = kit.client('ZZFOURTH')
            client.post('/api/downloads/cancel-all'); client.delete('/api/channels/UCall')
        self.assertGreater(len(log.output), 5)
        self.assertNotRegex('\n'.join(log.output), 'ZZFOURTH|7654321|[Pp]erson')

    def test_the_person_can_not_be_forgotten(self):
        for module, for_all in FOR_ALL.items():
            for name, f in inspect.getmembers(module, inspect.isfunction):
                if f.__module__ != module.__name__ or name.startswith('_') or name in for_all:
                    continue
                with self.subTest(f'{module.__name__}.{name}'):
                    given = list(inspect.signature(f).parameters.values())
                    self.assertEqual([p.name for p in given[:2]], ['conn', 'person'])
                    self.assertIs(given[1].default, inspect.Parameter.empty)


class SharedTests(unittest.TestCase):
    """Noor has a video. I want it too."""

    def setUp(self):
        self.conn, self.noor = kit.empty_library(self), None
        self.noor = people.add(self.conn, 'Noor')
        following.follow(self.conn, 1, {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a', 'download_mode': 'all'})
        following.change(self.conn, 1, 'UCa', {'notify': True})
        for vid, title in (('night-train', 'A night train'), ('teaser-clip', 'The teaser')): kit.video(self.conn, vid, self.noor, title=title, downloaded_at=kit.ago(days=40))
        rules.make_rule(self.conn, 1, name='Trains', pattern='train', tag_id=rules.make_tag(self.conn, 1, 'Trains', '#00bcd4')); rules.make_rule(self.conn, 1, name='No teasers', pattern='teaser', action='reject')
        kit.save_settings({**kit.settings(), 'ntfy_url': 'https://ntfy.invalid/me', 'min_free_gb': 0})
        self.client = backend.app.test_client()

    def ask(self, method, path, **kw):
        return self.client.open('/api' + path, method=method, headers=kit.KEY, **kw)

    def forget_mine(self):
        self.conn.execute('DELETE FROM library WHERE person = 1'); self.conn.execute('DELETE FROM video_tags'); self.conn.commit()

    def test_what_is_here_comes_at_once(self):
        stub = lambda vid: {'id': vid, 'title': vid, 'duration': 300, 'url': f'https://www.youtube.com/watch?v={vid}', 'thumbnail': ''}  # noqa: E731

        def check():
            with mock.patch.object(backend, 'fetch_channel_videos', return_value=([stub(v) for v in ('night-train', 'teaser-clip')], None)):
                backend.check_for_new_videos('UCa', person=1)
        ways = {'a link': ('uncategorized', 0, lambda: [self.ask('POST', '/downloads/oneoff', json={'url': f'https://youtu.be/{v}'}) for v in ('night-train', 'teaser-clip')]),
                'Browse': ('UCa', 0, lambda: self.ask('POST', '/videos/download', json={'video_ids': ['night-train', 'teaser-clip'], 'channel_id': 'UCa'})),
                'a playlist': ('uncategorized', 0, lambda: self.ask('POST', '/playlists/import', json={'videos': [stub('night-train'), stub('teaser-clip')]})),
                'a check': ('UCa', 40, check)}  # at the day it was downloaded, so it does not push newer ones down
        hers = library.states(self.conn, self.noor)
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=AssertionError('asks YouTube')), mock.patch.object(backend.messages, 'new_video') as told:
            for way, (cid, days, act) in ways.items():
                with self.subTest(way):
                    self.forget_mine(); act()
                    self.assertEqual(library.states(self.conn, 1), {'night-train': 'active', 'teaser-clip': 'rejected'})
                    self.assertEqual([r[0] for r in self.conn.execute('SELECT video_id FROM video_tags')], ['night-train'])
                    first = self.ask('GET', '/feed').get_json()['videos'][0]
                    self.assertEqual((first['id'], first['channel_id'], first['ghost']), ('night-train', cid, False))
                    self.assertAlmostEqual(kit.age(first['downloaded_at']), days * 86400, delta=60)
                    self.assertEqual((downloads.rows(self.conn), library.states(self.conn, self.noor)), ([], hers))
        told.assert_not_called()

    def test_deleting_and_taking_back_while_she_has_it(self):
        path = backend.DOWNLOADS_DIR / 'Channel A/night-train.mp4'
        self.ask('POST', '/downloads/oneoff', json={'url': 'https://youtu.be/night-train'})
        self.assertEqual(self.ask('DELETE', '/videos/night-train').status_code, 200)
        self.assertEqual((kit.state('night-train'), self.ask('GET', '/watch/night-train').get_json()['file_path'], path.exists()), ('removed', '', True))
        self.assertEqual(self.ask('POST', '/videos/night-train/restore').get_json(), {'ok': True, 'there': True})
        self.assertEqual((kit.state('night-train'), downloads.rows(self.conn)), ('active', []))
        self.ask('DELETE', '/videos/night-train'); library.remove(self.conn, self.noor, ['night-train']); backend._tidy()
        self.assertFalse(path.exists())  # nobody has it now

    def test_only_what_i_wait_for(self):
        for who, vid in ((1, 'mine'), (1, 'ours'), (self.noor, 'ours'), (self.noor, 'hers')): kit.want({'id': vid, 'title': vid}, 'UCa', person=who)
        going = lambda: [d['id'] for d in self.ask('GET', '/changes').get_json()['downloads']]  # noqa: E731
        self.assertEqual((going(), self.ask('GET', '/status').get_json()['downloads']['active']), (['mine', 'ours'], 2))
        for path in ('/downloads/hers/cancel', '/downloads/queue/hers/run', '/downloads/queue/hers/retry'): self.assertEqual(self.ask('POST', path).status_code, 404, path)
        self.assertEqual(self.ask('PUT', '/downloads/queue/hers/priority', json={'priority': 99}).status_code, 404)
        for _ in range(2): backend._next_download()
        self.addCleanup(backend.remove_dl, 'mine'); self.addCleanup(backend.remove_dl, 'ours')
        self.ask('POST', '/downloads/cancel-all')
        self.assertEqual((backend.is_cancelled('mine'), backend.is_cancelled('ours')), (True, False))  # hers goes on
        self.assertEqual((going(), [r['video_id'] for r in downloads.rows(self.conn)]), (['mine'], ['ours', 'hers']))


if __name__ == '__main__':
    unittest.main()
