"""Where the intro and the ending of an episode are: which season comes first, what is kept of it, and when nothing happens."""
import shutil
import threading
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import filmcare
import filmfile
import filmintro
import films
import filmsame
import filmstream
import schema
from tests import kit
from tests.test_films import Case
from tests.test_filmsame import OTHER, TUNE, episode

backend = kit.backend
NIGHT, DAY = datetime(2026, 12, 28, 3).astimezone(), datetime(2026, 12, 28, 15).astimezone()
LONG = 1500  # seconds that every episode here takes


def chapters(*said):
    return [{'time': t, 'label': label} for t, label in said]


class Named(unittest.TestCase):
    def test_by_their_names(self):
        self.assertEqual(filmintro.named(chapters((0, 'Prologue'), (61, 'Intro'), (120, 'Part one'), (1400, 'End credits')), LONG), ((61, 120), (1400, LONG)))
        self.assertEqual(filmintro.named(chapters((0, 'Opening Credits'), (40, 'Scene 1'), (1380, 'Outro'), (1450, 'Preview')), LONG), ((0, 40), (1380, 1450)))

    def test_other_names_are_none(self):
        self.assertEqual(filmintro.named(chapters((0, 'Chapter 1'), (60, 'After the intro'), (1400, 'The end of the road')), LONG), (None, None))
        self.assertEqual(filmintro.named([], LONG), (None, None))

    def test_what_is_too_long_or_in_the_wrong_place(self):
        self.assertEqual(filmintro.named(chapters((0, 'Intro'), (900, 'Rest')), LONG), (None, None))
        self.assertEqual(filmintro.named(chapters((0, 'Credits'), (30, 'Rest')), LONG), (None, None))


