"""What UnTube does every so often, also when it is started anew every hour."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import clockwork
from tests.kit import backend

NOW, HOUR = datetime(2026, 12, 25, 20, 0, tzinfo=timezone.utc), timedelta(hours=1)
SOON = clockwork.SOON


def setUpModule():
    backend.init_db()


class ClockworkTests(unittest.TestCase):
    def setUp(self):
        self.conn = backend._get_conn()
        self.conn.execute("DELETE FROM settings WHERE key = 'last_done'"); self.conn.execute('DELETE FROM channels'); self.conn.commit()

    def first(self, job='a', every=5 * HOUR, now=NOW, **more):
        return clockwork.first(self.conn, job, every, now, **more)

    def test_a_restart_does_not_begin_the_wait_anew(self):
        clockwork.done(self.conn, 'a', NOW)
        for hours in (0, 1, 4):
            self.assertEqual(self.first(now=NOW + hours * HOUR), NOW + 5 * HOUR)

    def test_what_is_late_comes_soon_after_the_start(self):
        clockwork.done(self.conn, 'a', NOW)
        self.assertEqual(self.first(now=NOW + 15 * HOUR), NOW + 15 * HOUR + SOON)
        self.assertEqual(self.first(now=NOW + 5 * HOUR - timedelta(seconds=5)), NOW + 5 * HOUR - timedelta(seconds=5) + SOON)

    def test_the_first_time_the_wait_begins_once(self):
        self.assertEqual(self.first(), NOW + 5 * HOUR)
        self.assertEqual(self.first(now=NOW + 3 * HOUR), NOW + 5 * HOUR)

    def test_the_first_time_with_something_to_go_by(self):
        self.assertEqual(self.first(since=NOW - 15 * HOUR), NOW + SOON)
        self.assertEqual(self.first('b', since=NOW - 2 * HOUR), NOW + 3 * HOUR)

    def test_each_has_its_own_time(self):
        clockwork.done(self.conn, 'a', NOW); clockwork.done(self.conn, 'b', NOW + HOUR)
        self.assertEqual((clockwork.last(self.conn, 'a'), clockwork.last(self.conn, 'b'), clockwork.last(self.conn, 'c')), (NOW, NOW + HOUR, None))

    def test_a_clock_that_was_wrong(self):
        clockwork.done(self.conn, 'a', NOW + 900 * HOUR)
        self.assertEqual(self.first(), NOW + 5 * HOUR)

    def test_a_row_that_is_broken(self):
        for said in ('no json', '[]', '{"a": "yesterday"}', '{"a": 5}'):
            self.conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_done', ?)", (said,)); self.conn.commit()
            self.assertIsNone(clockwork.last(self.conn, 'a'), said)
            self.assertEqual(self.first(), NOW + 5 * HOUR)


class JobTests(unittest.TestCase):
    """The jobs themselves, with the scheduler standing still."""

    def setUp(self):
        self.conn = backend._get_conn()
        self.conn.execute("DELETE FROM settings WHERE key = 'last_done'"); self.conn.execute('DELETE FROM channels'); self.conn.commit()
        p = mock.patch.object(backend.scheduler, 'add_job'); self.add = p.start(); self.addCleanup(p.stop)

    def when(self):
        return self.add.call_args.kwargs['next_run_time'] - datetime.now(timezone.utc)

    def test_looking_for_videos_after_many_restarts(self):
        clockwork.done(self.conn, 'chk', datetime.now(timezone.utc) - 15 * HOUR)
        backend.reschedule(300)
        self.assertLess(self.when(), timedelta(minutes=5))
        clockwork.done(self.conn, 'chk', datetime.now(timezone.utc) - 4 * HOUR)
        backend.reschedule(300)
        self.assertAlmostEqual(self.when() / HOUR, 1, delta=.05)

    def test_the_first_start_goes_by_the_channels(self):
        self.conn.execute("INSERT INTO channels (id, last_checked) VALUES ('UCa', ?), ('UCb', ?), ('UCc', '')", ((datetime.now(timezone.utc) - 9 * HOUR).isoformat(), (datetime.now(timezone.utc) - 15 * HOUR).isoformat())); self.conn.commit()
        backend.reschedule(300)
        self.assertLess(self.when(), timedelta(minutes=5))

    def test_only_a_look_at_everything_counts(self):
        with mock.patch.object(backend.following, 'to_check', return_value=[]):
            for one in ({'channel_id': 'UCa'}, {'of': 1}, {'retry_ids': ['UCa'], 'retry_attempt': 1}):
                backend.check_for_new_videos(**one)
                self.assertIsNone(clockwork.last(self.conn, 'chk'), one)
            backend.check_for_new_videos()
        self.assertLess(datetime.now(timezone.utc) - clockwork.last(self.conn, 'chk'), timedelta(seconds=9))

    def test_a_look_that_was_cut_off_does_not_count(self):
        with mock.patch.object(backend.following, 'to_check', side_effect=RuntimeError('planted')), self.assertRaises(RuntimeError):
            backend.check_for_new_videos()
        self.assertIsNone(clockwork.last(self.conn, 'chk'))

    def test_what_happens_once_a_day_or_week(self):
        went = []
        clockwork.done(self.conn, 'tidy', datetime.now(timezone.utc) - 30 * HOUR)
        backend._every('tidy', lambda: went.append(1), days=1)
        self.assertLess(self.when(), timedelta(minutes=30))
        self.add.call_args.args[0]()
        self.assertEqual(went, [1])
        backend._every('tidy', lambda: went.append(1), days=1)
        self.assertAlmostEqual(self.when() / HOUR, 24, delta=.05)

    def test_the_server_starts_all_of_them_that_way(self):
        """Nothing that waits half a day or longer may begin to count when the server starts."""
        source = open(backend.__file__).read()
        start = source[source.index("if __name__ == '__main__':"):]
        self.assertNotRegex(start, r"add_job\([^\n]*'interval', (days|weeks|hours=[2-9])(?![^\n]*\n?[^\n]*next_run_time)")


if __name__ == '__main__':
    unittest.main()
