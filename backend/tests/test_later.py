"""Versions 7 and 8, as 2.3.0 and 3.0.0 made them, become the one of now: only additions."""
import logging
import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import kit
import move7
import schema

backend, LOG = kit.backend, logging.getLogger('test')


def made_of(db):
    """The tables as SQLite sees them: columns, keys and indexes."""
    conn = sqlite3.connect(str(db))
    try:
        ask = lambda sql: conn.execute(sql).fetchall()  # noqa: E731
        return {t: {what: ask(f'PRAGMA {what}({t})') for what in ('table_xinfo', 'foreign_key_list', 'index_list')}
                for t, in ask("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")}
    finally:
        conn.close()


class LaterTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix='untube-move8-'))
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)
        self.db, self.backups = self.dir / 'db.sqlite', self.dir / 'backups'

    def run_it(self, db=None):
        return move7.run(db or self.db, self.backups, self.dir / 'db.json', LOG)

    def names(self):
        return sorted(p.name for p in self.backups.iterdir()) if self.backups.exists() else []

    def test_every_way_to_the_same_tables(self):
        new, six, seven, eight, nine, ten, eleven, twelve = dbs = [self.dir / f'{n}.sqlite' for n in ('new', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve')]
        kit.old_library(six); kit.library_7(seven); kit.library_8(eight); kit.library_9(nine); kit.library_10(ten); kit.library_11(eleven); kit.library_12(twelve)
        self.assertEqual([self.run_it(db) for db in dbs], [False] + [True] * 7)
        self.assertEqual({kit.contents(db)['version'] for db in dbs}, {schema.VERSION})
        for db in dbs[1:]:
            self.assertEqual(made_of(db), made_of(new), db.stem)
        self.assertTrue({'devices', 'signins', 'requests', 'guardians', 'kids', 'shelves', 'shelf_videos', 'games', 'play_stats', 'drawings', 'game_days', 'game_signs', 'accounts'} <= made_of(new).keys())

    def test_everything_is_still_there(self):
        for make, before in ((kit.library_7, 7), (kit.library_8, 8), (kit.library_9, 9), (kit.library_10, 10), (kit.library_11, 11), (kit.library_12, 12)):
            with self.subTest(before):
                self.db.unlink(missing_ok=True); shutil.rmtree(self.backups, ignore_errors=True)
                self.same_rows(make, before)

    def same_rows(self, make, version):
        make(self.db)
        def rows():
            conn = sqlite3.connect(str(self.db)); conn.row_factory = sqlite3.Row
            try:
                return {t: [dict(r) for r in conn.execute(f'SELECT * FROM {t} ORDER BY rowid')] for t, in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()}
            finally:
                conn.close()
        before = rows()
        self.assertGreater(len(before['library']), 10)
        self.assertTrue(self.run_it())
        after = rows()
        for child in (p for p in before['people'] if p.get('role') == 'child'):
            child['tint'] = (child['id'] * 3 + 2) % 8  # the colour it had already, now in its own place
        for table, was in before.items():
            self.assertEqual([{k: r[k] for k in old} for r, old in zip(after[table], was, strict=True)], was, table)
        new = lambda table: {k: after[table][0][k] for k in after[table][0].keys() - before[table][0].keys()}  # noqa: E731
        self.assertEqual(new('people'), {'wears': '', 'cinema': 0, **({'password': '', 'password_at': '', 'pin': '', 'pin_digits': 0, 'shape': '', 'tint': 0, 'photo': 0, 'asks': 0, 'last_here': '', 'may_look': 0} if version == 7 else {} if version >= 11 else {'may_look': 0})})
        self.assertEqual(new('videos'), {'codec': ''} if version >= 9 else {'adult': 0, 'codec': ''})
        self.assertEqual(new('kids') if version >= 9 else {}, {**{9: {'may_ask': 1, 'told': ''}, 10: {'told': ''}}.get(version, {}), 'games': 1, 'games_time': 'together', 'games_minutes': 30, 'games_grow': 1, 'games_aloud': 1, 'games_sounds': 1, 'games_more': 0, 'watched_before': 0, 'played_before': 0, 'films_over': 'tomorrow', 'last_rest': 0, 'wraps': 1} if version >= 9 else {})
        self.assertEqual((new('subscriptions'), new('devices') if version >= 8 else {}), ({'in_feed': 1, 'picked': 0, 'skip_shorts': 0}, {'came_at': ''}) if version >= 11 else ({'skip_shorts': 0, 'look_first': 0, 'in_feed': 1, 'picked': 0}, {'always': None, 'came_at': ''} if version >= 8 else {}))
        self.assertEqual([p['name'] for p in after['people'] if p['may_look']], ['Noor'] if version >= 9 else [])  # who looked after a child still may
        self.assertFalse(self.run_it())
        self.assertEqual(len(self.names()), 1)
        self.assertRegex(self.names()[0], rf'^db-\d{{8}}-\d{{6}}-before-v{schema.VERSION}\.sqlite$')
        self.assertEqual(kit.contents(self.backups / self.names()[0])['version'], version)

    def test_nothing_changes_when_it_fails(self):
        before = kit.contents(kit.library_7(self.db))
        self.assertEqual(before['version'], 7)
        with mock.patch.dict(schema.LATER, {schema.VERSION: schema.LATER[schema.VERSION] + 'ALTER TABLE nowhere ADD COLUMN x;'}), self.assertRaisesRegex(move7.MoveFailed, 'no such table: nowhere'):
            self.run_it()
        self.assertEqual(kit.contents(self.db), before)
        self.assertEqual(self.names(), [])
        self.assertTrue(self.run_it())

    def test_an_old_file_beside_it_is_left_alone(self):
        kit.library_7(self.db)
        (self.dir / 'db.json').write_text('{"videos": [{"id": "x"}]}')
        self.assertTrue(self.run_it())
        self.assertTrue((self.dir / 'db.json').exists())
        self.assertNotIn("('x',", str(kit.contents(self.db)['videos']))


class StartTests(unittest.TestCase):
    """The same through the server."""

    def setUp(self):
        kit.empty_library(self)
        self.db, self.backups = backend.DB_PATH, backend.DATA_DIR / 'backups'
        self.close()

    def close(self):
        backend._get_conn().close()
        backend._local.conn = None

    def test_the_backup_stays(self):
        self.db.unlink(); kit.library_7(self.db)
        backend.init_db()
        kit.save_settings({**kit.settings(), 'backup_keep': 1})
        (self.backups / 'db-20260101-000000-before-v7.sqlite').write_bytes(b'from the move before')
        for reason in ('daily', 'daily2', 'daily3'):
            self.assertTrue(backend._backup_db(reason))
        self.assertEqual(len(list(self.backups.glob(f'*-before-v{schema.VERSION}.sqlite'))), 1)
        self.assertEqual(len(list(self.backups.glob('*-before-v7.sqlite'))), 1)
        self.assertEqual(len(list(self.backups.glob('db-*.sqlite'))), 3)

    def test_an_old_backup_put_back_moves_again(self):
        self.backups.mkdir(exist_ok=True)
        kit.library_7(self.backups / 'db-20261223-000000-daily.sqlite')
        with mock.patch.object(backend.threading, 'Thread'):  # it would restart
            r = backend.app.test_client().post('/api/backups/restore', headers=kit.KEY, json={'name': 'db-20261223-000000-daily.sqlite'})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.close()
        backend.init_db()
        self.assertEqual(kit.contents(self.db)['version'], schema.VERSION)
        self.assertEqual(backend._get_conn().execute("SELECT state FROM library WHERE video = 'there'").fetchone()[0], 'active')

    def test_a_move_that_fails_says_what_to_do(self):
        for make, before in ((kit.library_12, '3.2.0'), (kit.library_11, '3.1.0'), (kit.library_10, '3.1.0'), (kit.library_8, '3.0.0'), (kit.library_7, '2.3.0'), (kit.old_library, '2.2.0')):
            with self.subTest(before):
                self.db.unlink(); make(self.db)
                with mock.patch.object(move7, 'run', side_effect=move7.MoveFailed('playlists: 2, was 3')), self.assertRaises(SystemExit) as e:
                    backend.init_db()
                self.assertEqual(str(e.exception), f'The library could not be moved to version {schema.VERSION}: playlists: 2, was 3. Nothing was changed. '
                                                   f'Start UnTube {before} again; your library is as it was.')

    def test_every_form_has_an_untube_to_go_back_to(self):
        """Somebody comes from any version that was published. When the form changes, a line comes to this list."""
        self.assertIn(schema.VERSION, schema.MADE_BY)
        for version, before in ((34, 'UnTube 4.9.0'), (33, 'UnTube 4.8.0'), (28, 'UnTube 4.3.2'), (16, 'UnTube 3.5.0'), (12, 'UnTube 3.2.0'), (6, 'UnTube 2.2.0'), (0, 'UnTube 2.2.0'), (20, 'the UnTube you had before')):
            with self.subTest(version), mock.patch.object(schema, 'version', return_value=version), mock.patch.object(move7, 'run', side_effect=move7.MoveFailed('x')), self.assertRaises(SystemExit) as e:
                backend.init_db()
            self.assertIn(f'Start {before} again;', str(e.exception))


if __name__ == '__main__':
    unittest.main()
