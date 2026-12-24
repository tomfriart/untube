import json
import logging
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from unittest import mock

import kit
import move7
import schema

backend, LOG = kit.backend, logging.getLogger('test')


class MoveTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix='untube-move-'))
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)
        self.db, self.backups, self.json = self.dir / 'db.sqlite', self.dir / 'backups', self.dir / 'db.json'

    def run_it(self):
        return move7.run(self.db, self.backups, self.json, LOG)

    def names(self):
        return sorted(p.name for p in self.backups.iterdir()) if self.backups.exists() else []

    def ask(self, sql):
        conn = sqlite3.connect(str(self.db))
        try:
            return conn.execute(sql).fetchall()
        finally:
            conn.close()

    def fails(self):
        with self.assertRaises(move7.MoveFailed) as e:
            self.run_it()
        return str(e.exception)

    def last_group(self, **changes):
        return mock.patch.object(move7, 'GROUPS', (*move7.GROUPS[:-1], replace(move7.GROUPS[-1], **changes)))

    def test_a_new_library_has_person_1(self):
        self.assertFalse(self.run_it())
        self.assertEqual(self.ask('PRAGMA user_version'), [(schema.VERSION,)])
        self.assertEqual(self.ask('SELECT id, name, role FROM people'), [(1, '', 'admin')])
        self.assertEqual(self.names(), [])

    def test_it_moves_once(self):
        kit.old_library(self.db)
        self.assertTrue(self.run_it())
        self.assertFalse(self.run_it())
        self.assertEqual(self.ask('PRAGMA user_version'), [(schema.VERSION,)])
        self.assertEqual(self.ask('SELECT id, role FROM people'), [(1, 'admin')])
        self.assertRegex(' '.join(self.names()), rf'^db-\d{{8}}-\d{{6}}-before-v{schema.VERSION}\.sqlite$')

    def test_a_moved_library_is_made_of_the_same_as_a_new_one(self):
        kit.old_library(self.db); self.run_it()
        new = self.dir / 'new.sqlite'
        move7.run(new, self.backups, self.json, LOG)
        self.assertEqual(kit.contents(self.db)['made of'], kit.contents(new)['made of'])

    def test_what_someone_watched_goes_to_person_1(self):
        before = kit.contents(kit.old_library(self.db)); self.run_it()
        self.assertEqual(self.ask('SELECT person, video_id, time FROM watch_progress ORDER BY video_id'), [(1, 'removed-for-good', 10.0), (1, 'there', 61.5), (1, 'there2', 599.0)])
        self.assertEqual(self.ask('SELECT person, COUNT(*) FROM seen_videos'), [(1, len(before['seen_videos']))])
        self.assertEqual(self.ask('SELECT person, video_id, bucket FROM watch_later'), [(1, 'there3', 'tonight')])
        self.assertEqual(self.ask('SELECT person, SUM(seconds_watched) FROM watch_stats'), [(1, 1260)])

    def test_move_splits_channels(self):
        kit.old_library(self.db); self.run_it()
        self.assertEqual(self.ask('SELECT person, channel, enabled, notify FROM subscriptions ORDER BY n'),
                         [(1, 'UCall', 1, 1), (1, 'UCnew', 1, 0), (1, 'UCoff', 0, 0), (1, 'UCbad', 0, 0), (1, 'uncategorized', 0, 0)])
        self.assertEqual(self.ask("SELECT download_mode, quality, keep_last_n, playback_speed FROM subscriptions WHERE channel = 'UCall'"), [('all', '1080', 5, 1.0)])
        self.assertEqual(self.ask("SELECT auto_delete_days, playback_speed, max_storage_gb, max_video_duration FROM subscriptions WHERE channel = 'UCnew'"), [(30, 1.5, 2.5, 0)])
        self.assertEqual(self.ask('SELECT id, name, subscriber_count, error_count, last_error, rate_limit_kbps, paused FROM channels ORDER BY rowid')[::3],
                         [('UCall', 'Everything', 12, 0, '', 0, 0), ('UCbad', 'Paused by itself', None, 5, 'HTTP Error 404: Not Found', 500, 0)])

    def test_every_kind_of_video(self):
        kit.old_library(self.db)
        old = {r[0]: r[1:] for r in self.ask('SELECT id, downloaded_at, ghost_at, rejected_at, file_path FROM videos')}
        self.run_it()
        lines = {r[0]: r[1:] for r in self.ask('SELECT video, state, was, channel, reason FROM library WHERE person = 1')}
        there = lambda cid='UCall': ('active', '', cid, '')  # noqa: E731
        self.assertEqual(lines, {
            'there': there(), 'there2': there(), 'there3': there('UCnew'), 'single': there('uncategorized'), 'listed-but-there': there(), 'skipped-but-there': there(),
            'no-channel': there(''), 'lost-channel': there('UCgone'), 'no-dates': there(),
            'rejected': ('rejected', '', 'UCall', ''), 'rejected-deleted': ('removed', 'rejected', 'UCall', ''),
            'deleted': ('removed', '', 'UCall', ''), 'deleted-unlisted': ('removed', '', 'UCall', ''), 'no-file': ('removed', '', 'UCall', ''), 'nothing': ('removed', '', '', ''),
            'removed-for-good': ('gone', '', '', ''), 'too-long': ('skipped', '', 'UCall', 'longer than 60 min (75 min)'),
            'waits': ('wanted', '', 'UCall', ''), 'was-running': ('wanted', '', 'UCall', '')})
        self.assertEqual(self.ask('SELECT video_id, reason FROM skipped_ids ORDER BY video_id'), [('private', 'Private video'), ('skipped-but-there', '')])
        times = {r[0]: r[1:] for r in self.ask('SELECT video, added, placed, since FROM library')}
        for vid, (came, ghost_at, rejected_at, path) in old.items():
            came, state = came or '', lines[vid][0]
            self.assertEqual(times[vid], (came, came, ghost_at if state == 'removed' and vid not in ('no-file', 'nothing') else rejected_at if state == 'rejected' else came), vid)
            self.assertEqual(self.ask(f"SELECT file_path, size, bin_since FROM videos WHERE id = '{vid}'"), [('' if state == 'removed' else path, 0, '')], vid)

    def test_no_video_is_lost_on_the_way(self):
        for sql, said in (("DELETE FROM library WHERE state = 'active' AND video = 'there'", 'videos that are there: 8, was 9'), ("DELETE FROM library WHERE state = 'rejected'", 'rejected videos: 0, was 1'),
                          ("UPDATE library SET state = 'gone' WHERE video = 'deleted'", 'deleted videos: 4, was 5'), ("DELETE FROM library WHERE state = 'gone'", 'videos removed for good: 0, was 1'),
                          ("DELETE FROM library WHERE state = 'skipped'", 'skipped videos: 2, was 3'), ("DELETE FROM library WHERE video = 'waits'", 'wanted videos: 1, was 2'),
                          ("UPDATE videos SET file_path = '' WHERE id = 'rejected'", 'files: 9, was 10'), ("DELETE FROM videos WHERE id = 'deleted'", 'videos: 14, was 15')):
            with self.subTest(sql):
                self.db.unlink(missing_ok=True); kit.old_library(self.db)
                last = move7.GROUPS[-1]
                def loses(conn):
                    last.move(conn); conn.execute(sql)
                with self.last_group(move=loses):
                    self.assertIn(said, self.fails())

    def test_what_waits_to_be_downloaded(self):
        kit.old_library(self.db)
        conn = sqlite3.connect(str(self.db))
        conn.execute("INSERT INTO download_retries (video_id, channel_id, created_at) VALUES ('deleted-unlisted', 'UCall', ''), ('skipped-but-there', 'UCall', '')"); conn.commit(); conn.close()
        self.run_it()
        # What is there, deleted, skipped or of an unknown channel is left behind; a deleted one that was asked for again is not.
        self.assertEqual(self.ask('SELECT n, video_id, channel_id, state, attempts, last_error, priority FROM downloads ORDER BY n'),
                         [(1, 'deleted-unlisted', 'UCall', 'queued', 0, '', 0), (2, 'waits', 'UCall', 'queued', 2, 'HTTP Error 429', 50), (3, 'was-running', 'UCall', 'downloading', 0, '', 0)])
        self.assertEqual(self.ask("SELECT state, was FROM library WHERE video = 'deleted-unlisted'"), [('wanted', 'removed')])

    def test_playlists_tags_rules_and_log_lines_go_to_person_1(self):
        kit.old_library(self.db); self.run_it()
        self.assertEqual(self.ask('SELECT id, person, name FROM playlists ORDER BY id'), [(f'p{n}', 1, f'List {n}') for n in (1, 2, 3)])
        self.assertEqual(self.ask('SELECT playlist_id, video_id FROM playlist_videos ORDER BY playlist_id, position'), [('p1', 'there'), ('p1', 'deleted'), ('p2', 'there')])
        self.assertEqual(self.ask('SELECT id, person, name FROM tags ORDER BY id'), [(1, 1, 'Trains'), (4, 1, 'Sea')])
        self.assertEqual(self.ask('SELECT channel_id, tag_id FROM channel_tags ORDER BY tag_id'), [('UCall', 1), ('UCgone', 4)])
        self.assertEqual(self.ask('SELECT video_id, tag_id FROM video_tags ORDER BY tag_id'), [('there', 1), ('there2', 4)])
        self.assertEqual(self.ask('SELECT id, person, tag_id, enabled FROM rules ORDER BY id'), [(2, 1, 1, 1), (3, 1, None, 0), (5, 1, None, 1)])
        self.assertEqual(self.ask('SELECT id, person, message FROM activity_log'), [(7, None, "Downloaded 'Video there'")])

    def test_numbers_of_removed_tags_are_not_given_again(self):
        kit.old_library(self.db); self.run_it()
        self.assertEqual(self.ask("SELECT seq FROM sqlite_sequence WHERE name = 'tags'"), [(9,)])

    def test_nothing_changes_when_it_fails(self):
        before = kit.contents(kit.old_library(self.db))
        def boom(conn):
            raise RuntimeError('planted')
        with self.last_group(move=boom):
            self.assertIn('planted', self.fails())
        self.assertEqual(kit.contents(self.db), before)
        self.assertEqual(before['version'], 6)
        self.assertEqual(self.names(), [])
        self.assertTrue(self.run_it())  # and it can be tried again

    def test_one_number_differs(self):
        before = kit.contents(kit.old_library(self.db))
        lost = move7.GROUPS[-1]
        def loses(conn):
            lost.move(conn); conn.execute("DELETE FROM playlists WHERE id = 'p3'")
        with self.last_group(move=loses):
            self.assertIn('playlists: 2, was 3', self.fails())
        self.assertEqual(kit.contents(self.db), before)
        self.assertEqual(self.names(), [])

    def test_no_space_for_the_backup(self):
        before = kit.contents(kit.old_library(self.db))
        with mock.patch.object(shutil, 'disk_usage', return_value=shutil._ntuple_diskusage(10, 10, 1000)):
            self.assertIn('backup', self.fails())
        self.backups.rmdir(); self.backups.write_text('a file in the way')
        self.assertIn('backup', self.fails())
        self.assertEqual(kit.contents(self.db), before)

    def cut_off(self):
        """A start that ends in the middle of the move, as when the power goes."""
        code = ('import sys, os, logging; sys.path[:0] = sys.argv[1:3]\nimport move7\nfrom pathlib import Path\nfrom dataclasses import replace\n'
                'move7.GROUPS = (*move7.GROUPS, replace(move7.GROUPS[-1], move=lambda conn: os._exit(9)))\n'
                'd = Path(sys.argv[3]); move7.run(d / "db.sqlite", d / "backups", d / "db.json", logging.getLogger())')
        here = os.path.dirname(os.path.abspath(__file__))
        r = subprocess.run([sys.executable, '-c', code, os.path.dirname(here), here, str(self.dir)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 9, r.stderr)

    def test_cut_off_in_the_middle(self):
        before = kit.contents(kit.old_library(self.db))
        for _ in range(3):
            self.cut_off()
        self.assertEqual(kit.contents(self.db), before)
        self.assertTrue(self.run_it())
        self.assertEqual(self.ask('SELECT COUNT(*) FROM videos'), [(len(before['videos']),)])
        self.assertEqual(len(self.names()), 1)  # four times the same library: one backup

    def test_four_failed_starts_leave_no_backups(self):
        kit.old_library(self.db)
        with self.last_group(counts={'planted': ('SELECT 1', 'SELECT 2')}):
            for _ in range(4):
                self.assertIn('planted: 2, was 1', self.fails())
        self.assertEqual(self.names(), [])

    def test_every_older_version(self):
        def without(conn, later):
            for name, table in conn.execute("SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL").fetchall():
                conn.execute(f'DROP INDEX {name}')
            for table, columns in later.items():
                for column in columns:
                    if column in {r[1] for r in conn.execute(f'PRAGMA table_xinfo({table})')}:
                        conn.execute(f'ALTER TABLE {table} DROP COLUMN {column}')
        for version, tables in ((5, ()), (0, ('activity_log', 'subtitle_jobs', 'download_retries', 'rules', 'video_tags', 'channel_tags', 'tags', 'watch_later', 'seen_videos', 'watch_stats'))):
            with self.subTest(version=version):
                self.db.unlink(missing_ok=True)
                kit.old_library(self.db)
                conn = sqlite3.connect(str(self.db))
                without(conn, move7.LATER_COLUMNS if not version else {})
                for t in tables:
                    conn.execute(f'DROP TABLE {t}')
                conn.execute(f'PRAGMA user_version = {version}'); conn.commit(); conn.close()
                self.assertTrue(self.run_it())
                self.assertEqual(self.ask('PRAGMA user_version'), [(schema.VERSION,)])
                self.assertEqual(self.ask('SELECT COUNT(*) FROM videos')[0][0], 15)
                self.assertEqual(self.ask('SELECT COUNT(*) FROM playlists')[0][0], 3)

    def test_the_file_of_the_first_versions(self):
        self.json.write_text(json.dumps({
            'channels': [{'id': 'UCa', 'name': 'A', 'url': 'x', 'download_mode': 'all'}],
            'videos': [{'id': 'v1', 'title': 'One', 'channel_id': 'UCa', 'file_path': 'A/v1.mp4', 'downloaded_at': kit.ago(days=1)}, {'id': 'v2', 'ghost': True}],
            'watch_progress': {'v1': 12}, 'settings': {'quality': '480'}, 'deleted_ids': ['v2'], 'skipped_ids': ['v3']}))
        self.assertTrue(self.run_it())
        self.assertEqual(self.ask('SELECT id FROM videos ORDER BY id'), [('v1',), ('v2',)])
        self.assertEqual([p.name for p in self.dir.glob('db.json*')], ['db.json.imported'])
        self.db.unlink(); self.json.write_text('{ broken')
        self.assertFalse(self.run_it())  # an empty library, and the file is left alone
        self.assertTrue(self.json.exists())


class StartTests(unittest.TestCase):
    """The same through the server: its start, its backups and putting one back."""

    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix='untube-start-'))
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)
        for name, value in (('DATA_DIR', self.dir), ('DB_PATH', self.dir / 'db.sqlite'), ('THUMB_CACHE_DIR', self.dir / 'thumbcache')):
            patch = mock.patch.object(backend, name, value); patch.start(); self.addCleanup(patch.stop)
        self.db, self.backups = self.dir / 'db.sqlite', self.dir / 'backups'
        self.close(); self.addCleanup(self.close)

    def close(self):
        conn = getattr(backend._local, 'conn', None)
        if conn:
            conn.close()
        backend._local.conn = None

    def kept(self):
        return sorted(p.name for p in self.backups.glob(f'*before-v{schema.VERSION}*.sqlite'))

    def test_the_backup_stays(self):
        kit.old_library(self.db)
        backend.init_db()
        kit.save_settings({**kit.settings(), 'backup_keep': 1})
        first = self.kept()
        for reason in ('daily', 'daily2', 'daily3'):
            self.assertTrue(backend._backup_db(reason))
        self.assertEqual(self.kept(), first)
        self.assertEqual(len(list(self.backups.glob('db-*.sqlite'))), 2)

    def test_an_old_backup_put_back_moves_again(self):
        kit.old_library(self.db)
        backend.init_db()
        other = kit.old_library(self.backups / 'db-20250101-000000-daily.sqlite')
        conn = sqlite3.connect(str(other)); conn.execute("DELETE FROM videos WHERE id = 'there3'"); conn.commit(); conn.close()
        with mock.patch.object(backend.threading, 'Thread'):  # it would restart
            r = backend.app.test_client().post('/api/backups/restore', headers=kit.KEY, json={'name': other.name})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.close()
        backend.init_db()
        self.assertEqual(backend._get_conn().execute('PRAGMA user_version').fetchone()[0], schema.VERSION)
        self.assertIsNone(backend._get_conn().execute("SELECT 1 FROM videos WHERE id = 'there3'").fetchone())
        self.assertEqual(len(self.kept()), 2)

    def test_a_newer_library_is_left_alone(self):
        backend.init_db(); self.close()
        conn = sqlite3.connect(str(self.db)); conn.execute(f'PRAGMA user_version = {schema.VERSION + 1}'); conn.commit(); conn.close()
        before = self.db.read_bytes()
        with self.assertRaises(SystemExit) as e:
            backend.init_db()
        self.assertEqual(str(e.exception), f'This library was made by a newer UnTube (version {schema.VERSION + 1}). Nothing was changed. Update UnTube.')
        self.assertEqual(self.db.read_bytes(), before)
        self.backups.mkdir(exist_ok=True)
        shutil.copyfile(self.db, self.backups / 'db-20270101-000000-daily.sqlite')
        self.db.unlink(); backend.init_db()
        r = backend.app.test_client().post('/api/backups/restore', headers=kit.KEY, json={'name': 'db-20270101-000000-daily.sqlite'})
        self.assertEqual((r.status_code, r.get_json()['error']), (400, f'This backup was made by a newer UnTube (version {schema.VERSION + 1}). Update UnTube first.'))

    def test_two_threads_wait_for_each_other(self):
        backend.init_db()
        with schema.step(backend._get_conn()) as conn:
            other = sqlite3.connect(str(self.db), timeout=0)
            with self.assertRaises(sqlite3.OperationalError):
                other.execute('BEGIN IMMEDIATE')
            other.close()
            with schema.step(conn):  # joins: ends with the outer one
                conn.execute("INSERT INTO seen_videos VALUES (1, 'x')")
            self.assertTrue(conn.in_transaction)
        self.assertFalse(conn.in_transaction)
        with self.assertRaisesRegex(sqlite3.OperationalError, 'disk is full'), schema.step(conn):
            conn.execute('ROLLBACK')  # SQLite does this by itself when the disk is full
            raise sqlite3.OperationalError('database or disk is full')
        with self.assertRaises(ZeroDivisionError), schema.step(conn):
            conn.execute("INSERT INTO seen_videos VALUES (1, 'y')")
            1 / 0
        self.assertEqual([r[0] for r in conn.execute('SELECT video_id FROM seen_videos')], ['x'])


if __name__ == '__main__':
    unittest.main()
