"""A child asks for more time or for something to see, and who looks after it answers."""
import sqlite3
import tempfile
import threading
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import asking
import kids
import kit
import people
import schema
import wishes
from test_kids import Kids, at

FRIDAY = '2026-12-25'


class Wishes(Kids):
    """Robin and Noor look after Finn, Robin alone after Lou. Sam looks after nobody."""

    def setUp(self):
        super().setUp()
        self.noor, self.sam = self.who['Noor'], self.who['Sam']
        self.conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (self.finn, self.noor))
        self.lou = people.add(self.conn, 'Lou', 'child'); kids.add(self.conn, self.lou, self.robin, 'nl')
        self.conn.commit()

    def how(self, now, child=None):
        return wishes.how(self.conn, child or self.finn, now)['time']

    def asks(self, now=None):
        """The hour is over, or the minutes are, and Finn asks."""
        self.watched(60, (now or at('10:00')).date().isoformat())
        return wishes.ask_time(self.conn, self.finn, now or at('10:00'))

    def kinds(self, person, now=None):
        return [w['kind'] for w in wishes.waiting(self.conn, person, now or at('10:00'))]


class TimeTests(Wishes):
    def test_only_when_the_time_is_over(self):
        self.assertEqual(self.how(at('10:00')), '')
        self.assertRaises(ValueError, wishes.ask_time, self.conn, self.finn, at('10:00'))
        self.watched(60); self.assertEqual(self.how(at('10:00')), 'may')
        self.watched(0); self.assertEqual((self.how(at('19:30')), self.how(at('06:00'))), ('may', ''))  # past the hour, and before it

    def test_not_after_a_stop_and_not_when_it_may_not(self):
        kids.stop(self.conn, self.finn, at('10:00')); self.assertEqual(self.how(at('10:01')), '')
        self.watched(60, FRIDAY); kids.change(self.conn, self.finn, may_ask=False); self.assertEqual(self.how(at('10:00', FRIDAY)), '')
        self.assertRaises(ValueError, wishes.ask_time, self.conn, self.finn, at('10:00', FRIDAY))

    def test_once(self):
        self.assertTrue(self.asks()); self.assertIsNone(self.asks())
        self.assertEqual((self.how(at('10:01')), self.kinds(self.robin), self.kinds(self.noor), self.kinds(self.sam)), ('asked', ['time'], ['time'], []))
        w = wishes.waiting(self.conn, self.robin, at('10:01'))[0]
        self.assertEqual((w['who']['name'], w['watched'], w['most'], w['closes']), ('Finn', 3600, 3600, '19:00'))

    def test_fifteen_minutes_and_only_once(self):
        i = self.asks()
        self.assertEqual(wishes.answer(self.conn, i, self.robin, 'more', at('10:05')), 'done'); self.assertEqual(self.left(at('10:05')), (15, 'day', ''))
        self.assertEqual(wishes.answer(self.conn, i, self.noor, 'more', at('10:06')), 'late'); self.assertEqual(self.left(at('10:06'))[0], 15)
        self.assertEqual((self.how(at('10:06')), self.kinds(self.noor)), ('', []))
        self.watched(75); self.assertEqual(self.how(at('10:30')), 'may')  # what was given is over too

    def test_minutes_for_games_alone(self):
        """The videos stay closed, and it may ask again."""
        i = self.asks(); self.assertRaises(ValueError, wishes.answer, self.conn, i, self.robin, 'games', at('10:05'), 7); self.assertEqual(wishes.answer(self.conn, i, self.robin, 'games', at('10:05'), 15), 'done')
        self.assertEqual((self.left(at('10:05'))[0], kids.to_play(self.conn, self.finn, at('10:05'))), (0, 15 * 60)); self.assertEqual((self.how(at('10:06')), self.kinds(self.noor)), ('may', []))
        said = wishes.answered(self.conn, self.robin)[0]; self.assertEqual((said['answer'], said['minutes']), ('games', 15))

    def test_two_at_the_same_moment(self):
        i, said, go = self.asks(), [], threading.Barrier(2); self.conn.commit()
        def one(person):
            conn = kit.backend._get_conn(); go.wait(); said.append(wishes.answer(conn, i, person, 'more', at('10:05'))); conn.close()
        both = [threading.Thread(target=one, args=(p,)) for p in (self.robin, self.noor)]
        [t.start() for t in both]; [t.join() for t in both]
        self.assertEqual(sorted(said), ['done', 'late']); self.assertEqual(self.left(at('10:05'))[0], 15)

    def test_no_is_for_today(self):
        wishes.answer(self.conn, self.asks(), self.robin, 'no', at('10:05'))
        self.assertEqual(self.how(at('10:06')), 'no'); self.assertRaises(ValueError, wishes.ask_time, self.conn, self.finn, at('11:00'))
        self.watched(60, FRIDAY); self.assertEqual(self.how(at('10:00', FRIDAY)), 'may')

    def test_what_was_asked_yesterday(self):
        i = self.asks(at('18:00')); self.watched(60, FRIDAY); morning = at('08:00', FRIDAY)
        self.assertEqual((self.kinds(self.robin, morning), self.how(morning), wishes.count(self.conn, self.robin, morning)), ([], 'may', {}))
        self.assertEqual(wishes.answer(self.conn, i, self.robin, 'more', morning), 'late'); self.assertEqual(self.left(morning)[0], 0)
        self.assertTrue(wishes.ask_time(self.conn, self.finn, morning)); wishes.expire(self.conn, morning)
        self.assertEqual([(w['kind'], w['answer']) for w in wishes.answered(self.conn, self.robin)], [('time', 'late')]); self.assertEqual(self.kinds(self.robin, morning), ['time'])

    def test_somebody_gave_or_stopped_it_without_an_answer(self):
        self.asks(); kids.more(self.conn, self.finn, 30, at('10:05')); wishes.settled(self.conn, self.finn, self.noor, 'more')
        self.assertEqual(self.kinds(self.robin), []); self.assertEqual(wishes.answered(self.conn, self.robin)[0]['by']['name'], 'Noor')


