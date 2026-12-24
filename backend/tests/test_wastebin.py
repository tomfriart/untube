import threading
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import downloads
import kit
import library
import wastebin
from test_library import ME, NOOR, Lists, facts, stub

backend = kit.backend
nobody = lambda vid: False  # noqa: E731    nobody uses it


def later(**time):
    return datetime.now(timezone.utc) + timedelta(**time)


class Binned(Lists):
    def setUp(self):
        super().setUp()
        self.root = backend.DOWNLOADS_DIR
        for folder in (backend.STORYBOARD_DIR, backend.THUMBS_DIR):
            folder.mkdir(parents=True, exist_ok=True)
        self.files = wastebin.Files(self.root, backend.STORYBOARD_DIR, backend.THUMBS_DIR)

    def sweep(self, days=0, in_use=nobody, now=None):
        return wastebin.sweep(self.conn, self.files, days=days, in_use=in_use, now=now)

    def binned(self, *vids, **more):
        """Videos of mine that I deleted."""
        for vid in vids:
            kit.video(self.conn, vid, ME, **more)
        library.remove(self.conn, ME, vids)
        library.settle(self.conn)

    def on_disk(self):
        return sorted(str(p.relative_to(self.root)) for p in self.root.rglob('*'))

    def left(self):
        return [r[0] for r in self.conn.execute('SELECT video FROM leftovers')]


