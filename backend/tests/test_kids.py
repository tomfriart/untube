"""How long a child may watch, and what."""
import unittest
from datetime import datetime, timedelta

import following
import kids
import kit
import library
import people
import watching

THURSDAY, SATURDAY = '2026-12-24', '2026-12-26'
at = lambda text, day=THURSDAY: datetime.fromisoformat(f'{day} {text}')  # noqa: E731
MIN = 60


class Kids(unittest.TestCase):
    """Robin looks after Finn, who has three videos of one channel."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)
        self.robin, self.finn = self.who['Robin'], self.who['Finn']
        kids.add(self.conn, self.finn, self.robin, 'en')
        following.follow(self.conn, self.finn, {'id': 'UCa', 'name': 'Channel A'})
        for vid in 'abc':
            kit.video(self.conn, vid, self.finn)

    def left(self, now, child=None):
        t = kids.time(self.conn, child or self.finn, now)
        return t['left'] / MIN, t['part'], t['why']

    def watched(self, minutes, day=THURSDAY, child=None):
        """So long today, whatever it was before."""
        self.conn.execute('INSERT OR REPLACE INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (child or self.finn, day, minutes * MIN))


class TimeTests(Kids):
    def test_minutes_on_school_days_and_weekends(self):
        self.assertEqual(self.left(at('10:00')), (60, 'day', ''))
        self.assertEqual(self.left(at('10:00', SATURDAY)), (90, 'day', ''))
        self.watched(20)
        self.assertEqual(kids.time(self.conn, self.finn, at('10:00')), {'left': 40 * MIN, 'most': 60 * MIN, 'watched': 20 * MIN, 'part': 'day', 'why': '', 'back': None})
        self.assertEqual(self.left(at('10:00', SATURDAY)), (90, 'day', ''))

    def test_evening_and_night(self):
        self.watched(49)
        self.assertEqual(self.left(at('10:00')), (11, 'day', ''))
        self.watched(50)
        self.assertEqual(self.left(at('10:00')), (10, 'evening', ''))
        for minutes in (60, 75):  # the last video took longer
            self.watched(minutes)
            self.assertEqual(self.left(at('10:00')), (0, 'night', 'minutes'))

    def test_whichever_ends_first(self):
        self.assertEqual(self.left(at('18:20')), (40, 'day', ''))
        self.assertEqual(self.left(at('18:55')), (5, 'evening', ''))
        self.assertEqual(self.left(at('19:00')), (0, 'night', 'hours'))
        self.assertEqual(self.left(at('06:59')), (0, 'night', 'early'))
        self.assertEqual(self.left(at('07:00')), (60, 'day', ''))
        kids.change(self.conn, self.finn, opens='', closes='')
        self.assertEqual(self.left(at('23:50')), (60, 'day', ''))

    def back(self, now):
        b = kids.time(self.conn, self.finn, now)['back']
        return (b['days'], b['weekday'], b['at'])

    def test_when_the_sun_is_back(self):
        self.watched(60)
        self.assertEqual(self.back(at('10:00')), (1, 4, '07:00'))
        self.assertEqual(self.back(at('06:00')), (1, 4, '07:00'))  # nothing left today either
        self.watched(0)
        self.assertEqual(self.back(at('06:00')), (0, 3, '07:00'))
        kids.change(self.conn, self.finn, school=0)
        self.assertEqual(self.left(at('10:00')), (0, 'night', 'minutes'))
        self.assertEqual(self.back(at('10:00')), (2, 5, '07:00'))
        kids.change(self.conn, self.finn, weekend=0)
        self.assertIsNone(kids.time(self.conn, self.finn, at('10:00'))['back'])
        kids.change(self.conn, self.finn, school=60, opens='', closes='')
        self.watched(60)
        self.assertEqual(self.back(at('10:00')), (1, 4, ''))

    def test_more(self):
        more = lambda now, minutes=15: kids.more(self.conn, self.finn, minutes, now)  # noqa: E731
        self.watched(50)
        more(at('10:00'))
        self.assertEqual(self.left(at('10:00')), (25, 'day', ''))
        self.watched(80)  # it finished a long one
        self.assertEqual(self.left(at('11:00')), (0, 'night', 'minutes'))
        more(at('11:00'))
        self.assertEqual(self.left(at('11:00')), (15, 'day', ''))
        self.assertEqual(self.left(at('10:00', '2026-12-25')), (60, 'day', ''))  # tomorrow is another day

    def test_more_goes_past_the_hour_and_before_it(self):
        kids.more(self.conn, self.finn, 15, at('19:30'))
        self.assertEqual([self.left(at(t))[0] for t in ('19:30', '19:40', '19:45', '20:00')], [15, 5, 0, 0])
        kids.more(self.conn, self.finn, 15, at('19:40')); kids.more(self.conn, self.finn, 15, at('19:40'))
        self.assertEqual(self.left(at('19:40')), (35, 'day', ''))
        self.assertEqual(self.left(at('06:50', '2026-12-25'))[0], 0)
        kids.more(self.conn, self.finn, 15, at('06:50', '2026-12-25'))
        self.assertEqual(self.left(at('06:50', '2026-12-25'))[0], 60)  # until 7:05, and by then the day has begun

    def test_stop(self):
        self.watched(20)
        kids.stop(self.conn, self.finn, at('10:00'))
        self.assertEqual(self.left(at('10:00')), (0, 'night', 'stopped'))
        self.assertEqual(self.back(at('10:00')), (1, 4, '07:00'))
        kids.more(self.conn, self.finn, 15, at('11:00'))
        self.assertEqual(self.left(at('11:00')), (15, 'day', ''))  # and not what was left before
        kids.stop(self.conn, self.finn, at('11:00'))
        self.assertEqual(self.left(at('10:00', '2026-12-25')), (60, 'day', ''))

    def test_what_may_be_set(self):
        c, finn = self.conn, self.finn
        kids.change(c, finn, school=0, weekend=24 * 60, opens='9:5', closes='12:00', language='nl', aloud=False, finish=False)
        self.assertEqual({k: kids.of(c, finn)[k] for k in ('school', 'weekend', 'opens', 'closes', 'language', 'aloud', 'finish', 'look')},
                         {'school': 0, 'weekend': 1440, 'opens': '09:05', 'closes': '12:00', 'language': 'nl', 'aloud': False, 'finish': False, 'look': 'younger'})
        for wrong in ({'school': -1}, {'school': 1441}, {'school': '60'}, {'weekend': True}, {'opens': '12:00'}, {'closes': '09:05'}, {'opens': ''}, {'opens': '25:00'}, {'closes': 'late'}, {'language': 'fr'}, {'look': 'big'}, {'name': 'x'}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                kids.change(c, finn, **wrong)
        self.assertEqual(kids.of(c, finn)['opens'], '09:05')
        with self.assertRaises(LookupError):
            kids.of(c, self.who['Noor'])

    def test_who_looks_after_whom(self):
        lou = people.add(self.conn, 'Lou', 'child')
        kids.add(self.conn, lou, self.who['Noor'], 'nl')
        self.assertEqual([kids.children_of(self.conn, self.who[n]) for n in ('Robin', 'Noor', 'Sam')], [[self.finn], [lou], []])
        self.assertEqual((kids.looks_after(self.conn, self.robin, self.finn), kids.looks_after(self.conn, self.robin, lou)), (True, False))
        self.watched(60)
        self.assertEqual((self.left(at('10:00')), self.left(at('10:00'), lou)), ((0, 'night', 'minutes'), (60, 'day', '')))
        kids.stop(self.conn, lou, at('10:00'))
        self.assertEqual(self.left(at('10:00', '2026-12-25')), (60, 'day', ''))


class PlayingTests(Kids):
    def play(self, vid, now, seconds=10, place=100):
        return kids.played(self.conn, self.finn, vid, place, seconds, now)

    def may(self, vid, now):
        return kids.may_play(self.conn, self.finn, vid, now)

    def seconds(self, day=THURSDAY):
        row = self.conn.execute('SELECT seconds_watched FROM watch_stats WHERE person = ? AND date = ?', (self.finn, day)).fetchone()
        return row[0] if row else 0

    def test_a_report_counts(self):
        self.assertEqual(self.play('a', at('10:00'))['left'], 60 * MIN - 10)
        self.assertEqual(watching.times(self.conn, self.finn), {'a': 100})
        self.play('a', at('10:00'), 600); self.assertEqual(self.seconds(), 70)  # none is about more than a minute
        self.play('a', at('10:00'), -5); self.assertEqual(self.seconds(), 70)
        self.play('a', at('00:10', '2026-12-25')); self.assertEqual((self.seconds(), self.seconds('2026-12-25')), (70, 0))  # it is night
        with self.assertRaises(LookupError):
            self.play('nothing', at('10:00'))
        self.assertEqual(self.seconds(), 70)

    def test_only_what_is_in_the_own_list(self):
        kit.video(self.conn, 'robins', self.robin)
        for vid, state in (('rejected', 'rejected'), ('waits', 'waiting'), ('removed', 'removed')):
            kit.video(self.conn, vid, self.finn, state)
        self.assertEqual({vid: self.may(vid, at('10:00')) for vid in ('a', 'robins', 'rejected', 'waits', 'removed', 'nothing')},
                         {'a': True, 'robins': False, 'rejected': False, 'waits': False, 'removed': False, 'nothing': False})

    def test_the_last_one_may_end(self):
        self.watched(59)
        self.play('b', at('10:00'))
        self.play('a', at('10:01'), 50)
        self.assertEqual(self.left(at('10:01')), (0, 'night', 'minutes'))
        self.assertEqual((self.may('a', at('10:01')), self.may('b', at('10:01')), self.may('c', at('10:01'))), (True, False, False))
        self.play('a', at('10:20'), 10)  # which does not move the end
        self.assertEqual((self.may('a', at('10:30')), self.may('a', at('10:31'))), (True, False))
        self.assertFalse(self.may('a', at('07:30', '2026-12-25').replace(hour=6)))

    def test_it_ends_with_the_hour_too(self):
        self.play('a', at('18:59'))
        self.assertEqual((self.may('a', at('19:00')), self.may('b', at('19:00')), self.may('a', at('19:28')), self.may('a', at('19:29'))), (True, False, True, False))

    def test_when_it_may_not_end(self):
        self.watched(59)
        self.play('a', at('10:00'), 60)
        kids.change(self.conn, self.finn, finish=False)
        self.assertFalse(self.may('a', at('10:00')))
        kids.change(self.conn, self.finn, finish=True)
        self.assertTrue(self.may('a', at('10:00')))
        kids.stop(self.conn, self.finn, at('10:01'))
        self.assertFalse(self.may('a', at('10:01')))
        kids.more(self.conn, self.finn, 15, at('10:02'))
        self.assertTrue(self.may('b', at('10:02')))

    def test_nothing_that_played_yesterday(self):
        self.play('a', at('18:59'))
        self.watched(60, '2026-12-25')
        self.assertFalse(self.may('a', at('08:00', '2026-12-25')))
        kids.change(self.conn, self.finn, opens='', closes='')
        self.play('a', at('23:55', '2026-12-26'))  # over midnight
        kids.change(self.conn, self.finn, weekend=0)
        self.assertTrue(self.may('a', at('00:10', '2026-12-27')))


if __name__ == '__main__':
    unittest.main()
