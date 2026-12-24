import unittest

import kit
import people
import playlists

backend = kit.backend


class PlaylistTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')
        for who in (1, self.noor):
            for v in 'abcd':
                kit.video(self.conn, v, who)
        self.conn.commit()

    def inside(self, pid):
        return [r[0] for r in self.conn.execute('SELECT video_id FROM playlist_videos WHERE playlist_id = ? ORDER BY position', (pid,))]

    def test_make_fill_order_and_delete(self):
        made = playlists.make(self.conn, 1, 'Evenings', 'long ones')
        self.assertEqual(set(made), {'id', 'name', 'description', 'created_at', 'updated_at'})
        self.assertRegex(made['id'], r'^pl_\d{13}$')
        pid = made['id']
        self.assertEqual(playlists.put_in(self.conn, 1, pid, ['a', 'b', 'c', 'a', 'nobodyknows']), 3)
        self.assertEqual(playlists.put_in(self.conn, 1, pid, ['c', 'd']), 1)
        self.assertEqual(self.inside(pid), ['a', 'b', 'c', 'd'])
        playlists.order(self.conn, 1, pid, ['d', 'a', 'c', 'b'])
        playlists.take_out(self.conn, 1, pid, 'a')
        self.assertEqual(self.inside(pid), ['d', 'c', 'b'])
        self.assertEqual(playlists.change(self.conn, 1, pid, name=' Mornings ')['name'], 'Mornings')
        self.assertEqual(playlists.change(self.conn, 1, pid, name='', description='short')['name'], 'Mornings')
        self.assertEqual([(p['name'], p['description'], p['video_count']) for p in playlists.all_of(self.conn, 1)], [('Mornings', 'short', 3)])
        playlists.delete(self.conn, 1, pid)
        self.assertEqual((playlists.all_of(self.conn, 1), self.inside(pid)), ([], []))

    def test_two_in_the_same_moment_get_two_numbers(self):
        ids = [playlists.make(self.conn, who, 'x')['id'] for who in (1, self.noor) * 10]
        self.assertEqual(len(set(ids)), 20)

    def test_a_playlist_of_somebody_else_does_not_exist(self):
        hers = playlists.make(self.conn, self.noor, 'Hers')['id']
        playlists.put_in(self.conn, self.noor, hers, ['a', 'b'])
        self.assertIsNone(playlists.put_in(self.conn, 1, hers, ['c']))
        self.assertIsNone(playlists.change(self.conn, 1, hers, name='Mine now'))
        playlists.take_out(self.conn, 1, hers, 'a')
        playlists.order(self.conn, 1, hers, ['b', 'a'])
        playlists.delete(self.conn, 1, hers)
        self.assertEqual(playlists.all_of(self.conn, 1), [])
        self.assertEqual(playlists.holding(self.conn, 1, 'a'), [])
        self.assertEqual([p['name'] for p in playlists.holding(self.conn, self.noor, 'a')], ['Hers'])
        self.assertEqual(self.inside(hers), ['a', 'b'])


if __name__ == '__main__':
    unittest.main()
