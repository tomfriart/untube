"""The films and series a child was given, and how it watches them."""
import json
import shutil
import unittest
from datetime import datetime, timedelta
from unittest import mock

import filmcare
import filmkids
import films
import kids
import people
import wishes
from tests import clips, kit, tmdb
from tests import test_filmseen as seen

backend = kit.backend
MIN = 60
AT = datetime.fromisoformat('2026-12-24 10:00')  # a Thursday


class Given(seen._Watching):
    """Finn has an hour a day. Robin looks after it."""

    def setUp(self):
        super().setUp()
        self.finn = self.conn.execute("SELECT id FROM people WHERE name = 'Finn'").fetchone()[0]
        self.conn.executescript('DELETE FROM kids; DELETE FROM guardians; DELETE FROM watch_stats; DELETE FROM library; DELETE FROM videos;')
        kids.add(self.conn, self.finn, 1, 'en'); self.conn.execute("UPDATE kids SET opens = '', closes = ''"); self.conn.commit()

    def film(self, name):
        return self.conn.execute('SELECT id FROM films WHERE name = ?', (name,)).fetchone()[0]

    def give(self, *names, on=True):
        for n in names: filmkids.give(self.conn, self.finn, self.film(n), on)

    def cards(self, where=None, now=AT, **more):
        return kids.cards(self.conn, self.finn, now, where, **more)

    def titles(self, *a, **more):
        return [c['title'] for c in self.cards(*a, **more)]

    def plays(self, name, time, duration=90 * MIN, seconds=10, now=AT):
        return kids.played(self.conn, self.finn, self.id(name), time, seconds, now, duration)

    def used(self, minutes, day='2026-12-24'):
        self.conn.execute('INSERT OR REPLACE INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (self.finn, day, minutes * MIN)); self.conn.commit()


class GivenTests(Given):
    def test_nothing_until_somebody_picks_it(self):
        self.assertEqual((filmkids.given(self.conn, self.finn), kids.channels(self.conn, self.finn), self.cards()), (set(), [], []))
        self.give('The night train', 'Tidewatch'); self.assertEqual(filmkids.given(self.conn, self.finn), {self.film('The night train'), self.film('Tidewatch')})
        self.give('Tidewatch', on=False); self.assertEqual(filmkids.given(self.conn, self.finn), {self.film('The night train')})
        with self.assertRaises(LookupError): filmkids.give(self.conn, self.finn, 99999, True)

    def test_twice_is_once(self):
        self.give('Tidewatch'); filmkids.star(self.conn, self.finn, self.id('Kelp'), True); self.give('Tidewatch'); self.assertEqual(self.titles(stars=True), ['Tidewatch'])

    def test_what_is_theirs(self):
        self.give('Tidewatch'); self.assertTrue(kids.theirs(self.conn, self.finn, self.id('Kelp'))); self.assertFalse(kids.theirs(self.conn, self.finn, self.id('night train'))); self.assertFalse(kids.theirs(self.conn, 1, self.id('Kelp')))
        with self.conn: self.conn.execute("UPDATE film_videos SET gone = '2026-01-01' WHERE id = ?", (self.id('Kelp'),))
        self.assertFalse(kids.theirs(self.conn, self.finn, self.id('Kelp')))

    def test_who_grows_up_has_no_list(self):
        self.give('Tidewatch'); kids.grown(self.conn, self.finn); self.assertEqual(filmkids.given(self.conn, self.finn), set())

    def test_how_long_they_are(self):
        self.give('The night train'); filmkids.lengths(self.conn, self.media)
        self.assertGreater(self.conn.execute('SELECT seconds FROM film_videos WHERE id = ?', (self.id('night train'),)).fetchone()[0], 0)
        self.assertEqual(self.conn.execute('SELECT count(*) FROM film_videos WHERE seconds != 0').fetchone()[0], 1)  # nothing else is read
        self.give('Tidewatch'); filmkids.lengths(self.conn, self.media); self.assertEqual(self.conn.execute('SELECT seconds FROM film_videos WHERE id = ?', (self.id('Kelp'),)).fetchone()[0], -1)  # it can not be read, and nobody tries again


    def test_a_file_that_came_since_is_read_with_the_others(self):
        p = mock.patch.dict(filmcare.state); p.start(); self.addCleanup(p.stop)  # looking directly leaves how far it was
        self.give('Tidewatch'); filmcare.look(self.conn, self.media, films.pictures()); self.assertEqual({r[0] for r in self.conn.execute("SELECT v.seconds FROM film_videos v JOIN films f ON f.id = v.film WHERE f.name = 'Tidewatch'")}, {-1})
        kelp = next(self.media.glob('series/Tidewatch/*/*Kelp.mkv')); shutil.copyfile(clips.plain(), kelp); filmcare.look(self.conn, self.media, films.pictures()); self.assertGreater(self.conn.execute('SELECT seconds FROM film_videos WHERE id = ?', (self.id('Kelp'),)).fetchone()[0], 0)


class CardTests(Given):
    def test_two_channels_on_the_hill(self):
        self.give('The night train'); self.assertEqual([(c['id'], c['name'], c['drawing'], c['videos']) for c in kids.channels(self.conn, self.finn)], [('cinema-films', 'Films', 'films', 1)])
        self.give('Tidewatch', 'Songs'); self.assertEqual([(c['id'], c['name'], c['videos']) for c in kids.channels(self.conn, self.finn)], [('cinema-films', 'Films', 1), ('cinema-tv', 'TV', 2)])

        with self.conn: self.conn.execute("UPDATE film_videos SET gone = '2026-01-01' WHERE film = ?", (self.film('The night train'),))
        self.assertEqual([c['name'] for c in kids.channels(self.conn, self.finn)], ['TV'])  # its file is not there

    def sees(self, *names):
        """One after the other, to the end."""
        for i, n in enumerate(names): self.plays(n, 89 * MIN, seconds=0, now=AT + timedelta(minutes=i))

    def test_the_next_one_is_one_it_did_not_see(self):
        self.give('Tidewatch'); self.sees('Storm', 'Kelp'); self.assertEqual(self.titles(f"cinema-tv-{self.film('Tidewatch')}")[0], 'Ebb')

    def test_a_series_it_is_following_stands_first_and_one_it_saw_last(self):
        self.give('Songs', 'Tidewatch', 'Orbit'); self.sees('Kelp'); self.assertEqual(self.titles('cinema-tv')[0], 'Tidewatch'); self.sees('Storm', 'Ebb'); self.assertEqual(self.titles('cinema-tv')[-1], 'Tidewatch')  # what was made around it does not count

    def test_only_a_few_stand_among_all(self):
        self.give('The night train', 'A walnut moon', 'Two halves', 'Tidewatch')
        for i, n in enumerate(('night train', 'walnut', 'cd1', 'Kelp')): self.plays(n, 20 * MIN, seconds=0, now=AT + timedelta(minutes=i))
        self.assertEqual(self.titles(), ['Tidewatch: Kelp', 'Two halves', 'A walnut moon'])

    def test_the_films(self):
        self.give('The night train', 'A walnut moon', 'Two halves'); got = self.cards('cinema-films'); self.assertEqual(sorted(c['title'] for c in got), ['A walnut moon', 'The night train', 'Two halves'])
        c = next(c for c in got if c['title'] == 'The night train'); self.assertEqual((c['id'], c['channel'], c['film'], c['time'], c['star'], c['picture']), (self.id('night train'), 'cinema-films', True, 0, False, f"/api/kids/films/{self.film('The night train')}/picture"))
        self.assertNotIn('file_path', c)

    def test_in_the_middle_of_it_first_and_seen_last(self):
        self.give('The night train', 'A walnut moon', 'Two halves'); self.plays('night train', 88 * MIN); self.plays('walnut', 20 * MIN); self.assertEqual(self.titles('cinema-films'), ['A walnut moon', 'Two halves', 'The night train'])
        c = self.cards('cinema-films'); self.assertEqual([(x['time'], x['duration']) for x in c][::2], [(20 * MIN, 90 * MIN), (0, 90 * MIN)])

    def test_the_second_part_of_a_film(self):
        self.give('Two halves'); self.assertEqual(self.cards('cinema-films')[0]['id'], self.id('cd1')); self.plays('cd1', 89 * MIN); self.assertEqual([(c['id'], c['title']) for c in self.cards('cinema-films')], [(self.id('cd2'), 'Two halves')])

    def test_series_and_their_episodes(self):
        self.give('Tidewatch', 'Songs'); got = self.cards('cinema-tv'); self.assertEqual([(c['id'], c['title'], c['series'], c['many']) for c in sorted(got, key=lambda c: c['title'])], [(f"cinema-tv-{self.film('Songs')}", 'Songs', True, 2), (f"cinema-tv-{self.film('Tidewatch')}", 'Tidewatch', True, 5)])
        where = f"cinema-tv-{self.film('Tidewatch')}"; self.assertEqual(self.titles(where), ['Kelp', 'Storm', 'Ebb', 'Making of', 'Bloopers']); self.assertEqual({(c['channel'], c['of']) for c in self.cards(where)}, {('cinema-tv', 'Tidewatch')})
        self.plays('Kelp', 89 * MIN); self.assertEqual(self.titles(where), ['Storm', 'Ebb', 'Making of', 'Bloopers', 'Kelp']); self.plays('Ebb', 10 * MIN, now=AT + timedelta(minutes=1)); self.assertEqual(self.titles(where)[0], 'Ebb')

    def test_an_episode_without_a_name(self):
        self.give('Orbit'); where = f"cinema-tv-{self.film('Orbit')}"; self.assertEqual(self.titles(where), ['Episode 1']); kids.change(self.conn, self.finn, language='nl'); self.assertEqual(self.titles(where), ['Aflevering 1'])

    def test_a_series_it_was_not_given(self):
        self.give('Songs'); self.assertEqual((self.cards(f"cinema-tv-{self.film('Tidewatch')}"), self.cards('cinema-tv-x'), self.cards('cinema-films')), ([], [], []))

    def test_what_it_was_watching_stands_among_all(self):
        self.give('The night train', 'Tidewatch', 'A walnut moon'); self.assertEqual(self.cards(), []); self.plays('night train', 20 * MIN); self.plays('Kelp', 89 * MIN, now=AT + timedelta(minutes=1))
        self.assertEqual([(c['title'], c['time']) for c in self.cards()], [('Tidewatch: Storm', 0), ('The night train', 20 * MIN)]); self.assertEqual(self.titles(only='unfinished'), ['Tidewatch: Storm', 'The night train']); self.assertEqual(self.titles(only='new'), [])
        self.give('The night train', on=False); self.assertEqual(self.titles(), ['Tidewatch: Storm'])

    def test_favourites_and_finding(self):
        self.give('The night train', 'Tidewatch'); filmkids.star(self.conn, self.finn, self.id('Storm'), True); self.assertEqual([(c['title'], c['star'], c.get('series')) for c in self.cards(stars=True)], [('Tidewatch', True, True)])
        self.assertTrue(all(c['star'] for c in self.cards(f"cinema-tv-{self.film('Tidewatch')}"))); filmkids.star(self.conn, self.finn, self.id('Storm'), False); self.assertEqual(self.cards(stars=True), [])
        self.assertEqual((self.titles(q='night'), self.titles(q='tide'), self.titles(q='walnut')), (['The night train'], ['Tidewatch'], []))
        with self.assertRaises(LookupError): filmkids.star(self.conn, self.finn, self.id('walnut'), True)

    def test_in_the_language_of_the_child(self):
        self.give('The night train'); self.conn.execute('UPDATE films SET says = ?, title = ? WHERE name = ?', (json.dumps({'title': {'en': 'The Night Train', 'nl': 'De nachttrein'}}), 'The Night Train', 'The night train')); self.conn.commit()
        self.assertEqual(self.titles('cinema-films'), ['The Night Train']); kids.change(self.conn, self.finn, language='nl'); self.assertEqual(self.titles('cinema-films'), ['De nachttrein'])

    def test_in_the_evening(self):
        self.give('The night train', 'A walnut moon', 'Two halves', 'Tidewatch'); self.conn.execute('UPDATE film_videos SET seconds = 5400'); self.conn.execute('UPDATE film_videos SET seconds = 1500 WHERE id IN (?, ?)', (self.id('walnut'), self.id('Storm'))); self.conn.commit()
        self.used(51); self.assertEqual(self.titles('cinema-films'), ['A walnut moon']); self.assertEqual(self.titles(f"cinema-tv-{self.film('Tidewatch')}"), ['Storm']); self.assertEqual(self.titles('cinema-tv'), ['Tidewatch'])
        self.plays('night train', 20 * MIN, seconds=0); self.assertEqual(self.titles('cinema-films'), ['The night train', 'A walnut moon'])  # what it is in the middle of goes on
        self.used(60); self.assertEqual(self.cards('cinema-films'), [])

    def test_many_come_in_pages(self):
        self.give('Songs'); n = self.film('Songs')
        self.conn.executemany("INSERT INTO film_videos (id, film, part, episode, name, path, size, changed, added) VALUES (?,?,'',?,?,?,1,1,'2026-01-01')", [(f'fx{i}', n, i, f'Song {i}', f'x{i}'.encode()) for i in range(3, 51)]); self.conn.commit()
        self.assertEqual((len(self.cards(f'cinema-tv-{n}')), len(self.cards(f'cinema-tv-{n}', start=40)), self.titles(f'cinema-tv-{n}', start=40)[-1]), (40, 10, 'Song 50'))

    def test_the_hill_is_another_one(self):
        seen = {kids.sign(self.conn, self.finn, AT)}
        for change in (lambda: self.give('Tidewatch'), lambda: filmkids.star(self.conn, self.finn, self.id('Kelp'), True), lambda: self.give('Songs'), lambda: self.give('Songs', on=False)):
            change(); now = kids.sign(self.conn, self.finn, AT)
            if len(seen) < 4: self.assertNotIn(now, seen)
            seen.add(now)
        self.plays('Kelp', 20 * MIN); self.assertIn(kids.sign(self.conn, self.finn, AT), seen)  # not while it plays


class TimeTests(Given):
    def setUp(self):
        super().setUp(); self.give('The night train', 'Tidewatch')

    def goes_on(self, name, minutes):
        return kids.may_play(self.conn, self.finn, self.id(name), AT + timedelta(minutes=minutes))

    def test_it_counts_as_watching(self):
        t = self.plays('night train', 20 * MIN, seconds=45); self.assertEqual((t['watched'], t['left']), (45, 59 * MIN + 15)); self.assertEqual(self.cards('cinema-films')[0]['time'], 20 * MIN)
        with self.assertRaises(LookupError): self.plays('walnut', 20)

    def test_a_long_film_goes_on_tomorrow(self):
        self.plays('night train', 20 * MIN); self.used(60); self.assertFalse(self.goes_on('night train', 0)); self.plays('night train', 25 * MIN, now=AT + timedelta(minutes=2)); self.assertEqual(self.titles(now=AT + timedelta(days=1)), ['The night train'])
        self.assertEqual(self.cards(now=AT + timedelta(days=1))[0]['time'], 20 * MIN)  # what it says after the end does not count

    def test_the_last_report_still_says_where(self):
        self.plays('night train', 20 * MIN); self.used(60); t = self.plays('night train', 40 * MIN, seconds=9, now=AT + timedelta(seconds=20)); self.assertEqual((t['watched'], self.goes_on('night train', 1), kids.stays(self.conn, self.finn, AT + timedelta(minutes=1))), (60 * MIN, False, {'title': 'The night train', 'left': 50}))
        self.plays('Kelp', 5 * MIN, now=AT + timedelta(seconds=20)); self.assertEqual(kids.stays(self.conn, self.finn, AT + timedelta(minutes=1))['title'], 'The night train')  # another one can not begin
        self.assertEqual(self.conn.execute('SELECT count(*) FROM film_progress WHERE video = ?', (self.id('Kelp'),)).fetchone()[0], 0)

    def test_nearly_done_is_finished(self):
        self.plays('night train', 65 * MIN); self.used(60); self.assertEqual((self.goes_on('night train', 0), self.goes_on('night train', 29), self.goes_on('night train', 31), self.goes_on('Kelp', 0)), (True, True, False, False))
        kids.change(self.conn, self.finn, finish=False); self.assertFalse(self.goes_on('night train', 0))

    def test_to_its_end_however_long(self):
        kids.change(self.conn, self.finn, films_over='finish', finish=False); self.plays('night train', 20 * MIN); self.used(60); self.assertEqual((self.goes_on('night train', 0), self.goes_on('night train', 70), self.goes_on('night train', 90), self.goes_on('Kelp', 0)), (True, True, False, False))
        self.plays('night train', 85 * MIN, now=AT + timedelta(minutes=65)); self.assertEqual(self.goes_on('night train', 90), False)  # the end does not move
        kids.stop(self.conn, self.finn, AT); self.assertFalse(self.goes_on('night train', 0))

    def test_only_three_ways(self):
        self.assertEqual(kids.of(self.conn, self.finn)['films_over'], 'tomorrow')
        with self.assertRaises(ValueError): kids.change(self.conn, self.finn, films_over='never')

    def test_a_video_is_as_it_was(self):
        kit.video(self.conn, 'a', self.finn, duration=5400); kids.played(self.conn, self.finn, 'a', 60, 10, AT); self.used(60); self.assertEqual((self.goes_on('night train', 0), kids.may_play(self.conn, self.finn, 'a', AT + timedelta(minutes=29))), (False, True))

    def test_what_goes_on_tomorrow(self):
        self.assertIsNone(kids.stays(self.conn, self.finn, AT)); self.plays('night train', 20 * MIN); self.assertIsNone(kids.stays(self.conn, self.finn, AT)); self.used(60)
        self.assertEqual(kids.stays(self.conn, self.finn, AT), {'title': 'The night train', 'left': 70}); self.assertIsNone(kids.stays(self.conn, self.finn, AT + timedelta(days=1)))
        self.used(10); self.plays('Kelp', 89 * MIN); self.used(60); self.assertIsNone(kids.stays(self.conn, self.finn, AT))  # that one is done

    def test_what_may_finish_does_not_wait(self):
        self.plays('night train', 70 * MIN); self.used(60); self.assertIsNone(kids.stays(self.conn, self.finn, AT)); self.assertEqual(kids.stays(self.conn, self.finn, AT + timedelta(minutes=31))['left'], 20)

    def test_a_day_without_time_says_nothing_of_the_day_before(self):
        self.plays('night train', 20 * MIN); kids.change(self.conn, self.finn, school=0, weekend=0); self.assertIsNotNone(kids.stays(self.conn, self.finn, AT)); self.assertIsNone(kids.stays(self.conn, self.finn, AT + timedelta(days=1)))



class AskTests(Given):
    """When the time ends in the middle of a film, the question is asked by itself."""

    def setUp(self):
        super().setUp(); self.give('The night train', 'Tidewatch'); kids.change(self.conn, self.finn, films_over='ask', may_ask=False); self.conn.execute('DELETE FROM requests'); self.conn.commit()
        self.plays('night train', 20 * MIN); self.used(60)

    def test_with_its_name_and_how_long(self):
        self.assertIsNotNone(wishes.ask_end(self.conn, self.finn, AT)); self.assertIsNone(wishes.ask_end(self.conn, self.finn, AT)); w, = wishes.waiting(self.conn, 1, AT)
        self.assertEqual((w['kind'], w['film'], w['left']), ('time', 'The night train', 70)); self.assertEqual(wishes.how(self.conn, self.finn, AT)['time'], 'asked')

    def test_to_the_end(self):
        n = wishes.ask_end(self.conn, self.finn, AT); self.assertEqual(wishes.answer(self.conn, n, 1, 'end', AT), 'done'); self.assertEqual(kids.time(self.conn, self.finn, AT)['left'], 72 * MIN)
        self.assertEqual(wishes.answered(self.conn, 1)[0]['answer'], 'end'); self.assertEqual(self.titles(now=AT), ['The night train'])

    def test_no_is_for_today(self):
        wishes.answer(self.conn, wishes.ask_end(self.conn, self.finn, AT), 1, 'no', AT); self.assertIsNone(wishes.ask_end(self.conn, self.finn, AT)); self.assertEqual(wishes.how(self.conn, self.finn, AT)['time'], 'no')

    def test_only_a_film_and_only_when_it_is_so(self):
        kids.change(self.conn, self.finn, films_over='tomorrow'); self.assertIsNone(wishes.ask_end(self.conn, self.finn, AT)); kids.change(self.conn, self.finn, films_over='ask', may_ask=True)
        self.used(10); self.assertIsNone(wishes.ask_end(self.conn, self.finn, AT)); self.used(60); n = wishes.ask_time(self.conn, self.finn, AT)
        with self.assertRaises(ValueError): wishes.answer(self.conn, n, 1, 'end', AT)
        self.assertEqual(wishes.answer(self.conn, n, 1, 'more', AT), 'done')


class AddressTests(Given):
    def setUp(self):
        super().setUp(); self.sure, self.child = kit.client('Robin', proved=True), kit.client('Finn'); self.now = AT; p = mock.patch.object(kids, 'now', lambda: self.now); p.start(); self.addCleanup(p.stop)
        self.conn.execute("UPDATE people SET role = 'member' WHERE name = 'Noor'"); self.conn.execute('INSERT INTO guardians (child, person) SELECT ?, id FROM people WHERE name = ?', (self.finn, 'Noor')); self.conn.commit(); self.noor = kit.client('Noor')

    def ask(self, path, code=200, who=None, method='GET', **more):
        r = (who or self.robin).open(path, method=method, **more); self.assertEqual(r.status_code, code, path); return r

    def pick(self, name, on=True, **more):
        return self.ask(f'/api/children/{self.finn}/films/{self.film(name)}', method='PUT', json={'on': on}, **more)

    def test_picking(self):
        self.assertEqual(self.pick('Tidewatch').get_json(), {'on': True, 'given': 1}); got = self.ask(f'/api/children/{self.finn}/films').get_json()
        self.assertEqual(sorted((t['title'], t['on']) for t in got['titles'])[-2:], [('Tidewatch', True), ('Two halves', False)]); self.assertEqual(got['titles'][0].keys() & {'folder', 'backdrop', 'seen'}, set())
        self.assertEqual(self.ask(f'/api/children/{self.finn}').get_json()['films'], {'given': 1}); self.assertEqual(self.pick('Tidewatch', False).get_json(), {'on': False, 'given': 0})
        self.pick('Tidewatch', 'yes', code=400); self.ask(f'/api/children/{self.finn}/films/99999', 404, method='PUT', json={'on': True})

    def test_who_may_pick(self):
        self.ask(f'/api/children/{self.finn}/films', 403, self.noor); self.pick('Tidewatch', who=self.noor, code=403); self.pick('Tidewatch', who=self.child, code=403); self.assertIsNone(self.ask(f'/api/children/{self.finn}', who=self.noor).get_json()['films'])
        self.conn.execute('DELETE FROM guardians WHERE person = 1'); self.conn.commit(); self.pick('Tidewatch', code=404); self.ask(f'/api/children/{self.finn}/films', 404)

    def test_a_member_with_cinema_sees_what_it_was_given(self):
        self.give('Tidewatch'); self.lets('Noor'); got = self.ask(f'/api/children/{self.finn}/films', who=self.noor).get_json(); self.assertEqual(([t['title'] for t in got['titles'] if t['on']], got['may']), (['Tidewatch'], False)); self.assertTrue(self.ask(f'/api/children/{self.finn}/films').get_json()['may'])
        self.assertEqual(self.ask(f'/api/children/{self.finn}', who=self.noor).get_json()['films'], {'given': 1}); self.pick('Two halves', who=self.noor, code=403); self.assertEqual(filmkids.given(self.conn, self.finn), {self.film('Tidewatch')})
        for name, on in (('Tidewatch', True), ('Two halves', False)): self.assertEqual([(c['name'], c['on']) for c in self.ask(f'/api/films/title/{self.film(name)}', who=self.noor).get_json()['children']], [('Finn', on)])

    def test_of_a_child_of_others_a_member_sees_nothing(self):
        self.lets('Noor'); self.conn.execute("DELETE FROM guardians WHERE person != 1"); self.conn.commit(); self.ask(f'/api/children/{self.finn}/films', 404, self.noor); self.assertEqual(self.ask(f"/api/films/title/{self.film('Tidewatch')}", who=self.noor).get_json()['children'], [])

    def lets(self, name):
        people.change(self.conn, self.conn.execute('SELECT id FROM people WHERE name = ?', (name,)).fetchone()[0], cinema=True)

    def test_on_the_page_of_a_film(self):
        n = self.film('The night train'); self.assertEqual([(c['name'], c['on']) for c in self.ask(f'/api/films/title/{n}').get_json()['children']], [('Finn', False)]); self.pick('The night train'); self.assertEqual([c['on'] for c in self.ask(f'/api/films/title/{n}').get_json()['children']], [True])
        self.conn.execute('DELETE FROM guardians WHERE person = 1'); self.conn.commit(); self.assertEqual(self.ask(f'/api/films/title/{n}').get_json()['children'], [])

    def test_a_child_plays_only_what_it_was_given(self):
        i, other = self.id('night train'), self.id('walnut'); self.give('The night train'); self.assertEqual(self.ask(f'/api/films/{i}', who=self.child).get_json()['id'], i)
        for end in ('', '/file', '/tab123456/480-0/index.m3u8', '/tab123456/480-0/begin.mp4', '/tab123456/480-0/0.m4s', '/subtitles/x.vtt'): self.ask(f'/api/films/{other}{end}', 404, self.child); self.ask(f'/api/films/{i}{end}', 403, self.noor)
        self.ask(f'/api/films/{i}/file', who=self.child).close(); self.used(60)
        for end in ('', '/file', '/tab123456/480-0/index.m3u8'): self.ask(f'/api/films/{i}{end}', 404, self.child)
        self.ask('/api/films/titles', 403, self.child); self.ask(f"/api/films/title/{self.film('The night train')}", 403, self.child)

    def test_the_screen_of_the_child(self):
        self.give('The night train', 'Tidewatch'); got = self.ask('/api/kids', who=self.child).get_json(); self.assertEqual(([c['name'] for c in got['channels']], got['videos'], got['stays']), (['Films', 'TV'], [], None))
        self.assertEqual([c['title'] for c in self.ask('/api/kids/videos?channel=cinema-tv', who=self.child).get_json()], ['Tidewatch'])
        r = self.ask('/api/kids/playing', who=self.child, method='POST', json={'video': self.id('night train'), 'time': 1200, 'seconds': 30, 'duration': 5400}).get_json(); self.assertEqual((r['time']['watched'], r['goes_on']), (30, True))
        self.ask('/api/kids/playing', 400, self.child, 'POST', json={'video': self.id('night train'), 'time': 1200, 'seconds': 30, 'duration': 'long'}); self.ask('/api/kids/playing', 404, self.child, 'POST', json={'video': self.id('walnut'), 'time': 1, 'seconds': 1, 'duration': 5400})
        self.used(60); got = self.ask('/api/kids', who=self.child).get_json(); self.assertEqual((got['videos'], got['stays']), ([], {'title': 'The night train', 'left': 70}))

    def test_the_question_comes_by_itself(self):
        self.give('The night train'); kids.change(self.conn, self.finn, films_over='ask'); self.conn.execute('DELETE FROM requests'); self.used(59)
        said, play = [], lambda time: self.ask('/api/kids/playing', who=self.child, method='POST', json={'video': self.id('night train'), 'time': time, 'seconds': 30, 'duration': 5400}).get_json()
        with mock.patch('messages.wish', lambda conn, child, kind, request: said.append(kind)):
            self.assertTrue(play(1200)['goes_on']); self.assertEqual(said, []); self.assertFalse(play(1230)['goes_on']); self.assertEqual(said, ['film']); play(1231); self.assertEqual(said, ['film'])
        w, = self.ask('/api/children/wishes').get_json()['waiting']; self.assertEqual((w['film'], w['left']), ('The night train', 70)); self.assertEqual(self.ask('/api/kids', who=self.child).get_json()['asks']['time'], 'asked')
        self.assertTrue(self.ask(f"/api/children/wishes/{w['id']}", method='POST', json={'answer': 'end'}).get_json()['done']); self.assertEqual(self.ask('/api/kids', who=self.child).get_json()['videos'][0]['title'], 'The night train')

    def test_pictures(self):
        folder = films.pictures(); folder.mkdir(parents=True, exist_ok=True); self.addCleanup(shutil.rmtree, folder, True); (folder / 'w1280-train.jpg').write_bytes(tmdb.JPEG)
        n = self.film('The night train'); self.conn.execute("UPDATE films SET backdrop = 'w1280-train.jpg' WHERE id = ?", (n,)); self.conn.commit(); self.ask(f'/api/kids/films/{n}/picture', 404, self.child); self.give('The night train')
        with self.ask(f'/api/kids/films/{n}/picture', who=self.child) as r: self.assertEqual((r.mimetype, r.data), ('image/jpeg', tmdb.JPEG))
        i = self.id('night train')
        with self.ask(f'/api/kids/episodes/{i}/picture', who=self.child) as r: self.assertEqual(r.mimetype, 'image/webp')
        self.ask(f"/api/kids/episodes/{self.id('walnut')}/picture", 404, self.child); self.ask(f'/api/children/{self.finn}/films/{i}/picture', 404, self.noor); self.plays('night train', 1200)
        with self.ask(f'/api/children/{self.finn}/films/{i}/picture', who=self.noor) as r: self.assertEqual(r.data, tmdb.JPEG)

    def test_what_it_watched_this_week(self):
        self.give('The night train', 'Tidewatch'); kit.video(self.conn, 'a', self.finn, duration=300); self.now = datetime.now(); self.used(0, self.now.date().isoformat()); kids.change(self.conn, self.finn, opens='', closes=''); kids.played(self.conn, self.finn, 'a', 60, 5, self.now); self.conn.commit()
        self.plays('night train', 1200, now=self.now); self.plays('Kelp', 5300, now=self.now + timedelta(seconds=9)); got = self.ask(f'/api/children/{self.finn}/watched', who=self.noor).get_json()
        self.assertEqual([v['id'] for v in got], [self.id('Kelp'), 'a', self.id('night train')])  # its picture is asked for with this
        self.assertEqual({v['title']: (v['time'], v['duration'], v.get('film', False)) for v in got}, {'Tidewatch: Kelp': (5400, 5400, True), 'The night train': (1200, 5400, True), 'Video a': (60, 300, False)}); self.assertEqual([v['at'] for v in got], sorted((v['at'] for v in got), reverse=True))

    def test_a_star_from_the_child(self):
        self.give('Tidewatch'); self.ask(f"/api/kids/videos/{self.id('Kelp')}/star", who=self.child, method='PUT'); self.assertEqual([c['title'] for c in self.ask('/api/kids/videos?stars=1', who=self.child).get_json()], ['Tidewatch'])


if __name__ == '__main__':
    unittest.main()
