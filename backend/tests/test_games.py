"""The games of a child: which there are, how far it is, how long it may play, and the drawings it keeps."""
import io
import sqlite3
import subprocess
import tempfile
import unittest
from datetime import datetime, timedelta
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

    def test_minutes_for_games_alone(self):
        """Once the watching is over: games are open again, videos are not, and playing them takes nothing from what one may watch."""
        for how, all_ in (('together', 60), ('own', 120)):
            with self.subTest(how):
                now = at('10:00'); kids.reset(self.conn, self.finn, now); self.set(games_time=how, games_minutes=20); self.watched(all_); self.play(20 if how == 'own' else 0, now); self.assertEqual(self.left(now), 0)
                kids.more_games(self.conn, self.finn, 15, now); t = kids.time(self.conn, self.finn, now); self.assertEqual((self.left(now), t['left'], t['why'], t['watched']), (15 * MIN, 0, 'minutes', 60 * MIN))
                self.play(5, now); self.assertEqual(self.left(now), 10 * MIN); kids.more_games(self.conn, self.finn, 15, now); self.assertEqual(self.left(now), 25 * MIN)
                self.play(25, now); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['watched']), (0, 60 * MIN))
                self.play(1, now); self.assertEqual(self.left(now), 0)  # a level that is finished after all

    def test_they_come_on_top_of_what_there_is(self):
        now = at('10:00'); self.watched(20); kids.more_games(self.conn, self.finn, 15, now); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['left']), (55 * MIN, 40 * MIN))
        self.play(15, now); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['left']), (40 * MIN, 40 * MIN)); self.play(10, now); self.assertEqual((self.left(now), kids.time(self.conn, self.finn, now)['left']), (30 * MIN, 30 * MIN))
        kids.more(self.conn, self.finn, 15, now); self.assertEqual(kids.time(self.conn, self.finn, now)['left'], 45 * MIN)

    def test_minutes_for_games_past_the_hour_and_after_a_stop(self):
        late = at('19:30')
        for how in ('together', 'own', 'free'):
            with self.subTest(how):
                kids.reset(self.conn, self.finn, late); self.set(games_time=how); self.assertEqual(self.left(late), 0); kids.more_games(self.conn, self.finn, 15, late)
                self.assertEqual((self.left(late), kids.time(self.conn, self.finn, late)['why']), (15 * MIN, 'hours')); self.play(5, late); self.assertEqual(self.left(late), 10 * MIN)
                kids.stop(self.conn, self.finn, late); self.assertEqual(self.left(late), 0); kids.more_games(self.conn, self.finn, 15, late); self.assertEqual((self.left(late), kids.stopped(self.conn, self.finn, late)), (15 * MIN, True))

    def test_without_an_end_they_wait_for_the_hour(self):
        self.set(games_time='free'); kids.more_games(self.conn, self.finn, 15, at('18:50')); self.assertEqual(self.left(at('18:50')), 25 * MIN); self.play(10, at('18:55')); self.assertEqual(self.left(at('19:00')), 15 * MIN)
        self.set(opens='', closes=''); self.assertIsNone(self.left(at('19:00')))

    def test_minutes_for_games_end_with_the_day(self):
        now = at('10:00'); self.watched(60); kids.more_games(self.conn, self.finn, 15, now); self.assertEqual(self.left(at('10:00', SATURDAY)), 90 * MIN)
        kids.reset(self.conn, self.finn, now); self.assertEqual(self.left(now), 60 * MIN)
        for wrong in (-5, 7.5, '15', True, 24 * 60 + 1): self.assertRaises(ValueError, kids.more_games, self.conn, self.finn, wrong, now)
        kids.more_games(self.conn, self.finn, 15, now); self.assertEqual(self.left(at('10:00', SATURDAY)), 90 * MIN); kids.more(self.conn, self.finn, 10, at('10:00', SATURDAY)); self.assertEqual(self.left(at('10:00', SATURDAY)), 100 * MIN)

    def test_a_report_counts_for_a_minute_at_most(self):
        now = at('10:00')
        for n in (500, -20, 7.9): kids.played_a_game(self.conn, self.finn, n, now)
        self.assertEqual(games.played(self.conn, self.finn, now), 67)

    def test_only_what_there_is_to_choose(self):
        for no in ({'games_time': 'later'}, {'games_minutes': -5}, {'games_minutes': '20'}, {'games': 1}, {'games_grow': None}, {'games_aloud': 1}, {'games_sounds': 0}):
            with self.assertRaises(ValueError): self.set(**no)


