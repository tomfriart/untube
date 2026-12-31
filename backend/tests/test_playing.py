"""Videos, their pieces, previews, subtitles and pictures: only for who has the video."""
import unittest
from datetime import timedelta
from unittest import mock

import access
import conversions
import kit
import library
import people
import signing

backend = kit.backend
OURS, HERS = 'ours_video1', 'hers-video1'


class FileCase(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)
        for who in ('Noor', 'Sam'):
            self.give(OURS, who)
        self.give(HERS, 'Noor')
        for folder in (backend.STORYBOARD_DIR, backend.THUMBS_DIR):
            folder.mkdir(parents=True, exist_ok=True)
        for vid in (OURS, HERS, 'nobodys-vid'):  # what is left of a video that nobody has shows nothing either
            (backend.STORYBOARD_DIR / f'{vid}.jpg').write_bytes(b'preview'); (backend.STORYBOARD_DIR / f'{vid}.json').write_text('{"count": 1}')
            (backend.THUMBS_DIR / f'{vid}.jpg').write_bytes(b'picture')
            (backend.DOWNLOADS_DIR / f'Channel A/{vid}.en.vtt').write_text('WEBVTT')
        self.addCleanup(conversions.running.clear)

    def give(self, vid, who):
        kit.video(self.conn, vid, self.who[who], height=720)

    def pieces(self, vid, who):
        """This person's conversion is ready."""
        folder = backend._video_pieces() / conversions.key(vid, 360, self.who[who])
        folder.mkdir(parents=True, exist_ok=True); (folder / 'seg_00000.ts').write_bytes(b'piece')

    def addresses(self, vid):
        return {'file': f'/media/Channel%20A/{vid}.mp4', 'stream': f'/api/hls/{vid}/360/index.m3u8', 'piece': f'/api/hls/{vid}/360/seg_00000.ts', 'preview': f'/api/videos/{vid}/storyboard',
                'preview picture': f'/api/videos/{vid}/storyboard.jpg', 'picture': f'/api/videos/{vid}/thumb', 'subtitle': f'/api/videos/{vid}/subtitles/en', 'page': f'/api/watch/{vid}'}

    def status(self, client, path, **kw):
        with client.get(path, **kw) as r:  # closes the file
            return r.status_code

    def ask(self, client, vid, tail=''):
        return {what: self.status(client, path + tail) for what, path in self.addresses(vid).items()}

    def every(self, code, **other):
        return {**{what: code for what in self.addresses(HERS)}, **{k.replace('_', ' '): v for k, v in other.items()}}


