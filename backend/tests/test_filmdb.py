"""What themoviedb.org says of the films and series."""
import json
import logging
import shutil
import tempfile
import time
import unittest
from datetime import timedelta
from pathlib import Path
from unittest import mock

import filmdb
from tests import clips, tmdb
from tests.test_filmlist import NOW, Case


class WithService(Case):
    def setUp(self):
        super().setUp()
        self.there = tmdb.Standin(); self.addCleanup(self.there.close)
        for name, value in (('HOST', self.there.host + '/3'), ('PICTURES', self.there.host + '/t/p')):
            p = mock.patch.object(filmdb, name, value); p.start(); self.addCleanup(p.stop)
        self.pictures = Path(tempfile.mkdtemp(prefix='untube-pictures-')); self.addCleanup(shutil.rmtree, self.pictures, True)

    def service(self, key=tmdb.KEY):
        return filmdb.Service(key)

    def fill(self, key=tmdb.KEY, **later):
        return filmdb.fill(self.conn, self.service(key) if key else None, self.pictures, self.media, NOW + timedelta(**later))

    def film(self, name):
        r = dict(self.conn.execute('SELECT * FROM films WHERE name = ? ORDER BY year', (name,)).fetchone())
        return {**r, 'says': json.loads(r['says'])}

    def says(self, name):
        return {(s, e): json.loads(x) for s, e, x in self.videos(name, 'season', 'episode', 'says')}


