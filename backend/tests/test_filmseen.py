"""How far everybody is in a film or a series, what they saw, and what comes next."""
import json
import shutil
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import films
from tests import kit
from tests.test_films import Case

backend = kit.backend
HOUR = 3600


class Watching(Case):
    """Two seasons with a special, a film in two parts, two films, and a folder with songs."""

    def setUp(self):
        super().setUp()
        shutil.rmtree(self.media / 'series'); shutil.rmtree(self.media / 'children')
        for name in ('series/Tidewatch/Season 01/Tidewatch - S01E01 - Kelp.mkv', 'series/Tidewatch/Season 01/Tidewatch - S01E02 - Storm.mkv', 'series/Tidewatch/Season 02/Tidewatch - S02E01 - Ebb.mkv',
                     'series/Tidewatch/Specials/Tidewatch - S00E01 - Making of.mkv', 'series/Tidewatch/Specials/Tidewatch - S00E02 - Bloopers.mkv', 'films/Two halves (2001)/Two halves cd1.avi', 'films/Two halves (2001)/Two halves cd2.avi',
                     'series/Orbit/Season 01/Orbit - S01E01.mkv', 'children/Songs/01 Rain.avi', 'children/Songs/02 Wind.avi', 'children/Boat/01 Bridge.avi'):
            path = self.media / name; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(b'x')
        self.ids = self.look(); self.conn = backend._get_conn(); self.sam = kit.client('Noor', proved=True); self.conn.execute("UPDATE people SET role = 'admin' WHERE name = 'Noor'"); self.conn.commit()
        self.moment = datetime(2026, 12, 26, 20, tzinfo=timezone.utc); p = mock.patch.object(films, '_now', lambda: self.moment); p.start(); self.addCleanup(p.stop)

    def id(self, name):
        return next(i for stem, i in self.ids.items() if name in stem)

    def at(self, name, time, duration=HOUR, who=None, code=200):
        self.moment += timedelta(minutes=1)
        r = (who or self.robin).put(f'/api/films/{self.id(name)}/progress', json={'time': time, 'duration': duration}); self.assertEqual(r.status_code, code); return r

    def going(self, who=None, of='tab=home'):
        return [(c['name'], c['title'] or c['episode'], c['time']) for c in self.get(f'home?{of}', who=who).get_json()['going']]

    def mark(self, on, *names, who=None, code=200):
        self.moment += timedelta(minutes=1)
        r = (who or self.robin).put('/api/films/seen', json={'videos': [self.id(n) if n in str(self.ids) else n for n in names], 'on': on}); self.assertEqual(r.status_code, code)


