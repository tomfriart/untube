"""Watching a video directly from YouTube: what is asked of it, and the pieces that come out."""
import threading
import time
import unittest
from http.client import IncompleteRead
from unittest import mock

import direct
import following
import joining
import library
import people
from tests import kit, youtube
from tests.test_joining import plays, read
from tests.youtube import TRAIN

backend = kit.backend
WHERE = f'/api/direct/{TRAIN}'
NOT_NOW = 'YouTube did not answer. Try again in a moment.'


class Direct(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self); self.who = kit.family(self.conn); self.noor, self.sam, self.finn = (kit.client(name) for name in ('Noor', 'Sam', 'Finn'))
        self.time = 1_800_000_000.0; self.tube = youtube.YouTube(lambda: self.time); direct.forget(); self.addCleanup(direct.forget)
        for name, value in ((f'{direct.__name__}._now', lambda: self.time), ('urllib.request.urlopen', self.tube.open)):
            p = mock.patch(name, value); p.start(); self.addCleanup(p.stop)
        p = mock.patch.dict(backend.access.server.__dict__, look=self.tube.look); p.start(); self.addCleanup(p.stop)

    def get(self, more='', client=None, code=200):
        r = (client or self.noor).get(WHERE + more); self.assertEqual(r.status_code, code, r.data[:200]); return r

    def error(self, more='', client=None, code=502):
        return self.get(more, client, code).get_json()['error']

    def film(self, way='1080-0'):
        """All of it, the way a player asks for it."""
        pieces = [line for line in self.get(f'/{way}/index.m3u8').get_data(as_text=True).splitlines() if line.endswith('.m4s')]
        return self.get(f'/{way}/begin.mp4').data + b''.join(self.get(f'/{way}/{p}').data for p in pieces)


