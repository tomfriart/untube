"""The games of a child: which there are, how far it is, how long it may play, and the drawings it keeps."""
import io
import sqlite3
import subprocess
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

import faces
import games
import kids
import kit
import people
import schema
from test_children import NOT_FOR_KIDS, NOT_FOUND, Home
from test_kids import MIN, SATURDAY, Kids, at

PNG = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=1200x900', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True).stdout


class Play(Kids):
    def left(self, now):
        return kids.to_play(self.conn, self.finn, now)

    def play(self, minutes, now):
        for _ in range(minutes):
            kids.played_a_game(self.conn, self.finn, 60, now)

    def set(self, **values):
        kids.change(self.conn, self.finn, **values)


class TimeTests(Play):
    def test_playing_and_watching_share_the_minutes(self):
        now = at('10:00'); self.watched(20); self.play(15, now)
        t = kids.time(self.conn, self.finn, now)
        self.assertEqual((t['left'], t['watched'], self.left(now), games.played(self.conn, self.finn, now)), (25 * MIN, 35 * MIN, 25 * MIN, 15 * MIN))
        self.play(25, now); self.assertEqual((kids.time(self.conn, self.finn, now)['why'], self.left(now)), ('minutes', 0))
        self.assertEqual(self.left(at('10:00', SATURDAY)), 90 * MIN)  # another day

    def test_more_and_stop_count_what_was_played(self):
        now = at('10:00'); self.play(60, now); kids.more(self.conn, self.finn, 15, now); self.assertEqual(self.left(now), 15 * MIN)
        kids.stop(self.conn, self.finn, now); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['why']), (0, 'stopped'))

    def test_the_day_begins_anew(self):
        now = at('10:00'); self.watched(20); self.play(25, now); kids.reset(self.conn, self.finn, now); t = kids.time(self.conn, self.finn, now)
        self.assertEqual((t['left'], t['watched'], t['most'], self.left(now)), (60 * MIN, 0, 60 * MIN, 60 * MIN))
        self.assertEqual(self.conn.execute('SELECT seconds_watched FROM watch_stats WHERE person = ?', (self.finn,)).fetchone()[0], 20 * MIN)  # what was watched stays known
        self.play(10, now); self.assertEqual((self.left(now), kids.in_games(self.conn, self.finn, now)), (50 * MIN, 10 * MIN))
        kids.reset(self.conn, self.finn, now); self.assertEqual(self.left(now), 60 * MIN)  # and once more
        self.assertEqual(self.left(at('10:00', SATURDAY)), 90 * MIN)  # only today

    def test_minutes_that_were_given_or_taken_end_with_it(self):
        now = at('10:00'); self.play(60, now)
        kids.more(self.conn, self.finn, 15, now); kids.reset(self.conn, self.finn, now); self.assertEqual(self.left(now), 60 * MIN)
        kids.stop(self.conn, self.finn, now); kids.reset(self.conn, self.finn, now); self.assertEqual((self.left(now), kids.stopped(self.conn, self.finn, now)), (60 * MIN, False))
        kids.more(self.conn, self.finn, 15, now); self.assertEqual(self.left(now), 75 * MIN); kids.stop(self.conn, self.finn, now); self.assertEqual(self.left(now), 0)

    def test_games_with_their_own_minutes_begin_anew_too(self):
        now = at('10:00'); self.set(games_time='own', games_minutes=20); self.play(20, now); self.assertEqual(self.left(now), 0)
        kids.reset(self.conn, self.finn, now); self.assertEqual(self.left(now), 20 * MIN)

    def test_bedtime_stays(self):
        now = at('19:30'); kids.reset(self.conn, self.finn, now); self.assertEqual(kids.time(self.conn, self.finn, now)['why'], 'hours')
        kids.more(self.conn, self.finn, 15, now); kids.reset(self.conn, self.finn, now); self.assertEqual(kids.time(self.conn, self.finn, now)['left'], 15 * MIN)  # it was allowed to stay up

    def test_minutes_of_its_own(self):
        now = at('10:00'); self.set(games_time='own', games_minutes=20); self.play(5, now)
        self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['left']), (15 * MIN, 60 * MIN))
        self.watched(60); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['part']), (15 * MIN, 'night'))
        self.play(15, now); self.assertEqual(self.left(now), 0)

    def test_without_an_end(self):
        now = at('10:00'); self.set(games_time='free'); self.play(80, now); self.watched(60)
        self.assertEqual(self.left(now), 9 * 60 * MIN)  # until it closes
        self.set(opens='', closes=''); self.assertIsNone(self.left(now))

    def test_the_hours_and_a_stop_count_for_games_too(self):
        for how in ('own', 'free'):
            self.set(games_time=how, games_minutes=30)
            self.assertEqual([self.left(at(t)) for t in ('06:59', '18:50', '19:00')], [0, 10 * MIN, 0], how)
        kids.stop(self.conn, self.finn, at('10:00')); self.assertEqual(self.left(at('10:01')), 0)
        self.set(games_time='own'); self.assertEqual(self.left(at('10:01')), 0)
        kids.more(self.conn, self.finn, 15, at('10:02')); self.assertEqual(self.left(at('10:02')), 30 * MIN)

    def test_a_level_may_be_finished_where_the_last_video_may_be(self):
        now = at('10:00'); how = lambda: games.how(self.conn, self.finn, now)['finish']  # noqa: E731
        self.assertTrue(how()); self.set(finish=False); self.assertFalse(how()); self.set(finish=True); kids.stop(self.conn, self.finn, now); self.assertFalse(how())

    def test_a_report_counts_for_a_minute_at_most(self):
        now = at('10:00')
        for n in (500, -20, 7.9): kids.played_a_game(self.conn, self.finn, n, now)
        self.assertEqual(games.played(self.conn, self.finn, now), 67)

    def test_only_what_there_is_to_choose(self):
        for no in ({'games_time': 'later'}, {'games_minutes': -5}, {'games_minutes': '20'}, {'games': 1}, {'games_grow': None}, {'games_aloud': 1}):
            with self.assertRaises(ValueError): self.set(**no)