class PlaceTests(Watching):
    def test_where_one_is(self):
        self.at('night train', 1200); self.assertEqual(self.going(), [('The night train', 'The night train', 1200)])
        self.assertEqual(self.get(self.id('night train')).get_json()['time'], 1200); self.assertEqual(self.get(self.id('walnut')).get_json()['time'], 0)

    def test_of_each_alone(self):
        self.at('night train', 1200); self.at('Kelp', 600, who=self.sam); self.assertEqual((len(self.going()), self.going(self.sam)), (1, [('Tidewatch', 'Kelp', 600)]))

    def test_the_last_first_and_a_series_once(self):
        self.at('Kelp', 600); self.at('night train', 1200); self.at('Storm', 900); self.assertEqual(self.going(), [('Tidewatch', 'Storm', 900), ('The night train', 'The night train', 1200)])

    def test_a_look_is_no_start(self):
        self.at('night train', 29); self.assertEqual(self.going(), []); self.at('night train', 30); self.assertEqual(len(self.going()), 1); self.at('night train', 4); self.assertEqual(self.going(), [('The night train', 'The night train', 4)])
        self.at('Rain', 8, 200); self.assertEqual(len(self.going()), 1); self.at('Rain', 10, 200); self.assertEqual(self.going()[0], ('Songs', '01 Rain', 10))

    def test_nearly_to_the_end_is_seen(self):
        self.at('night train', 3239); self.assertEqual(len(self.going()), 1); self.at('night train', 3240); self.assertEqual((self.going(), self.get(self.id('night train')).get_json()['time']), ([], 0))

    def test_and_then_the_next(self):
        self.at('Kelp', HOUR); self.assertEqual(self.going(), [('Tidewatch', 'Storm', 0)]); self.at('Storm', HOUR); self.assertEqual(self.going(), [('Tidewatch', 'Ebb', 0)])
        self.at('Ebb', HOUR); self.assertEqual(self.going(), [])  # the specials do not follow
        self.at('Making of', HOUR); self.assertEqual(self.going(), [('Tidewatch', 'Bloopers', 0)]); self.at('Bloopers', HOUR); self.assertEqual(self.going(), [])

    def test_the_next_part_and_the_next_song(self):
        self.at('halves cd1', HOUR); self.assertEqual(self.going(), [('Two halves', 2, 0)]); self.at('halves cd2', HOUR); self.assertEqual(self.going(), []); self.at('Rain', 200, 200); self.assertEqual(self.going(), [('Songs', '02 Wind', 0)])

    def test_the_next_where_one_was_in_it(self):
        self.at('Storm', 700); self.at('Kelp', HOUR); self.assertEqual(self.going(), [('Tidewatch', 'Storm', 700)])

    def test_the_next_that_is_there(self):
        self.conn.execute("UPDATE film_videos SET gone = 'x' WHERE id = ?", (self.id('Storm'),)); self.conn.commit(); self.at('Kelp', HOUR); self.assertEqual(self.going(), [('Tidewatch', 'Ebb', 0)])

    def test_what_is_gone(self):
        self.at('night train', 1200); self.conn.execute("UPDATE film_videos SET gone = 'x'"); self.conn.commit(); self.assertEqual(self.going(), [])

    def test_after_four_months_no_more(self):
        self.at('night train', 1200); self.moment += timedelta(days=119); self.assertEqual(len(self.going()), 1); self.moment += timedelta(days=2); self.assertEqual(self.going(), [])

    def test_left_out_until_it_is_played_again(self):
        self.at('Kelp', 600); self.at('night train', 1200); n = next(t['id'] for t in self.get('titles?kind=series').get_json() if t['title'] == 'Tidewatch')
        self.assertEqual(self.robin.delete(f'/api/films/going/{n}').status_code, 200); self.assertEqual(self.going(), [('The night train', 'The night train', 1200)]); self.assertEqual(self.get(self.id('Kelp'), 415).status_code, 415)
        self.at('Kelp', 700); self.assertEqual(self.going()[0], ('Tidewatch', 'Kelp', 700)); self.assertEqual(self.robin.delete('/api/films/going/99999').status_code, 404)

    def test_only_of_one_tab(self):
        self.at('Kelp', 600); self.at('night train', 1200); self.at('Rain', 50, 200)
        self.assertEqual([[n for n, *_ in self.going(of=t)] for t in ('tab=films', 'tab=series', 'folder=children')], [['The night train'], ['Tidewatch'], ['Songs']])

    def test_what_is_refused(self):
        for time, duration in ((-1, 100), (5, 0), (200, 100), ('1', 100), (True, 100), (None, None), (float('nan'), 100), (1, float('inf')), (50, 1e9)): self.at('night train', time, duration, code=400)
        self.assertEqual(self.robin.put('/api/films/f000/progress', json={'time': 50, 'duration': 100}).status_code, 404); self.assertEqual(self.robin.put(f"/api/films/{self.id('Kelp')}/progress", json=[]).status_code, 400)

    def test_when_nobody_signs_in(self):
        import access
        access.turn(self.conn, False); c = kit.client(); r = c.put(f"/api/films/{self.id('Kelp')}/progress", json={'time': 60, 'duration': 900}, headers=kit.KEY); self.assertEqual(r.status_code, 200); self.assertEqual(self.going(c), [('Tidewatch', 'Kelp', 60)])

    def test_gone_with_the_person(self):
        self.at('Kelp', 600, who=self.sam); self.conn.execute("DELETE FROM people WHERE name = 'Noor'"); self.conn.commit(); self.assertEqual(self.conn.execute('SELECT count(*) FROM film_progress').fetchone()[0], 0)

    def test_what_it_is_about_in_ones_own_language(self):
        from tests import clips
        import people
        shutil.copyfile(clips.plain(), self.media / 'films/Two halves (2001)/Two halves cd2.avi')
        def about(who=None):
            one = self.get(self.id('night'), **({'who': who} if who else {})).get_json(); return one['text'], self.get(f"title/{one['of']}", **({'who': who} if who else {})).get_json()['text']
        def says(text):
            with self.conn: self.conn.execute("UPDATE films SET says = ? WHERE kind = 'film'", (json.dumps({'text': text}),))
        says({'en': 'A train.', 'nl': 'Een trein.'}); self.assertEqual(about(), ('A train.',) * 2)
        people.save_settings(self.conn, 1, {**people.settings(self.conn, 1), 'language': 'nl'}, server=False)
        self.assertEqual((about(), about(self.sam)), (('Een trein.',) * 2, ('A train.',) * 2))
        says({'en': 'A train.', 'nl': None}); self.assertEqual(about(), ('A train.',) * 2)
        says({'en': None}); self.assertEqual(about(), ('',) * 2)

    def test_next_is_said_while_it_plays(self):
        from tests import clips
        shutil.copyfile(clips.plain(), self.media / 'series/Tidewatch/Season 01/Tidewatch - S01E01 - Kelp.mkv'); shutil.copyfile(clips.plain(), self.media / 'films/Two halves (2001)/Two halves cd2.avi')
        with self.conn: self.conn.execute("UPDATE film_videos SET says = ? WHERE id = ?", (json.dumps({'title': 'Kelp & co', 'text': 'Low tide.'}), self.id('Kelp'))); self.conn.execute("UPDATE films SET says = ?, backdrop = 'w1280-x.jpg' WHERE kind = 'film'", (json.dumps({'text': {'en': 'A train.'}}),))
        k, f = self.get(self.id('Kelp')).get_json(), self.get(self.id('night')).get_json(); self.assertEqual((k['text'], k['backdrop'], k['season'], k['episode'], f['text'], f['backdrop'], f['season']), ('Low tide.', '', 1, 1, 'A train.', 'w1280-x.jpg', None)); self.assertTrue(k['still'].startswith(k['id'] + '.'))
        n = self.get(self.id('Kelp')).get_json()['next']; self.assertEqual((n['id'], n['title'], n['season'], n['episode']), (self.id('Storm'), 'Storm', 1, 2)); self.assertIsNone(self.get(self.id('halves cd2')).get_json()['next'])


