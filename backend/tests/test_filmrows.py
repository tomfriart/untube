"""The rows of Cinema: what is new, what one could see, and finding something."""
import json
import unittest
from datetime import timedelta

from tests import kit
from tests import test_filmseen as seen

SHORT = {'minutes': 80, 'genres': ['Drama', 'Comedy']}


class Home(seen._Watching):
    def setUp(self):
        super().setUp()
        with self.conn: self.conn.execute("UPDATE film_videos SET added = '2020-01-01T00:00:00+00:00'"); self.conn.execute("UPDATE films SET added = '2020-01-01T00:00:00+00:00'")

    def came(self, days, *names):
        with self.conn: self.conn.executemany('UPDATE film_videos SET added = ? WHERE id = ?', [((self.moment - timedelta(days=days)).isoformat(), self.id(n)) for n in names])

    def says(self, name, **what):
        with self.conn: self.conn.execute('UPDATE films SET says = ? WHERE name = ?', (json.dumps(what), name))

    def home(self, of='tab=home', who=None):
        return self.get(f'home?{of}', who=who).get_json()

    def row(self, is_, of='tab=home', **more):
        return next((r for r in self.home(of, **more)['rows'] if r['is'] == is_), None)

    def fresh(self, **more):
        r = self.row('episodes', **more)
        return r and [(e['title'], e['new'], e['seasons']) for e in r['items']]


class NewTests(Home):
    def test_what_stands_on_it(self):
        self.came(1, 'Kelp'); got = self.home(); self.assertEqual([(r['is'], r.get('folder')) for r in got['rows']], [('episodes', None), ('films', None), ('folder', 'children')]); self.assertEqual(got['many'], {'films': 3, 'series': 2})
        self.assertEqual([(r['is'], r['shows']) for of in ('tab=films', 'tab=series', 'folder=children') for r in self.home(of)['rows']], [('films', 'titles'), ('episodes', 'episodes'), ('series', 'titles'), ('folder', 'videos'), ('all', 'titles')])

    def test_new_episodes_of_a_month(self):
        self.assertIsNone(self.fresh()); self.came(31, 'Kelp'); self.assertIsNone(self.fresh()); self.came(29, 'Storm'); self.assertEqual(self.fresh(), [('Tidewatch', 1, [{'season': 1, 'from': 2, 'to': 2, 'all': False}])])

    def test_one_line_for_a_series_the_last_first(self):
        self.came(3, 'Kelp', 'Storm', 'Ebb'); self.came(1, 'Orbit'); self.assertEqual(self.fresh(), [('Orbit', 1, [{'season': 1, 'from': 1, 'to': 1, 'all': True}]), ('Tidewatch', 3, [{'season': 1, 'from': 1, 'to': 2, 'all': True}, {'season': 2, 'from': 1, 'to': 1, 'all': True}])])

    def test_not_what_one_saw(self):
        self.came(3, 'Kelp', 'Storm'); self.at('Kelp', 3600); self.assertEqual([n for _, n, _ in self.fresh()], [1]); self.assertEqual([n for _, n, _ in self.fresh(who=self.sam)], [2]); self.at('Storm', 3600); self.assertIsNone(self.fresh())

    def test_no_specials_without_the_rest(self):
        self.came(1, 'Making of'); self.assertEqual(self.fresh(), [('Tidewatch', 1, [{'season': 0, 'from': 1, 'to': 1, 'all': False}])])

    def test_new_films_and_series(self):
        self.came(5, 'walnut'); self.came(2, 'night train'); self.assertEqual([t['title'] for t in self.row('films')['items']], ['The night train', 'A walnut moon', 'Two halves'])
        self.came(9, 'Orbit'); self.came(1, 'Ebb'); self.assertEqual([t['title'] for t in self.row('series', 'tab=series')['items']], ['Orbit', 'Tidewatch'])  # a new episode does not make it a new series

    def test_new_in_an_own_folder(self):
        self.came(2, 'Wind'); self.came(1, 'Bridge'); r = self.row('folder'); self.assertEqual((r['name'], r['shows'], r['many'], [(v['title'], v['name']) for v in r['items']]), ('Children', 'videos', {'titles': 2, 'videos': 3}, [('01 Bridge', 'Boat'), ('02 Wind', 'Songs'), ('01 Rain', 'Songs')]))
        self.assertEqual([(t['title'], t['videos']) for t in self.row('all', 'folder=children')['items']], [('Boat', 1), ('Songs', 2)])

    def test_an_own_folder_of_another_kind(self):
        self.robin = kit.client('Robin', proved=True); self.robin.put('/api/admin/films', json={'folder': 'series', 'shown': 'Seaside'}); self.done(); self.came(1, 'Kelp'); got = self.home(); self.assertEqual([(r['is'], r.get('name'), r.get('shows')) for r in got['rows'] if r['is'] == 'folder'], [('folder', 'Children', 'videos'), ('folder', 'Seaside', 'episodes')]); self.assertEqual(got['many'], {'films': 3, 'series': 0})
        self.robin.put('/api/admin/films', json={'folder': 'films', 'shown': 'Old ones'}); self.done(); self.assertEqual([r['shows'] for r in self.home()['rows']], ['videos', 'titles', 'episodes'])

    def test_nothing_at_all(self):
        with self.conn: self.conn.execute('DELETE FROM films'); self.conn.execute('DELETE FROM film_folders')
        self.assertEqual([self.home(of) for of in ('tab=home', 'tab=films', 'tab=series')], [{'going': [], 'rows': [], 'genres': [], 'many': {'films': 0, 'series': 0}}] * 3); self.get('home?folder=nowhere', 404)