class DetailsTests(Direct):
    def test_what_the_page_needs(self):
        got = self.get().get_json(); self.assertEqual({k: got[k] for k in ('id', 'title', 'channel_id', 'channel_name', 'duration', 'view_count', 'like_count', 'upload_date', 'description')}, {
            'id': TRAIN, 'title': 'The train through the kelp', 'channel_id': 'UCtidewatch0000000000000', 'channel_name': 'Tidewatch', 'duration': 23, 'view_count': 1234, 'like_count': 56, 'upload_date': '20261201', 'description': self.tube.info['description']})
        self.assertEqual(got['thumbnail'], self.tube.info['thumbnail']); self.assertEqual((got['sizes'], got['sounds']), ([1080, 360], [{'lang': 'en-US', 'original': True}, {'lang': 'de-DE', 'original': False}])); self.assertEqual(got['subtitles'], [{'lang': 'en', 'url': f'{WHERE}/subtitles/en'}, {'lang': 'fr', 'url': f'{WHERE}/subtitles/fr'}])
        self.assertNotIn('googlevideo', str(got)); self.assertNotIn('timedtext', str(got))

    def test_the_one_with_more_pictures_a_second(self):
        """Of one size there can be two, and they come in any order."""
        self.tube.files.update({'299': self.tube.files['137'], '298': self.tube.files['134']}); real = self.tube.formats; self.tube.formats = lambda: [*({'format_id': n, 'protocol': 'https', 'url': self.tube.at(n)} for n in ('299', '298', '136')), *real()]
        self.assertEqual(self.get().get_json()['sizes'], [1080, 720, 360]); self.get('/1080-0/index.m3u8'); self.get('/720-0/index.m3u8'); self.assertEqual([number for number, *_ in self.tube.sent], ['299', '298'])

    def test_asked_once(self):
        for client in (self.noor, self.sam, self.noor):
            self.get(client=client)
        self.assertEqual(self.tube.asked, [TRAIN]); self.time += 4 * 3600; self.get(); self.assertEqual(len(self.tube.asked), 1); self.time += 2 * 3600; self.get(); self.assertEqual(len(self.tube.asked), 2)

    def test_asked_again_before_the_addresses_stop(self):
        """They say themselves until when they work."""
        self.tube.at = lambda number: f'{youtube.HOST}?expire={int(self.time + 1800)}&itag={number}'; self.get(); self.time += 1000; self.get(); self.assertEqual(len(self.tube.asked), 1); self.time += 500; self.get(); self.assertEqual(len(self.tube.asked), 2)

    def test_two_at_once_ask_once(self):
        look, both = self.tube.look, threading.Barrier(2, timeout=5)
        def slow(vid):
            time.sleep(.2); return look(vid)
        def one(client):
            both.wait(); client.get(WHERE); backend._local.conn.close()
        with mock.patch.dict(backend.access.server.__dict__, look=slow):
            threads = [threading.Thread(target=one, args=(c,)) for c in (self.noor, self.sam)]; [t.start() for t in threads]; [t.join() for t in threads]
        self.assertEqual(self.tube.asked, [TRAIN])

    def test_not_all_of_them_are_remembered(self):
        with mock.patch.object(direct, 'KEPT', 2):
            for vid in ('aaaaaaaaaaa', 'bbbbbbbbbbb', 'aaaaaaaaaaa', 'ccccccccccc', 'aaaaaaaaaaa', 'bbbbbbbbbbb'):
                self.noor.get(f'/api/direct/{vid}')
        self.assertEqual([v[0] for v in self.tube.asked], ['a', 'b', 'c', 'b'])

    def test_one_that_is_here(self):
        kit.video(self.conn, TRAIN, self.who['Noor']); file = library.facts(self.conn, TRAIN)['file_path']; self.assertTrue(file); self.assertEqual(self.get().get_json(), {'there': True, 'file': file}); self.assertEqual(self.tube.asked, [])
        self.assertEqual(self.get(client=self.sam).get_json()['title'], 'The train through the kelp')  # Sam does not have it, and does not learn that somebody has
        kit.video(self.conn, 'bbbbbbbbbbb', self.who['Noor'], state='removed', file=False); self.assertEqual(self.noor.get('/api/direct/bbbbbbbbbbb').get_json()['id'], 'bbbbbbbbbbb')

    def test_who_may(self):
        self.get(client=self.finn, code=403); self.get('/1080-0/index.m3u8', client=self.finn, code=403); self.get(client=kit.client(), code=401)
        people.change(self.conn, self.who['Sam'], asks=True); self.assertEqual(self.error(client=self.sam, code=409), 'New videos ask an admin first.'); self.get('/1080-0/index.m3u8', client=self.sam, code=409); self.assertEqual(self.tube.asked, [])

    def test_when_nobody_signs_in(self):
        kit.alone(self.conn); self.assertEqual(self.get(client=backend.app.test_client()).get_json()['title'], 'The train through the kelp')

    def test_what_is_no_video(self):
        for vid in ('short', 'aaaaaaaaaaaa', 'aaaaa$aaaaa', '..%2f..%2faaa'):
            self.assertEqual(self.noor.get(f'/api/direct/{vid}').status_code, 404); self.assertEqual(self.noor.get(f'/api/direct/{vid}/1080-0/index.m3u8').status_code, 404)
        self.assertEqual(self.tube.asked, [])

    def test_why_it_can_not_be_watched(self):
        hidden, live, often = 'YouTube does not show this video to everybody. It may be private, for members, or gone.', 'This video has not begun yet, or is live now. You can watch it here when it is over.', 'YouTube lets this server wait, because it was asked too often. Try again later.'
        for said, code, why in (('ERROR: [youtube] x: Private video. Sign in if you have been granted access', 404, hidden), ('Video unavailable', 404, hidden), ('Sign in to confirm your age. This video may be inappropriate for some users.', 404, hidden), ('Join this channel to get access to members-only content', 404, hidden),
                                ('Premieres in 3 hours', 409, live), ('This live event will begin in 5 minutes.', 409, live), ("Sign in to confirm you\u2019re not a bot", 429, often), ('HTTP Error 429: Too Many Requests', 429, often), ('timed out', 502, NOT_NOW)):
            self.tube.wrong = [said]; self.assertEqual(self.error(code=code), why, said)
        self.assertEqual(self.get().get_json()['id'], TRAIN)  # what went wrong is not remembered

    def test_live_now(self):
        for status in ('is_live', 'is_upcoming'):
            self.tube.info['live_status'] = status; self.assertEqual(self.error(code=409), 'This video has not begun yet, or is live now. You can watch it here when it is over.')
        self.tube.info['live_status'] = 'was_live'; self.get()

    def test_when_nothing_fits(self):
        """The page says so then, and offers to keep it."""
        self.tube.files = {}; got = self.get().get_json(); self.assertEqual((got['sizes'], got['sounds'], got['title']), ([], [], 'The train through the kelp'))

    def test_to_keep_it_youtube_is_not_asked_again(self):
        people.save_settings(self.conn, self.who['Noor'], {**people.settings(self.conn, self.who['Noor']), 'max_video_duration': 60}); following.follow(self.conn, self.who['Sam'], {'id': 'UCtidewatch0000000000000', 'name': 'Tidewatch', 'url': 'https://www.youtube.com/@tidewatch'})
        self.get()
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=AssertionError('It was asked again')):
            self.assertEqual(self.noor.post('/api/downloads/oneoff', json={'url': f'https://www.youtube.com/watch?v={TRAIN}'}).get_json(), {'ok': True, 'video_id': TRAIN, 'title': 'The train through the kelp'})
            self.assertEqual(self.sam.post('/api/videos/download', json={'video_ids': [TRAIN], 'channel_id': 'UCtidewatch0000000000000'}).get_json(), {'ok': True, 'queued': 1})
        self.assertEqual([(d['title'], d['duration'], d['thumbnail']) for d in backend._on_the_way(self.who['Noor'])[0]], [('The train through the kelp', 23, self.tube.info['thumbnail'])])


