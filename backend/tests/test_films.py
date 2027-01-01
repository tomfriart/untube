"""The addresses of films and series from folders of the server."""
import os
import re
import shutil
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

import access
import filmcare
import filmdb
import filmlist
import films
import filmstream
from tests import clips, kit, tmdb

backend = kit.backend
SRT = '1\n00:00:01,000 --> 00:00:02,500\nWat een {}\n'


class Case(unittest.TestCase):
    def setUp(self):
        backend.init_db()
        self.who = kit.family(backend._get_conn())
        self.addCleanup(lambda: kit.alone(backend._get_conn()))
        self.media = Path(tempfile.mkdtemp(prefix='untube-media-'))
        self.addCleanup(shutil.rmtree, self.media, True)
        self.addCleanup(filmstream.stop_all)
        p = mock.patch.object(films, 'MEDIA', self.media); p.start(); self.addCleanup(p.stop)
        films._read.cache_clear()
        backend._get_conn().executescript('DELETE FROM films; DELETE FROM film_folders;')
        filmcare.save(backend._get_conn(), **filmcare.AT_FIRST)
        for name, clip in (('films/The night train (2019)/The night train (2019).mkv', clips.rich()), ('films/A walnut moon (2021)/A walnut moon (2021).mp4', clips.simple()),
                           ('series/Tidewatch/Season 01/Tidewatch - S01E02 - Kelp & co.mkv', clips.plain()), ('children/Boat/bootje 1.avi', clips.old())):
            (self.media / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(clip, self.media / name)
        train = self.media / 'films/The night train (2019)'
        (train / 'The night train (2019).nl.srt').write_text(SRT.format('trein'))
        (train / 'notes.txt').write_text('')
        self.robin = kit.client('Robin')

    def look(self):
        """{name of a file: its id}"""
        conn = backend._get_conn()
        filmlist.look(conn, self.media, datetime.now(timezone.utc))
        return {os.fsdecode(r['path']).split('/')[-1].rpartition('.')[0]: r['id'] for r in conn.execute("SELECT id, path FROM film_videos WHERE gone = ''")}

    def done(self):
        with filmcare._busy: pass  # what goes on in the background

    def get(self, path, code=200, who=None, **more):
        r = (who or self.robin).get(f'/api/films/{path}', **more)
        self.assertEqual(r.status_code, code, path)
        return r


class ListTests(Case):
    def test_what_is_there(self):
        self.look()
        films_, series = self.get('titles').get_json(), self.get('titles?kind=series').get_json()
        self.assertEqual(sorted((f['title'], f['year'], f['videos']) for f in films_), [('A walnut moon', 2021, 1), ('Boat', None, 1), ('The night train', 2019, 1)])
        self.assertEqual([(s['title'], s['videos'], s['seasons']) for s in series], [('Tidewatch', 1, 1)])
        self.assertNotIn('mkv', str(films_ + series)); self.assertNotIn('path', str(films_ + series))

    def test_a_series_with_its_episodes(self):
        for name in ('Season 02/Tidewatch - S02E01.mkv', 'Specials/Tidewatch - S00E01 - Making of.mkv', 'Loose.mkv', 'Season 02/Tidewatch - S02E10.mkv'):
            path = self.media / 'series/Tidewatch' / name; path.parent.mkdir(exist_ok=True); path.write_bytes(b'x')
        self.look()
        n = self.get('titles?kind=series').get_json()[0]['id']
        got = self.get(f'title/{n}').get_json()
        self.assertEqual([(v['season'], v['episode'], v['title']) for v in got['videos']], [(1, 2, 'Kelp & co'), (2, 1, ''), (2, 10, ''), (0, 1, 'Making of'), (None, 1, 'Loose')])
        self.assertEqual((got['seasons'], got['known'], got['text']), (2, False, ''))
        self.get('title/99999', 404)

    def test_only_what_is_really_there(self):
        """A link in a folder can point anywhere on the server."""
        (self.media / 'films' / 'link.mkv').symlink_to(clips.plain())
        (self.media / 'films' / 'elsewhere').symlink_to(clips.HOME)
        (self.media / 'films' / '.hidden.mkv').write_text('')
        self.assertEqual(len(self.look()), 4)

    def test_pictures(self):
        folder = films.pictures(); folder.mkdir(parents=True, exist_ok=True); self.addCleanup(shutil.rmtree, folder, True)
        (folder / 'w500-fox.jpg').write_bytes(tmdb.JPEG); (folder.parent / 'secret.jpg').write_bytes(b'no'); self.addCleanup((folder.parent / 'secret.jpg').unlink)
        with self.get('pictures/w500-fox.jpg') as r:
            self.assertEqual((r.mimetype, r.data, r.headers['Cache-Control']), ('image/jpeg', tmdb.JPEG, 'private, max-age=31536000, immutable'))
        for name in ('w500-no.jpg', '..%2fsecret.jpg', 'db.sqlite', '.jpg'):
            self.get(f'pictures/{name}', 404)


class AdminTests(Case):
    def setUp(self):
        super().setUp()
        self.there = tmdb.Standin(); self.addCleanup(self.there.close)
        for name, value in (('HOST', self.there.host + '/3'), ('PICTURES', self.there.host + '/t/p')):
            p = mock.patch.object(filmdb, name, value); p.start(); self.addCleanup(p.stop)
        self.addCleanup(shutil.rmtree, films.pictures(), True); self.addCleanup(self.done)
        self.robin = kit.client('Robin', proved=True)

    def overview(self):
        return self.robin.get('/api/admin/films').get_json()

    def put(self, code=200, **what):
        r = self.robin.put('/api/admin/films', json=what)
        self.assertEqual(r.status_code, code)
        self.done()
        return r.get_json()

    def test_before_and_after_looking(self):
        got = self.overview()
        self.assertEqual((got['folders'], got['given'], got['looked'], got['key'], got['now']['step']), ([], True, '', False, ''))
        with mock.patch.object(filmlist, 'look', side_effect=lambda *a: time.sleep(.5) or {}):
            began = time.time()
            self.assertEqual(self.robin.post('/api/admin/films/look').get_json()['now']['step'], 'folders')
            self.robin.post('/api/admin/films/look')  # once is enough
            self.assertLess(time.time() - began, .4)
            self.done()
        self.robin.post('/api/admin/films/look'); self.done()
        got = self.overview()
        self.assertEqual([(f['name'], f['kind'], f['films'], f['series'], f['episodes']) for f in got['folders']], [('children', 'films', 1, 0, 0), ('films', 'films', 2, 0, 0), ('series', 'series', 0, 1, 1)])
        self.assertTrue(got['looked'] and not got['now']['step'])

    def test_what_a_folder_is(self):
        self.look()
        self.put(folder='children', kind='each')
        self.assertEqual([(f['kind'], f['chosen'], f['series']) for f in self.overview()['folders'] if f['name'] == 'children'], [('each', True, 1)])
        self.assertIn('error', self.put(400, folder='children', kind='boats'))
        self.assertIn('error', self.put(400, folder='nowhere', kind='films'))

    def test_a_folder_with_its_own_place(self):
        """What has no seasons, such as a folder with children's videos, does not stand among the series, but under a name of its own."""
        for n in (1, 2):
            (self.media / f'children/Tractor/{n}.avi').parent.mkdir(exist_ok=True); shutil.copyfile(clips.old(), self.media / f'children/Tractor/tractor {n}.avi')
        self.look(); self.put(folder='children', kind='each'); shown = lambda: {f['name']: f['shown'] for f in self.overview()['folders']}; me = lambda: self.robin.get('/api/me').get_json()['shelves']
        titles = lambda more: sorted(t['title'] for t in self.get(f'titles?{more}').get_json())
        self.assertEqual((shown(), me()), ({'children': 'Children', 'films': '', 'series': ''}, [{'folder': 'children', 'name': 'Children'}]))
        self.assertEqual((titles('kind=series'), titles('kind=film'), titles('folder=children')), (['Tidewatch'], ['A walnut moon', 'The night train'], ['Boat', 'Tractor']))
        self.put(folder='children', shown='  Videos of the   children ')
        self.assertEqual((shown()['children'], me()[0]['name']), ('Videos of the children', 'Videos of the children'))
        self.put(folder='children', shown='')  # among the others after all
        self.assertEqual((me(), titles('kind=series')), ([], ['Boat', 'Tidewatch', 'Tractor']))
        self.put(folder='films', shown='Old films')
        self.assertEqual((me(), titles('kind=film'), len(titles('folder=films'))), ([{'folder': 'films', 'name': 'Old films'}], [], 2))
        self.assertEqual(titles('folder=nowhere'), [])
        for wrong in ('x' * 41, 7, None):
            self.assertIn('error', self.put(400, folder='films', shown=wrong))
        self.assertIn('error', self.put(400, folder='nowhere', shown='A'))

    def test_the_key(self):
        """It is kept when it works, and nobody gets to see it again."""
        self.assertEqual(self.put(400, key='b' * 32), {'error': 'themoviedb.org does not accept this key.'})
        self.assertIn('32 letters', self.put(400, key='hello')['error'])
        self.assertFalse(self.overview()['key'])
        for key in (tmdb.TOKEN, tmdb.KEY):
            got = self.put(key=key)
            self.assertTrue(got['key'])
            everything = str([self.robin.get(p).get_data(as_text=True) for p in ('/api/admin/films', '/api/settings', '/api/me', '/api/admin/storage')])
            self.assertNotIn(key, str(got) + everything)
        self.assertFalse(self.put(key='')['key'])

    def test_a_key_brings_titles(self):
        (self.media / 'films/Kite (2005)').mkdir(); shutil.copyfile(clips.simple(), self.media / 'films/Kite (2005)/film.mp4')
        self.put(key=tmdb.KEY)
        kite = next(f for f in self.get('titles').get_json() if f['title'] == 'Kite: The Return')
        self.assertEqual((kite['minutes'], kite['genres'], kite['poster']), (101, ['Drama'], 'w500-kite.jpg'))
        self.assertEqual((self.get(f"title/{kite['id']}").get_json()['text'], self.overview()['unknown']), ('Wind.', 4))
        self.get('pictures/w500-kite.jpg').close()

    def test_a_key_while_it_is_busy(self):
        """It is used at once, not only the next night."""
        (self.media / 'films/Kite (2005)').mkdir(); shutil.copyfile(clips.simple(), self.media / 'films/Kite (2005)/film.mp4')
        here, on, real = threading.Event(), threading.Event(), filmdb.fill

        def slow(conn, service, pictures, media, now, told, only=None):
            if not service:
                here.set(); on.wait(5); told(1, 9)
                self.fail('it went on without the key')
            return real(conn, service, pictures, media, now, told, only)
        with mock.patch.object(filmdb, 'fill', slow):
            self.robin.post('/api/admin/films/look'); self.assertTrue(here.wait(5))
            self.robin.put('/api/admin/films', json={'key': tmdb.KEY}); on.set(); self.done()
        self.assertIn('Kite: The Return', [f['title'] for f in self.get('titles').get_json()])
        self.assertEqual(self.overview()['now']['step'], '')

    def test_why_it_stopped(self):
        self.put(key=tmdb.KEY)
        (self.media / 'films/Kite (2005).mkv').write_bytes(b'x')
        self.there.stuck = (401, {}, {})
        self.robin.post('/api/admin/films/look'); self.done()
        self.assertEqual(self.overview()['wrong'], 'themoviedb.org does not accept this key.')

    def test_when_it_breaks_it_can_go_on(self):
        with mock.patch.object(filmlist, 'look', side_effect=RuntimeError('/media/films/A secret')), self.assertLogs('app') as log:
            self.robin.post('/api/admin/films/look'); self.done()
        self.assertNotIn('secret', str(log.output))
        self.assertEqual(self.overview()['now']['step'], '')

    def test_a_new_folder_is_looked_through(self):
        conn = backend._get_conn()
        self.assertTrue(filmcare.new_ones(conn, self.media))
        self.look()
        self.assertFalse(filmcare.new_ones(conn, self.media))
        self.assertFalse(filmcare.new_ones(conn, self.media / 'nothing'))
        filmcare.save(conn, key=tmdb.KEY)  # and UnTube was stopped before it had asked everything
        self.assertTrue(filmcare.new_ones(conn, self.media))
        self.robin.post('/api/admin/films/look'); self.done()
        self.assertFalse(filmcare.new_ones(conn, self.media))

    def test_a_library_that_does_not_open_is_not_tried_forever(self):
        tries = []

        def connect():
            tries.append(1); raise OSError
        with self.assertLogs('app'):
            filmcare.start(connect, self.media, films.pictures()); self.done(); time.sleep(.2); self.done()
        self.assertEqual(len(tries), 1)

    def test_only_for_admins(self):
        for name in ('Noor', 'Finn'):
            who = kit.client(name, proved=True)
            self.assertEqual({who.get('/api/admin/films').status_code, who.put('/api/admin/films', json={'key': ''}).status_code, who.post('/api/admin/films/look').status_code}, {403})


class WayThereTests(Case):
    def test_only_an_admin_hears_of_it_and_only_with_folders(self):
        self.assertTrue(self.robin.get('/api/me').get_json()['films'])
        self.assertNotIn('films', kit.client('Noor').get('/api/me').get_json())
        for nothing in (self.media / 'nothing', self.media / 'series/Tidewatch/Season 01'):
            with mock.patch.object(films, 'MEDIA', nothing):
                self.assertNotIn('films', self.robin.get('/api/me').get_json())

    def test_while_nobody_signs_in_it_comes_with_the_settings(self):
        conn = backend._get_conn(); self.look(); filmlist.show(conn, 'children', 'Kids videos')
        self.assertNotIn('films', self.robin.get('/api/settings').get_json())  # who signs in hears it from /api/me
        access.turn(conn, False); alone, own = backend.app.test_client(), [{'folder': 'children', 'name': 'Kids videos'}]
        for got in (alone.get('/api/settings'), alone.put('/api/settings', json={'loop_video': True, 'films': False, 'shelves': []}, headers={'X-API-Key': 'testkey'})):
            self.assertEqual((got.status_code, got.get_json()['films'], got.get_json()['shelves']), (200, True, own))
        self.assertFalse([r for r in conn.execute('SELECT value FROM settings') if 'shelves' in str(r[0])])  # it is not a setting
        with mock.patch.object(films, 'MEDIA', self.media / 'nothing'):
            self.assertNotIn('films', alone.get('/api/settings').get_json())


class FilmTests(Case):
    def test_what_is_known_of_a_film(self):
        got = self.get(self.look()['The night train (2019)']).get_json()
        self.assertEqual((got['title'], got['box'], got['copies'], [s['lang'] for s in got['sounds']]), ('The night train', 'mkv', True, ['nl', 'en']))
        kelp = self.get(self.look()['Tidewatch - S01E02 - Kelp & co']).get_json()
        self.assertEqual((kelp['title'], kelp['series'], kelp['number'], got['series']), ('Kelp & co', 'Tidewatch', 'S1 E2', ''))
        self.assertEqual(got['subtitles'][0]['lang'], 'nl')
        self.assertTrue(all(re.fullmatch(r'b[0-9a-f]{8}|i\d', s['key']) for s in got['subtitles']))
        self.assertNotIn(str(self.media), str(got))

    def test_the_sizes_worth_making(self):
        for w, h, want in ((3840, 1608, [1080, 720, 480]), (1920, 804, [1080, 720, 480]), (1280, 534, [720, 480]), (320, 180, [480])):
            self.assertEqual(films.sizes({'width': w, 'height': h}), want)

    def test_which_are_not_there(self):
        self.look()
        for path in ('f' + '0' * 20, 'x', '..', '%2e%2e%2fetc', 'f' + '0' * 20 + '/file', 'f' + '0' * 20 + '/abcdef/0-0/index.m3u8'):
            self.get(path, 404)

    def test_a_film_that_went_away(self):
        i = self.look()['A walnut moon (2021)']
        shutil.rmtree(self.media / 'films/A walnut moon (2021)')
        for path in (i, f'{i}/file'):
            self.get(path, 404)

    def test_a_file_that_is_no_film(self):
        (self.media / 'films' / 'broken.mkv').write_bytes(b'nothing')
        self.get(self.look()['broken'], 415)

    def test_the_file_itself(self):
        i = self.look()['A walnut moon (2021)']
        with self.get(f'{i}/file', 206, headers={'Range': 'bytes=0-99'}) as r:
            self.assertEqual((len(r.data), r.mimetype), (100, 'video/mp4'))
        r = self.get(f'{i}/file', headers={'X-Files-At': '/films/'})
        self.assertEqual((r.headers['X-Accel-Redirect'], r.data), ('/films/films/A%20walnut%20moon%20%282021%29/A%20walnut%20moon%20%282021%29.mp4', b''))

    def test_a_name_with_anything_in_it(self):
        name = os.fsdecode(b'films/caf\xe9 #1 100%?.mp4')
        shutil.copyfile(clips.simple(), self.media / name)
        i = next(i for name, i in self.look().items() if '#1' in name)
        self.assertIn('%E9%20%231%20100%25%3F.mp4', self.get(f'{i}/file', headers={'X-Files-At': '/films/'}).headers['X-Accel-Redirect'])
        self.assertEqual(self.get(i).get_json()['title'][-8:], '#1 100%?')


class StreamTests(Case):
    def test_in_pieces(self):
        i = self.look()['Tidewatch - S01E02 - Kelp & co']
        text = self.get(f'{i}/tab123/0-0/index.m3u8?from=20').get_data(as_text=True)
        self.assertIn('URI="begin.mp4?from=20"', text)
        self.assertEqual(text.count('#EXTINF'), 5)
        begin = self.get(f'{i}/tab123/0-0/begin.mp4?from=20')
        self.assertEqual((begin.mimetype, begin.data[4:8]), ('video/mp4', b'ftyp'))
        with self.get(f'{i}/tab123/0-0/3.m4s?from=20') as r:
            self.assertGreater(len(r.data), 1000)
        self.assertEqual(min(filmstream.streams['1-tab123'].sizes), 3)  # it did not begin with what nobody asked for
        self.robin.post('/api/films/stop/tab123')
        self.assertEqual(filmstream.streams, {})

    def test_what_can_not_be(self):
        i, old = self.look()['Tidewatch - S01E02 - Kelp & co'], self.look()['bootje 1']
        for path, code in ((f'{i}/tab123/0-0/99.m4s', 404), (f'{i}/tab123/333-0/index.m3u8', 404), (f'{i}/tab123/0-7/index.m3u8', 404), (f'{i}/t/0-0/index.m3u8', 404), (f'{i}/tab..1/0-0/0.m4s', 404), (f'{old}/tab123/0-0/index.m3u8', 415)):
            self.get(path, code)
        self.assertEqual(self.get(f'{i}/tab123/0-0/index.m3u8?from=nonsense').status_code, 200)

    def test_two_people_with_the_same_tab(self):
        i = self.look()['Tidewatch - S01E02 - Kelp & co']
        self.get(f'{i}/tab123/0-0/0.m4s').close()
        conn = backend._get_conn(); conn.execute("UPDATE people SET role = 'admin' WHERE name = 'Noor'"); conn.commit()
        noor = kit.client('Noor')
        self.get(f'{i}/tab123/0-0/0.m4s', who=noor).close()
        self.assertEqual(sorted(filmstream.streams), ['1-tab123', f'{self.who["Noor"]}-tab123'])


class SubtitleTests(Case):
    def test_from_a_file_beside_it(self):
        i = self.look()['The night train (2019)']
        key = self.get(i).get_json()['subtitles'][0]['key']
        r = self.get(f'{i}/subtitles/{key}.vtt')
        self.assertEqual((r.mimetype, r.get_data(as_text=True).splitlines()[0]), ('text/vtt', 'WEBVTT'))
        self.assertIn('Wat een trein', r.get_data(as_text=True))

    def test_from_inside_the_film(self):
        i = self.look()['The night train (2019)']
        key = next(s['key'] for s in self.get(i).get_json()['subtitles'] if s['key'][0] == 'i')
        self.assertTrue(self.get(f'{i}/subtitles/{key}.vtt').get_data(as_text=True).startswith('WEBVTT'))

    def test_from_inside_another_file_of_the_same_film(self):
        """A better version takes its place while UnTube runs."""
        i, path = self.look()['The night train (2019)'], self.media / 'films/The night train (2019)/The night train (2019).mkv'
        says = lambda: self.get(f'{i}/subtitles/i0.vtt').get_data(as_text=True)
        self.assertIn('Er is nog iemand aan boord', says())
        words, other = self.media / 'other.srt', self.media / 'films/other.mkv'
        words.write_text(SRT.format('wissel'))
        clips.ffmpeg('-i', path, '-i', words, '-map', '0:v', '-map', '0:a', '-map', '1:s', '-c', 'copy', other)
        os.replace(other, path)
        self.assertEqual(self.look()['The night train (2019)'], i)
        self.assertIn('Wat een wissel', says())

    def test_while_they_are_taken_out(self):
        i = self.look()['The night train (2019)']
        key = next(s['key'] for s in self.get(i).get_json()['subtitles'] if s['key'][0] == 'i')
        with mock.patch.object(films, 'PATIENCE', .05), mock.patch.object(films, '_take_out', side_effect=lambda *a: time.sleep(1)):
            self.assertEqual(self.get(f'{i}/subtitles/{key}.vtt', 503).headers['Retry-After'], '5')

    def test_which_are_not_there(self):
        i = self.look()['The night train (2019)']
        for key in ('b00000000', 'i9', 'x', '..%2f'):
            self.get(f'{i}/subtitles/{key}.vtt', 404)


class PrivateTests(Case):
    def test_only_for_admins_for_now(self):
        i = self.look()['A walnut moon (2021)']
        for name in ('Noor', 'Finn'):  # a child was given nothing yet, see test_filmkids
            who = kit.client(name)
            for path in ('titles', 'title/1', 'pictures/a.jpg', i, f'{i}/file', f'{i}/tab123/0-0/index.m3u8', f'{i}/tab123/0-0/begin.mp4', f'{i}/tab123/0-0/0.m4s', f'{i}/subtitles/i0.vtt'):
                self.get(path, 404 if name == 'Finn' and i in path else 403, who=who)
        self.assertEqual([kit.client(name).post('/api/films/stop/tab123').status_code for name in ('Noor', 'Finn')], [403, 200])

    def test_no_name_in_the_log(self):
        i = self.look()['Tidewatch - S01E02 - Kelp & co']
        with self.assertLogs('app') as log:
            backend.logger.info('begin')
            self.get(f'{i}/tab123/720-0/0.m4s').close()
        said = ' '.join(log.output)
        self.assertNotIn('Tidewatch', said); self.assertNotIn(str(self.media), said)


if __name__ == '__main__':
    unittest.main()
