"""Where the pieces go of what is converted while it plays."""
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import people
import pieces
from tests.kit import backend


class Case(unittest.TestCase):
    def setUp(self):
        backend.init_db()
        self.conn = backend._get_conn()
        self.top = Path(tempfile.mkdtemp(prefix='untube-pieces-test-'))
        self.addCleanup(shutil.rmtree, self.top, True)
        self.data, self.nvme, self.videos = (self.top / n for n in ('data', 'nvme', 'videos'))
        for d in (self.data, self.nvme, self.videos):
            d.mkdir()
        for name, value in (('MOUNTED', self.top / 'transcode'), ('_inside_container', lambda path: False)):
            p = mock.patch.object(pieces, name, value); p.start(); self.addCleanup(p.stop)
        pieces.known.clear()
        self.choose('')
        self.addCleanup(self.choose, '')

    def choose(self, folder):
        people.save_server(self.conn, {'pieces_folder': str(folder)}); pieces.known.clear()

    def refused(self, folder, *words):
        with self.assertRaises(ValueError) as e:
            pieces.checked(folder, [self.videos])
        for w in words:
            self.assertIn(w, str(e.exception))


class CheckedTests(Case):
    def test_the_usual_place(self):
        self.assertEqual([pieces.checked(t, []) for t in ('', '  ')], ['', ''])

    def test_a_folder(self):
        self.assertEqual(pieces.checked(f' {self.nvme}/ ', [self.videos]), str(self.nvme))
        self.assertEqual(pieces.checked(str(self.videos / '..' / 'nvme'), [self.videos]), str(self.nvme))

    def test_what_is_no_folder(self):
        for t in ('transcode', './x', '../x', 5, None, ['/x'], '/a\0b', '/' + 'x' * 600):
            self.refused(t)

    def test_a_folder_that_is_not_there(self):
        self.refused(str(self.top / 'nothing'), 'There is no folder', 'container')
        (self.top / 'file').write_text('')
        self.refused(str(self.top / 'file'), 'There is no folder')

    def test_a_folder_that_has_its_use(self):
        (self.videos / 'inside').mkdir()
        (self.top / 'link').symlink_to(self.videos)
        for t in (self.videos, self.videos / 'inside', self.top / 'link'):
            self.refused(str(t), 'something else')

    def test_inside_the_container(self):
        with mock.patch.object(pieces, '_inside_container', lambda path: True):
            self.refused(str(self.nvme), 'inside the container')

    def test_not_allowed_to_write(self):
        with mock.patch.object(Path, 'write_bytes', side_effect=PermissionError):
            self.refused(str(self.nvme), 'may not write', str(os.geteuid()))
        (self.nvme / pieces.OWN).rmdir()
        with mock.patch.object(Path, 'mkdir', side_effect=PermissionError):
            self.refused(str(self.nvme), 'may not write')

    def test_too_little_space(self):
        with mock.patch.object(pieces.shutil, 'disk_usage', lambda p: mock.Mock(free=10 ** 9)):
            self.refused(str(self.nvme), 'space')

    def test_the_check_leaves_nothing_behind(self):
        pieces.checked(str(self.nvme), [])
        self.assertEqual([p.name for p in self.nvme.rglob('*')], [pieces.OWN])


class RootTests(Case):
    def root(self):
        return pieces.root(self.conn, self.data)

    def test_the_data_folder_by_itself(self):
        self.assertEqual(self.root(), self.data / pieces.OWN)

    def test_a_folder_that_was_given_for_it(self):
        pieces.MOUNTED.mkdir()
        self.assertEqual(self.root(), pieces.MOUNTED / pieces.OWN)

    def test_the_one_that_was_chosen(self):
        pieces.MOUNTED.mkdir(); self.choose(self.nvme)
        self.assertEqual(self.root(), self.nvme / pieces.OWN)

    def test_when_it_is_gone(self):
        self.choose(self.nvme)
        self.nvme.rmdir()
        self.assertEqual(self.root(), self.data / pieces.OWN)
        said = pieces.state(self.conn, self.data)
        self.assertEqual((said['folder'], said['chosen']), (str(self.data), str(self.nvme)))
        self.assertIn('There is no folder', said['error'])

    def test_gone_within_moments(self):
        """What is known of a folder is kept for a while, but not that it is there."""
        self.choose(self.nvme); self.root()
        shutil.rmtree(self.nvme)
        self.assertEqual(self.root(), self.data / pieces.OWN)

    def test_little_space_moves_nothing_while_somebody_watches(self):
        self.choose(self.nvme)
        with mock.patch.object(pieces.shutil, 'disk_usage', lambda p: mock.Mock(free=5)):
            self.assertEqual(self.root(), self.nvme / pieces.OWN)
            self.assertEqual(pieces.state(self.conn, self.data)['free'], 5)

    def test_only_its_own_folder_is_cleared(self):
        self.choose(self.nvme)
        for d in (self.nvme, self.data):
            (d / pieces.OWN / 'films' / '1-a').mkdir(parents=True); (d / pieces.OWN / 'films' / '1-a' / '3.m4s').write_text('x')
            (d / 'mine').write_text('x')
        (self.data / 'hls').mkdir()  # as it was called up to 3.10
        pieces.clear(self.conn, self.data)
        self.assertEqual(sorted(str(p.relative_to(self.top)) for d in (self.nvme, self.data) for p in d.iterdir() if p.name != pieces.OWN), ['data/mine', 'nvme/mine'])
        self.assertEqual([p for d in (self.nvme, self.data) for p in (d / pieces.OWN).glob('*')], [])


class SettingTests(Case):
    def change(self, folder):
        with mock.patch.object(backend, '_wake'):
            backend._change_server({'pieces_folder': str(folder)})

    def test_changing_it_ends_what_runs(self):
        old = pieces.root(self.conn, backend.DATA_DIR); (old / 'videos').mkdir(parents=True)
        with mock.patch.object(backend.conversions, 'stop_all') as videos, mock.patch.object(backend.filmstream, 'stop_all') as films:
            self.change(self.nvme)
            self.assertEqual((videos.call_count, films.call_count, old.exists()), (1, 1, False))
            self.change(self.nvme)  # the same again
            self.assertEqual((videos.call_count, films.call_count), (1, 1))
        self.assertEqual(pieces.root(self.conn, backend.DATA_DIR), self.nvme / pieces.OWN)

    def test_a_folder_that_can_not_be_changes_nothing(self):
        self.change(self.nvme)
        for t in (self.top / 'nothing', backend.DOWNLOADS_DIR):
            with self.assertRaises(ValueError): self.change(t)
        self.assertEqual(people.server_settings(self.conn)['pieces_folder'], str(self.nvme))

    def test_settings_of_another_server(self):
        """Its folders are not here, and the rest still comes in."""
        s = backend._apply_settings({'pieces_folder': '/not/here', 'check_interval': 77}, backend.server(), other=True)
        self.assertEqual((s['pieces_folder'], s['check_interval']), ('', 77))

    def test_converted_videos_go_there_too(self):
        self.choose(self.nvme)
        with backend.app.test_request_context('/'):
            self.assertEqual(backend._video_pieces(), self.nvme / pieces.OWN / 'videos')


if __name__ == '__main__':
    unittest.main()