class LevelTests(Play):
    def open(self):
        return games.how(self.conn, self.finn, at('10:00'))['open']

    def test_all_start_at_the_first(self):
        self.assertEqual((self.open(), len(games.GAMES)), ({g: 1 for g in games.GAMES}, 17))

    def test_a_finished_level_opens_the_next(self):
        done = lambda n: games.finished(self.conn, self.finn, 'pairs', n)  # noqa: E731
        done(1); self.assertEqual((self.open()['pairs'], self.open()['puzzle']), (2, 1))
        done(1); done(2); done(2); self.assertEqual(self.open()['pairs'], 3)  # one again opens nothing
        done(20); self.assertEqual(self.open()['pairs'], 3)  # and none is skipped
        games.change(self.conn, self.finn, 'pairs', level=60); done(60); self.assertEqual(self.open()['pairs'], 61); done(60); done(61); self.assertEqual(self.open()['pairs'], 61)

    def test_a_grown_up_chooses(self):
        self.set(games_grow=False); games.change(self.conn, self.finn, 'music', level=12); games.finished(self.conn, self.finn, 'music', 12); self.assertEqual(self.open()['music'], 12)
        self.set(games_grow=True); games.finished(self.conn, self.finn, 'music', 12); self.assertEqual(self.open()['music'], 13)

    def test_one_that_is_off_is_not_there_and_keeps_its_level(self):
        games.change(self.conn, self.finn, 'music', level=7); games.change(self.conn, self.finn, 'music', on=False)
        self.assertNotIn('music', self.open()); self.assertEqual(games.all_of(self.conn, self.finn)['music'], {'level': 7, 'on': False})
        games.change(self.conn, self.finn, 'music', on=True); self.assertEqual(self.open()['music'], 7)

    def test_none_at_all(self):
        self.set(games=False); self.assertIsNone(games.how(self.conn, self.finn, at('10:00')))

    def test_a_voice_reads_in_them_unless_it_is_switched_off(self):
        self.assertIs(games.how(self.conn, self.finn, at('10:00'))['aloud'], True)
        self.set(games_aloud=False); self.assertIs(games.how(self.conn, self.finn, at('10:00'))['aloud'], False); self.assertIs(kids.of(self.conn, self.finn)['games_aloud'], False)

    def test_what_there_is_not(self):
        for no in ({'level': 0}, {'level': 62}, {'level': True}, {'on': 1}, {}):
            with self.assertRaises(ValueError): games.change(self.conn, self.finn, 'music', **no)
        for f in (lambda: games.change(self.conn, self.finn, 'chess', level=1), lambda: games.finished(self.conn, self.finn, 'chess', 1)):
            with self.assertRaises(LookupError): f()

    def test_a_child_that_grew_up_has_none(self):
        games.finished(self.conn, self.finn, 'pairs', 1); self.play(1, at('10:00')); games.draw(self.conn, self.finn); kids.grown(self.conn, self.finn)
        self.assertEqual([self.conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('games', 'play_stats', 'drawings')], [0, 0, 0])

    def test_removed_with_the_child(self):
        games.finished(self.conn, self.finn, 'pairs', 1); self.play(1, at('10:00')); games.draw(self.conn, self.finn); people.remove(self.conn, self.finn)
        self.assertEqual([self.conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('games', 'play_stats', 'drawings')], [0, 0, 0])