class SubjectTests(Wishes):
    def test_one_of_nine_and_once_while_it_waits(self):
        self.assertEqual(len(wishes.SUBJECTS), 9)
        for wrong in ('horses', '', None, 3):
            self.assertRaises(ValueError, wishes.ask_subject, self.conn, self.finn, wrong)
        i = wishes.ask_subject(self.conn, self.finn, 'trains')
        self.assertIsNone(wishes.ask_subject(self.conn, self.finn, 'trains')); self.assertTrue(wishes.ask_subject(self.conn, self.finn, 'sea'))
        self.assertEqual(sorted(wishes.how(self.conn, self.finn, at('10:00'))['subjects']), ['sea', 'trains'])
        self.assertEqual(wishes.answer(self.conn, i, self.noor, 'no', at('10:00')), 'done')
        self.assertEqual(wishes.how(self.conn, self.finn, at('10:00'))['subjects'], ['sea']); self.assertTrue(wishes.ask_subject(self.conn, self.finn, 'trains'))

    def test_who_does_not_look_after_the_child_can_not_answer(self):
        i = wishes.ask_subject(self.conn, self.lou, 'trains'); people.change(self.conn, self.noor, role='admin')
        for person in (self.noor, self.sam):
            self.assertRaises(LookupError, wishes.answer, self.conn, i, person, 'no', at('10:00'))
            self.assertEqual((self.kinds(person), wishes.count(self.conn, person, at('10:00')), wishes.answered(self.conn, person)), ([], {}, []))
        self.assertRaises(LookupError, wishes.answer, self.conn, 999, self.robin, 'no', at('10:00'))
        self.assertRaises(ValueError, wishes.answer, self.conn, i, self.robin, 'more', at('10:00'))
        self.assertEqual(wishes.count(self.conn, self.robin, at('10:00')), {self.lou: 1})

    def test_thirty_days(self):
        wishes.ask_subject(self.conn, self.finn, 'sea'); wishes.expire(self.conn, datetime.now() + timedelta(days=29)); self.assertEqual(self.kinds(self.robin), ['subject'])
        wishes.expire(self.conn, datetime.now() + timedelta(days=31)); self.assertEqual(self.kinds(self.robin), [])

    def test_the_night_closes_them(self):
        self.asks(at('18:00')); wishes.ask_subject(self.conn, self.finn, 'sea'); self.conn.commit()
        with mock.patch.object(kids, 'now', return_value=at('03:00', FRIDAY)):
            kit.backend._auto_delete_rejected()
        self.assertEqual([(w['kind'], w['answer'], w['by']) for w in wishes.answered(self.conn, self.robin)], [('time', 'late', None)]); self.assertEqual(self.kinds(self.robin, at('10:00', FRIDAY)), ['subject'])

    def test_the_sign(self):
        was = [wishes.signature(self.conn, p, at('10:00')) for p in (self.robin, self.noor, self.sam)]
        i = wishes.ask_subject(self.conn, self.finn, 'sea'); now = [wishes.signature(self.conn, p, at('10:00')) for p in (self.robin, self.noor, self.sam)]
        self.assertEqual([a == b for a, b in zip(was, now)], [False, False, True])
        wishes.answer(self.conn, i, self.robin, 'no', at('10:00')); self.assertNotEqual(wishes.signature(self.conn, self.noor, at('10:00')), now[1])