class BinTests(Binned):
    def test_days(self):
        self.binned('v')
        self.assertEqual(self.sweep(7, now=later(days=6, hours=23)), [])
        self.assertEqual((self.file(), self.on_disk()), (('Channel A/v.mp4', True), ['Channel A', 'Channel A/v.mp4']))
        self.assertEqual(self.sweep(7, now=later(days=7)), ['v'])
        self.assertEqual((self.file(), self.on_disk(), self.left(), self.line()), (('', False), [], [], 'removed'))
        self.binned('w')
        self.assertEqual(self.sweep(0), ['w'])  # off: at once
        self.assertEqual(self.on_disk(), [])

    def test_what_someone_keeps_stays(self):
        kit.video(self.conn, 'v', NOOR, 'rejected')
        self.binned('v')
        self.assertEqual((self.sweep(), self.on_disk()), ([], ['Channel A', 'Channel A/v.mp4']))

    def test_in_use_is_left_alone(self):
        self.binned('v', 'w')
        self.assertEqual(self.sweep(in_use=lambda vid: vid == 'v'), ['w'])
        self.assertEqual(self.sweep(), ['v'])

    def test_everything_of_the_video_goes(self):
        kit.video(self.conn, 'neighbour', ME)
        for name in ('v.en.vtt', 'v.nl.vtt', 'v.vtt', 'v2.vtt', 'neighbour.en.vtt'):
            (self.root / 'Channel A' / name).write_text('x')
        for name in ('v.jpg', 'v.json', 'neighbour.jpg'):
            (backend.STORYBOARD_DIR / name).write_text('x')
        self.binned('v', subtitle_path='Channel A/v.en.vtt')
        for name in ('v', 'neighbour'):
            (backend.THUMBS_DIR / f'{name}.jpg').write_text('x')
        self.sweep()
        self.assertEqual(self.on_disk(), ['Channel A', 'Channel A/neighbour.en.vtt', 'Channel A/neighbour.mp4', 'Channel A/v2.vtt'])
        self.assertEqual([p.name for p in backend.STORYBOARD_DIR.iterdir()], ['neighbour.jpg'])
        self.assertEqual(len(list(backend.THUMBS_DIR.iterdir())), 2)  # the grey card has its picture
        library.forget(self.conn, ME, 'v')
        for vid in library.settle(self.conn):
            self.files.forget(vid)
        self.assertEqual([p.name for p in backend.THUMBS_DIR.iterdir()], ['neighbour.jpg'])

    def test_the_picture_goes_when_nobody_has_a_grey_card(self):
        kit.video(self.conn, 'v', ME)
        (backend.THUMBS_DIR / 'v.jpg').write_text('x')
        library.leave(self.conn, ME, 'UCa', keep=False); library.settle(self.conn)
        self.assertEqual(self.sweep(), ['v'])
        self.assertEqual((self.file(), self.on_disk(), list(backend.THUMBS_DIR.iterdir())), (None, [], []))

    def test_oldest_first_when_space_is_needed(self):
        for n, vid in enumerate(('new', 'older', 'oldest')):
            self.binned(vid)
            (self.root / f'Channel A/{vid}.mp4').write_bytes(b'x' * 1000)
            self.conn.execute('UPDATE videos SET bin_since = ? WHERE id = ?', (kit.ago(hours=n + 1), vid)); self.conn.commit()
        kit.video(self.conn, 'kept', ME)
        free = lambda need, in_use=nobody: wastebin.free_up(self.conn, self.files, need, in_use=in_use)  # noqa: E731
        self.assertEqual(free(0), 0)
        self.assertEqual((free(1), self.on_disk()), (1000, ['Channel A', 'Channel A/kept.mp4', 'Channel A/new.mp4', 'Channel A/older.mp4']))
        self.assertEqual(free(5000, lambda vid: vid == 'older'), 1000)
        self.assertEqual((free(5000), self.on_disk()), (1000, ['Channel A', 'Channel A/kept.mp4']))
        self.assertEqual(free(5000), 0)

    def test_only_paths_inside_the_downloads_folder(self):
        outside = self.root.parent / 'mine.txt'
        for n, path in enumerate(('../mine.txt', str(outside), 'Channel A/../../mine.txt')):
            outside.write_text('x')
            self.conn.execute('INSERT INTO videos (id, file_path, subtitle_path) VALUES (?,?,?)', (f'odd{n}', path, path)); self.conn.commit()
            library.settle(self.conn)
            self.sweep()
            self.assertEqual((outside.exists(), self.file(f'odd{n}'), self.left()), (True, None, []))

    def test_a_restart_while_it_empties(self):
        for again in (None, 'Channel A/v.mp4', 'Channel A/other.mp4'):
            with self.subTest(again=again):
                self.binned('v')
                with mock.patch.object(wastebin.Files, 'delete', side_effect=KeyboardInterrupt), self.assertRaises(KeyboardInterrupt):
                    self.sweep()
                self.assertEqual((self.file(), self.left(), 'Channel A/v.mp4' in self.on_disk()), (('', False), ['v'], True))
                if again:
                    downloads.want(self.conn, ME, stub('v'), 'UCa', 10)
                    (self.root / again).write_bytes(b'new')
                    downloads.arrive(self.conn, facts('v', file_path=again))
                self.assertEqual(wastebin.finish(self.conn, self.files), int(again != 'Channel A/v.mp4'))
                self.assertEqual((self.on_disk(), self.left()), (['Channel A', again] if again else [], []))
                self.conn.execute('DELETE FROM library'); self.conn.commit(); library.settle(self.conn); self.sweep()

    def test_a_file_that_can_not_be_deleted_is_tried_again(self):
        self.binned('v')
        with mock.patch.object(wastebin.Path, 'unlink', side_effect=PermissionError('no')), self.assertLogs('wastebin', 'WARNING'):
            self.assertEqual(self.sweep(), ['v'])
        self.assertEqual((self.left(), len(self.on_disk())), (['v'], 2))
        self.assertEqual(self.sweep(), [])
        self.assertEqual((self.left(), self.on_disk()), ([], []))

    def test_what_is_left_of_a_video_that_downloads_waits(self):
        self.binned('v')
        with mock.patch.object(wastebin.Files, 'delete', return_value=False):
            self.sweep()
        downloads.want(self.conn, ME, stub('v'), 'UCa', 10); downloads.take(self.conn)
        self.assertEqual((wastebin.finish(self.conn, self.files), len(self.on_disk())), (0, 2))  # the worker may write there already
        self.assertEqual((wastebin.finish(self.conn, self.files, 'v'), self.on_disk()), (1, []))  # the worker itself, before it starts