class LevelTests(Play):
    def open(self):
        return games.how(self.conn, self.finn, at('10:00'))['open']

    def test_all_start_at_the_first(self):
        self.assertEqual((self.open(), len(games.GAMES)), ({g: 1 for g in games.GAMES}, 29))

    def test_a_finished_level_opens_the_next(self):
        done = lambda n: games.finished(self.conn, self.finn, 'pairs', n, at('10:00'))  # noqa: E731
        done(1); self.assertEqual((self.open()['pairs'], self.open()['puzzle']), (2, 1))
        done(1); done(2); done(2); self.assertEqual(self.open()['pairs'], 3)  # one again opens nothing
        done(20); self.assertEqual(self.open()['pairs'], 3)  # and none is skipped
        games.change(self.conn, self.finn, 'pairs', level=60); done(60); self.assertEqual(self.open()['pairs'], 61); done(60); done(61); self.assertEqual(self.open()['pairs'], 61)

    def test_a_grown_up_chooses(self):
        """From which level it goes on; from there it grows as well."""
        self.set(games_grow=False); games.change(self.conn, self.finn, 'music', level=12); games.finished(self.conn, self.finn, 'music', 3, at('10:00')); self.assertEqual(self.open()['music'], 12)
        games.finished(self.conn, self.finn, 'music', 12, at('10:00')); self.assertEqual(self.open()['music'], 13)

    def test_all_from_the_same_level(self):
        games.change(self.conn, self.finn, 'music', level=20, on=False); games.begin_all_at(self.conn, self.finn, 7); self.assertEqual(games.all_of(self.conn, self.finn), {g: {'level': 7, 'on': g != 'music'} for g in games.GAMES})
        for wrong in (0, 61, '7', None, True): self.assertRaises(ValueError, games.begin_all_at, self.conn, self.finn, wrong)

    def test_one_that_is_off_is_not_there_and_keeps_its_level(self):
        games.change(self.conn, self.finn, 'music', level=7); games.change(self.conn, self.finn, 'music', on=False)
        self.assertNotIn('music', self.open()); self.assertEqual(games.all_of(self.conn, self.finn)['music'], {'level': 7, 'on': False})
        games.change(self.conn, self.finn, 'music', on=True); self.assertEqual(self.open()['music'], 7)

    def test_none_at_all(self):
        self.set(games=False); self.assertIsNone(games.how(self.conn, self.finn, at('10:00')))

    def test_a_voice_reads_in_them_unless_it_is_switched_off(self):
        self.assertIs(games.how(self.conn, self.finn, at('10:00'))['aloud'], True)
        self.set(games_aloud=False); self.assertIs(games.how(self.conn, self.finn, at('10:00'))['aloud'], False); self.assertIs(kids.of(self.conn, self.finn)['games_aloud'], False)

    def test_there_are_sounds_in_them_unless_they_are_switched_off(self):
        self.assertIs(games.how(self.conn, self.finn, at('10:00'))['sounds'], True)
        self.set(games_sounds=False); got = games.how(self.conn, self.finn, at('10:00')); self.assertEqual((got['sounds'], got['aloud'], kids.of(self.conn, self.finn)['games_sounds']), (False, True, False))

    def test_what_there_is_not(self):
        for no in ({'level': 0}, {'level': 62}, {'level': True}, {'on': 1}, {}):
            with self.assertRaises(ValueError): games.change(self.conn, self.finn, 'music', **no)
        for f in (lambda: games.change(self.conn, self.finn, 'chess', level=1), lambda: games.finished(self.conn, self.finn, 'chess', 1, at('10:00'))):
            with self.assertRaises(LookupError): f()

    def everything(self):
        now = at('10:00'); games.finished(self.conn, self.finn, 'pairs', 1, now); kids.played_a_game(self.conn, self.finn, 60, now, 'pairs'); games.draw(self.conn, self.finn); games.note(self.conn, self.finn, [['b', 'know', True]], now)
        self.assertEqual([self.conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('games', 'play_stats', 'drawings', 'game_days', 'game_signs')], [1] * 5)

    def test_a_child_that_grew_up_has_none(self):
        self.everything(); kids.grown(self.conn, self.finn)
        self.assertEqual([self.conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('games', 'play_stats', 'drawings', 'game_days', 'game_signs')], [0] * 5)

    def test_removed_with_the_child(self):
        self.everything(); people.remove(self.conn, self.finn)
        self.assertEqual([self.conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('games', 'play_stats', 'drawings', 'game_days', 'game_signs')], [0] * 5)