class PiecesTests(Direct):
    def test_it_plays(self):
        film = self.film(); self.assertEqual(plays(film), ''); self.assertEqual(read(film, 'v:0'), read(youtube.picture(), 'v:0')); self.assertEqual(read(film, 'a:0'), read(youtube.sound(300), 'a:0'))

    def test_another_size_and_another_sound(self):
        film = self.film('360-1'); self.assertEqual(read(film, 'v:0'), read(youtube.picture(90), 'v:0')); self.assertEqual(read(film, 'a:0'), read(youtube.sound(600), 'a:0'))

    def test_the_list(self):
        r = self.get('/1080-0/index.m3u8'); said = r.get_data(as_text=True); self.assertEqual((r.mimetype, r.headers['Cache-Control']), ('application/vnd.apple.mpegurl', 'no-store'))
        self.assertEqual([line for line in said.splitlines() if line.startswith('#EXTINF')], ['#EXTINF:5.200,', '#EXTINF:5.200,', '#EXTINF:4.400,', '#EXTINF:5.200,', '#EXTINF:3.000,']); self.assertIn('#EXT-X-MAP:URI="begin.mp4"', said); self.assertIn('#EXT-X-ENDLIST', said)

    def test_what_comes_with_a_piece(self):
        for name in ('begin.mp4', '0.m4s'):
            r = self.get(f'/1080-0/{name}'); self.assertEqual((r.mimetype, r.headers['Cache-Control'], r.headers['Content-Length']), ('video/mp4', 'no-store', str(len(r.data))))

    def test_without_sound(self):
        for n in ('140-0', '140-1'):
            del self.tube.files[n]
        self.assertEqual(self.get().get_json()['sounds'], []); film = self.film(); self.assertEqual((read(film, 'a'), read(film, 'v:0')), ([], read(youtube.picture(), 'v:0')))

    def test_one_sound_without_a_language(self):
        self.tube.files['140'] = self.tube.files.pop('140-0'); del self.tube.files['140-1']; self.assertEqual(self.get().get_json()['sounds'], [{'lang': '', 'original': False}]); self.assertEqual(read(self.film(), 'a:0'), read(youtube.sound(600), 'a:0'))

    def test_one_that_describes_the_picture(self):
        """For who can not see it. It is in the language of the film as well, and not the sound that one expects."""
        self.tube.files['140-2'] = self.tube.files['140-0']; self.assertEqual([s['lang'] for s in self.get().get_json()['sounds']], ['en-US', 'de-DE']); self.assertEqual(read(self.film(), 'a:0'), read(youtube.sound(300), 'a:0'))

    def test_what_is_not_there(self):
        for more in ('/720-0/index.m3u8', '/1080-2/index.m3u8', '/1080-0/5.m4s', '/720-0/begin.mp4', '/1080-9/0.m4s'):
            self.get(more, code=404)

    def test_a_little_at_a_time(self):
        """YouTube sends what is asked for in one go much slower."""
        with mock.patch.object(direct, 'AT_ONCE', 20_000):
            film = self.film()
        self.assertEqual(read(film, 'v:0'), read(youtube.picture(), 'v:0')); asked = [tuple(map(int, wants[6:].split('-'))) for _, wants, _ in self.tube.sent]; self.assertEqual(max(z - a for a, z in asked), 19_999); self.assertGreater(len(asked), 30)

    def test_it_is_asked_as_youtube_expects(self):
        asked = []
        with mock.patch('urllib.request.urlopen', lambda request, timeout: asked.append(request.headers) or self.tube.open(request, timeout)):
            self.get('/1080-0/0.m4s')
        self.assertEqual({h.get('User-agent') for h in asked}, {'a browser'})

    def test_nothing_is_fetched_twice(self):
        """The front of both files once, and a piece of the sound once for all the pieces of the picture that it goes with."""
        self.film(); self.film('1080-0'); sound = [wants for number, wants, _ in self.tube.sent if number == '140-1']; self.assertEqual(len(sound), len(set(sound))); self.assertEqual(len(sound), 4); self.assertEqual(len([1 for number, *_ in self.tube.sent if number == '137']), 11)

    def test_a_long_index(self):
        with mock.patch.object(direct, 'FRONT', 40):
            film = self.film()
        self.assertEqual(read(film, 'v:0'), read(youtube.picture(), 'v:0'))

    def test_a_file_that_stops_in_its_index(self):
        data = self.tube.files['137']; self.tube.files['137'] = data[:joining.index(data).places[0][0] - 9]; self.assertEqual(self.error('/1080-0/index.m3u8'), NOT_NOW)

    def test_addresses_that_do_not_work_any_more(self):
        self.get('/1080-0/0.m4s'); self.time += 3600; self.tube.wrong = [403]; data = self.get('/1080-0/1.m4s').data; self.assertEqual(len(self.tube.asked), 2); self.assertEqual(data, self.get('/1080-0/1.m4s').data); self.assertIn('turn=2', self.tube.sent[-1][2])

    def test_when_new_addresses_do_not_help(self):
        self.get('/1080-0/0.m4s'); self.time += 3600; self.tube.wrong = [403, 403]; self.assertEqual(self.error('/1080-0/1.m4s'), NOT_NOW); self.assertEqual(len(self.tube.asked), 2)
        self.tube.wrong = [403]; self.assertEqual(self.error('/1080-0/1.m4s'), NOT_NOW); self.assertEqual(len(self.tube.asked), 2)  # not over and over
        self.time += 90; self.tube.wrong = [403]; self.get('/1080-0/1.m4s'); self.assertEqual(len(self.tube.asked), 3)

    def test_a_line_that_breaks(self):
        self.get('/1080-0/index.m3u8')
        for wrong in ([TimeoutError()], [500], [b'half'], [ConnectionResetError()], [IncompleteRead(b'half')]):
            self.tube.wrong = list(wrong); self.get('/1080-0/2.m4s')
        for wrong in ([TimeoutError(), TimeoutError()], [500, 503], [b'half', b'half']):
            self.tube.wrong = list(wrong); self.assertEqual(self.error('/1080-0/3.m4s'), NOT_NOW)
        self.assertEqual(len(self.tube.asked), 1)

    def test_what_comes_is_something_else(self):
        self.tube.files['137'] = b'<!doctype html>' * 999; self.assertEqual(self.error('/1080-0/index.m3u8'), NOT_NOW); self.get('/360-0/index.m3u8')

    def test_only_what_youtube_has(self):
        for address in ('http://rr1---sn-made-up.googlevideo.com/x?itag=137', 'https://192.168.1.1/x?itag=137', 'https://googlevideo.com.example.com/x?itag=137', 'https://notgooglevideo.com/x?itag=137'):
            direct.forget(); self.tube.at = lambda number: address; self.assertEqual(self.error('/1080-0/index.m3u8'), NOT_NOW)
        self.assertEqual(self.tube.sent, [])