class Finding(Case):
    """Two series; what each file sounds like is made up here."""
    def setUp(self):
        super().setUp()
        for top in ('films', 'series', 'children'):
            shutil.rmtree(self.media / top)
        self.heads, self.tails, self.read, self.wrong = {}, {}, [], set()
        for n in range(1, 5):
            self.add(f'Tidewatch/Season 01/Tidewatch - S01E0{n}', (30 * n, TUNE), (300, OTHER))
            self.add(f'Orbit/Season 01/Orbit - S01E0{n}', (10, OTHER), None)
        self.conn = backend._get_conn(); self.look()
        for where, what, does in ((filmsame, 'prints', self.prints), (filmfile, 'probe', self.probe)):
            p = mock.patch.object(where, what, does); p.start(); self.addCleanup(p.stop)

    def add(self, name, head, tail):
        path = self.media / 'series' / f'{name}.mkv'; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(name.encode())
        seed = len(self.heads); self.heads[path.stem] = episode(seed, *[head] if head else []); self.tails[path.stem] = episode(100 + seed, *[tail] if tail else [], length=420)

    def prints(self, path, begin, length):
        self.read.append(path.stem)
        if path.stem in self.wrong:
            raise filmsame.Unreadable('no')
        return self.heads[path.stem] if begin == 0 else self.tails[path.stem]

    def probe(self, path):
        return None if path.stem in self.wrong else {'duration': LONG, 'chapters': []}

    def go(self, now=NIGHT):
        filmintro.work(self.conn, self.media, lambda: now)

    def found(self, name):
        i = self.conn.execute("SELECT id FROM film_videos WHERE gone = '' AND CAST(path AS TEXT) LIKE ?", (f'%{name}.mkv',)).fetchone()['id']
        return {s['kind']: (round(s['from']), round(s['to'])) for s in filmintro.of(self.conn, i)}

    def watch(self, name, at):
        self.conn.execute("""INSERT INTO film_progress (person, video, time, duration, at) SELECT (SELECT min(id) FROM people), id, 100, 1500, ? FROM film_videos WHERE CAST(path AS TEXT) LIKE ?""", (at.astimezone(timezone.utc).isoformat(), f'%{name}.mkv')); self.conn.commit()

    def test_intros_and_endings_are_kept(self):
        self.go()
        self.assertEqual(self.found('Tidewatch - S01E02'), {'intro': (60, 105), 'ending': (LONG - 420 + 300, LONG - 420 + 340)})
        self.assertEqual(self.found('Orbit - S01E04'), {'intro': (10, 50)})
        self.assertEqual(filmintro.count(self.conn), (8, 8))
        self.read.clear(); self.go(); self.assertEqual(self.read, [], 'nothing is read twice')

    def test_an_ending_up_to_the_last_second(self):
        for n in range(1, 5):
            self.add(f'Kelp/Season 01/Kelp - S01E0{n}', None, (376, OTHER))
        self.look(); self.go(); self.assertEqual(self.found('Kelp - S01E03'), {'ending': (LONG - 44, LONG)})

    def test_by_day_only_what_somebody_watches(self):
        self.go(DAY); self.assertEqual(self.read, [])
        self.watch('Orbit - S01E02', DAY - timedelta(hours=1)); self.go(DAY)
        self.assertEqual({r.split(' ')[0] for r in self.read}, {'Orbit'}); self.assertEqual(filmintro.count(self.conn), (4, 8))

    def test_what_is_watched_goes_first(self):
        self.watch('Tidewatch - S01E01', NIGHT - timedelta(days=2)); self.watch('Orbit - S01E02', NIGHT - timedelta(days=1)); self.go()
        self.assertEqual([r.split(' ')[0] for r in self.read[::8]], ['Orbit', 'Tidewatch'])

    def test_what_was_watched_long_ago_waits_for_the_night(self):
        self.watch('Orbit - S01E02', DAY - timedelta(days=60)); self.go(DAY); self.assertEqual(self.read, [])

    def test_a_new_episode_is_compared_with_a_few(self):
        self.go(); self.read.clear(); self.add('Tidewatch/Season 01/Tidewatch - S01E05', (77, TUNE), None); self.look(); self.go()
        self.assertEqual(set(self.read), {f'Tidewatch - S01E0{n}' for n in (2, 3, 4, 5)}); self.assertEqual(self.found('Tidewatch - S01E05')['intro'], (77, 122)); self.assertEqual(self.found('Tidewatch - S01E02')['intro'], (60, 105))

    def test_the_first_two_of_a_season_get_theirs_with_the_third(self):
        self.add('Ebb/Season 01/Ebb - S01E01', (5, TUNE), None); self.look(); self.go(); self.assertEqual(self.found('Ebb - S01E01'), {})
        self.add('Ebb/Season 01/Ebb - S01E02', (50, TUNE), None); self.look(); self.go()
        self.assertEqual((self.found('Ebb - S01E01'), self.found('Ebb - S01E02')), ({'intro': (5, 50)}, {'intro': (50, 95)}))

    def test_a_replaced_file_is_read_again(self):
        self.go(); self.read.clear(); path = self.media / 'series/Orbit/Season 01/Orbit - S01E02.mkv'; path.write_bytes(b'another, longer one than before'); self.heads[path.stem] = episode(55, (90, OTHER)); self.look()
        self.assertEqual(self.found('Orbit - S01E02'), {}, 'what was found is of the other file'); self.go(); self.assertEqual(self.found('Orbit - S01E02'), {'intro': (90, 130)})

    def test_one_that_can_not_be_read_is_left_alone(self):
        self.wrong.add('Orbit - S01E03'); self.go(); self.assertEqual((self.found('Orbit - S01E03'), self.found('Orbit - S01E02')), ({}, {'intro': (10, 50)}))
        self.read.clear(); self.go(); self.assertEqual(self.read, [])

    def test_a_folder_that_is_away_costs_nothing(self):
        shutil.move(self.media / 'series', self.media / 'away'); self.go(); self.assertEqual((self.read, filmintro.count(self.conn)), ([], (0, 8)))
        shutil.move(self.media / 'away', self.media / 'series'); self.go(); self.assertEqual(filmintro.count(self.conn), (8, 8))

    def test_specials_and_films_are_not_read(self):
        self.add('Tidewatch/Specials/Tidewatch - S00E01 - Making of', None, None); path = self.media / 'films/A walnut moon (2021)/A walnut moon (2021).mkv'; path.parent.mkdir(parents=True); path.write_bytes(b'x'); self.look(); self.go()
        self.assertEqual(filmintro.count(self.conn), (8, 8)); self.assertNotIn('Tidewatch - S00E01 - Making of', self.read)

    def test_a_long_season_goes_in_parts(self):
        for n in range(1, 61):
            self.add(f'Reef/Season 01/Reef - S01E{n:02}', (n, TUNE), None)
        self.look(); before = filmsame.parts; most = []
        with mock.patch.object(filmsame, 'parts', lambda season, *a: most.append(len(season)) or before(season, *a)): self.go()
        self.assertLessEqual(max(most), filmintro.MOST + filmintro.NEAR); self.assertEqual(self.found('Reef - S01E60'), {'intro': (60, 105)}); self.assertEqual(self.found('Reef - S01E30'), {'intro': (30, 75)})

    def test_turned_off(self):
        filmcare.save(self.conn, intros=False); self.go(); self.assertEqual(self.read, [])

    def test_turned_off_while_it_is_busy(self):
        first = self.prints
        def off(*a):
            filmcare.save(self.conn, intros=False); return first(*a)
        with mock.patch.object(filmsame, 'prints', off): self.go()
        self.assertEqual((len(set(self.read)), filmintro.count(self.conn)), (1, (0, 8)))

    def test_all_of_them_now_whatever_the_hour(self):
        self.go(DAY); self.assertEqual(self.read, []); filmcare.save(self.conn, intros_all=True); self.go(DAY)
        self.assertEqual(filmintro.count(self.conn), (8, 8)); self.assertFalse(filmcare.conf(self.conn)['intros_all'], 'it is ready')
        self.add('Ebb/Season 01/Ebb - S01E01', (5, TUNE), None); self.look(); self.read.clear(); self.go(DAY); self.assertEqual(self.read, [], 'what is new waits for the night again')

    def test_what_is_watched_goes_first_then_too(self):
        filmcare.save(self.conn, intros_all=True); self.watch('Tidewatch - S01E02', DAY - timedelta(hours=1)); self.go(DAY); self.assertEqual([r.split(' ')[0] for r in self.read[::8]], ['Tidewatch', 'Orbit'])

    def test_stopping_does_not_wait_for_the_season(self):
        filmcare.save(self.conn, intros_all=True); first = self.prints
        def stop(*a):
            filmcare.save(self.conn, intros_all=False); return first(*a)
        with mock.patch.object(filmsame, 'prints', stop): self.go(DAY)
        self.assertEqual((len(set(self.read)), filmintro.count(self.conn)), (1, (0, 8)))

    def test_stopping_leaves_alone_what_goes_by_itself(self):
        filmcare.save(self.conn, intros_all=True); self.watch('Orbit - S01E02', DAY - timedelta(hours=1)); first = self.prints
        def stop(*a):
            filmcare.save(self.conn, intros_all=False); return first(*a)
        with mock.patch.object(filmsame, 'prints', stop): self.go(DAY)
        self.assertEqual(filmintro.count(self.conn), (4, 8))

    def test_a_folder_that_is_away_does_not_end_it(self):
        filmcare.save(self.conn, intros_all=True)
        with mock.patch.object(filmintro, 'GONE', 3):
            shutil.move(self.media / 'series', self.media / 'away'); self.go(DAY); self.assertTrue(filmcare.conf(self.conn)['intros_all'])
            shutil.move(self.media / 'away', self.media / 'series'); self.go(DAY); self.assertEqual((filmintro.count(self.conn), filmcare.conf(self.conn)['intros_all']), ((8, 8), False))

    def test_it_waits_while_a_film_is_converted(self):
        waits = []
        with mock.patch.object(filmstream, 'converts', lambda: len(waits) < 3), mock.patch.object(filmintro.time, 'sleep', lambda s: waits.append(len(self.read))): self.go()
        self.assertEqual(waits, [0, 0, 0]); self.assertEqual(filmintro.count(self.conn), (8, 8))

    def test_only_one_at_a_time_in_the_background(self):
        go, began = threading.Event(), threading.Event()
        def slow(*a):
            began.set(); go.wait(5)
        with mock.patch.object(filmintro, 'work', slow):
            self.assertTrue(filmintro.start(backend._get_conn, self.media)); began.wait(5); self.assertFalse(filmintro.start(backend._get_conn, self.media)); self.assertTrue(filmintro.busy()); go.set()
            with filmintro._busy: pass
        self.assertFalse(filmintro.busy())


