"""Messages: who hears of what, where it goes, and that a dead server holds nobody up."""
import http.server
import json
import re
import socket
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import following
import kit
import messages
import people
from test_sharing import Family

backend = kit.backend
TOKEN = 'tk_' + 'madeup' * 4 + 'token'
FILM = {'id': 'film0000001', 'title': 'Harbour lights — 2026', 'thumbnail': 'https://i.ytimg.com/f.jpg'}

REALLY_SOON = messages._soon


class Post(unittest.TestCase):
    """A made-up ntfy server and webhook, which keep what they get."""
    silent = 99  # so many times one of them gives no answer

    def post_office(self):
        got = self.got = []

        class Takes(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers['Content-Length'])).decode()
                got.append((self.path, {k.lower(): v for k, v in self.headers.items()}, body))
                if 'silent' in self.path and sum(path == self.path for path, _, _ in got) <= Post.silent: self.close_connection = True; return  # it has the message, and says nothing
                known, locked = self.headers.get('Authorization') == 'Bearer ' + TOKEN, 'locked' in self.path
                self.send_response(504 if 'waited' in self.path else 503 if 'away' in self.path and sum(path == self.path for path, _, _ in got) < 3 else 404 if 'nowhere' in self.path else 302 if 'elsewhere' in self.path else 403 if 'forbidden' in self.path or locked and 'Authorization' not in self.headers else 401 if locked and not known else 200)
                if 'elsewhere' in self.path: self.send_header('Location', '/a-login-page')
                said = b'{"answers": true}' if '/untube/' in self.path else b''
                self.send_header('Content-Length', str(len(said))); self.end_headers(); self.wfile.write(said)

            def do_GET(self):
                got.append((self.path, {k.lower(): v for k, v in self.headers.items()}, 'GET')); self.send_response(404 if 'nowhere' in self.path else 302 if 'elsewhere' in self.path else 403 if 'forbidden' in self.path else 200)
                if 'elsewhere' in self.path: self.send_header('Location', '/a-login-page')
                said = b'{"links": true}' if '/untube/' in self.path else b'<title>Sign in</title>' if 'plain' in self.path else b''
                self.send_header('Content-Length', str(len(said))); self.end_headers(); self.wfile.write(said)

            def log_message(self, *a): pass
        office = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Takes)
        threading.Thread(target=office.serve_forever, args=(.01,), daemon=True).start()
        self.addCleanup(office.server_close); self.addCleanup(office.shutdown)
        at_once = mock.patch.object(messages, '_soon', lambda send, *a: send(*a)); at_once.start(); self.addCleanup(at_once.stop)
        self.not_asked = mock.patch.object(messages, 'kept_out', lambda base: False); self.not_asked.start(); self.addCleanup(mock.patch.stopall)  # nobody asks the outside world here
        return f'http://127.0.0.1:{office.server_port}'

    def paths(self):
        return sorted(path for path, _, _ in self.got)


class MessagesCase(Post, Family):
    def setUp(self):
        super().setUp()
        self.at = self.post_office()
        people.save_server(self.conn, {'ntfy_server': self.at, 'app_url': 'https://tube.example.com/'})
        messages._last_disk = None

    def own(self, name, **sent):
        people.save_settings(self.conn, self.who[name], {**people.settings(self.conn, self.who[name]), **sent}, server=False)

    def on(self, *names):
        return [messages.turn(self.conn, self.who[name], True) for name in names]

    def turn(self, client, on):
        r = client.put('/api/me/messages', json={'on': on})
        return r.status_code, r.get_json()


