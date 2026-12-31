"""Saying which film it is, and a title, a year, a text and a poster of one's own."""
import io
import json
import subprocess
import unittest
from datetime import datetime, timezone
from unittest import mock

import faces
import filmcare
import filmdb
import films
from tests import kit, tmdb
from tests.test_filmdb import NOW, WithService
from tests.test_films import Case

backend = kit.backend
PNG = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=700x1050', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True).stdout


class OwnTests(WithService):
    """What an admin wrote stays, whatever themoviedb.org says later."""
    def setUp(self):
        super().setUp()
        self.put('films/The Fox (2001)/The Fox (2001).mkv', 'films/Home video/Home video.mkv')
        self.look(); self.fill()

    def write(self, name='The Fox', **own):
        filmdb.write(self.conn, self.film(name)['id'], own)

    def test_a_title_a_year_and_a_text(self):
        self.write(title='  Our  fox ', year=1999, text='Ours.\nTwo lines.'); f = self.film('The Fox')
        self.assertEqual((f['title'], f['says']['from'], f['says']['text']), ('Our fox', 1999, {'en': 'Ours.\nTwo lines.', 'nl': 'Ours.\nTwo lines.'}))
        self.assertEqual((f['says']['title']['en'], f['says']['title']['nl']), ('Our fox', 'Our fox')); self.assertIn('De vos', f['says']['title'].values(), 'it is still found by that')
        self.assertEqual((f['says']['minutes'], f['poster']), (84, 'w500-fox.jpg'))

    def test_it_is_found_by_its_other_names_however_often_one_writes(self):
        for title in ('Our fox', 'Our old fox'): self.write(title=title); filmdb._dress(self.conn)
        self.assertLessEqual({'Our old fox', 'The Fox', 'De vos'}, set(self.film('The Fox')['says']['title'].values()))

    def test_only_what_was_written(self):
        self.write(year=1999); f = self.film('The Fox'); self.assertEqual((f['title'], f['says']['from'], f['says']['text']['nl']), ('The Fox', 1999, 'Een vos leest.'))

    def test_it_stays_when_it_is_asked_again(self):
        self.write(title='Our fox', year=1999); self.fill(days=160); f = self.film('The Fox'); self.assertGreater(f['asked'], NOW.isoformat()); self.assertEqual((f['title'], f['says']['from'], f['says']['minutes']), ('Our fox', 1999, 84))

    def test_it_stays_when_what_was_said_is_forgotten(self):
        self.write(title='Our fox'); self.there.stuck = (500, b'', {}); self.fill(days=200); f = self.film('The Fox'); self.assertEqual((f['title'], 'minutes' in f['says']), ('Our fox', False))

    def test_taking_it_away(self):
        self.write(title='Our fox', year=1999, text='x'); self.write(title='', year=None, text=''); self.assertEqual(self.film('The Fox')['own'], '{}'); self.fill(); f = self.film('The Fox')
        self.assertEqual((f['title'], f['says']['from'], f['says']['text']['nl']), ('The Fox', 2001, 'Een vos leest.'))

    def test_of_what_nobody_knows(self):
        self.write('Home video', title='The harbour, 2019', year=2019); self.fill(days=40); f = self.film('Home video'); self.assertEqual((f['title'], f['says']['from'], f['tmdb']), ('The harbour, 2019', 2019, None))

    def test_what_can_not_be(self):
        for own in ({'title': 5}, {'title': 'x' * 201}, {'year': 'x'}, {'year': 12}, {'year': 2200}, {'year': True}, {'text': []}, {'text': 'x' * 4001}, {'poster': 'x'}):
            with self.assertRaises(ValueError, msg=own): self.write(**own)
        self.assertEqual(self.film('The Fox')['own'], '{}')
        with self.assertRaises(ValueError): filmdb.write(self.conn, 999, {'title': 'x'})

    def test_another_poster_of_there(self):
        filmdb.poster(self.conn, self.film('The Fox')['id'], self.pictures, service=self.service(), path='/other.jpg'); f = self.film('The Fox'); self.assertEqual(f['poster'], 'w500-other.jpg'); self.assertTrue((self.pictures / 'w500-other.jpg').exists())
        self.fill(days=160); self.assertEqual(self.film('The Fox')['poster'], 'w500-other.jpg'); self.assertTrue((self.pictures / 'w500-other.jpg').exists()); self.assertEqual(self.film('The Fox')['backdrop'], 'w1280-foxes.jpg')
        filmdb.poster(self.conn, f['id'], self.pictures); self.fill(); self.assertEqual(self.film('The Fox')['poster'], 'w500-fox.jpg'); self.assertFalse((self.pictures / 'w500-other.jpg').exists())
        for wrong in ('other.jpg', '/../x.jpg', 5):
            with self.assertRaises(ValueError): filmdb.poster(self.conn, f['id'], self.pictures, service=self.service(), path=wrong)

    def test_a_poster_of_ones_own(self):
        n = self.film('The Fox')['id']; filmdb.poster(self.conn, n, self.pictures, data=PNG); name = self.film('The Fox')['poster']; self.assertRegex(name, r'^own-[0-9a-f]{20}\.jpg$'); self.assertTrue((self.pictures / name).read_bytes().startswith(b'\xff\xd8\xff'))
        self.fill(days=160); self.assertEqual(self.film('The Fox')['poster'], name); self.assertTrue((self.pictures / name).exists())
        with self.assertRaises(ValueError): filmdb.poster(self.conn, n, self.pictures, data=b'no picture')

    def test_a_poster_leaves_room_for_a_wide_picture(self):
        n = self.film('Home video')['id']; filmdb.poster(self.conn, n, self.pictures, data=PNG); name = self.film('Home video')['poster']
        with self.conn: self.conn.execute("UPDATE films SET backdrop = '', says = '{}' WHERE id = ?", (n,))
        with mock.patch.object(filmdb, '_made', lambda *a: tmdb.JPEG): self.fill(days=1)
        f = self.film('Home video'); self.assertEqual(f['poster'], name); self.assertTrue(f['backdrop'])

    def test_which_ones_it_could_be(self):
        self.assertEqual(self.service().hits('film', 'The Fox'), [{'id': 11, 'title': 'The Fox', 'year': 2001, 'text': 'A fox reads by lamplight.', 'poster': 'fox.jpg', 'adult': False}, {'id': 12, 'title': 'The Fox', 'year': 1964, 'text': 'Another fox.', 'poster': '', 'adult': False}])
        self.assertEqual([h['id'] for h in self.service().hits('film', 'The Fox', 1964)], [12])

    def test_what_is_for_adults_comes_last_without_a_picture_or_a_text(self):
        with mock.patch.dict(tmdb.TITLES['tv'], {20: {**tmdb.TITLES['tv'][24], 'title': 'Harbour nights'}}):
            self.assertEqual([(h['id'], h['adult'], h['text'] != '', h['poster']) for h in self.service().hits('series', 'Harbour')], [(21, False, True, 'harbour.jpg'), (22, False, True, ''), (23, False, True, ''), (20, True, False, '')])
        self.assertEqual(self.service().hits('series', 'Velvet Quay'), [{'id': 24, 'title': 'Velvet Quay', 'year': 2025, 'text': '', 'poster': '', 'adult': True}])

    def test_by_its_number(self):
        s = self.service(); fox = s.hits('film', 'Fox')[0]
        for said in ('11', ' 11 ', 'tmdb-11', '{tmdb-11}', '[tmdbid=11]', 'https://www.themoviedb.org/movie/11-the-fox', 'themoviedb.org/movie/11', 'https://www.themoviedb.org/movie/11-the-fox/cast?language=nl', 'https://www.themoviedb.org/nl-NL/movie/11'):
            self.there.asked.clear(); self.assertEqual(s.hits('film', said, 1999), [fox], said)
        self.assertEqual([p for p, _ in self.there.asked], ['/3/movie/11'], 'a link is no name')
        self.assertEqual([h['id'] for h in s.hits('series', '24')], [24]); self.assertEqual(s.hits('film', '99999'), []); self.assertEqual(s.hits('film', '0'), []); self.assertEqual(s.hits('film', '9' * 30), [])
        for wrong in ('https://www.themoviedb.org/tv/21', 'https://www.themoviedb.org/person/11', 'https://www.themoviedb.org/'): self.assertEqual(s.hits('film', wrong), [], wrong)

    def test_a_number_that_is_a_title_too(self):
        with mock.patch.dict(tmdb.TITLES['movie'], {30: {**tmdb.TITLES['movie'][11], 'title': '12'}, 31: {**tmdb.TITLES['movie'][11], 'title': '31'}}):
            self.assertEqual([h['id'] for h in self.service().hits('film', '31')], [31])
            self.assertEqual([h['id'] for h in self.service().hits('film', '12')], [12, 30]); self.assertEqual([h['id'] for h in self.service().hits('film', '12', named='12')], [30], 'its files have that name')

    def test_another_one_at_once(self):
        n = self.film('The Fox')['id']; self.write(title='Our fox'); asked = len(self.there.asked); filmdb.one(self.conn, self.service(), self.pictures, self.media, n, 12, NOW); f = self.film('The Fox')
        self.assertEqual((f['tmdb'], f['chosen'], f['title'], f['says']['from'], f['says']['minutes']), (12, 1, 'The Fox', 1964, 90), 'what one wrote was for the other one'); self.assertEqual(f['own'], '{}'); self.assertLess(len(self.there.asked) - asked, 4)
        filmdb.one(self.conn, self.service(), self.pictures, self.media, n, None, NOW); f = self.film('The Fox'); self.assertEqual((f['tmdb'], f['chosen'], f['title'], f['says'].get('from')), (None, 1, '', None)); self.assertTrue(f['backdrop'] or f['says']['tried'])
        filmdb.one(self.conn, self.service(), self.pictures, self.media, n, 'auto', NOW); f = self.film('The Fox'); self.assertEqual((f['tmdb'], f['chosen'], f['poster']), (11, 0, 'w500-fox.jpg'))

    def test_none_of_them_keeps_what_one_wrote(self):
        self.write(title='Our fox', year=1999); filmdb.one(self.conn, self.service(), self.pictures, self.media, self.film('The Fox')['id'], None, NOW); f = self.film('The Fox'); self.assertEqual((f['tmdb'], json.loads(f['own'])), (None, {'title': 'Our fox', 'year': 1999})); self.fill(); f = self.film('The Fox'); self.assertEqual((f['title'], f['says']['from']), ('Our fox', 1999))