class HowItGoesTests(Play):
    def how(self, now=None):
        return games.how_it_goes(self.conn, self.finn, now or at('10:00'))

    def note(self, sign, *good, skill='know'):
        games.note(self.conn, self.finn, [[sign, skill, g] for g in good], at('10:00'))

    def test_nothing_was_played(self):
        self.assertEqual(self.how(), {'days': 28, 'games': {}, 'signs': []})

    def test_the_time_and_the_levels_of_each_game(self):
        now = at('10:00')
        for game, seconds in (('pairs', 60), ('pairs', 30), ('train', 15), ('', 60)): kids.played_a_game(self.conn, self.finn, seconds, now, game)
        for level in (1, 1, 2): games.finished(self.conn, self.finn, 'pairs', level, now)
        self.assertEqual(self.how()['games'], {'pairs': {'seconds': 90, 'levels': 3, 'last': now.date().isoformat()}, 'train': {'seconds': 15, 'levels': 0, 'last': now.date().isoformat()}})
        self.assertEqual(games.played(self.conn, self.finn, now), 165)  # the day counts all of it, as it did

    def test_only_the_last_four_weeks_but_when_it_was_played_last(self):
        now = at('10:00'); kids.played_a_game(self.conn, self.finn, 60, now - timedelta(days=28), 'pairs'); kids.played_a_game(self.conn, self.finn, 45, now - timedelta(days=27), 'train')
        self.assertEqual(self.how(now)['games'], {'pairs': {'seconds': 0, 'levels': 0, 'last': (now - timedelta(days=28)).date().isoformat()}, 'train': {'seconds': 45, 'levels': 0, 'last': (now - timedelta(days=27)).date().isoformat()}})

    def test_a_game_there_is_not_counts_for_the_day_only(self):
        kids.played_a_game(self.conn, self.finn, 60, at('10:00'), 'chess'); self.assertEqual((self.how()['games'], games.played(self.conn, self.finn, at('10:00'))), ({}, 60))

    def test_letters_and_numbers_by_what_was_done_with_them(self):
        self.note('b', True, False); self.note('b', True, skill='write'); self.note('12', False)
        self.assertEqual([(s['sign'], s['skill'], s['recent'], s['times']) for s in self.how()['signs']], [('12', 'know', '0', 1), ('b', 'know', '10', 2), ('b', 'write', '1', 1)])

    def test_the_last_eight_are_kept_and_all_are_counted(self):
        self.note('b', *[False] * 5, *[True] * 7); self.assertEqual([(s['recent'], s['times']) for s in self.how()['signs']], [('01111111', 12)])

    def test_what_is_no_letter_or_number(self):
        for bad in ('x', [['b', 'know']], [['b', 'sing', True]], [['B', 'know', True]], [['bb', 'know', True]], [['', 'know', True]], [['101', 'know', True]], [['07', 'know', True]], [['é', 'know', True]], [['b', 'know', 1]], [[1, 'know', True]], [['b', 'know', True]] * 201):
            with self.assertRaises(ValueError, msg=str(bad)[:40]): games.note(self.conn, self.finn, bad, at('10:00'))
        self.assertEqual(self.how()['signs'], []); self.note('0', True); self.note('100', True); self.assertEqual(len(self.how()['signs']), 2)

    def test_of_this_child_only(self):
        lou = people.add(self.conn, 'Tess', 'child'); self.note('b', True); kids.played_a_game(self.conn, self.finn, 60, at('10:00'), 'pairs'); self.assertEqual(games.how_it_goes(self.conn, lou, at('10:00')), {'days': 28, 'games': {}, 'signs': []})