class AddressTests(Home):
    def setUp(self):
        super().setUp(); self.r, self.t = self.browser('Robin'), self.tablet()

    def now(self):
        return self.t.get('/kids/now')[1]['games']

    def send(self, data=PNG):
        return self.t.ask('POST', '/kids/drawings', data={'file': (io.BytesIO(data), 'drawing.png')})

    def picture(self, b, at):
        return b.client.get(at, base_url=b.at)

    def test_what_the_tablet_hears(self):
        self.assertEqual(self.t.get('/kids')[1]['games'], {'aloud': True, 'left': 60 * MIN, 'finish': True, 'open': {g: 1 for g in games.GAMES}, 'grow': True})
        got = self.t.post('/kids/games/playing', {'seconds': 60})[1]; self.assertEqual((got['games']['left'], got['time']['left']), (59 * MIN, 59 * MIN))
        self.assertEqual(self.t.post('/kids/games/train', {'level': 1})[1]['games']['open']['train'], 2); self.assertEqual(self.now()['open']['train'], 2)

    def test_what_makes_no_sense(self):
        self.assertEqual([self.t.post(f'/kids/games/{a}', b)[0] for a, b in (('chess', {'level': 1}), ('train', {}), ('train', {'level': '1'}), ('playing', {'seconds': 'x'}), ('playing', {'seconds': True}), ('playing', {}))], [404, 400, 400, 400, 400, 200])

    def test_the_grown_up_changes_it(self):
        was = self.r.get(f'/children/{self.finn}')[1]; self.assertEqual((was['games'], was['games_time'], was['games_minutes'], was['games_grow'], was['play']['played'], was['play']['games']['pairs']), (True, 'together', 30, True, 0, {'level': 1, 'on': True}))
        sign = self.t.get('/kids')[1]['sign']; got = self.r.put(f'/children/{self.finn}/games/pairs', {'level': 9})[1]; self.assertEqual(got['play']['games']['pairs']['level'], 9)
        self.r.put(f'/children/{self.finn}/games/music', {'on': False}); self.assertEqual((self.now()['open']['pairs'], 'music' in self.now()['open']), (9, False))
        sign = self.t.get('/kids')[1]['sign']; self.assertIs(self.r.put(f'/children/{self.finn}', {'games_aloud': False})[1]['games_aloud'], False); self.assertEqual((self.now()['aloud'], self.t.get('/kids')[1]['sign'] == sign), (False, False)); sign = self.t.get('/kids')[1]['sign']
        self.r.put(f'/children/{self.finn}', {'games': False}); self.assertIsNone(self.now()); self.assertNotEqual(self.t.get('/kids')[1]['sign'], sign)
        self.assertEqual([self.t.post('/kids/games/pairs', {'level': 9})[0], self.t.post('/kids/games/playing', {'seconds': 9})[0]], [404, 404])

    def test_nobody_else(self):
        for name in ('Noor', 'Sam'):
            b = self.browser(name); self.assertEqual([b.put(f'/children/{self.finn}/games/pairs', {'level': 9}), b.get(f'/children/{self.finn}/drawings')], [NOT_FOUND, NOT_FOUND], name)
        self.assertEqual(self.t.get(f'/children/{self.finn}/drawings'), NOT_FOR_KIDS); self.assertEqual(self.r.get('/kids/drawings')[0], 404)

    def test_a_drawing_hangs_and_goes(self):
        got = self.send(); self.assertEqual(got[0], 200, got); n = got[1]['drawings'][0]
        self.assertEqual(self.t.get('/kids/drawings')[1], {'drawings': [n]}); picture = self.picture(self.t, n['picture']); self.assertEqual((picture.status_code, picture.mimetype), (200, 'image/jpeg'))
        path = faces.find(kit.backend.DATA_DIR, games.name_of_file(n['id'])); size = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(path)], capture_output=True, text=True).stdout.strip(); self.assertEqual(size, '1200,900')
        self.assertEqual(self.r.get(f'/children/{self.finn}/drawings')[1]['drawings'][0]['picture'], f"/api/children/{self.finn}/drawings/{n['id']}/picture"); self.assertEqual(self.picture(self.r, f"/api/children/{self.finn}/drawings/{n['id']}/picture").status_code, 200)
        self.assertEqual(self.picture(self.tablet('Noor', child=self.lou), n['picture']).status_code, 404); self.assertEqual(self.browser('Noor').delete(f"/children/{self.finn}/drawings/{n['id']}"), NOT_FOUND)
        self.assertEqual(self.r.delete(f"/children/{self.finn}/drawings/{n['id']}")[1], {'drawings': []}); self.assertFalse(path.exists()); self.assertEqual(self.picture(self.t, n['picture']).status_code, 404)

    def test_what_is_no_drawing(self):
        self.assertEqual([self.send(d)[0] for d in (b'', b'<svg/>', b'x' * (faces.MOST + 1))], [400, 400, 413]); self.assertEqual(self.t.get('/kids/drawings')[1], {'drawings': []})

    def test_so_many_hang(self):
        was = games.HANG; games.HANG = 3; self.addCleanup(setattr, games, 'HANG', was)
        first = self.send()[1]['drawings'][0]['id']; path = faces.find(kit.backend.DATA_DIR, games.name_of_file(first)); self.assertTrue(path.exists())
        for _ in range(3): self.send()
        ids = [d['id'] for d in self.t.get('/kids/drawings')[1]['drawings']]; self.assertEqual((len(ids), first in ids, ids == sorted(ids, reverse=True), path.exists()), (3, False, True, False))

    def test_the_pictures_go_with_the_child(self):
        for how in ('member', 'remove'):
            with self.subTest(how):
                n = self.send()[1]['drawings'][0]['id']; path = faces.find(kit.backend.DATA_DIR, games.name_of_file(n)); b = self.browser('Robin')
                self.assertEqual((b.post(f'/admin/people/{self.finn}/member', {}) if how == 'member' else b.delete(f'/admin/people/{self.finn}'))[0], 200); self.assertFalse(path.exists())
                if how == 'member': self.finn = people.add(self.conn, 'Tess', 'child'); kids.add(self.conn, self.finn, self.robin, 'en'); self.conn.commit(); self.t = self.tablet()


class OlderTests(unittest.TestCase):
    def test_a_library_of_3_2_0_gets_the_games(self):
        with tempfile.TemporaryDirectory() as folder:
            path = kit.library_12(Path(folder) / 'db.sqlite'); conn = sqlite3.connect(str(path), isolation_level=None); conn.row_factory = sqlite3.Row
            with schema.step(conn): schema.add(conn, 12)
            self.assertEqual(games.how(conn, 5, datetime(2026, 12, 24, 10))['open'], {g: 1 for g in games.GAMES}); self.assertEqual({k: v for k, v in kids.of(conn, 5).items() if k.startswith('games')}, {'games': True, 'games_time': 'together', 'games_minutes': 30, 'games_grow': True, 'games_aloud': True}); conn.close()


if __name__ == '__main__':
    unittest.main()
