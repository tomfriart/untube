"""Subtitles of a film that somebody moved by hand."""
import unittest

import schema
from tests import kit, test_films

backend = kit.backend


class ByHandTests(test_films.Case):
    def setUp(self):
        super().setUp()
        self.i = self.look()['The night train (2019)']; self.conn = backend._get_conn(); self.key = self.says()[0]['key']

    def says(self, who=None):
        return self.get(self.i, who=who).get_json()['subtitles']

    def move(self, body, code=200, key=None, who=None):
        r = (who or self.robin).put(f'/api/films/{self.i}/subtitles/{key or self.key}', json=body); self.assertEqual(r.status_code, code, r.get_data(as_text=True)); return r

    def rows(self):
        return self.conn.execute('SELECT COUNT(*) FROM film_fits').fetchone()[0]

    def test_at_first_they_are_as_they_come(self):
        self.assertTrue(all((s['by'], s['speed']) == (0, '') for s in self.says())); self.assertEqual(self.rows(), 0)

    def test_what_is_moved_stays_so_for_that_file_only(self):
        self.move({'by': -1.75, 'speed': 'slower'}); first, *others = self.says()
        self.assertEqual((first['by'], first['speed']), (-1.75, 'slower')); self.assertTrue(others); self.assertTrue(all((s['by'], s['speed']) == (0, '') for s in others))
        inside = next(s['key'] for s in others if s['key'][0] == 'i'); self.move({'by': 2, 'speed': ''}, key=inside); self.move({'by': .25, 'speed': ''})
        self.assertEqual({s['key']: s['by'] for s in self.says() if s['by']}, {self.key: .25, inside: 2}); self.assertEqual(self.rows(), 2)

    def test_it_counts_for_everybody(self):
        self.move({'by': 3, 'speed': ''}); self.conn.execute("UPDATE people SET role = 'admin' WHERE name = 'Noor'"); self.conn.commit()
        self.assertEqual(self.says(who=kit.client('Noor'))[0]['by'], 3)

    def test_back_to_nothing_leaves_nothing(self):
        self.move({'by': 3, 'speed': 'faster'}); self.move({'by': 0, 'speed': ''}); self.assertEqual(self.rows(), 0); self.assertEqual(self.says()[0]['by'], 0)

    def test_the_file_is_handed_out_as_before(self):
        before = self.get(f'{self.i}/subtitles/{self.key}.vtt').get_data(); self.move({'by': 9, 'speed': 'faster'}); self.assertEqual(self.get(f'{self.i}/subtitles/{self.key}.vtt').get_data(), before)

    def test_what_makes_no_sense(self):
        for body in ({}, {'by': 1}, {'by': '1', 'speed': ''}, {'by': True, 'speed': ''}, {'by': 601, 'speed': ''}, {'by': -601, 'speed': ''}, {'by': 1, 'speed': 'fast'}, {'by': 1, 'speed': 1}, {'by': None, 'speed': ''}, [1]):
            self.move(body, 400)
        r = self.robin.put(f'/api/films/{self.i}/subtitles/{self.key}', data='{"by": NaN, "speed": ""}', content_type='application/json'); self.assertEqual(r.status_code, 400)
        self.assertEqual(self.rows(), 0)

    def test_what_is_not_there(self):
        self.move({'by': 1, 'speed': ''}, 404, key='b00000000'); self.i = 'nothing'; self.move({'by': 1, 'speed': ''}, 404)

    def test_not_for_a_child(self):
        self.move({'by': 1, 'speed': ''}, 403, who=kit.client('Finn')); self.assertEqual(self.rows(), 0)

    def test_it_goes_with_the_film(self):
        self.move({'by': 1, 'speed': ''}); self.conn.execute('DELETE FROM film_videos WHERE id = ?', (self.i,)); self.conn.commit(); self.assertEqual(self.rows(), 0)

    def test_the_move_to_this_form_of_the_library(self):
        conn = kit.older(24)
        with schema.step(conn): schema.add(conn, 24)
        self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], schema.VERSION); self.assertEqual(conn.execute('SELECT COUNT(*) FROM film_fits').fetchone()[0], 0); conn.close()


if __name__ == '__main__':
    unittest.main()