class AddressTests(MessagesCase):
    def test_a_topic_nobody_guesses(self):
        self.assertEqual(self.noor.get('/api/me/messages').get_json(), {'on': False, 'own': False, 'topic': '', 'server': self.at, 'address': '', 'login': False, 'missed': None})
        status, now = self.turn(self.noor, True)
        self.assertEqual((status, now['on'], now['own'], now['address']), (200, True, False, f"{self.at}/{now['topic']}"))
        self.assertRegex(now['topic'], r'^untube-[a-z0-9]{16}$')  # so a server can allow untube-*
        self.assertEqual(self.noor.get('/api/me/messages').get_json(), now)
        self.assertEqual(self.turn(self.noor, True)[1], now)  # on again while it is on
        self.assertNotEqual(self.turn(self.sam, True)[1]['topic'], now['topic'])

    def test_off_forgets_it(self):
        first = self.turn(self.noor, True)[1]['topic']
        self.assertEqual(self.turn(self.noor, False)[1], {'on': False, 'own': False, 'topic': '', 'server': self.at, 'address': '', 'login': False, 'missed': None})
        self.assertNotIn(first, self.conn.execute('SELECT settings FROM people WHERE id = ?', (self.who['Noor'],)).fetchone()[0])
        self.assertNotEqual(self.turn(self.noor, True)[1]['topic'], first)

    def test_the_server_changes_and_everybody_follows(self):
        topic = self.turn(self.noor, True)[1]['topic']
        people.save_server(self.conn, {'ntfy_server': 'https://push.example'})
        self.assertEqual(messages.address(self.conn, self.who['Noor']), 'https://push.example/' + topic)
        people.save_server(self.conn, {'ntfy_server': ''})
        self.assertEqual(self.noor.get('/api/me/messages').get_json(), {'on': False, 'own': False, 'topic': '', 'server': '', 'address': '', 'login': False, 'missed': None})
        self.assertEqual(self.turn(self.sam, True), (409, {'error': 'An admin has to choose a server for messages first.'}))

    def test_only_an_admin_has_an_address_of_their_own(self):
        self.own('Robin', ntfy_url='https://robin.example/mine'); self.own('Noor', ntfy_url='https://noor.example/mine')
        self.assertEqual(self.robin.get('/api/me/messages').get_json(), {'on': True, 'own': True, 'topic': '', 'server': self.at, 'address': 'https://robin.example/mine', 'login': False, 'missed': None})
        self.assertEqual(messages.address(self.conn, self.who['Noor']), '')
        self.on('Robin', 'Noor')
        self.assertEqual(messages.address(self.conn, self.who['Robin']), 'https://robin.example/mine')
        self.assertTrue(messages.address(self.conn, self.who['Noor']).startswith(self.at))

    def test_a_member_can_not_set_one(self):
        for sent in ({'ntfy_url': 'https://noor.example/x'}, {'ntfy_topic': 'guessme'}, {'ntfy_server': 'https://noor.example'}):
            self.assertEqual(self.noor.put('/api/settings', json=sent).status_code, 200)
        own = people.settings(self.conn, self.who['Noor'])
        self.assertEqual((own['ntfy_url'], own.get('ntfy_topic', ''), own['ntfy_server']), ('', '', self.at))
        import io
        file = lambda: {'file': (io.BytesIO(json.dumps({'version': 1, 'settings': {'ntfy_url': 'https://noor.example/x'}}).encode()), 'x.json')}
        self.assertEqual(self.noor.post('/api/import', data=file()).status_code, 403)
        self.assertEqual(self.robin.put('/api/settings', json={'ntfy_url': 'https://robin.example/x', 'ntfy_topic': 'guessme'}).status_code, 200)
        own = people.settings(self.conn, self.who['Robin'])
        self.assertEqual((own['ntfy_url'], own.get('ntfy_topic', '')), ('https://robin.example/x', ''))

    def test_nobody_reads_the_topic_of_another(self):
        topic = self.turn(self.noor, True)[1]['topic']
        for client in (self.robin, self.sam, kit.client('Robin', proved=True)):
            for path in ('/api/settings', '/api/me', '/api/me/messages', '/api/admin/people', '/api/admin/settings', '/api/export', f"/api/admin/people/{self.who['Noor']}"):
                self.assertNotIn(topic, client.get(path).get_data(as_text=True), path)
        self.assertNotIn(topic, self.noor.get('/api/me/data').get_data(as_text=True))

    def test_signing_in_is_turned_off(self):
        for name in ('Noor', 'Sam', 'Finn'):
            people.remove(self.conn, self.who[name])
        self.on('Robin')
        self.assertEqual(kit.client('Robin', proved=True).delete('/api/several').status_code, 200)
        self.assertEqual(messages.address(self.conn, 1), '')
        self.assertNotIn('ntfy_topic', kit.settings())