class SubtitlesTests(Direct):
    def test_the_ones_that_roll_become_calm(self):
        r = self.get('/subtitles/en'); said = r.get_data(as_text=True); self.assertEqual((r.mimetype, r.headers['Cache-Control']), ('text/vtt', 'no-store')); self.assertTrue(said.startswith('WEBVTT')); self.assertEqual([said.count(f'line {n}\n') for n in range(1, 8)], [1] * 7)

    def test_others_stay_as_they_are(self):
        self.assertEqual(self.get('/subtitles/fr').data, youtube.CALM.encode())

    def test_when_there_are_none(self):
        self.get('/subtitles/de', code=404); self.get('/subtitles/es', code=404)

    def test_when_they_do_not_come(self):
        """Asking too often is not answered by asking again."""
        self.tube.wrong = [429]; self.assertEqual(self.error('/subtitles/en'), NOT_NOW); self.assertEqual(len(self.tube.sent), 1); self.get('/subtitles/en'); self.tube.wrong = [500]; self.get('/subtitles/en'); self.tube.wrong = [403]; self.assertEqual(self.error('/subtitles/en'), NOT_NOW)

    def test_only_from_youtube(self):
        look = self.tube.look
        for address in ('http://www.youtube.com/api/timedtext?lang=en', 'https://www.youtube.com.example.com/x?lang=en', 'https://192.168.1.1/x?lang=en'):
            direct.forget()
            with mock.patch.dict(backend.access.server.__dict__, look=lambda vid: {**look(vid), 'requested_subtitles': {'en': {'ext': 'vtt', 'url': address}}}):
                self.assertEqual(self.error('/subtitles/en'), NOT_NOW)
        self.assertEqual(self.tube.sent, [])