class WhoseFileTests(FileCase):
    def test_whose_file(self):
        noor, sam, robin, finn = (kit.client(n) for n in ('Noor', 'Sam', 'Robin', 'Finn'))
        for who in ('Noor', 'Sam'): self.pieces(OURS, who)
        self.pieces(HERS, 'Noor')
        self.assertEqual([self.ask(noor, v) for v in (OURS, HERS)], [self.every(200)] * 2)
        self.assertEqual([self.ask(sam, v) for v in (OURS, HERS)], [self.every(200), self.every(404)])
        self.assertEqual([self.ask(robin, v) for v in (OURS, HERS, 'nobodys-vid')], [self.every(404)] * 3)  # an admin has a list of their own as well
        self.assertEqual((self.ask(finn, HERS), self.ask(kit.client(), HERS)), (self.every(403, file=404, stream=404, piece=404), self.every(401)))
        for path in ('subtitles', 'resolution'):
            self.assertEqual(sam.get(f'/api/videos/{HERS}/{path}').get_json(), sam.get(f'/api/videos/there-is-not/{path}').get_json())

    def test_after_deleting_or_rejecting(self):
        noor = kit.client('Noor')
        for vid in (OURS, HERS): self.pieces(vid, 'Noor')
        library.reject(self.conn, self.who['Noor'], [HERS])
        self.assertEqual(self.ask(noor, HERS), self.every(200))  # it still stands under Rejected, and plays there
        library.remove(self.conn, self.who['Noor'], [OURS])  # Sam keeps the file
        self.assertEqual(self.ask(noor, OURS), self.every(404, page=200, picture=200))  # the grey card
        self.assertEqual(noor.get(f'/api/watch/{OURS}').get_json()['file_path'], '')

    def test_with_a_pass(self):
        """As a TV asks, which has no cookie."""
        noor, tv = kit.client('Noor'), kit.client()
        for vid in (OURS, HERS): self.pieces(vid, 'Noor')
        page = noor.get(f'/api/watch/{HERS}').get_json()
        tail = f"?pass={page['pass']}"
        only = {'file': 200, 'stream': 200, 'piece': 200}
        self.assertEqual(self.ask(tv, HERS, tail), self.every(401, **only))
        self.assertEqual(self.ask(tv, OURS, tail), self.every(401))
        for no in ('?pass=', '?pass=x', tail[:-1], tail + 'A', tail.replace('.', '.1', 1)):
            self.assertEqual(self.ask(tv, HERS, no), self.every(401), no)
        lines = [x for x in tv.get(self.addresses(HERS)['stream'] + tail).get_data(as_text=True).splitlines() if x.startswith('seg_')]
        self.assertEqual((len(lines), lines[0]), (75, 'seg_00000.ts' + tail))
        self.assertTrue(noor.get(self.addresses(HERS)['stream']).get_data(as_text=True).splitlines()[6].endswith('seg_00000.ts'))
        self.assertEqual(tv.post(f'/api/hls/{HERS}/360/stop{tail}').status_code, 401)
        self.assertEqual(tv.get('/api/feed' + tail).status_code, 401)
        now = signing.now()
        for hours, status in ((11, 200), (25, 401)):
            with mock.patch.object(signing, 'now', lambda: now + timedelta(hours=hours)):
                self.assertEqual(self.status(tv, self.addresses(HERS)['file'] + tail), status)
        library.remove(self.conn, self.who['Noor'], [HERS])
        self.assertEqual(self.ask(tv, HERS, tail), self.every(401, file=404, stream=404, piece=404))
        self.assertNotIn('pass', noor.get(f'/api/watch/{HERS}').get_json())  # there is nothing to play
        ours = f"?pass={noor.get(f'/api/watch/{OURS}').get_json().get('pass')}"
        self.assertEqual(self.status(tv, self.addresses(OURS)['file'] + ours), 200)
        noor.post('/api/door/sign-out')
        self.assertEqual(self.ask(tv, OURS, ours), self.every(401))

    def test_the_cookie_goes_before_the_pass(self):
        noor, sam = kit.client('Noor'), kit.client('Sam')
        tail = f"?pass={noor.get(f'/api/watch/{HERS}').get_json()['pass']}"
        self.assertEqual(self.status(sam, self.addresses(HERS)['file'] + tail), 404)
        noor.post('/api/door/leave')  # "Who's watching?", while the TV goes on
        self.assertEqual([self.status(noor, self.addresses(HERS)['file'] + t) for t in ('', tail)], [401, 200])

    def test_a_script_gets_no_pass(self):
        kit.video(self.conn, OURS, 1)
        r = kit.client().get(f'/api/watch/{OURS}', headers=kit.KEY)
        self.assertEqual((r.status_code, 'pass' in r.get_json()), (200, False))

    def test_pictures_are_not_kept_for_others(self):
        noor = kit.client('Noor')
        for what, seconds in (('picture', 7 * 86400), ('preview picture', 86400)):
            with noor.get(self.addresses(HERS)[what]) as r:
                kept = r.headers['Cache-Control']
            self.assertEqual(('private' in kept, 'public' in kept, f'max-age={seconds}' in kept), (True, False, True), what)
        access.turn(self.conn, False)
        with noor.get(self.addresses(HERS)['picture']) as r:
            self.assertIn('public', r.headers['Cache-Control'])

    def test_the_log_names_nobody(self):
        key = conversions.key(OURS, 360, 7654321)
        with mock.patch.object(conversions.subprocess, 'Popen', side_effect=OSError('planted')), self.assertLogs(level='INFO') as log:
            kit.fill(self.conn, 'people', {'id': 7654321, 'name': 'Fourth', 'added': kit.ago()})
            kit.fill(self.conn, 'library', {'person': 7654321, 'video': OURS, 'state': 'active', 'channel': 'UCa'}); self.conn.commit()
            self.assertEqual(kit.client('Fourth').get(f'/api/hls/{OURS}/360/seg_00000.ts').status_code, 500)
        self.assertIn('7654321', key)
        self.assertNotRegex('\n'.join(log.output), '7654321|Fourth')


class AloneTests(FileCase):
    """Nobody signs in: every file is handed out, as nginx did."""

    def setUp(self):
        super().setUp()
        access.turn(self.conn, False)

    def test_as_before(self):
        me = kit.client()
        (backend.DOWNLOADS_DIR / 'Channel A/some notes.txt').write_text('x')
        for path in ('Channel%20A/some%20notes.txt', f'Channel%20A/{HERS}.mp4', f'Channel%20A/{HERS}.en.vtt'):
            self.assertEqual(self.status(me, '/media/' + path), 200, path)
        self.assertEqual({k: v for k, v in self.ask(me, 'nobodys-vid').items() if 'pi' in k and k != 'piece' or k == 'preview'}, {'picture': 200, 'preview': 200, 'preview picture': 200})
        kit.video(self.conn, HERS, 1)
        self.assertNotIn('pass', me.get(f'/api/watch/{HERS}').get_json())


