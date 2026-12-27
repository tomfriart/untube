"""Looking for what is new in one part of Cinema: with a button, and with how far it is."""
import os
import shutil
import threading
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import filmcare
import filmdb
import filmlist
import films
from tests import clips, kit, tmdb
from tests.test_films import Case

backend = kit.backend


class LookCase(Case):
    def setUp(self):
        super().setUp(); self.conn, self.admin = backend._get_conn(), kit.client('Robin', proved=True); self.addCleanup(self.done)

    def add(self, *paths, clip=clips.old):
        for p in paths:
            (self.media / p).parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(clip(), self.media / p)

    def ask(self, place, code=200):
        r = self.robin.get(f'/api/films/look?{place}'); self.assertEqual(r.status_code, code, place); return r.get_json()

    def press(self, place, code=200):
        r = self.robin.post(f'/api/films/look?{place}'); self.assertEqual(r.status_code, code, place); return r.get_json()

    def names(self, folder):
        return sorted(r[0] for r in self.conn.execute("SELECT DISTINCT f.name FROM films f JOIN film_videos v ON v.film = f.id WHERE v.gone = '' AND f.folder = ?", (folder,)))

    def ready(self):
        """Everything was looked through once."""
        self.look()
        with self.conn: self.conn.execute("UPDATE film_folders SET kind = 'each', chosen = 1 WHERE name = 'children'")
        self.look()


class PlaceTests(LookCase):
    def test_films_look_at_films_only(self):
        self.ready(); self.add('films/Kite (2005)/Kite (2005).avi', 'series/Harbour/Season 01/Harbour - S01E01.avi', 'children/Boat/bootje 2.avi'); self.assertTrue(self.press('kind=film')['busy']); self.done()
        self.assertEqual((self.names('films'), self.names('series')), (['A walnut moon', 'Kite', 'The night train'], ['Tidewatch'])); got = self.ask('kind=film'); self.assertEqual((got['busy'], got['films'], got['episodes'], got['away'], got['failed']), (False, 1, 0, [], False))

    def test_series_look_at_series_only(self):
        self.ready(); self.add('films/Kite (2005)/Kite (2005).avi', 'series/Harbour/Season 01/Harbour - S01E01.avi', 'series/Tidewatch/Season 01/Tidewatch - S01E03.avi'); self.press('kind=series'); self.done()
        self.assertEqual((self.names('films'), self.names('series')), (['A walnut moon', 'The night train'], ['Harbour', 'Tidewatch'])); got = self.ask('kind=series'); self.assertEqual((got['films'], got['episodes']), (0, 2))

    def test_a_folder_with_a_place_of_its_own(self):
        self.ready(); self.add('children/Boat/bootje 2.avi', 'children/Tractor/een.avi', 'films/Kite (2005)/Kite (2005).avi'); self.press('folder=children'); self.done(); self.assertEqual((self.names('children'), self.names('films')), (['Boat', 'Tractor'], ['A walnut moon', 'The night train']))
        self.assertEqual(self.ask('folder=children')['episodes'], 2); self.ask('folder=nowhere', 404); self.press('folder=nowhere', 404); self.press('folder=../films', 404)

    def test_a_folder_that_nobody_looked_at_yet_is_in_both(self):
        self.ready(); self.add('more/Harbour/Season 01/Harbour - S01E01.avi'); self.press('kind=film'); self.done(); self.assertEqual(self.names('more'), ['Harbour'])
        self.press('kind=film'); self.done(); self.assertEqual(self.ask('kind=film')['films'], 0)

    def test_a_folder_with_both(self):
        """A film among the series is looked for on both pages."""
        self.ready(); self.add('series/Kite (2005).avi'); self.press('kind=series'); self.done(); self.assertIn('Kite', self.names('series'))
        self.add('series/Moon (2006).avi'); self.press('kind=film'); self.done(); self.assertIn('Moon', self.names('series')); self.assertEqual(self.ask('kind=film')['films'], 1)

    def test_what_is_new_is_told_once(self):
        self.ready(); self.add('films/Kite (2005)/Kite (2005) cd1.avi', 'films/Kite (2005)/Kite (2005) cd2.avi'); self.press('kind=film'); self.done(); self.assertEqual(self.ask('kind=film')['films'], 1, 'two parts are one film'); self.press('kind=film'); self.done(); self.assertEqual(self.ask('kind=film')['films'], 0)
        os.remove(self.media / 'films/Kite (2005)/Kite (2005) cd1.avi'); os.remove(self.media / 'films/Kite (2005)/Kite (2005) cd2.avi'); self.press('kind=film'); self.done(); self.assertEqual((self.ask('kind=film')['films'], self.names('films')), (0, ['A walnut moon', 'The night train']))
        self.add('films/Kite (2005)/Kite (2005) cd1.avi', 'films/Kite (2005)/Kite (2005) cd2.avi'); self.press('kind=film'); self.done(); self.assertEqual((self.ask('kind=film')['films'], len(self.names('films'))), (1, 3), 'it is there again')

    def test_a_disk_that_is_away(self):
        self.ready(); shutil.rmtree(self.media / 'films'); (self.media / 'films').mkdir(); self.press('kind=film'); self.done(); self.assertEqual((self.ask('kind=film')['away'], len(self.names('films')), self.ask('kind=series')['away']), (['films'], 2, []))

    def test_without_folders(self):
        shutil.rmtree(self.media); self.media.mkdir(); self.press('kind=film', 404); self.assertFalse(filmcare._wanted)

    def test_the_last_time_is_that_of_everything(self):
        self.ready(); self.press('kind=film'); self.done(); self.assertEqual(self.admin.get('/api/admin/films').get_json()['looked'], ''); self.admin.post('/api/admin/films/look'); self.done(); self.assertTrue(self.admin.get('/api/admin/films').get_json()['looked'])

    def test_only_for_admins(self):
        for name in ('Noor', 'Finn'):
            who = kit.client(name, proved=True); self.assertEqual({who.get('/api/films/look?kind=film').status_code, who.post('/api/films/look?kind=film').status_code}, {403})