class AddressTests(Home):
    def setUp(self):
        super().setUp(); self.r, self.t = self.browser('Robin'), self.tablet()

    def now(self):
        return self.t.get('/kids/now')[1]['games']

    def send(self, data=PNG):
        return self.t.ask('POST', '/kids/drawings', data={'file': (io.BytesIO(data), 'drawing.png')})

    def has(self, child, *videos):
        for v in videos: kit.video(self.conn, v, child)
        self.conn.commit()

    def picture(self, b, at):
        return b.client.get(at, base_url=b.at)

    def test_what_the_tablet_hears(self):
        self.assertEqual(self.t.get('/kids')[1]['games'], {'aloud': True, 'sounds': True, 'puzzle': [], 'left': 60 * MIN, 'finish': True, 'open': {g: 1 for g in games.GAMES}})
        got = self.t.post('/kids/games/playing', {'seconds': 60})[1]; self.assertEqual((got['games']['left'], got['time']['left']), (59 * MIN, 59 * MIN))
        self.assertEqual(self.t.post('/kids/games/train', {'level': 1})[1]['games']['open']['train'], 2); self.assertEqual(self.now()['open']['train'], 2)

    def test_a_grown_up_gives_minutes_for_games(self):
        r, at_ = self.r, f'/children/{self.finn}'; kids.stop(self.conn, self.finn, kids.now()); self.assertEqual(self.now()['left'], 0)
        got = r.post(at_ + '/games/more', {'minutes': 15}); self.assertEqual((got[0], got[1]['play']['left'], got[1]['play']['more'], got[1]['time']['left']), (200, 15 * MIN, 15 * MIN, 0))
        self.assertEqual((self.now()['left'], self.t.get('/kids')[1]['games']['left']), (15 * MIN, 15 * MIN))
        self.assertEqual([r.post(at_ + '/games/more', b)[0] for b in ({}, {'minutes': 'x'}, {'minutes': -1})], [400, 400, 400])
        self.assertEqual([self.browser('Noor').post(at_ + '/games/more', {'minutes': 15}), self.t.post(at_ + '/games/more', {'minutes': 15})], [NOT_FOUND, NOT_FOR_KIDS])

    def test_minutes_for_games_taken_back(self):
        r, at_ = self.r, f'/children/{self.finn}'; kids.stop(self.conn, self.finn, kids.now()); r.post(at_ + '/games/more', {'minutes': 15}); self.assertEqual(self.now()['left'], 15 * MIN)
        got = r.delete(at_ + '/games/more'); self.assertEqual((got[0], got[1]['play']['left'], got[1]['play']['more'], got[1]['time']['why']), (200, 0, 0, 'stopped')); self.assertEqual(self.now()['left'], 0)
        r.post(at_ + '/reset'); before = r.get(at_)[1]; r.post(at_ + '/games/more', {'minutes': 15}); after = r.delete(at_ + '/games/more')[1]; self.assertEqual((after['time'], after['play']), (before['time'], before['play'])); self.assertEqual(r.delete(at_ + '/games/more')[0], 200)
        self.assertEqual([self.browser('Noor').delete(at_ + '/games/more'), self.t.delete(at_ + '/games/more')], [NOT_FOUND, NOT_FOR_KIDS])

    def test_a_game_goes_on_where_it_was(self):
        t, at_, state = self.t, '/kids/games/puzzle/saved', {'turn': 7, 'kept': {'placed': ['0', '3']}}
        self.assertEqual(t.get('/kids/games/saved'), (200, {'saved': {}})); self.assertEqual(t.put(at_, {'level': 5, 'state': state}), (200, {'ok': True})); self.assertEqual(t.get('/kids/games/saved')[1], {'saved': {'puzzle': {'level': 5, 'state': state}}})
        t.put(at_, {'level': 6, 'state': {}}); t.put('/kids/games/train/saved', {'level': 2, 'state': {'a': None}}); self.assertEqual(t.get('/kids/games/saved')[1], {'saved': {'puzzle': {'level': 6, 'state': {}}, 'train': {'level': 2, 'state': {'a': None}}}})
        self.assertEqual(t.delete(at_), (200, {'ok': True})); self.assertEqual(t.delete(at_), (200, {'ok': True})); self.assertEqual(list(t.get('/kids/games/saved')[1]['saved']), ['train'])
        self.assertEqual(self.tablet('Noor', child=self.lou).get('/kids/games/saved')[1], {'saved': {}})

    def test_a_level_of_a_grown_up_begins_anew(self):
        t, r, at_ = self.t, self.r, f'/children/{self.finn}/games'; kept = lambda: list(t.get('/kids/games/saved')[1]['saved'])
        for g in ('puzzle', 'sheet', 'train', 'pairs'):
            self.assertEqual(t.put(f'/kids/games/{g}/saved', {'level': 1, 'state': {'a': 1}}), (200, {'ok': True}))
        r.put(f'{at_}/train', {'on': False}); self.assertEqual(kept(), ['pairs', 'puzzle', 'sheet', 'train'])
        r.put(f'{at_}/train', {'level': 3}); self.assertEqual(kept(), ['pairs', 'puzzle', 'sheet'])
        r.put(at_, {'level': 9}); self.assertEqual(kept(), ['sheet'])  # a drawing on an empty sheet has no level
        self.assertEqual(t.delete('/kids/games/sheet/saved'), (200, {'ok': True})); self.assertEqual(kept(), [])

    def test_what_is_no_saved_game(self):
        long = {'x': 'y' * games.SAVED_MOST}
        for path, body, code in (('chess', {'level': 1, 'state': {}}, 404), ('puzzle', {'level': 0, 'state': {}}, 400), ('puzzle', {'level': games.LEVELS + 1, 'state': {}}, 400), ('puzzle', {'level': '1', 'state': {}}, 400), ('puzzle', {'level': 1}, 400), ('puzzle', {'level': 1, 'state': []}, 400), ('puzzle', {'level': 1, 'state': long}, 400)):
            self.assertEqual(self.t.put(f'/kids/games/{path}/saved', body)[0], code, body if code != 400 else '')
        self.assertEqual((self.t.delete('/kids/games/chess/saved')[0], self.r.get('/kids/games/saved')[0], self.r.put('/kids/games/puzzle/saved', {'level': 1, 'state': {}})[0]), (404, 404, 404))
        self.t.put('/kids/games/puzzle/saved', {'level': 1, 'state': {}}); self.r.put(f'/children/{self.finn}', {'games': False}); self.assertEqual(self.t.get('/kids/games/saved')[0], 404)
        kids.grown(self.conn, self.finn); self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM game_saves').fetchone()[0], 0)

    def test_what_makes_no_sense(self):
        self.assertEqual([self.t.post(f'/kids/games/{a}', b)[0] for a, b in (('chess', {'level': 1}), ('train', {}), ('train', {'level': '1'}), ('playing', {'seconds': 'x'}), ('playing', {'seconds': True}), ('playing', {}))], [404, 400, 400, 400, 400, 200])

    def test_the_grown_up_changes_it(self):
        was = self.r.get(f'/children/{self.finn}')[1]; self.assertEqual((was['games'], was['games_time'], was['games_minutes'], was['games_grow'], was['play']['played'], was['play']['games']['pairs']), (True, 'together', 30, True, 0, {'level': 1, 'on': True}))
        sign = self.t.get('/kids')[1]['sign']; got = self.r.put(f'/children/{self.finn}/games/pairs', {'level': 9})[1]; self.assertEqual(got['play']['games']['pairs']['level'], 9)
        self.r.put(f'/children/{self.finn}/games/music', {'on': False}); self.assertEqual((self.now()['open']['pairs'], 'music' in self.now()['open']), (9, False))
        sign = self.t.get('/kids')[1]['sign']; self.assertIs(self.r.put(f'/children/{self.finn}', {'games_aloud': False})[1]['games_aloud'], False); self.assertEqual((self.now()['aloud'], self.t.get('/kids')[1]['sign'] == sign), (False, False)); sign = self.t.get('/kids')[1]['sign']
        self.r.put(f'/children/{self.finn}', {'games': False}); self.assertIsNone(self.now()); self.assertNotEqual(self.t.get('/kids')[1]['sign'], sign)
        self.assertEqual([self.t.post('/kids/games/pairs', {'level': 9})[0], self.t.post('/kids/games/playing', {'seconds': 9})[0]], [404, 404])

    def test_the_tablet_tells_and_the_grown_up_sees(self):
        self.t.post('/kids/games/playing', {'seconds': 60, 'game': 'pairs'}); self.t.post('/kids/games/pairs', {'level': 1}); self.assertEqual(self.t.post('/kids/games/signs', {'signs': [['b', 'know', True], ['b', 'write', False]]}), (200, {'ok': True}))
        got = self.r.get(f'/children/{self.finn}/games/how'); self.assertEqual((got[0], got[1]['games']['pairs']['seconds'], got[1]['games']['pairs']['levels'], [(s['sign'], s['skill'], s['recent']) for s in got[1]['signs']]), (200, 60, 1, [('b', 'know', '1'), ('b', 'write', '0')]))
        self.assertEqual([self.t.post('/kids/games/signs', b)[0] for b in ({}, {'signs': 'b'}, {'signs': [['b', 'know', 'yes']]})], [400, 400, 400])
        self.assertEqual(self.t.post('/kids/games/playing', {'seconds': 60, 'game': 7})[0], 400)
        self.assertEqual(self.t.get(f'/children/{self.finn}/games/how'), NOT_FOR_KIDS); self.assertEqual([self.browser(n).get(f'/children/{self.finn}/games/how') for n in ('Noor', 'Sam')], [NOT_FOUND, NOT_FOUND])
        self.r.put(f'/children/{self.finn}', {'games': False}); self.assertEqual(self.t.post('/kids/games/signs', {'signs': []})[0], 404)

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

    def test_the_pictures_for_the_puzzle(self):
        self.has(self.finn, 'a', 'b', 'c'); at_, mine = f'/children/{self.finn}/puzzle', lambda: self.now()['puzzle']
        got = self.r.get(at_)[1]['pictures']; self.assertEqual([(p['id'], p['title'], p['chosen'], p['thumbnail']) for p in got], [(v, f'Video {v}', False, f'/api/children/{self.finn}/videos/{v}/thumb') for v in 'cba']); self.assertEqual(mine(), [])
        got = self.r.put(at_, {'videos': ['c', 'a']}); self.assertEqual((got[0], [p['id'] for p in got[1]['pictures'] if p['chosen']]), (200, ['c', 'a'])); self.assertEqual(mine(), ['/api/kids/videos/c/picture', '/api/kids/videos/a/picture'])
        self.r.put(at_, {'videos': ['b']}); self.assertEqual(mine(), ['/api/kids/videos/b/picture']); self.assertEqual(self.t.get('/kids')[1]['games']['puzzle'], mine())
        kids.grown(self.conn, self.finn); self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM puzzle_pictures').fetchone()[0], 0)

    def test_no_choice_at_all(self):
        self.has(self.finn, 'a'); at_ = f'/children/{self.finn}/puzzle'; self.r.put(at_, {'videos': ['a']}); self.r.put(at_, {'videos': []}); self.assertEqual(self.now()['puzzle'], [])

    def test_a_picture_for_the_puzzle_comes_back_with_its_video(self):
        self.has(self.finn, 'a', 'b'); at_ = f'/children/{self.finn}/puzzle'; self.r.put(at_, {'videos': ['a', 'b']})
        with schema.step(self.conn): self.conn.execute("UPDATE library SET state = 'removed' WHERE person = ? AND video = 'a'", (self.finn,))
        self.assertEqual(self.now()['puzzle'], ['/api/kids/videos/b/picture']); self.assertEqual([p['id'] for p in self.r.get(at_)[1]['pictures']], ['b']); self.r.put(at_, {'videos': []})
        with schema.step(self.conn): self.conn.execute("UPDATE library SET state = 'active' WHERE person = ? AND video = 'a'", (self.finn,))
        self.assertEqual(self.now()['puzzle'], ['/api/kids/videos/a/picture'])

    def test_no_picture_of_what_the_child_does_not_have(self):
        self.has(self.finn, 'a'); self.has(self.lou, 'z'); at_ = f'/children/{self.finn}/puzzle'; self.r.put(at_, {'videos': ['a']})
        self.assertEqual([self.r.put(at_, b)[0] for b in ({'videos': ['a', 'z']}, {'videos': ['nowhere']}, {'videos': 'a'}, {'videos': [1]}, {})], [404, 404, 400, 400, 400]); self.assertEqual(self.now()['puzzle'], ['/api/kids/videos/a/picture'])
        self.assertEqual([self.browser('Noor').get(at_), self.browser('Noor').put(at_, {'videos': []}), self.t.get(at_)], [NOT_FOUND, NOT_FOUND, NOT_FOR_KIDS])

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
            self.assertEqual(games.how(conn, 5, datetime(2026, 12, 24, 10))['open'], {g: 1 for g in games.GAMES}); self.assertEqual({k: v for k, v in kids.of(conn, 5).items() if k.startswith('games')}, {'games': True, 'games_time': 'together', 'games_minutes': 30, 'games_grow': True, 'games_aloud': True, 'games_sounds': True}); conn.close()

    def test_the_move_to_this_form_of_the_library(self):
        for version in (24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34):
            conn = kit.older(version)
            with schema.step(conn): schema.add(conn, version)
            self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0], schema.VERSION); self.assertEqual([conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('game_days', 'game_signs', 'puzzle_pictures', 'game_saves')], [0, 0, 0, 0]); self.assertIn('games_more', [r[1] for r in conn.execute('PRAGMA table_info(kids)')]); conn.close()


if __name__ == '__main__':
    unittest.main()