class FilmsTests(Home):
    def test_an_evening_that_is_short(self):
        self.says('The night train', **SHORT); self.says('A walnut moon', minutes=90); short = lambda who=None: [t['title'] for t in (self.row('short', 'tab=films', who=who) or {'items': []})['items']]  # noqa: E731
        self.assertEqual(short(), ['The night train']); self.at('night train', 900); self.assertEqual((short(), short(self.sam)), ([], ['The night train']))

    def test_in_another_order_every_day(self):
        with self.conn:
            for i in range(40):
                n = self.conn.execute("INSERT INTO films (key, folder, kind, name, added, says) VALUES (?, 'films', 'film', ?, '2020', ?)", (f'k{i}', f'Film {i}', json.dumps(SHORT))).lastrowid
                self.conn.execute("INSERT INTO film_videos (id, film, path, size, changed, added) VALUES (?, ?, 'x', 1, 1, '2020')", (f'x{i}', n))
        a, b = ([t['id'] for t in self.row('short', 'tab=films')['items']] for _ in range(2)); self.assertEqual((a, len(a)), (b, 24)); self.moment += timedelta(days=1); self.assertNotEqual([t['id'] for t in self.row('short', 'tab=films')['items']], a)

    def test_genres(self):
        self.says('The night train', genres=['Drama', 'Comedy']); self.says('A walnut moon', genres=['Drama']); self.says('Two halves', genres=['Drama', 'Family'])
        with self.conn: self.conn.execute("UPDATE films SET backdrop = 'w1280-' || id || '.jpg', poster = 'w500-' || id || '.jpg'")
        got = self.home('tab=films')['genres']; self.assertEqual([(g['name'], g['many']) for g in got], [('Drama', 3), ('Comedy', 1), ('Family', 1)]); self.assertEqual(len({g['picture'] for g in got}), 3)

    def test_which_one(self):
        self.assertIn(self.get('any?kind=film').get_json()['title'], ('The night train', 'A walnut moon', 'Two halves')); self.at('night train', 3600); self.at('halves cd1', 3600); self.at('halves cd2', 3600)
        self.assertEqual({self.get('any?kind=film').get_json()['title'] for _ in range(12)}, {'A walnut moon'}); self.at('walnut', 3600); self.assertEqual(self.get('any?kind=film').status_code, 200)
        self.assertIn(self.get('any?folder=children').get_json()['title'], ('Boat', 'Songs')); self.get('any?folder=nowhere', 404)


class FindTests(Home):
    def find(self, q):
        got = self.get('find', query_string={'q': q}).get_json(); return [t['title'] for t in got['titles']], [v['title'] for v in got['videos']]

    def test_however_it_is_written(self):
        self.says('A walnut moon', title={'nl': 'De walnootmaan', 'en': 'A walnut moon'}); self.assertEqual([self.find(q)[0] for q in ('NIGHT', 'nïght trai', 'walnoot', 'tide', 'zebra', '', '  ')], [['The night train']] * 2 + [['A walnut moon'], ['Tidewatch'], [], [], []])

    def test_its_other_names_go_with_it(self):
        self.says('A walnut moon', title={'nl': 'De walnootmaan', 'en': 'A walnut moon'}); got = {t['title']: t['also'] for t in self.get('titles').get_json()}; self.assertEqual((got['A walnut moon'], got['The night train']), (['De walnootmaan'], []))

    def test_a_song(self):
        self.assertEqual((self.find('wind'), self.find('kelp')), (([], ['02 Wind']), ([], [])))

    def test_what_a_film_consists_of(self):
        got = {t['title']: t.get('plays') for q in ('two halves', 'night train', 'tide') for t in self.get('find', query_string={'q': q}).get_json()['titles']}
        self.assertEqual(got, {'Two halves': [self.id('halves cd1'), self.id('halves cd2')], 'The night train': [self.id('night train')], 'Tidewatch': None})

    def test_what_begins_with_it_first(self):
        self.assertEqual(self.find('o')[0][0], 'Orbit')


class QualityTests(Home):
    def test_what_the_list_says(self):
        with self.conn: self.conn.execute('UPDATE film_videos SET quality = 1080 WHERE id = ?', (self.id('night train'),)); self.conn.execute('UPDATE film_videos SET quality = -1 WHERE id = ?', (self.id('walnut'),))
        self.assertEqual({t['title']: t['quality'] for t in self.get('titles?kind=film').get_json()}, {'The night train': 1080, 'A walnut moon': 0, 'Two halves': 0})


del Home
if __name__ == '__main__':
    unittest.main()