class SeenTests(Watching):
    def titles(self, kind='series', who=None):
        return {t['title']: (t['left'], t['begun']) for t in self.get(f'titles?kind={kind}', who=who).get_json()}

    def test_what_the_lists_say(self):
        self.assertEqual((self.titles(), self.titles('film')), ({'Tidewatch': (3, False), 'Orbit': (1, False)}, {'The night train': (1, False), 'A walnut moon': (1, False), 'Two halves': (2, False)}))
        self.at('Kelp', HOUR); self.at('Storm', 600); self.at('night train', 600); self.at('walnut', HOUR); self.at('halves cd1', HOUR)
        self.assertEqual((self.titles(), self.titles('film')), ({'Tidewatch': (2, True), 'Orbit': (1, False)}, {'The night train': (1, True), 'A walnut moon': (0, False), 'Two halves': (1, True)})); self.assertEqual(self.titles(who=self.sam)['Tidewatch'], (3, False))

    def test_the_specials_do_not_count(self):
        self.mark(True, 'Kelp', 'Storm', 'Ebb'); self.assertEqual(self.titles()['Tidewatch'], (0, False)); self.mark(False, 'Kelp'); self.assertEqual(self.titles()['Tidewatch'], (1, True))

    def test_seen_is_all_of_it(self):
        seen = lambda: [t['title'] for t in self.get('titles?kind=series').get_json() if t['seen']]  # noqa: E731
        with self.conn: self.conn.execute('UPDATE film_videos SET season = 0 WHERE id = ?', (self.id('Orbit'),))
        self.mark(True, 'Kelp', 'Storm'); self.assertEqual(seen(), []); self.mark(True, 'Ebb'); self.assertEqual(seen(), ['Tidewatch']); self.mark(True, 'Orbit'); self.assertEqual(sorted(seen()), ['Orbit', 'Tidewatch'])

    def test_by_hand(self):
        self.at('Kelp', 600); self.mark(True, 'Kelp', 'Storm'); self.assertEqual(self.going(), [('Tidewatch', 'Ebb', 0)]); self.mark(False, 'Kelp', 'Storm'); self.assertEqual((self.going(), self.titles()['Tidewatch']), ([], (3, False)))

    def test_seen_stays_while_one_sees_it_again(self):
        self.at('walnut', HOUR); self.at('walnut', 900); self.assertEqual((self.going(), self.titles('film')['A walnut moon']), ([('A walnut moon', 'A walnut moon', 900)], (0, True)))

    def test_the_page_of_a_series(self):
        self.at('Kelp', HOUR); self.at('Storm', 900); n = next(t['id'] for t in self.get('titles?kind=series').get_json() if t['title'] == 'Tidewatch')
        self.assertEqual([(v['title'], v['seen'], v['time'], v['duration']) for v in self.get(f'title/{n}').get_json()['videos']][:3], [('Kelp', True, 0, HOUR), ('Storm', False, 900, HOUR), ('Ebb', False, 0, 0)])
        self.assertEqual(self.get(f'title/{n}').get_json()['go'], {'id': self.id('Storm'), 'time': 900})

    def test_where_a_series_begins(self):
        at = {t['title']: t['id'] for t in self.get('titles?kind=series').get_json()}; go = lambda name: self.get(f'title/{at[name]}').get_json()['go']  # noqa: E731
        self.assertEqual(go('Tidewatch'), {'id': self.id('Kelp'), 'time': 0}); self.mark(True, 'Kelp', 'Storm', 'Ebb'); self.assertEqual(go('Tidewatch'), {'id': self.id('Kelp'), 'time': 0})

    def test_what_is_refused(self):
        for wrong in ({'videos': 'x', 'on': True}, {'videos': [], 'on': True}, {'videos': [1], 'on': True}, {'videos': ['f'] * 5001, 'on': True}, {'videos': ['f1'], 'on': 1}, {}): self.assertEqual(self.robin.put('/api/films/seen', json=wrong).status_code, 400, str(wrong)[:60])
        self.mark(True, 'nothing'); self.assertEqual(self.conn.execute('SELECT count(*) FROM film_progress').fetchone()[0], 0)


_Watching = Watching
del Watching
if __name__ == '__main__':
    unittest.main()