class AskingTests(unittest.TestCase):
    def test_how_youtube_is_asked(self):
        """Somebody waits for it, so without the pauses that are between downloads, and with whatever files there are."""
        kit.empty_library(self); people.save_server(backend._get_conn(), {'subtitle_langs': 'nl, en'}); asked = {}
        class Ydl:
            def __init__(self, options): asked.update(options)
            def __enter__(self): return self
            def __exit__(self, *_): pass
            def extract_info(self, url, download): asked.update(url=url, download=download); return {'id': TRAIN}
        with mock.patch.object(backend.yt_dlp, 'YoutubeDL', Ydl):
            self.assertEqual(backend._look_at(TRAIN), {'id': TRAIN})
        self.assertEqual({k: asked[k] for k in ('url', 'download', 'sleep_interval_requests', 'socket_timeout', 'extractor_retries', 'writesubtitles', 'writeautomaticsub', 'subtitleslangs', 'subtitlesformat')},
                         {'url': f'https://www.youtube.com/watch?v={TRAIN}', 'download': False, 'sleep_interval_requests': 0, 'socket_timeout': 10, 'extractor_retries': 1, 'writesubtitles': True, 'writeautomaticsub': True, 'subtitleslangs': ['nl', 'en'], 'subtitlesformat': 'vtt'}); self.assertTrue(asked['quiet'])


if __name__ == '__main__':
    unittest.main()