class EpisodesTests(WithService):
    def test_what_an_episode_is_about_in_dutch(self):
        self.put('series/Harbour (2021)/Season 01/Harbour - S01E01.mkv', 'series/Harbour (2021)/Season 01/Harbour - S01E02.mkv'); self.look(); self.fill()
        self.assertEqual({k: (v['title'], v['text'], v.get('nl')) for k, v in self.says('Harbour').items()}, {(1, 1): ('Kelp', 'Kelp.', 'Kelp, in het Nederlands.'), (1, 2): ('The storm', 'The storm.', None)}, 'the name stays as it is')


class AddressTests(Case):
    def setUp(self):
        super().setUp(); self.there = tmdb.Standin(); self.addCleanup(self.there.close)
        for name, value in (('HOST', self.there.host + '/3'), ('PICTURES', self.there.host + '/t/p')): p = mock.patch.object(filmdb, name, value); p.start(); self.addCleanup(p.stop)
        filmcare.save(backend._get_conn(), key=tmdb.KEY); self.look(); self.n = backend._get_conn().execute("SELECT id FROM films WHERE name = 'A walnut moon'").fetchone()[0]; self.at = f'/api/films/title/{self.n}'

    def put_(self, said, code=200, at=''):
        r = self.robin.put(self.at + at, json=said); self.assertEqual(r.status_code, code, said); return r.get_json()

    def test_the_window(self):
        self.assertEqual(self.get(f'title/{self.n}/own').get_json(), {'name': 'A walnut moon', 'year': 2021, 'key': True, 'tmdb': None, 'chosen': False, 'own': {}, 'poster': False}); self.get('title/999/own', 404)
        self.put_({'own': {'title': 'Our moon', 'year': 2020}}); self.assertEqual(self.get(f'title/{self.n}/own').get_json()['own'], {'title': 'Our moon', 'year': 2020}); t = self.get(f'title/{self.n}').get_json(); self.assertEqual((t['title'], t['year']), ('Our moon', 2020))
        self.assertIn('error', self.put_({'own': {'year': 5}}, 400)); self.put_({}, 400); self.put_({'own': 5}, 400)

    def test_which_one(self):
        self.assertEqual([h['id'] for h in self.get(f'title/{self.n}/which?q=The Fox').get_json()], [11, 12]); self.assertEqual(self.get(f'title/{self.n}/which?q=').get_json(), [])
        self.put_({'which': 11}); t = self.get(f'title/{self.n}').get_json(); self.assertEqual((t['title'], t['year'], t['known']), ('The Fox', 2001, True)); self.put_({'which': None}); self.assertEqual(self.get(f'title/{self.n}').get_json()['title'], 'A walnut moon')
        for wrong in ('x', 1.5, True, [1]): self.put_({'which': wrong}, 400)
        self.assertEqual(self.put_({'which': 999}, 400)['error'], 'themoviedb.org does not have this one.')

    def test_without_a_key_or_an_answer(self):
        self.there.stuck = (500, b'', {}); self.assertIn('themoviedb.org', self.get(f'title/{self.n}/which?q=x', 502).get_json()['error']); self.assertIn('error', self.put_({'which': 11}, 502))
        filmcare.save(backend._get_conn(), key=''); self.assertIn('key', self.get(f'title/{self.n}/which?q=x', 400).get_json()['error']); self.put_({'which': 11}, 400); self.put_({'which': None}); self.put_({'own': {'title': 'x'}})

    def test_posters(self):
        self.put_({'which': 11}); self.assertEqual(self.get(f'title/{self.n}/posters').get_json(), ['fox.jpg', 'other.jpg', 'third.jpg']); r = self.get('posters/other.jpg'); self.assertEqual((r.data, r.mimetype), (tmdb.JPEG, 'image/jpeg')); self.assertIn('/t/p/w185/other.jpg', [p for p, _ in self.there.asked])
        self.get('posters/..%2Fx.jpg', 404); self.get('posters/none.png', 404)
        self.put_({'poster': 'other.jpg'}); self.assertEqual(self.get(f'title/{self.n}').get_json()['poster'], 'w500-other.jpg'); self.assertTrue(self.get(f'title/{self.n}/own').get_json()['poster']); self.put_({'poster': ''}); self.assertEqual(self.get(f'title/{self.n}').get_json()['poster'], 'w500-fox.jpg'); self.put_({'poster': '../x'}, 400)

    def test_a_poster_of_ones_own(self):
        send = lambda data: self.robin.put(self.at + '/poster', data={'file': (io.BytesIO(data), 'x.png')}, content_type='multipart/form-data')  # noqa: E731
        self.assertEqual(send(PNG).status_code, 200); name = self.get(f'title/{self.n}').get_json()['poster']; self.assertEqual(self.get(f'pictures/{name}').mimetype, 'image/jpeg'); self.assertEqual(send(b'x').status_code, 400); self.assertEqual(send(b'x' * (faces.MOST + 1)).status_code, 413); self.assertEqual(self.robin.put(self.at + '/poster').status_code, 400)

    def test_who_reads_dutch(self):
        conn = backend._get_conn(); v = conn.execute("SELECT v.id, v.film FROM film_videos v JOIN films f ON f.id = v.film WHERE f.name = 'Tidewatch'").fetchone()
        with conn: conn.execute('UPDATE film_videos SET says = ? WHERE id = ?', (json.dumps({'title': 'Kelp', 'text': 'Weed.', 'nl': 'Wier.'}), v['id']))
        said = lambda: (self.get(f"title/{v['film']}").get_json()['videos'][0]['text'], self.get(v['id']).get_json()['text'])  # noqa: E731
        self.assertEqual(said(), ('Weed.', 'Weed.'))
        with mock.patch.object(films.speaking, 'of', lambda *a: 'nl'): self.assertEqual(said(), ('Wier.', 'Wier.'))


if __name__ == '__main__':
    unittest.main()