class KeyTests(WithService):
    def test_either_of_the_two_is_enough(self):
        for key in (tmdb.KEY, tmdb.TOKEN, f'  {tmdb.KEY}\n', f'Bearer {tmdb.TOKEN}'):
            filmdb.Service(filmdb.fits(key)).try_it()
        self.assertEqual(self.there.asked[1], ('/3/configuration', {}))
        self.assertEqual(filmdb.fits(''), '')
        for wrong in ('a' * 31, 'something', 'a' * 32 + ' ' + 'b' * 32, 5, None, 'eyJ.x'):
            with self.assertRaises(ValueError):
                filmdb.fits(wrong)

    def test_a_key_is_never_told(self):
        with self.assertLogs(level=logging.DEBUG) as log:
            logging.getLogger('app').info('x')
            for key in ('b' * 32, 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJiYWQifQ.d3Jvbmc'):
                with self.assertRaises(filmdb.No) as no:
                    filmdb.Service(key).try_it()
                self.assertEqual(str(no.exception), 'themoviedb.org does not accept this key.')
                self.assertIsNone(no.exception.__context__)
        self.assertNotIn('b' * 32, str(log.output))

    def test_when_it_does_not_answer(self):
        for answer in ((500, b'', {}), (200, b'<html>', {}), (200, b'[]', {}), (302, b'', {'Location': 'http://127.0.0.1:1/'})):
            self.there.stuck = answer
            with self.assertRaises(filmdb.No) as no:
                self.service().try_it()
            self.assertIn('themoviedb.org', str(no.exception))
            self.assertIsNone(no.exception.__cause__)
        with mock.patch.object(filmdb, 'HOST', 'http://127.0.0.1:1/3'), self.assertRaises(filmdb.No):
            self.service().try_it()

    def test_one_connection(self):
        s = self.service()
        for _ in range(5): s.try_it(); s.picture('w500', '/fox.jpg')
        self.assertEqual(self.there.lines, 2)
        s._api.open.sock.close()  # the other side hung up
        s.try_it()
        self.assertEqual(len(self.there.asked), 11)
        s.close()

    def test_waiting_when_it_asks_for_that(self):
        self.there.answers['configuration'] = (429, {}, {'Retry-After': 1})
        began = time.time()
        self.service().try_it()
        self.assertGreater(time.time() - began, .9)
        self.assertEqual(len(self.there.asked), 2)


class FindTests(WithService):
    def test_which_one_it_is(self):
        s = self.service()
        for kind, name, year, number in (
            ('film', 'The Fox', 2001, 11), ('film', 'The Fox', 1964, 12), ('film', 'Fox', 2001, 11), ('film', 'Le renard', 1964, 12),
            ('film', 'The Fox', 2002, 11),  # it came out elsewhere a year later
            ('film', 'The Fox', 1990, None),
            ('film', 'Kite - The Return', 2005, 13), ('film', 'Kite', 2005, 13),
            ('film', 'De smoezels in de stad', 2011, 14),  # by its Dutch name
            ('film', 'The Fox', None, 11),  # the best known
            ('film', 'De vos', None, 11), ('film', 'Fo', None, None), ('film', 'Nothing at all', 2001, None),
            ('series', 'Harbour', None, 21), ('series', 'Harbour', 1988, 22), ('series', 'Harb', None, None),
            ('series', 'Harbour', 2020, 21),  # not what is about it and came out in that year
            ('series', 'Harbour: The makers talk', 2020, 23), ('series', 'Velvet Quay', 2025, None),  # 18+: never by itself
        ):
            with self.subTest(name=name, year=year):
                self.assertEqual(s.find(kind, name, year), number)

    def test_only_the_name_and_the_year_are_sent(self):
        self.service().find('film', 'The Fox', 2001)
        self.assertEqual(self.there.asked, [('/3/search/movie', {'query': 'The Fox', 'year': '2001', 'include_adult': 'false'})])


class AboutTests(WithService):
    def test_a_film(self):
        got = self.service().about('film', 11)
        self.assertEqual({k: got[k] for k in ('age', 'poster', 'backdrop')}, {'age': 6, 'poster': '/fox.jpg', 'backdrop': '/foxes.jpg'})
        self.assertEqual(got['says'], {'title': {'en': 'The Fox', 'nl': 'De vos', 'own': 'The Fox'}, 'text': {'en': 'A fox reads by lamplight.', 'nl': 'Een vos leest.'}, 'genres': ['Family', 'Animation'], 'from': 2001, 'minutes': 84})

    def test_ages(self):
        for said, age in (({'BE': ['12']}, 12), ({'BE': ['AL']}, 0), ({'NL': ['AL', '6', '']}, 6), ({'BE': [''], 'NL': ['16']}, 16), ({'DE': ['12'], 'US': ['R']}, 12), ({'GB': ['12A']}, 12), ({'GB': ['PG']}, 9), ({'US': ['PG-13']}, 13), ({'US': ['NC-17']}, 18),
                          ({'US': ['TV-Y7']}, 7), ({'US': ['TV-MA']}, 16), ({'FR': ['TP']}, 0), ({'US': ['NR']}, None), ({'JP': ['G']}, None), ({}, None)):
            with self.subTest(said):
                self.assertEqual(filmdb.age(said), age)

    def test_what_it_marks_as_for_adults(self):
        self.assertEqual(self.service().about('series', 24)['age'], 18); self.assertIsNone(self.service().about('series', 22)['age'])

    def test_a_series_and_its_episodes(self):
        got = self.service().about('series', 21, [0, 1, 7])
        self.assertEqual((got['age'], got['says']['from'], got['says']['to'], got['says']['ended']), (9, 2021, 2025, False))
        self.assertEqual(sorted(got['episodes']), [(0, 1), (1, 1), (1, 2)])
        self.assertEqual(got['episodes'][1, 2], {'title': 'The storm', 'text': 'The storm.', 'date': '2021-03-01', 'minutes': 44, 'still': '/s1e2.jpg'})

    def test_a_long_series(self):
        """It answers at most twenty things at once."""
        self.service().about('series', 21, range(45))
        asked = [q['append_to_response'].split(',') for _, q in self.there.asked]
        self.assertEqual((len(asked), [q.get('language') for _, q in self.there.asked]), (6, [None] * 3 + ['nl'] * 3))
        self.assertLessEqual(max(map(len, asked)), 20)
        self.assertEqual(len({x for a in asked for x in a if x.startswith('season/')}), 45)


class FillTests(WithService):
    def setUp(self):
        super().setUp()
        self.put('films/De vos (2001)/a.mkv', 'films/The fox (1964)/a.mkv', 'films/Kite - The Return (2005)/a.mkv', 'films/Nowhere (2003)/a.mkv', 'series/Harbour/Harbour - S01E01.mkv', 'series/Harbour/Harbour - S01E02 - Own name.mkv')
        self.look()

    def test_all_of_it(self):
        self.assertEqual(self.fill(), '')
        fox = self.film('De vos')
        self.assertEqual((fox['title'], fox['tmdb'], fox['age'], fox['poster'], fox['backdrop']), ('De vos', 11, 6, 'w500-fox.jpg', 'w1280-foxes.jpg'))
        self.assertEqual((self.pictures / 'w500-fox.jpg').read_bytes(), tmdb.JPEG)
        self.assertEqual(self.film('The fox')['title'], 'The Fox')
        self.assertEqual(self.film('Kite - The Return')['title'], 'Kite: The Return')
        self.assertEqual((self.film('Nowhere')['tmdb'], self.film('Nowhere')['title'], bool(self.film('Nowhere')['asked'])), (None, '', True))
        self.assertEqual({k: v['title'] for k, v in self.says('Harbour').items()}, {(1, 1): 'Kelp', (1, 2): 'The storm'})

    def test_a_second_time_there_is_nothing_to_ask(self):
        self.fill(); self.there.asked.clear()
        self.fill(days=5)
        self.assertEqual(self.there.asked, [])

    def test_a_new_episode(self):
        self.put('series/Harbour/Harbour - S00E01.mkv'); self.fill(); self.there.asked.clear()
        self.put('series/Harbour/Harbour - S02E09.mkv'); self.look(days=5); self.fill(days=5)
        self.assertEqual([p for p, _ in self.there.asked], ['/3/tv/21'] * 2)  # in English and in Dutch
        self.there.asked.clear()
        self.fill(days=6)
        self.assertEqual(self.there.asked, [])  # it does not know that one yet, and is not asked every day
        self.fill(days=13)
        self.assertEqual([p for p, _ in self.there.asked], ['/3/tv/21'] * 2)

    def test_asking_again_in_time(self):
        """Nothing of it may be kept for longer than six months."""
        self.fill(); self.there.asked.clear()
        self.fill(days=40)
        self.assertEqual({q['query'] for q in self.there.searched()}, {'Nowhere'})
        self.there.asked.clear()
        self.fill(days=151)
        self.assertEqual({p for p, _ in self.there.asked if '/3/' in p and 'search' not in p}, {'/3/movie/11', '/3/movie/12', '/3/movie/13', '/3/tv/21'})
        self.assertEqual(self.film('De vos')['asked'], (NOW + timedelta(days=151)).isoformat())

    def test_after_six_months_without_an_answer_it_is_forgotten(self):
        self.fill()
        self.assertEqual(self.fill(key='', days=179), '')
        self.assertEqual(self.film('De vos')['tmdb'], 11)
        self.fill(key='', days=181)
        fox = self.film('De vos')
        self.assertEqual((fox['title'], fox['age'], set(fox['says']) - {'tried'}, fox['poster'], fox['asked']), ('', None, set(), '', ''))
        self.assertEqual((self.says('Harbour')[1, 1], list(self.pictures.iterdir())), ({}, []))

    def test_it_stops_when_there_is_no_answer(self):
        self.there.answers['/movie/13'] = (500, b'', {})
        self.assertIn('themoviedb.org', self.fill())
        self.assertEqual(self.film('Kite - The Return')['asked'], '')
        self.assertEqual(self.fill(days=1), '')
        self.assertEqual(self.film('Kite - The Return')['tmdb'], 13)

    def test_a_number_that_is_there_no_more(self):
        self.fill()
        self.conn.execute("UPDATE films SET tmdb = 99 WHERE tmdb = 11"); self.conn.commit()
        self.assertEqual(self.fill(days=151), '')
        self.assertEqual(self.film('De vos')['tmdb'], 11)

    def test_the_number_in_the_names(self):
        """Then nothing has to be searched, and an admin still has the last word."""
        self.put('films/Something else (2001) {tmdb-12}/a.mkv', 'series/Quay [tmdbid-24]/Quay - S01E01.mkv', 'films/Moss (2001) {tmdb-99}/a.mkv', 'films/The Fox (2002) {tmdb-98}/a.mkv'); self.look(); self.there.asked.clear(); self.fill()
        self.assertEqual([self.film(name)['tmdb'] for name in ('Something else', 'Quay', 'Moss')], [12, 24, None]); self.assertNotIn('Something else', [q['query'] for q in self.there.searched()])
        self.assertEqual(self.conn.execute("SELECT tmdb FROM films WHERE name = 'The Fox' AND year = 2002").fetchone()[0], 11, 'a number that is not there: by its name')
        n = self.film('Something else')['id']; filmdb.choose(self.conn, n, 11); self.look(days=1); self.fill(days=1); self.assertEqual(self.film('Something else')['tmdb'], 11); filmdb.choose(self.conn, n, 'auto'); self.fill(days=2); self.assertEqual(self.film('Something else')['tmdb'], 12)

    def test_which_one_an_admin_chose(self):
        self.fill()
        filmdb.choose(self.conn, self.film('Nowhere')['id'], 12)
        self.fill(days=1)
        self.assertEqual((self.film('Nowhere')['tmdb'], self.film('Nowhere')['title']), (12, 'The Fox'))
        filmdb.choose(self.conn, self.film('De vos')['id'], None)  # none of them
        self.fill(days=200)
        self.assertEqual((self.film('De vos')['tmdb'], self.film('De vos')['title'], self.film('De vos')['poster']), (None, '', ''))

    def test_a_picture_that_is_no_picture(self):
        for body in (b'<html>', b'', b'\xff\xd8\xff' + b'x' * (filmdb.LARGEST + 1)):
            self.there.answers['fox.jpg'] = (200, body, {})
            self.fill()
            self.assertEqual(self.film('De vos')['poster'], '')
        self.fill(days=1)
        self.assertEqual(self.film('De vos')['poster'], 'w500-fox.jpg')
        self.assertEqual({p.name for p in self.pictures.iterdir()}, {'w500-fox.jpg', 'w1280-foxes.jpg', 'w500-kite.jpg', 'w500-harbour.jpg', 'w1280-sea.jpg'})

    def test_names_of_pictures(self):
        for path in ('/../../db.sqlite', '/a/b.jpg', 'x.svg', '', None, '/a.jpg?x=1'):
            self.assertEqual(filmdb.called('w500', path), '')
        self.assertEqual(filmdb.called('w500', '/aB3-_x.jpg'), 'w500-aB3-_x.jpg')


class OwnPictureTests(WithService):
    def test_a_picture_beside_it_or_out_of_it(self):
        for name in ('films/Beside (2001)/a.mkv', 'films/Out of it (2002)/a.mkv', 'children/Bram/b.mkv', 'children/Bram/c.mkv'):
            self.put(name); shutil.copyfile(clips.plain(), self.media / name)
        shutil.copyfile(clips.photo(), self.media / 'films/Beside (2001)/Folder.JPG')
        self.look()
        self.assertEqual(self.fill(key=''), '')
        beside, out, bram = self.film('Beside'), self.film('Out of it'), self.film('Bram')
        self.assertTrue(beside['poster'].startswith('own-') and not beside['backdrop'])
        self.assertTrue(out['backdrop'].startswith('own-') and bram['backdrop'].startswith('own-') and not out['poster'])
        for r in (beside['poster'], out['backdrop'], bram['backdrop']):
            self.assertEqual((self.pictures / r).read_bytes()[:3], b'\xff\xd8\xff')
        stamp = (self.pictures / out['backdrop']).stat().st_mtime_ns
        self.fill(key='', days=1)
        self.assertEqual((self.pictures / out['backdrop']).stat().st_mtime_ns, stamp)
        self.assertEqual(len(list(self.pictures.iterdir())), 2)  # two are the same

    def test_a_file_without_a_picture_is_tried_once(self):
        self.put('films/Broken (2001)/a.mkv'); self.look()
        with mock.patch('subprocess.run', wraps=filmdb.subprocess.run) as run:
            self.fill(key=''); tried = run.call_count
            self.fill(key='', days=1)
        self.assertGreater(tried, 0)
        self.assertEqual(run.call_count, tried)


if __name__ == '__main__':
    unittest.main()