class WhoHearsTests(MessagesCase):
    def test_a_new_video_for_each_follower(self):
        first, second = self.on('Robin', 'Noor')
        for name in ('Robin', 'Noor', 'Sam'):
            messages.new_video(self.conn, self.who[name], FILM, {'id': 'UCa', 'name': 'Zoë’s trains'})
        self.assertEqual(self.paths(), sorted(['/' + first, '/' + second]))
        for _, headers, body in self.got:
            self.assertEqual((headers['click'], headers['attach'], body), ('https://tube.example.com/#watch/film0000001', FILM['thumbnail'], FILM['title']))
            self.assertRegex(headers['title'], r'^=\?UTF-8\?')

    def test_the_webhook_hears_what_the_first_admin_hears(self):
        people.save_server(self.conn, {'webhook_url': self.at + '/hook'})
        messages.new_video(self.conn, self.who['Noor'], FILM, {'id': 'UCa', 'name': 'Trains'})
        self.assertEqual(self.got, [])
        messages.new_video(self.conn, 1, FILM, {'id': 'UCa', 'name': 'Trains'})
        self.assertEqual([(p, json.loads(b)) for p, _, b in self.got], [('/hook', {
            'channel': 'Trains', 'channel_id': 'UCa', 'title': FILM['title'], 'video_id': FILM['id'], 'thumbnail': FILM['thumbnail'], 'url': 'https://tube.example.com/#watch/film0000001'})])

    def test_about_the_server_to_every_admin_once(self):
        people.save_server(self.conn, {'webhook_url': self.at + '/hook'})
        people.change(self.conn, self.who['Noor'], role='admin')
        first, second, _ = self.on('Robin', 'Noor', 'Sam')
        messages.about_server(self.conn, 'download_failed', 'Download failed', 'It gave up', {'id': 'v', 'channel_id': 'UCa', 'channel_name': 'Trains', 'thumbnail': 'https://i.ytimg.com/v.jpg'})
        self.assertEqual(self.paths(), sorted(['/' + first, '/' + second, '/hook']))
        by = {path: (headers, body) for path, headers, body in self.got}
        self.assertEqual((by['/' + first][1], by['/' + first][0]['attach']), ('Download failed: It gave up', 'https://i.ytimg.com/v.jpg'))
        self.assertEqual(json.loads(by['/hook'][1]), {'event': 'download_failed', 'title': 'Download failed', 'message': 'It gave up', 'channel': 'Trains', 'channel_id': 'UCa', 'video_id': 'v', 'thumbnail': 'https://i.ytimg.com/v.jpg'})
        self.got.clear()
        for name in ('Robin', 'Noor'):
            self.own(name, ntfy_url=self.at + '/together')
        messages.about_server(self.conn, 'x', 'Something')
        self.assertEqual(self.paths(), ['/hook', '/together'])

    def test_a_question_goes_to_the_admins(self):
        people.save_server(self.conn, {'webhook_url': self.at + '/hook'})
        people.change(self.conn, self.who['Sam'], asks=True)
        first, _ = self.on('Robin', 'Noor')
        info = {'id': 'UCnew', 'name': 'Two Wheels North', 'url': 'https://www.youtube.com/@twowheels', 'thumbnail': 'https://i.ytimg.com/b.jpg'}
        with mock.patch.object(backend, 'get_channel_info', return_value=info), mock.patch.object(backend, '_look_soon'):
            for _ in range(2):  # the same question again is no second message
                self.assertEqual(self.sam.post('/api/channels', json={'url': '@twowheels'}).status_code, 202)
        (path, headers, body), = self.got
        self.assertEqual((path, headers['title'], body, headers['click']), ('/' + first, 'Sam wants to add a channel', 'Two Wheels North', 'https://tube.example.com/#admin/requests'))
        self.got.clear()
        with mock.patch.object(backend, 'fetch_video_stub', return_value={'id': 'film0000001', 'title': 'Harbour lights', 'duration': 60}):
            self.assertEqual(self.sam.post('/api/downloads/oneoff', json={'url': 'https://youtu.be/film0000001'}).status_code, 202)
        self.assertEqual([(h['title'], b) for _, h, b in self.got], [('Sam wants to add a video', 'Harbour lights')])

    def test_somebody_asks_to_watch_along(self):
        """In the language of who gets it, and only whom it is for. Not what plays, nor the code: the server for messages may be a public one."""
        self.own('Sam', language='nl'); first, second, third = self.on('Robin', 'Noor', 'Sam')
        messages.along(self.conn, self.who['Robin'], [self.who['Noor'], self.who['Sam']])
        self.assertEqual({p: (h['title'], b, h['click']) for p, h, b in self.got}, {'/' + second: ('UnTube', 'Robin asks you to watch along', 'https://tube.example.com/#feed'), '/' + third: ('UnTube', 'Robin vraagt je om mee te kijken', 'https://tube.example.com/#feed')})

    def test_the_older_videos_of_a_channel(self):
        people.change(self.conn, self.who['Sam'], asks=True); self.on('Robin')
        following.follow(self.conn, self.who['Sam'], {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a', 'download_mode': 'latest'})
        with mock.patch.object(backend, '_look_soon'):
            self.assertEqual(self.sam.put('/api/channels/UCa', json={'download_mode': 'all'}).status_code, 202)
        self.assertEqual([(h['title'], b) for _, h, b in self.got], [('Sam wants the older videos of a channel', 'Channel A')])

    def test_no_space_at_most_every_six_hours(self):
        first, = self.on('Robin')
        messages.disk_low(self.conn, 1.23, 5); messages.disk_low(self.conn, 1.2, 5)
        self.assertEqual([(p, b) for p, _, b in self.got], [('/' + first, 'Low disk space: Only 1.2 GB free on the downloads volume (minimum 5 GB). Downloads are paused until space is available.')])
        with mock.patch.object(messages.time, 'monotonic', return_value=time.monotonic() + 6 * 3600 + 1):
            messages.disk_low(self.conn, 1.2, 5)
        self.assertEqual(len(self.got), 2)
        messages._last_disk = None; people.save_server(self.conn, {'notify_disk': False}); messages.disk_low(self.conn, 1.2, 5)
        self.assertEqual(len(self.got), 2)


class LanguageTests(MessagesCase):
    """Everybody hears it in the language of their own UnTube."""
    def test_each_in_their_own(self):
        people.change(self.conn, self.who['Noor'], role='admin')
        first, second, third = self.on('Robin', 'Noor', 'Sam')
        self.own('Noor', language='nl'); self.own('Sam', language='nl')
        for name in ('Robin', 'Sam'):
            messages.new_video(self.conn, self.who[name], FILM, {'id': 'UCa', 'name': 'Trains'})
        self.assertEqual({p: h['title'] for p, h, _ in self.got}, {'/' + first: 'New video from Trains', '/' + third: 'Nieuwe video van Trains'})
        self.got.clear(); messages.about_server(self.conn, 'download_failed', 'Download failed', 'Harbour lights gave up after 5 attempts: a Short')
        self.assertEqual({p: b for p, _, b in self.got}, {'/' + first: 'Download failed: Harbour lights gave up after 5 attempts: a Short', '/' + second: 'Download mislukt: Harbour lights is opgegeven na 5 pogingen: a Short'})
        self.got.clear(); messages.disk_low(self.conn, 1.2, 5)
        self.assertEqual({p: b for p, _, b in self.got}['/' + second], 'Weinig schijfruimte: Nog maar 1.2 GB vrij op de schijf met de downloads (minstens 5 GB nodig). Downloads zijn gepauzeerd tot er weer ruimte is.')
        self.got.clear(); messages.question(self.conn, self.who['Sam'], 'channel', {'name': 'Two Wheels North'})
        self.assertEqual({p: h['title'] for p, h, _ in self.got}, {'/' + first: 'Sam wants to add a channel', '/' + second: 'Sam wil een kanaal toevoegen'})

    def test_as_the_device_is_what_it_said_last(self):
        topic, = self.on('Sam')
        def title():
            self.got.clear(); messages.new_video(self.conn, self.who['Sam'], FILM, {'id': 'UCa', 'name': 'Trains'}); return self.got[0][1]['title']
        self.assertEqual(title(), 'New video from Trains')
        for header, says in (('nl-BE,nl;q=0.9,en;q=0.8', 'Nieuwe video van Trains'), ('en-GB,nl;q=0.5', 'New video from Trains'), ('fr-BE,nl;q=0.5', 'Nieuwe video van Trains'), ('fr', 'New video from Trains'), ('', 'New video from Trains')):
            with self.subTest(header):
                self.assertEqual(self.sam.get('/api/settings', headers={'Accept-Language': header}).status_code, 200)
                self.assertEqual(title(), says)
        self.own('Sam', language='nl'); self.sam.get('/api/settings', headers={'Accept-Language': 'en'})
        self.assertEqual(title(), 'Nieuwe video van Trains')

    def test_nothing_is_written_when_nothing_changed(self):
        self.sam.get('/api/settings', headers={'Accept-Language': 'nl'}); before = self.conn.execute('SELECT total_changes()').fetchone()[0], self.conn.execute('PRAGMA data_version').fetchone()[0]
        self.sam.get('/api/settings', headers={'Accept-Language': 'nl'})
        self.assertEqual((self.conn.execute('SELECT total_changes()').fetchone()[0], self.conn.execute('PRAGMA data_version').fetchone()[0]), before)

    def test_the_webhook_speaks_as_the_first_admin(self):
        people.save_server(self.conn, {'webhook_url': self.at + '/hook'}); self.own('Robin', language='nl')
        messages.about_server(self.conn, 'channel_paused', 'Channel paused', 'Trains was paused after 5 failed checks: no answer')
        got = json.loads(self.got[-1][2]); self.assertEqual((got['event'], got['title'], got['message']), ('channel_paused', 'Kanaal gepauzeerd', 'Trains is gepauzeerd na 5 mislukte controles: no answer'))

    def test_every_message_has_its_dutch(self):
        """What the code says and the list of Dutch texts belong together, in both directions."""
        import speaking
        said = set()
        for name in ('messages.py', 'app.py', 'wishes.py'):
            code = (Path(speaking.__file__).parent / name).read_text()
            said |= {k for k in speaking.NL if all(part in code for part in k.split('{}'))}
        self.assertEqual(said, set(speaking.NL))
        for k, v in speaking.NL.items():
            self.assertEqual(k.count('{}'), v.count('{}'), k)


class TokenTests(MessagesCase):
    """An ntfy server that only takes messages of who it knows."""

    def setUp(self):
        super().setUp()
        people.save_server(self.conn, {'ntfy_server': self.at + '/locked'})
        self.admin = kit.client('Robin', proved=True)

    def token(self, token=TOKEN):
        r = self.admin.put('/api/admin/ntfy', json={'token': token})
        return r.status_code, r.get_json()

    def tries(self, name='Noor'):
        r = kit.client(name).post('/api/me/messages')
        return r.status_code, r.get_json().get('error', '')

    def test_it_opens_the_server(self):
        self.on('Noor'); self.assertEqual(self.tries(), (502, 'The ntfy server only takes messages with an access token (403). An admin fills it in below the address of that server.'))
        self.assertEqual(self.token(f' {TOKEN} '), (200, {'server': self.at, 'at': self.at, 'set': True}))
        self.assertEqual(self.tries(), (200, '')); self.assertEqual(self.got[-1][1]['authorization'], 'Bearer ' + TOKEN)

    def test_the_wrong_one(self):
        self.on('Noor'); self.token(TOKEN[:-1] + 'x'); self.assertEqual(self.tries(), (502, 'The ntfy server does not accept the access token (401).'))

    def test_one_that_may_not_write_there(self):
        self.on('Noor'); people.save_server(self.conn, {'ntfy_server': self.at + '/forbidden'}); self.token()
        self.assertEqual(self.tries(), (502, 'The access token may not send to this topic (403). Its user needs the right to write there. The topics that UnTube makes begin with untube-.'))

    def test_every_message_brings_it(self):
        self.on('Robin', 'Noor'); self.token()
        messages.new_video(self.conn, self.who['Noor'], FILM, {'id': 'UCa', 'name': 'Trains'}); messages.about_server(self.conn, 'x', 'Low disk space')
        self.assertEqual([h.get('authorization') for _, h, _ in self.got], ['Bearer ' + TOKEN] * 2)

    def test_only_for_the_server_it_was_given_for(self):
        self.on('Noor'); self.token(); other = self.at.replace('127.0.0.1', 'localhost')
        people.save_server(self.conn, {'ntfy_server': other, 'webhook_url': self.at + '/hook'}); self.own('Robin', ntfy_url=other + '/mine')
        self.tries(); self.tries('Robin'); messages.about_server(self.conn, 'x', 'Low disk space')
        self.assertEqual(len(self.got), 4); self.assertTrue(all('authorization' not in h for _, h, _ in self.got))
        self.assertEqual(self.admin.get('/api/admin/ntfy').get_json(), {'server': other, 'at': self.at, 'set': True}); self.assertFalse(self.noor.get('/api/me/messages').get_json()['login'])
        self.assertEqual(self.token()[1], {'server': other, 'at': other, 'set': True}); self.tries(); self.assertEqual(self.got[-1][1]['authorization'], 'Bearer ' + TOKEN)

    def test_an_own_address_on_the_same_server(self):
        self.token(); self.own('Robin', ntfy_url=self.at + '/locked/mine'); self.assertEqual(self.tries('Robin'), (200, ''))

    def test_a_page_of_something_in_front_is_no_success(self):
        """That page answers 200 to whoever is sent there, and the message would be gone."""
        self.on('Noor'); self.token(); people.save_server(self.conn, {'ntfy_server': self.at + '/elsewhere'})
        self.assertEqual(self.tries(), (502, 'The ntfy server sends UnTube on to another page (302), such as one to sign in. Fill in the address where ntfy itself answers.'))
        self.assertEqual(len(self.got), 1)

    def test_nobody_gets_to_see_it(self):
        self.on('Noor'); self.token()
        for path in ('/api/admin/ntfy', '/api/admin/settings', '/api/settings', '/api/export', '/api/me/data', '/api/me/messages', '/api/me'):
            r = self.admin.get(path); self.assertEqual(r.status_code, 200, path); self.assertNotIn(TOKEN, r.get_data(as_text=True), path)
        self.assertTrue(self.noor.get('/api/me/messages').get_json()['login'])
        for client in (self.noor, self.sam):
            self.assertEqual((client.get('/api/admin/ntfy').status_code, client.put('/api/admin/ntfy', json={'token': TOKEN}).status_code), (403, 403))
        people.save_server(self.conn, {'ntfy_server': self.at + '/nowhere'})
        with self.assertLogs('messages', 'WARNING') as log, mock.patch.object(messages, '_soon', REALLY_SOON):
            messages.about_server(self.conn, 'x', 'Low disk space'); messages.new_video(self.conn, self.who['Noor'], FILM, {'id': 'UCa', 'name': 'Trains'})
            end = time.monotonic() + 3
            while not log.output and time.monotonic() < end:
                time.sleep(.01)
        self.assertIn('404', str(log.output)); self.assertNotIn(TOKEN, str(log.output))

    def test_removed(self):
        self.on('Noor'); self.token(); self.assertEqual(self.token(''), (200, {'server': self.at, 'at': '', 'set': False}))
        self.assertNotIn(TOKEN, str([tuple(r) for r in self.conn.execute('SELECT * FROM settings')])); self.assertEqual(self.tries()[0], 502); self.assertFalse(self.noor.get('/api/me/messages').get_json()['login'])

    def test_what_is_no_token(self):
        for sent in ('a password', 'tk_', TOKEN + '\nX: y', 'tk_' + 'x' * 300, 5, None):
            self.assertEqual(self.token(sent), (400, {'error': 'An access token of ntfy begins with tk_.'}), sent)
        people.save_server(self.conn, {'ntfy_server': ''}); self.assertEqual(self.token(), (400, {'error': 'Fill in the address of the ntfy server first.'}))


class AloneTests(Post):
    """While nobody signs in there is one address, with the topic in it."""

    def test_the_token_goes_with_it(self):
        kit.empty_library(self); at, client = self.post_office(), kit.client(); before = kit.settings()
        ask = lambda how, path, **sent: (lambda r: (r.status_code, r.get_json()))(getattr(client, how)(path, headers=kit.KEY, **sent))
        kit.save_settings({**before, 'ntfy_url': '', 'ntfy_server': '', 'webhook_url': ''}); self.assertEqual(ask('put', '/api/admin/ntfy', json={'token': TOKEN})[0], 400)
        ask('put', '/api/settings', json={'ntfy_url': at + '/locked'}); self.assertIn('(403)', ask('post', '/api/notifications/test')[1]['ntfy'])
        self.assertEqual(ask('put', '/api/admin/ntfy', json={'token': TOKEN}), (200, {'server': at, 'at': at, 'set': True}))
        self.assertEqual(ask('post', '/api/notifications/test'), (200, {'ntfy': 'ok'}))
        self.assertEqual((client.get('/api/admin/ntfy').status_code, ask('get', '/api/admin/ntfy')[0]), (401, 200))  # the address may hold a secret


class TryingTests(MessagesCase):
    def test_it(self):
        self.assertEqual((self.noor.post('/api/me/messages').status_code, self.noor.post('/api/me/messages').get_json()), (409, {'error': 'Turn it on first.'}))
        topic, = self.on('Noor')
        self.assertEqual((lambda r: (r.status_code, r.get_json()))(self.noor.post('/api/me/messages')), (200, {'ok': True}))
        (path, headers, body), = self.got
        self.assertEqual((path, headers['title'], headers['click'], body), ('/' + topic, 'UnTube test', 'https://tube.example.com/', 'UnTube test notification'))

    def test_the_server_says_no(self):
        self.on('Noor'); people.save_server(self.conn, {'ntfy_server': self.at + '/nowhere'})
        r = self.noor.post('/api/me/messages')
        self.assertEqual(r.status_code, 502); self.assertIn('404', r.get_json()['error'])

    def test_the_one_for_admins_uses_the_topic_too(self):
        topic, _ = self.on('Robin', 'Noor')
        self.assertEqual(self.robin.post('/api/notifications/test').get_json(), {'ntfy': 'ok'})
        self.assertEqual(self.paths(), ['/' + topic])


class MissedTests(MessagesCase):
    """A message that does not arrive: it goes again when that can help, and somebody sees it."""

    def setUp(self):
        super().setUp(); messages._missed.clear(); self.addCleanup(messages._missed.clear)
        at_once = mock.patch.object(messages, 'PAUSES', (0, 0, 0)); at_once.start(); self.addCleanup(at_once.stop)

    def send(self, name='Noor', token=''):
        messages._deliver(messages._phone, messages.address(self.conn, self.who[name]), 'UnTube', 'Hello', '', '', token)

    def missed(self, name):
        got = messages.missed(self.conn, self.who[name]); return got and (got['to'], got['why'])

    def through(self, server):
        people.save_server(self.conn, {'ntfy_server': self.at + server})

    def test_refused_it_does_not_go_again_and_is_seen(self):
        self.on('Noor'); self.assertIsNone(self.missed('Noor')); self.through('/locked'); self.send(token=TOKEN + 'x')
        self.assertEqual((len(self.got), self.missed('Noor')), (1, ('phone', 'The ntfy server does not accept the access token (401).')))
        self.assertRegex(messages.missed(self.conn, self.who['Noor'])['at'], r'^20\d\d-')

    def test_a_server_that_is_away_for_a_moment_gets_it_later(self):
        self.on('Noor'); self.through('/away'); self.send(); self.assertEqual([body for _, _, body in self.got], ['Hello'] * 3); self.assertIsNone(self.missed('Noor'))

    def test_one_that_stays_away(self):
        self.on('Noor'); gone = socket.create_server(('127.0.0.1', 0)); at = f'http://127.0.0.1:{gone.getsockname()[1]}'; gone.close(); people.save_server(self.conn, {'ntfy_server': at})
        with self.assertLogs(messages.logger, 'WARNING') as log: self.send()
        self.assertEqual((len(log.output), self.missed('Noor')), (1, ('phone', 'The ntfy server does not answer.')))

    def test_what_may_have_arrived_goes_again_only_once(self):
        self.on('Noor'); self.through('/silent')
        with self.assertLogs(messages.logger, 'WARNING') as log: self.send()
        self.assertEqual((len(self.got), len(log.output), self.missed('Noor')), (2, 1, ('phone', 'The ntfy server does not answer.')))
        self.got.clear(); messages._deliver(messages._hook, self.at + '/silent/hook', {'title': 'x'}); self.assertEqual(len(self.got), 2)

    def test_and_then_it_can_be_well(self):
        self.on('Noor'); self.through('/silent')
        with mock.patch.object(Post, 'silent', 1): self.send()
        self.assertEqual((len(self.got), self.missed('Noor')), (2, None))

    def test_a_proxy_that_waited_in_vain_may_have_passed_it_on(self):
        self.on('Noor'); self.through('/waited'); self.send(); self.assertEqual(len(self.got), 2)

    def test_it_is_over_once_something_arrives(self):
        self.on('Noor'); self.through('/locked'); self.send(token=TOKEN + 'x'); self.send(token=TOKEN); self.assertIsNone(self.missed('Noor'))
        self.send(token=TOKEN + 'x'); self.assertIsNotNone(self.missed('Noor')); self.admin = kit.client('Robin', proved=True); self.admin.put('/api/admin/ntfy', json={'token': TOKEN}); self.assertEqual(kit.client('Noor').post('/api/me/messages').status_code, 200); self.assertIsNone(self.missed('Noor'))  # by trying it

    def test_who_hears_of_it(self):
        self.on('Noor', 'Sam'); self.through('/locked'); self.send('Noor', TOKEN + 'x')
        self.assertEqual([bool(self.missed(name)) for name in ('Noor', 'Sam', 'Robin')], [True, False, True])  # an admin can do something about it
        messages.turn(self.conn, self.who['Noor'], False); self.assertIsNone(self.missed('Robin'))  # nobody waits for it any more

    def test_the_webhook_is_for_admins(self):
        self.on('Noor'); people.save_server(self.conn, {'webhook_url': self.at + '/nowhere'}); messages._deliver(messages._hook, self.at + '/nowhere', {'title': 'x'})
        self.assertEqual((self.missed('Robin'), self.missed('Noor'), len(self.got)), (('webhook', 'HTTP Error 404: Not Found'), None, 1))

    def test_the_first_page_of_settings_and_the_dashboard_get_it(self):
        self.on('Noor'); self.through('/locked'); self.send(token=TOKEN + 'x')
        for name in ('Noor', 'Robin'): self.assertEqual(kit.client(name).get('/api/status').get_json()['messages']['why'], 'The ntfy server does not accept the access token (401).')
        self.assertIsNone(kit.client('Sam').get('/api/status').get_json()['messages']); self.assertEqual(kit.client('Noor').get('/api/me/messages').get_json()['missed']['to'], 'phone')


class DeadServerTests(Family):
    """It takes a connection and never answers."""

    def setUp(self):
        super().setUp()
        dead = socket.create_server(('127.0.0.1', 0)); self.addCleanup(dead.close)
        people.save_server(self.conn, {'ntfy_server': f'http://127.0.0.1:{dead.getsockname()[1]}', 'webhook_url': f'http://127.0.0.1:{dead.getsockname()[1]}/hook'})
        for name in ('Robin', 'Noor'):
            messages.turn(self.conn, self.who[name], True)
        soon = mock.patch.object(messages, 'WAIT', 1); soon.start(); self.addCleanup(soon.stop)

    def test_nobody_waits_for_it(self):
        people.change(self.conn, self.who['Sam'], asks=True); messages._last_disk = None
        started = time.monotonic()
        messages.new_video(self.conn, self.who['Noor'], FILM, {'id': 'UCa', 'name': 'Trains'})
        messages.about_server(self.conn, 'x', 'Something', 'happened')
        messages.disk_low(self.conn, 1, 5)
        with mock.patch.object(backend, 'fetch_video_stub', return_value={'id': 'film0000001', 'title': 'Harbour lights', 'duration': 60}):
            self.assertEqual(self.sam.post('/api/downloads/oneoff', json={'url': 'https://youtu.be/film0000001'}).status_code, 202)
        self.assertLess(time.monotonic() - started, .5)

    def test_trying_it_ends(self):
        started = time.monotonic(); r = self.noor.post('/api/me/messages')
        self.assertEqual(r.status_code, 502); self.assertLess(time.monotonic() - started, 3)
