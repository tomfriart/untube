import unittest
from datetime import date

import kit
import people
import watching

backend = kit.backend


class WatchingTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')
        for who in (1, self.noor):
            for v in ('a', 'b'):
                kit.video(self.conn, v, who, duration=100)
        self.conn.commit()

    def test_everyone_has_their_own_place(self):
        watching.set_time(self.conn, 1, 'a', 10)
        watching.set_time(self.conn, self.noor, 'a', 70)
        self.assertEqual((watching.times(self.conn, 1), watching.times(self.conn, self.noor)), ({'a': 10}, {'a': 70}))
        watching.set_time(self.conn, 1, 'a', 0)
        self.assertEqual((watching.times(self.conn, 1), watching.times(self.conn, self.noor)), ({}, {'a': 70}))
        watching.set_time(self.conn, self.noor, 'b', 5)
        watching.forget_time(self.conn, self.noor, ['a', 'b', 'nobodyknows'])
        self.assertEqual(watching.times(self.conn, self.noor), {})

    def test_an_import_only_fills_what_is_empty(self):
        watching.set_time(self.conn, 1, 'a', 10)
        watching.set_time(self.conn, self.noor, 'b', 70)
        self.assertEqual(watching.import_times(self.conn, 1, {'a': 99, 'b': 20, 'nobodyknows': 5}), 3)  # counted as 2.2.0 does
        self.assertEqual(watching.times(self.conn, 1), {'a': 10, 'b': 20, 'nobodyknows': 5})
        self.assertEqual(watching.times(self.conn, self.noor), {'b': 70})

    def rows(self, sql):
        return [tuple(r) for r in self.conn.execute(sql)]

    def test_seen_and_watch_later_are_someones_own(self):
        watching.saw(self.conn, 1, 'a'); watching.saw(self.conn, 1, 'a'); watching.saw(self.conn, self.noor, 'b')
        self.assertEqual(self.rows('SELECT person, video_id FROM seen_videos ORDER BY person'), [(1, 'a'), (self.noor, 'b')])
        self.assertTrue(watching.later(self.conn, 1, 'a', 'today'))
        self.assertTrue(watching.later(self.conn, self.noor, 'a', 'weekend'))
        self.assertTrue(watching.later(self.conn, self.noor, 'a', 'tonight'))
        self.assertFalse(watching.later(self.conn, 1, 'nobodyknows', 'today'))
        self.assertEqual(self.rows('SELECT person, video_id, bucket FROM watch_later ORDER BY person'), [(1, 'a', 'today'), (self.noor, 'a', 'tonight')])
        watching.not_later(self.conn, 1, 'a')
        self.assertEqual(self.rows('SELECT person FROM watch_later'), [(self.noor,)])

    def test_watching_time_is_counted_apart(self):
        kit.fill(self.conn, 'watch_stats', {'person': 1, 'date': '2020-01-01', 'seconds_watched': 1000}); self.conn.commit()
        for n in (30, 40):
            watching.add_seconds(self.conn, 1, n)
        watching.add_seconds(self.conn, self.noor, 5)
        self.assertEqual(watching.stats(self.conn, 1), {'today': 70, 'this_week': 70, 'this_month': 70, 'all_time': 1070})
        self.assertEqual(watching.stats(self.conn, self.noor)['all_time'], 5)
        self.assertEqual(self.rows(f"SELECT COUNT(*) FROM watch_stats WHERE date = '{date.today().isoformat()}'"), [(2,)])

    def test_recently_watched_by_anybody(self):
        self.assertFalse(watching.recently(self.conn, 'a'))
        watching.set_time(self.conn, self.noor, 'a', 3)
        self.assertTrue(watching.recently(self.conn, 'a'))
        self.conn.execute('UPDATE watch_progress SET updated_at = ?', (kit.ago(minutes=11),)); self.conn.commit()
        self.assertFalse(watching.recently(self.conn, 'a'))
        self.assertTrue(watching.recently(self.conn, 'a', minutes=12))
        self.conn.execute("UPDATE watch_progress SET updated_at = 'nonsense'"); self.conn.commit()
        self.assertFalse(watching.recently(self.conn, 'a'))

    def test_seen_marks_of_videos_that_are_gone_are_cleaned(self):
        for person, vid in ((1, 'a'), (1, 'gone'), (self.noor, 'gone')):
            watching.saw(self.conn, person, vid)
        self.assertEqual(watching.clean(self.conn), 2)
        self.assertEqual(self.rows('SELECT video_id FROM seen_videos'), [('a',)])


if __name__ == '__main__':
    unittest.main()