class HowFarTests(LookCase):
    """One figure for all of it, that only goes up."""
    def follow(self, what):
        seen, real = [], filmcare.state

        class Kept(dict):
            def update(self, **more):
                super().update(**more); seen.append((self['step'], self['percent']))
        with mock.patch.object(filmcare, 'state', Kept(real)): what(); self.done()
        return [s for s in seen if s[0]]

    def test_it_goes_up_from_0_to_nearly_100(self):
        self.ready(); self.there = tmdb.Standin(); self.addCleanup(self.there.close)
        for name, value in (('HOST', self.there.host + '/3'), ('PICTURES', self.there.host + '/t/p')): p = mock.patch.object(filmdb, name, value); p.start(); self.addCleanup(p.stop)
        filmcare.save(self.conn, key=tmdb.KEY); self.add(*(f'films/Kite {n} (2005)/Kite.avi' for n in range(8)), 'films/The Fox (2001)/a.avi', 'films/Kite - The Return (2005)/a.avi'); seen = self.follow(lambda: self.press('kind=film')); how = [p for _, p in seen]
        self.assertEqual((how[0], how), (0, sorted(how))); self.assertGreater(how[-1], 94); self.assertLessEqual(how[-1], 100); self.assertEqual(list(dict.fromkeys(s for s, _ in seen)), ['folders', 'details', 'pictures']); self.assertGreater(len(set(how)), 12, 'it moves within a step')
        self.assertTrue(all(type(p) is int for p in how))

    def test_while_a_large_folder_is_read(self):
        self.ready(); self.add(*(f'films/Kite {n} (2005)/Kite.avi' for n in range(20)), *(f'films/loose {n}.avi' for n in range(20))); told = []; found, whole = filmlist.files(self.media, 'films', lambda done, of: told.append((done, of)))
        self.assertEqual((len(found), whole), (42, True)); self.assertEqual({of for _, of in told}, {42}); self.assertEqual([d for d, _ in told], list(range(42)))

    def test_a_first_time_leaves_more_for_the_titles(self):
        ends = lambda seen: max(p for s, p in seen if s == 'folders')  # noqa: E731
        first = ends(self.follow(lambda: self.press('kind=film'))); later = ends(self.follow(lambda: self.press('kind=film'))); self.assertLess(first, 25); self.assertGreater(later, 40)


