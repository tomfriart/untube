import threading
import time
import unittest
from datetime import datetime, timedelta
from unittest import mock

import downloads
import following
import kit
import library
import people

backend = kit.backend


def video(vid, **more):
    return {'id': vid, 'title': f'Video {vid}', 'duration': 300, 'thumbnail': 't.jpg', 'url': f'https://youtu.be/{vid}', **more}


class Listed(unittest.TestCase):
    """Starts with an empty library in which person 1 follows the channel UCa."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        kit.follow({'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a'})
        following.singles(self.conn, 1)

    def add(self, *vids, cid='UCa', priority=0):
        for v in vids:
            downloads.want(self.conn, 1, video(v), cid, priority)

    def taken(self):
        """Takes until nothing is left."""
        return [job['video_id'] for job in iter(lambda: downloads.take(self.conn), None)]

    def row(self, vid):
        return next((r for r in downloads.rows(self.conn) if r['video_id'] == vid), None)

    def make_due(self, vid):
        self.conn.execute('UPDATE downloads SET next_attempt = ? WHERE video_id = ?', (kit.ago(seconds=1), vid)); self.conn.commit()

    def skipped(self):
        return {r[0]: r[1] for r in self.conn.execute('SELECT video_id, reason FROM skipped_ids')}


class WaitingListTests(Listed):
    def test_by_hand_first_then_oldest(self):
        self.add('old', 'older'); self.add('mine', priority=10); self.add('new'); self.add('mine2', priority=10)
        self.assertTrue(downloads.prioritise(self.conn, 1, 'new', 100)); self.assertFalse(downloads.prioritise(self.conn, 1, 'nobodyknows', 1))
        self.assertEqual(self.taken(), ['new', 'mine', 'mine2', 'old', 'older'])
        self.assertEqual({r['state'] for r in downloads.rows(self.conn)}, {'downloading'})

    def test_one_that_is_still_stopping_waits(self):
        self.add('again', 'next')
        self.assertEqual([downloads.take(self.conn, busy=['again'])['video_id'], downloads.take(self.conn, busy=['again']), downloads.take(self.conn)['video_id']], ['next', None, 'again'])

    def test_a_row_knows_what_to_download(self):
        self.add('v')
        job = downloads.take(self.conn)
        self.assertEqual({k: job[k] for k in ('video_id', 'channel_id', 'url', 'title', 'duration', 'thumbnail', 'attempts', 'last_error', 'state', 'priority', 'channel_name')},
                         {'video_id': 'v', 'channel_id': 'UCa', 'url': 'https://youtu.be/v', 'title': 'Video v', 'duration': 300, 'thumbnail': 't.jpg', 'attempts': 0, 'last_error': '',
                          'state': 'downloading', 'priority': 0, 'channel_name': 'Channel A'})
        self.assertAlmostEqual(kit.age(job['started_at']), 0, delta=5)
        downloads.want(self.conn, 1, {'id': 'bare'}, 'UCa')
        self.assertEqual(self.row('bare')['url'], 'https://www.youtube.com/watch?v=bare')

    def test_added_twice(self):
        self.add('v', cid='uncategorized', priority=10); self.add('v')
        self.assertEqual((self.row('v')['priority'], self.row('v')['channel_id']), (10, 'UCa'))  # the real channel
        self.add('v', cid='uncategorized')
        self.assertEqual(self.row('v')['channel_id'], 'UCa')
        downloads.put_off(self.conn, 'v', 'HTTP Error 429')
        self.add('v'); self.assertEqual(self.taken(), [])  # a check does not hurry it
        self.add('v', priority=10); self.assertEqual(self.taken(), ['v'])  # by hand does
        self.add('v', priority=10); self.assertEqual(self.taken(), [])  # it runs already

    def test_waits_after_failures(self):
        self.add('v')
        for n, minutes in enumerate((30, 60, 120, 240, 480, 720), 1):
            downloads.take(self.conn)
            self.assertTrue(downloads.put_off(self.conn, 'v', f'error {n}'))
            r = self.row('v')
            self.assertEqual((r['state'], r['attempts'], r['last_error'], r['started_at']), ('queued', n, f'error {n}', ''))
            self.assertAlmostEqual(-kit.age(r['next_attempt']) / 60, minutes, delta=0.2)
            self.assertIsNone(downloads.take(self.conn))
            self.make_due('v')
        downloads.take(self.conn); before = self.row('v')
        self.assertFalse(downloads.put_off(self.conn, 'v', 'error 7'))
        self.assertEqual(self.row('v'), before)
        downloads.give_up(self.conn, 'v', 'error 7')
        self.assertEqual((downloads.rows(self.conn), self.skipped()), ([], {'v': 'error 7'}))
        self.assertTrue(downloads.put_off(self.conn, 'v', 'too late'))  # taken off the list meanwhile
        self.assertEqual(downloads.rows(self.conn), [])

    def test_not_counted_when_interrupted(self):
        self.add('v'); downloads.take(self.conn)
        self.assertTrue(downloads.put_off(self.conn, 'v', 'Interrupted by shutdown', count=False, seconds=60))
        self.assertEqual((self.row('v')['attempts'], self.row('v')['last_error']), (0, 'Interrupted by shutdown'))
        self.assertAlmostEqual(-kit.age(self.row('v')['next_attempt']), 60, delta=5)

    def test_hurry(self):
        self.add('a', 'b', 'c'); self.add('byhand', priority=10)
        for v in ('b', 'c'):
            downloads.put_off(self.conn, v, 'x')
        self.assertTrue(downloads.hurry(self.conn, 1, 'b')); self.assertTrue(downloads.hurry(self.conn, 1, 'c', again=True)); self.assertFalse(downloads.hurry(self.conn, 1, 'nobodyknows'))
        self.assertEqual([self.row(v)['attempts'] for v in 'bc'], [1, 0])
        self.assertEqual(self.taken(), ['b', 'c', 'byhand', 'a'])
        for v in 'ab':
            downloads.put_off(self.conn, v, 'x')
        self.assertEqual(downloads.retry_all(self.conn, 1), 2)  # not those that run
        self.assertEqual([(self.row(v)['state'], self.row(v)['attempts']) for v in 'abc'], [('queued', 0), ('queued', 0), ('downloading', 0)])

    def test_eight_threads_take_200_rows_once_each(self):
        self.add(*[f'v{n}' for n in range(200)])
        got, start = [], threading.Barrier(8)

        def work():
            conn = backend._get_conn(); start.wait()
            got.extend(iter(lambda: (downloads.take(conn) or {}).get('video_id'), None))
            conn.close()
        threads = [threading.Thread(target=work) for _ in range(8)]
        for t in threads: t.start()
        for t in threads: t.join()
        self.assertEqual(sorted(got), sorted(f'v{n}' for n in range(200)))

    def test_after_a_restart_running_ones_wait_again(self):
        self.add('a', 'b', 'c'); downloads.put_off(self.conn, 'b', 'HTTP Error 429'); self.make_due('b')
        downloads.take(self.conn); downloads.take(self.conn)
        backend.init_db()
        self.assertEqual([(r['video_id'], r['state'], r['attempts'], r['last_error']) for r in downloads.rows(self.conn)],
                         [('c', 'queued', 0, ''), ('a', 'queued', 0, 'Interrupted by restart'), ('b', 'queued', 1, 'HTTP Error 429')])
        self.assertEqual(self.taken(), ['a', 'b', 'c'])

    def test_the_rest_of_a_paused_channel_waits_but_not_by_hand(self):
        noor = people.add(self.conn, 'Noor')
        self.add('a', 'b'); kit.change_channel('UCa', {'enabled': False}); self.add('c', priority=10)
        self.assertEqual(self.taken(), ['c'])
        following.follow(self.conn, noor, {'id': 'UCa'})
        self.assertEqual(self.taken(), [])
        downloads.want(self.conn, noor, video('b'), 'UCa')  # on for somebody who wants it
        self.assertEqual(self.taken(), ['b'])
        downloads.want(self.conn, noor, video('d'), 'UCa'); following.record(self.conn, 'UCa', 'gone', pause_after=1)
        self.assertEqual(self.taken(), [])


class WorkersTests(unittest.TestCase):
    def setUp(self):
        self.lock, self.left, self.running, self.most, self.done = threading.Lock(), [], 0, 0, []
        self.go = threading.Event()
        self.workers = downloads.Workers(self.take, self.work)
        self.addCleanup(self.workers.stop, 5); self.addCleanup(self.go.set)

    def take(self):
        with self.lock:
            return {'video_id': self.left.pop(0)} if self.left else None

    def work(self, job):
        with self.lock:
            self.running += 1; self.most = max(self.most, self.running)
        self.go.wait(5)
        with self.lock:
            self.running -= 1; self.done.append(job['video_id'])
        if job['video_id'] == 'bad':
            raise RuntimeError('on purpose')

    def until(self, true, seconds=5):
        end = time.monotonic() + seconds
        while not true() and time.monotonic() < end:
            time.sleep(0.002)
        self.assertTrue(true())

    def test_three_workers_then_one(self):
        self.left = [f'v{n}' for n in range(12)]
        self.workers.resize(3); self.until(lambda: self.running == 3)
        time.sleep(0.05); self.assertEqual(self.running, 3)
        self.workers.resize(1); self.most = 0
        self.go.set(); self.until(lambda: len(self.done) == 12)
        self.assertLessEqual(self.most, 1)  # none beside those that ran already
        self.go.clear(); self.left = list('abcd'); self.most = 0
        self.workers.resize(2); self.until(lambda: self.running == 2)
        time.sleep(0.05); self.assertEqual((self.running, self.most), (2, 2))

    def test_an_error_does_not_stop_a_worker(self):
        self.go.set(); self.left = ['bad', 'a', 'bad', 'b']
        with self.assertLogs(level='ERROR'):
            self.workers.resize(1); self.until(lambda: len(self.done) == 4)
        self.assertEqual(self.done, ['bad', 'a', 'bad', 'b'])

    def test_wakes_when_called_and_looks_by_itself(self):
        self.go.set(); self.workers.resize(2); time.sleep(0.05)
        self.left = ['a']; time.sleep(0.05); self.assertEqual(self.done, [])
        self.workers.wake(); self.until(lambda: self.done == ['a'])
        with mock.patch.object(downloads, 'LOOK_EVERY', 0.02):
            self.workers.wake(); time.sleep(0.05); self.left = ['b']
            self.until(lambda: self.done == ['a', 'b'])

    def test_stop_waits_for_what_runs(self):
        self.left = ['a', 'b']; self.workers.resize(1); self.until(lambda: self.running == 1)
        self.assertFalse(self.workers.stop(0.05))
        self.go.set(); self.assertTrue(self.workers.stop(5))
        self.workers.resize(3); time.sleep(0.05)
        self.assertEqual((self.done, self.left), (['a'], ['b']))  # nothing starts any more


class ServerTests(Listed):
    """The waiting list as the server uses it."""

    def setUp(self):
        super().setUp()
        self.client = backend.app.test_client()
        self.wake = self.enter(mock.patch.object(backend, '_wake'))
        self.free = self.enter(mock.patch.object(backend, '_free_gb', return_value=100.0))
        self.addCleanup(backend.active_downloads.clear); self.addCleanup(backend.cancelled_downloads.clear)

    def enter(self, patch):
        self.addCleanup(patch.stop)
        return patch.start()

    def settings(self, **more):
        kit.save_settings({**kit.settings(), **more})

    def ask(self, method, path, **kw):
        return self.client.open('/api' + path, method=method, headers=kit.KEY, **kw)

    def going(self):
        return [(d['id'], d['status']) for d in self.ask('GET', '/changes').get_json()['downloads']]

    def queue(self):
        return [(r['video_id'], r['waiting_reason']) for r in self.ask('GET', '/downloads/queue').get_json()['queue']]

    def test_waits_while_paused_quiet_or_full(self):
        self.add('a')
        self.settings(quiet_hours_start='00:00', quiet_hours_end='23:59')
        for reason, off, on in (('Downloads paused', {'downloads_paused': True}, {'downloads_paused': False}), ('Quiet hours', {'quiet_hours_enabled': True}, {'quiet_hours_enabled': False}),
                                ('Low disk space', {'min_free_gb': 200}, {'min_free_gb': 0})):
            with self.subTest(reason):
                before = self.row('a')
                self.settings(**off)
                self.assertIsNone(backend._next_download())
                self.assertEqual((self.going(), self.queue(), self.row('a')), ([], [('a', reason)], before))  # nothing is put off
                self.wake.reset_mock(); self.settings(**on)
                self.wake.assert_called()
                self.assertEqual((self.going(), self.queue()), ([('a', 'queued')], []))
        self.assertEqual(backend._next_download()['video_id'], 'a')
        self.assertEqual((self.going(), self.queue()), ([('a', 'starting')], [('a', 'Downloading now')]))

    def test_a_full_disk_says_so_once(self):
        self.settings(min_free_gb=200)
        said = lambda: [r['message'] for r in self.ask('GET', '/activity').get_json() if r['level'] == 'warning']  # noqa: E731
        with mock.patch.object(backend.messages, 'disk_low') as told:
            backend._next_download(); self.assertEqual(said(), [])  # nothing wants to be downloaded
            self.add('a', 'b', 'c')
            for _ in range(5): backend._next_download()
            self.assertEqual(said(), ['Downloads wait: only 100.0 GB free (minimum 200 GB)'])
            told.assert_called_once_with(mock.ANY, 100.0, 200.0)
            self.free.return_value = 300.0; self.assertTrue(backend._next_download())
            self.free.return_value = 10.0; backend._next_download()
            self.assertEqual(len(said()), 2)

    def test_what_is_shown_where(self):
        self.add('failed', 'running', 'new'); self.add('byhand', priority=10); self.add('off', cid='UCoff')
        kit.follow({'id': 'UCoff', 'name': 'Off', 'enabled': False})
        downloads.put_off(self.conn, 'failed', 'HTTP Error 429')
        downloads.hurry(self.conn, 1, 'running'); backend._next_download()
        self.assertEqual(self.going(), [('running', 'starting'), ('byhand', 'queued'), ('new', 'queued')])
        at = datetime.now().astimezone() + timedelta(minutes=30)
        self.assertEqual(self.queue(), [('running', 'Downloading now'), ('off', 'Channel paused'), ('failed', f'Retry at {at:%H:%M}')])
        shown = self.ask('GET', '/changes').get_json()['downloads'][2]
        self.assertEqual(shown, {'id': 'new', 'title': 'Video new', 'channel_name': 'Channel A', 'channel_id': 'UCa', 'thumbnail': 't.jpg', 'duration': 300, 'upload_date': '', 'view_count': 0,
                                 'progress': 0, 'status': 'queued', 'speed': 0, 'eta': 0, 'downloaded_bytes': 0, 'total_bytes': 0})
        status = self.ask('GET', '/status').get_json()['downloads']
        self.assertEqual((status['active'], status['queue'], [d['id'] for d in status['active_items']]), (3, 2, ['running', 'byhand', 'new']))

    def test_cancel_before_it_starts(self):
        self.add('a', 'b', 'c', 'd'); downloads.put_off(self.conn, 'd', 'x'); backend._next_download()
        self.assertEqual(self.ask('POST', '/downloads/b/cancel').status_code, 200)
        self.assertEqual((self.going(), self.row('b')), ([('a', 'starting'), ('c', 'queued')], None))
        self.assertEqual([self.ask('POST', f'/downloads/{v}/cancel').status_code for v in ('b', 'd', 'nobodyknows')], [404] * 3)
        self.ask('POST', '/downloads/cancel-all')
        self.assertEqual(self.going(), [('a', 'cancelling')])
        self.assertTrue(backend.is_cancelled('a'))
        self.assertEqual([r['video_id'] for r in downloads.rows(self.conn)], ['d'])
        self.assertEqual(self.skipped(), {})

    def test_asked_for_again_while_it_is_still_stopping(self):
        self.add('a'); backend._next_download(); self.ask('POST', '/downloads/cancel-all')
        self.add('a')
        self.assertIsNone(backend._next_download())
        backend.remove_dl('a')
        self.assertEqual(backend._next_download()['video_id'], 'a')
        self.assertFalse(backend.is_cancelled('a'))

    def test_off_the_list_while_it_runs_stops_it(self):
        self.add('a'); backend._next_download()
        self.ask('DELETE', '/downloads/queue/a')
        self.assertTrue(backend.is_cancelled('a'))

    def fails(self, error):
        ydl = mock.MagicMock()
        ydl.return_value.__enter__.return_value.download.side_effect = backend.yt_dlp.utils.DownloadError(error)
        with mock.patch.object(backend.yt_dlp, 'YoutubeDL', ydl), mock.patch.object(backend.time, 'sleep'):
            backend._download(backend._next_download())

    def test_a_deleted_video_that_fails_is_tried_again(self):
        kit.video(self.conn, 'gone', state='removed', file=False, title='Gone', channel_id='UCa')
        card = lambda: [(v['id'], v['ghost']) for v in self.ask('GET', '/feed').get_json()['videos']]  # noqa: E731
        self.assertEqual(self.ask('POST', '/videos/gone/restore').get_json(), {'ok': True})
        self.assertEqual((self.going(), kit.state('gone'), card()), ([('gone', 'queued')], 'wanted', [('gone', True)]))
        self.assertEqual(self.ask('POST', '/videos/gone/restore').get_json(), {'ok': True, 'already_queued': True})
        for n in range(1, 7):
            self.fails('HTTP Error 429'); self.assertEqual((self.row('gone')['attempts'], self.going()), (n, [])); self.make_due('gone')
        self.fails('HTTP Error 429')  # the last try
        self.assertEqual((downloads.rows(self.conn), kit.state('gone'), card(), list(self.skipped())), ([], 'removed', [('gone', True)], ['gone']))
        self.assertIn("Gave up on 'Gone' after 6 attempts", [r['message'] for r in self.ask('GET', '/activity').get_json()])
        self.ask('POST', '/videos/gone/restore'); self.ask('POST', '/downloads/gone/cancel')
        self.assertEqual((downloads.rows(self.conn), kit.state('gone'), card()), ([], 'removed', [('gone', True)]))

    def test_given_up_says_of_which_channel(self):
        self.add('a')
        for _ in range(downloads.TRIES + 1): self.fails('HTTP Error 429'); self.make_due('a')
        self.assertEqual([(r['video_id'], r['channel_id']) for r in self.ask('GET', '/skipped/details').get_json()], [('a', 'UCa')])

    def test_a_single_video_may_be_a_short(self):
        made = kit.youtube(self, {'single': {'duration': 50}, 'ofchannel': {'duration': 50}})
        self.add('single', cid='uncategorized', priority=10); self.add('ofchannel')
        self.fails('HTTP Error 429'); self.make_due('single')  # and still may after a failure
        for _ in range(2): backend._download(backend._next_download())
        self.assertEqual([vid for vid, _ in made], ['single'])
        self.assertEqual((kit.state('single'), kit.skipped()['ofchannel']['reason']), ('active', 'a Short'))

    def test_a_short_that_somebody_ticked_comes(self):
        """Shorts are shown when one browses a channel, also when a check skips them."""
        kit.youtube(self, {'ticked': {'duration': 50}}); self.add('ticked', priority=downloads.BY_HAND); backend._download(backend._next_download()); self.assertEqual(kit.state('ticked'), 'active')

    def test_it_is_known_what_is_for_18_and_over(self):
        kit.youtube(self, {'grown': {'age_limit': 18}, 'young': {'age_limit': 16}, 'all': {'age_limit': None}})
        for vid in ('grown', 'young', 'all'):
            self.add(vid)
            backend._download(backend._next_download())
        self.assertEqual({vid: library.facts(self.conn, vid)['adult'] for vid in ('grown', 'young', 'all')}, {'grown': 1, 'young': 0, 'all': 0})

    def test_what_is_there_is_not_downloaded_again(self):
        kit.video(self.conn, 'there', None)
        self.add('there', 'nochannel', priority=1); self.conn.execute("UPDATE library SET channel = 'UCgone' WHERE video = 'nochannel'"); self.conn.commit()
        self.assertEqual((kit.state('there'), [r['video_id'] for r in downloads.rows(self.conn)]), ('active', ['nochannel']))
        with mock.patch.object(backend.yt_dlp, 'YoutubeDL') as ydl:
            backend._download(backend._next_download())
        ydl.assert_not_called()
        self.assertEqual((downloads.rows(self.conn), self.skipped(), backend.active_downloads), ([], {}, {}))

    def test_an_error_nobody_thought_of_is_tried_again(self):
        self.add('a')
        with mock.patch.object(backend, '_rate_limit', side_effect=OSError('No space left on device')):
            backend._download(backend._next_download())
        self.assertEqual((self.row('a')['state'], self.row('a')['attempts'], self.row('a')['last_error'], backend.active_downloads), ('queued', 1, 'No space left on device', {}))

    def test_a_download_whose_end_could_not_be_written_down_is_tried_again(self):
        self.add('a', 'b')
        locked = backend.sqlite3.OperationalError('database is locked')
        for n in range(1, downloads.TRIES + 1):
            with mock.patch.object(downloads, 'put_off', side_effect=locked), mock.patch.object(backend, '_rate_limit', side_effect=OSError('No space left on device')):
                with self.assertRaises(backend.sqlite3.OperationalError): backend._download(backend._next_download())
            self.assertEqual((self.row('a')['state'], 'a' in backend.active_downloads), ('downloading', False))
            if n == 1:
                self.assertEqual(backend._next_download()['video_id'], 'b')  # which is busy from here on
            else:
                self.assertIsNone(backend._next_download())
            self.assertEqual((self.row('a')['state'], self.row('a')['attempts'], self.row('b')['state']), ('queued', n, 'downloading'))
            self.assertTrue(downloads.hurry(self.conn, 1, 'a'))
        with mock.patch.object(downloads, 'give_up', side_effect=locked), mock.patch.object(backend, '_rate_limit', side_effect=OSError('No space left on device')):
            with self.assertRaises(backend.sqlite3.OperationalError): backend._download(backend._next_download())
        backend._next_download()
        self.assertEqual((self.row('a'), list(self.skipped())), (None, ['a']))  # not for ever

    def test_an_error_before_the_channel_is_known(self):
        self.add('a')
        for _ in range(downloads.TRIES + 1):
            with mock.patch.object(downloads, 'takers', side_effect=backend.sqlite3.OperationalError('disk I/O error')):
                backend._download(backend._next_download())
            self.make_due('a')
        self.assertEqual([(r['video_id'], r['channel_id'], r['reason']) for r in self.ask('GET', '/skipped/details').get_json()], [('a', 'UCa', 'disk I/O error')])

    def test_a_half_of_an_earlier_try_is_not_the_video(self):
        """It was cut short, and this time YouTube gave other formats: then yt-dlp leaves that half where it is. It has no sound."""
        folder = backend.DOWNLOADS_DIR / 'Channel A'
        for n, half in enumerate(('f137', 'f399-drc', 'temp', 'f140')):
            vid = f'half{n}'; left = []

            def during(v, half=half, left=left):
                where = next(d for d in [*folder.rglob('*'), folder] if d.is_dir() and not any(x.is_dir() for x in d.iterdir())); left.append(where / f'A first [{v}].{half}.mp4'); left[0].write_bytes(b'half')
            with self.subTest(half):
                kit.youtube(self, during=during); self.add(vid); backend._download(downloads.take(self.conn))
                self.assertTrue(left[0].exists()); self.assertTrue(library.facts(self.conn, vid)['file_path'].endswith(f'[{vid}].mp4'), library.facts(self.conn, vid)['file_path'])

    def test_nothing_starts_while_a_backup_is_put_back(self):
        self.add('a')
        with mock.patch.object(backend, '_validate_backup_db', side_effect=lambda _: self.assertIsNone(backend._next_download()) or 'no good'), mock.patch.object(backend.Path, 'exists', return_value=True):
            self.assertEqual(self.ask('POST', '/backups/restore', json={'name': 'db-x.sqlite'}).status_code, 400)
        self.assertTrue(backend._next_download())


if __name__ == '__main__':
    unittest.main()