class Told(Finding):
    """What the player and the admins get."""
    def one(self, name, who=None):
        i = self.conn.execute('SELECT id FROM film_videos WHERE CAST(path AS TEXT) LIKE ?', (f'%{name}.mkv',)).fetchone()['id']
        info = {'duration': LONG, 'box': 'mkv', 'picture': {'codec': 'h264', 'width': 640, 'height': 360, 'depth': 8, 'hdr': False, 'dolby': 0, 'says': ''}, 'sounds': [], 'inside': [], 'chapters': self.chapters}
        with mock.patch.object(films, '_read', lambda f, path, *a: filmstream.Film(f, path, info, [])), mock.patch.object(filmstream, 'chip', lambda: None):
            r = self.get(i, who=who)
        return [(s['kind'], round(s['from']), round(s['to'])) for s in r.get_json()['skips']]

    chapters = []

    def setUp(self):
        super().setUp(); self.robin = kit.client('Robin', proved=True)

    def test_the_player_gets_them(self):
        self.assertEqual(self.one('Orbit - S01E02'), []); self.go(); self.assertEqual(self.one('Orbit - S01E02'), [('intro', 10, 50)])
        self.assertEqual(self.one('Tidewatch - S01E01'), [('intro', 30, 75), ('ending', 1380, 1420)])

    def test_the_names_of_chapters_go_first(self):
        self.go(); self.chapters = chapters((0, 'Prologue'), (12, 'Intro'), (48, 'Rest')); self.assertEqual(self.one('Tidewatch - S01E01'), [('intro', 12, 48), ('ending', 1380, 1420)])

    def test_the_settings_of_a_person(self):
        self.assertEqual([self.robin.get('/api/settings').get_json()[k] for k in ('intro_skip', 'ending_skip')], ['5', '5'])
        for said, kept in (('3', '3'), ('now', 'now'), ('button', 'button'), ('off', 'off'), ('9', 'off'), (None, 'off'), (5, '5')):
            self.robin.put('/api/settings', json={'intro_skip': said}); self.assertEqual(self.robin.get('/api/settings').get_json()['intro_skip'], kept, said)
        self.assertEqual(self.robin.get('/api/settings').get_json()['ending_skip'], '5')

    def test_what_an_admin_sees_and_turns_off(self):
        with mock.patch.object(filmintro, 'start') as start:
            self.assertEqual(self.robin.get('/api/admin/films').get_json()['intros'], {'on': True, 'busy': False, 'all': False, 'done': 0, 'of': 8}); self.go()
            self.assertEqual(self.robin.get('/api/admin/films').get_json()['intros']['done'], 8)
            r = self.robin.put('/api/admin/films', json={'intros': False}); self.assertEqual((r.status_code, r.get_json()['intros']['on'], start.called), (200, False, False))
            self.assertEqual(self.robin.put('/api/admin/films', json={'intros': 'yes'}).status_code, 400)
            self.robin.put('/api/admin/films', json={'intros': True}); self.assertTrue(start.called)
        self.assertEqual(filmcare.state['step'], '', 'the folders are not looked through for it')

    def test_the_button_for_all_of_them(self):
        with mock.patch.object(filmintro, 'start') as start:
            r = self.robin.put('/api/admin/films', json={'intros_all': True}); self.assertEqual((r.status_code, r.get_json()['intros']['all'], start.call_count), (200, True, 1))
            r = self.robin.put('/api/admin/films', json={'intros_all': False}); self.assertEqual((r.get_json()['intros']['all'], start.call_count), (False, 1))
            self.assertEqual(self.robin.put('/api/admin/films', json={'intros_all': 1}).status_code, 400); self.robin.put('/api/admin/films', json={'intros_all': True})
            self.assertEqual({k: self.robin.put('/api/admin/films', json={'intros': False}).get_json()['intros'][k] for k in ('on', 'all')}, {'on': False, 'all': False}, 'off is off')
            self.assertEqual({k: self.robin.put('/api/admin/films', json={'intros_all': True}).get_json()['intros'][k] for k in ('on', 'all')}, {'on': True, 'all': True}, 'who asks for it wants it on')

    def test_who_begins_to_watch_has_it_looked_at_soon(self):
        with mock.patch.object(filmintro, 'start') as start:
            i = self.conn.execute("SELECT id FROM film_videos WHERE CAST(path AS TEXT) LIKE '%Orbit - S01E01.mkv'").fetchone()['id']
            self.robin.put(f'/api/films/{i}/progress', json={'time': 100, 'duration': LONG}); self.assertEqual(start.call_count, 1)
            self.go(); start.reset_mock(); self.robin.put(f'/api/films/{i}/progress', json={'time': 120, 'duration': LONG}); self.assertFalse(start.called, 'it is known')

    def test_the_move_to_this_form_of_the_library(self):
        conn = kit.older(27)
        with schema.step(conn):
            schema.add(conn, 27)
        self.assertEqual((conn.execute('PRAGMA user_version').fetchone()[0], conn.execute('SELECT count(*) FROM film_parts').fetchone()[0]), (schema.VERSION, 0)); conn.close()


if __name__ == '__main__':
    unittest.main()