class BesideOthersTests(Wishes):
    def test_questions_of_members_and_of_children_leave_each_other_alone(self):
        trains = wishes.ask_subject(self.conn, self.finn, 'trains'); self.asks()
        film = asking.ask(self.conn, self.sam, 'video', 'filmfilm001', {'name': 'A film'})
        self.assertEqual(([q['kind'] for q in asking.waiting(self.conn)], asking.how_many(self.conn), len(self.kinds(self.robin))), (['video'], 1, 2))
        self.assertIsNone(asking.answer(self.conn, trains, self.robin, 'no')); self.assertIsNone(asking.one(self.conn, trains))
        self.assertRaises(LookupError, wishes.answer, self.conn, film, self.robin, 'no', at('10:00'))
        asking.expire(self.conn, datetime.now(timezone.utc) + timedelta(days=31)); self.assertEqual(len(self.kinds(self.robin)), 2); self.assertEqual([q['kind'] for q in asking.answered(self.conn, 99)], ['video'])
        wishes.answer(self.conn, trains, self.robin, 'no', at('10:00')); self.assertEqual([q['kind'] for q in asking.answered(self.conn, 99)], ['video'])

    def test_who_looks_after_a_child(self):
        self.assertEqual((sorted(kids.guardians(self.conn, self.finn)), kids.guardians(self.conn, self.lou)), (sorted([self.robin, self.noor]), [self.robin]))

    def test_a_child_begins_with_a_colour_of_its_own(self):
        self.assertEqual([people.card(self.conn, c)['tint'] for c in (self.finn, self.lou)], [(c * 3 + 2) % 8 for c in (self.finn, self.lou)])
        self.assertEqual(people.card(self.conn, self.sam)['tint'], 0)



class LibraryTests(unittest.TestCase):
    def test_from_version_9(self):
        """What the first trial has: everybody stays, may ask, and a child keeps the colour it had."""
        db = kit.library_9(Path(self.enterContext(tempfile.TemporaryDirectory())) / 'db.sqlite'); conn = sqlite3.connect(db, isolation_level=None)
        with schema.step(conn):
            schema.add(conn, 9)
        self.assertEqual(conn.execute('SELECT language, school, may_ask FROM kids').fetchall(), [('nl', 45, 1)])
        self.assertEqual(conn.execute('SELECT name, tint FROM people WHERE id IN (2, 5) ORDER BY id').fetchall(), [('Noor', 0), ('Finn', 1)]); conn.close()