class ThroughNginxTests(FileCase):
    NGINX = {'X-Files-At': '/files/'}

    def test_nginx_sends_it(self):
        """The app only says yes, and where it is."""
        name = 'Ümlaut 100% #1? "quoted" 日本 🎬 [x].mp4'
        kit.video(self.conn, 'odd-name-vid', self.who['Noor'], file_path=f'Channel A/{name}')
        noor = kit.client('Noor')
        r = noor.get('/media/Channel%20A/%C3%9Cmlaut%20100%25%20%231%3F%20%22quoted%22%20%E6%97%A5%E6%9C%AC%20%F0%9F%8E%AC%20%5Bx%5D.mp4', headers=self.NGINX)
        self.assertEqual((r.status_code, r.headers['X-Accel-Redirect'], r.data), (200, '/files/Channel%20A/%C3%9Cmlaut%20100%25%20%231%3F%20%22quoted%22%20%E6%97%A5%E6%9C%AC%20%F0%9F%8E%AC%20%5Bx%5D.mp4', b''))
        self.assertEqual((r.headers['Cache-Control'], 'Content-Type' in r.headers), ('private, no-cache', False))  # nginx knows what kind of file it is
        self.assertEqual(kit.client('Sam').get(self.addresses(HERS)['file'], headers=self.NGINX).status_code, 404)
        access.turn(self.conn, False)
        self.assertEqual(noor.get(self.addresses(HERS)['file'], headers=self.NGINX).headers['Cache-Control'], 'private, max-age=3600')

    def test_no_way_out_of_the_folder(self):
        (backend.DATA_DIR / 'secret.txt').write_text('secret')
        kit.video(self.conn, 'strange-vid', self.who['Noor'], file=False, file_path='../secret.txt')
        paths = ('../secret.txt', '%2e%2e/secret.txt', 'Channel%20A/../../secret.txt', 'Channel%20A/%2e%2e/%2e%2e/secret.txt', '..%2fsecret.txt', '%2Fetc/passwd', '/etc/passwd', 'x%00.mp4',
                 '', '.', 'Channel%20A', 'Channel%20A/', 'Channel%20A/not-there.mp4')
        for signing_in in (True, False):
            access.turn(self.conn, signing_in)
            for path in paths:
                for headers in (self.NGINX, {}):
                    r = kit.client('Noor').get('/media/' + path, headers=headers, follow_redirects=True)
                    self.assertEqual((r.status_code, 'X-Accel-Redirect' in r.headers), (404, False), path)

    def test_a_folder_on_another_disk(self):
        """A link that the owner put there themselves goes on working."""
        other = backend.DATA_DIR / 'other disk'; other.mkdir(); (other / f'{HERS}.mp4').write_bytes(b'video')
        (backend.DOWNLOADS_DIR / 'Linked').symlink_to(other)
        self.conn.execute('UPDATE videos SET file_path = ? WHERE id = ?', (f'Linked/{HERS}.mp4', HERS)); self.conn.commit()
        self.assertEqual([self.status(kit.client(n), f'/media/Linked/{HERS}.mp4', headers=h) for n in ('Noor', 'Sam') for h in (self.NGINX, {})], [200, 200, 404, 404])

    def test_a_file_that_moved(self):
        """An address from before a file got another name opens nothing."""
        noor, old = kit.client('Noor'), self.addresses(HERS)['file']
        self.conn.execute("UPDATE videos SET file_path = 'Channel A/another name.mp4' WHERE id = ?", (HERS,)); self.conn.commit()
        self.assertEqual(noor.get(old).status_code, 404)


class ConversionTests(FileCase):
    def setUp(self):
        super().setUp()
        self.started, self.stopped = [], []

        def start(key, name, source, size, folder, n, *_):
            proc = mock.Mock(poll=mock.Mock(return_value=None), kill=lambda: self.stopped.append(key))
            folder.mkdir(parents=True, exist_ok=True); (folder / f'seg_{n:05d}.ts').write_bytes(key.encode())
            conversions.running[key] = {'proc': proc, 'dir': str(folder), 'started': backend.time.time(), 'start_seg': n}
            self.started.append((key, n))
        patch = mock.patch.object(conversions, '_start', start); patch.start(); self.addCleanup(patch.stop)

    def test_two_conversions_side_by_side(self):
        """Two people watch the same video in the same size, each at a place of their own."""
        noor, sam = kit.client('Noor'), kit.client('Sam')
        for client, n in ((noor, 0), (sam, 70), (noor, 0), (sam, 70)):
            self.assertEqual(client.get(f'/api/hls/{OURS}/360/seg_{n:05d}.ts').status_code, 200)
        keys = [conversions.key(OURS, 360, self.who[n]) for n in ('Noor', 'Sam')]
        self.assertEqual((self.started, self.stopped), ([(keys[0], 0), (keys[1], 70)], []))

    def test_stop_only_mine(self):
        noor, sam = kit.client('Noor'), kit.client('Sam')
        for client in (noor, sam): client.get(f'/api/hls/{OURS}/360/seg_00000.ts')
        self.assertTrue(backend._in_use(OURS))
        for client in (sam, sam, kit.client('Robin')): client.post(f'/api/hls/{OURS}/360/stop')
        self.assertEqual((self.stopped, backend._in_use(OURS)), ([conversions.key(OURS, 360, self.who['Sam'])], True))
        noor.post(f'/api/hls/{OURS}/360/stop')
        self.assertEqual((len(self.stopped), backend._in_use(OURS)), (2, False))


if __name__ == '__main__':
    unittest.main()