class QueueTests(LookCase):
    def setUp(self):
        super().setUp(); self.ready(); self.on, self.here, self.order, real = threading.Event(), threading.Event(), [], filmlist.look

        def slow(conn, media, now, told, only=None):
            self.order.append(only); self.here.set(); self.assertTrue(self.on.wait(5)); return real(conn, media, now, told, only)
        p = mock.patch.object(filmlist, 'look', slow); p.start(); self.addCleanup(p.stop); self.addCleanup(self.on.set)

    def start(self, place='kind=film'):
        got = self.press(place); self.assertTrue(self.here.wait(5)); return got

    def test_another_part_waits(self):
        self.add('series/Harbour/Season 01/Harbour - S01E01.avi'); self.start(); got = self.press('kind=series'); self.assertEqual((got['busy'], got['waits'], got['percent']), (True, True, 0)); self.press('kind=series'); film = self.ask('kind=film'); self.assertEqual((film['busy'], film['waits']), (True, False)); self.assertFalse(self.ask('folder=children')['busy'])
        self.on.set(); self.done(); self.assertEqual(self.order, [('films',), ('series',)]); self.assertEqual((self.ask('kind=series')['busy'], self.ask('kind=series')['episodes']), (False, 1))

    def test_everything_has_all_parts_in_it(self):
        self.start(); self.admin.post('/api/admin/films/look'); self.assertTrue(self.ask('folder=children')['busy']); self.press('kind=series'); self.on.set(); self.done(); self.assertEqual(self.order, [('films',), None])

    def test_every_part_is_busy_while_it_looks_everywhere(self):
        self.admin.post('/api/admin/films/look'); self.assertTrue(self.here.wait(5)); self.assertEqual([(self.ask(p)['busy'], self.ask(p)['waits']) for p in ('kind=film', 'kind=series', 'folder=children')], [(True, False)] * 3); self.on.set(); self.done(); self.assertFalse(self.ask('kind=film')['busy'])

    def test_what_came_is_not_lost_when_it_begins_once_more(self):
        self.add('films/Kite (2005)/Kite.avi'); self.start(); real = filmdb.fill
        def fill(conn, *more): self.admin.post('/api/admin/films/look') if len(self.order) == 1 else None; return real(conn, *more)
        with mock.patch.object(filmdb, 'fill', fill): self.on.set(); self.done()
        self.assertEqual((self.order, self.ask('kind=film')['films']), ([('films',), None], 1))

    def test_only_that_part_begins_once_more(self):
        """What comes after it counts from nothing again."""
        self.add('series/Harbour/Season 01/Harbour - S01E01.avi'); self.press('kind=series'); self.on.set(); self.done(); self.assertEqual(self.ask('kind=series')['episodes'], 1); self.on.clear(); self.here.clear(); self.order.clear(); self.start(); real = filmdb.fill

        def fill(conn, *more):
            if len(self.order) == 1: self.admin.post('/api/admin/films/look')
            if len(self.order) == 2: self.press('kind=series')
            return real(conn, *more)
        with mock.patch.object(filmdb, 'fill', fill): self.on.set(); self.done()
        self.assertEqual((self.order, self.ask('kind=series')['episodes']), ([('films',), None, ('series',)], 0))

    def test_how_far_another_part_is_says_nothing_of_this_one(self):
        self.start(); filmcare.state['percent'] = 40; self.assertEqual([self.ask(p)['percent'] for p in ('kind=film', 'kind=series')], [40, 0]); self.on.set(); self.done()

    def test_when_it_breaks(self):
        with mock.patch.object(filmdb, 'fill', side_effect=RuntimeError('x')), self.assertLogs('app'): self.start(); self.press('kind=series'); self.on.set(); self.done()
        got = self.ask('kind=film'); self.assertEqual((got['busy'], got['failed'], filmcare._wanted), (False, True, [])); self.press('kind=film'); self.done(); self.assertFalse(self.ask('kind=film')['failed'])


class NotAgainTests(LookCase):
    """With the button only what is new is asked: the rest has its time at night."""
    def test_what_was_asked_long_ago_waits_for_the_night(self):
        self.ready(); now = datetime.now(timezone.utc); long_ago = (now - timedelta(days=170)).isoformat()
        with self.conn: self.conn.execute("UPDATE films SET tmdb = 11, asked = ?, says = '{\"from\": 1}'", (long_ago,)); self.conn.execute("UPDATE films SET asked = '' WHERE folder = 'series'")
        names = lambda *more: sorted(f['name'] for f in filmdb._waiting(self.conn, now, *more))  # noqa: E731
        self.assertEqual(names(), ['A walnut moon', 'Boat', 'The night train', 'Tidewatch']); self.assertEqual(names(('films',)), []); self.assertEqual(names(('films', 'series')), ['Tidewatch'])


if __name__ == '__main__':
    unittest.main()