class LookInsideTests(Binned):
    def test_what_is_inside(self):
        self.assertEqual(wastebin.inside(self.conn, 7), [])
        self.binned('v', size=70); self.binned('w', size=8)
        self.conn.execute("UPDATE videos SET bin_since = '2026-12-20T10:00:00+00:00' WHERE id = 'w'"); self.conn.commit()
        kit.video(self.conn, 'kept', NOOR)
        first, second = wastebin.inside(self.conn, 7)
        self.assertEqual(first, {'id': 'w', 'title': 'Video w', 'channel': 'Channel A', 'size': 8, 'goes': '2026-12-27T10:00:00+00:00'})
        self.assertEqual((second['id'], kit.age(second['goes']) < -6.9 * 86400), ('v', True))

    def test_deleting_now(self):
        self.binned('v', 'w', 'x', 'watched'); kit.video(self.conn, 'kept', NOOR)
        busy = lambda vid: vid == 'watched'  # noqa: E731
        self.assertEqual(wastebin.empty(self.conn, self.files, ['v', 'kept', 'nothing'], in_use=busy), ['v'])
        self.assertEqual((self.file('v')[0], self.file('kept')[0], self.file('w')[0]), ('', 'Channel A/kept.mp4', 'Channel A/w.mp4'))
        self.assertEqual(wastebin.empty(self.conn, self.files, [], in_use=busy), [])  # none is not all
        self.assertEqual(sorted(wastebin.empty(self.conn, self.files, in_use=busy)), ['w', 'x'])
        self.assertEqual(self.on_disk(), ['Channel A', 'Channel A/kept.mp4', 'Channel A/watched.mp4'])


class AtTheSameMomentTests(Binned):
    def test_taking_and_emptying_at_the_same_moment(self):
        """Whoever takes it has it with its file, or hears that it is gone. Never a video without a file, and nothing is downloaded."""
        outcomes, start, errors, took = {True: 0, False: 0}, threading.Barrier(2), [], []

        def takes():
            try:
                for n in range(200):
                    start.wait(20)
                    threading.Event().wait(n % 5 / 1000)
                    took.append(downloads.take_out(backend._get_conn(), NOOR, 'v'))
                    start.wait(20)
            except Exception as e:
                errors.append(e); start.abort()
            finally:
                backend._get_conn().close(); backend._local.conn = None

        other = threading.Thread(target=takes)
        other.start()
        for n in range(200):
            self.binned('v')
            start.wait(20)
            wastebin.empty(self.conn, self.files, in_use=lambda vid: threading.Event().wait(n % 4 / 1000) or False)
            start.wait(20)
            outcomes[took[-1]] += 1
            self.assertEqual((self.line('v', NOOR), self.file()[0] != '', self.on_disk() != [], self.waits()), ('active', True, True, []) if took[-1] else (None, False, False, []))
            self.conn.execute('DELETE FROM library'); self.conn.commit(); library.settle(self.conn); self.sweep()
        other.join()
        self.assertEqual(errors, [])
        self.assertGreater(min(outcomes.values()), 10, outcomes)

    def test_wanting_and_emptying_at_the_same_moment(self):
        outcomes = {'active': 0, 'wanted': 0}
        start = threading.Barrier(2)
        errors = []

        def wants():
            try:
                for n in range(300):
                    start.wait(20)
                    threading.Event().wait(n % 5 / 1000)
                    downloads.want(backend._get_conn(), ME, stub('v'), 'UCa', 10)
                    start.wait(20)
            except Exception as e:
                errors.append(e); start.abort()
            finally:
                backend._get_conn().close(); backend._local.conn = None

        other = threading.Thread(target=wants)
        other.start()
        for n in range(300):
            self.binned('v')
            start.wait(20)
            # Asked between looking what is in the bin and taking it out: the moment it goes wrong, if it does.
            self.sweep(in_use=lambda vid: threading.Event().wait(n % 4 / 1000) or False)
            start.wait(20)
            state, there = self.line(), self.on_disk() != []
            outcomes[state] += 1
            self.assertEqual((there, self.file()[0] != '', self.waits()), (True, True, []) if state == 'active' else (False, False, ['v']))
            downloads.cancel(self.conn, ME, 'v')
            self.conn.execute('DELETE FROM library'); self.conn.commit(); library.settle(self.conn); self.sweep()
        other.join()
        self.assertEqual(errors, [])
        self.assertGreater(min(outcomes.values()), 10, outcomes)  # both have happened


if __name__ == '__main__':
    unittest.main()
