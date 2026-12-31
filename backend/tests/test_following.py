import unittest

import following
import kit
import people
import rules

# The answer of 2.2.0, field by field.
FIELDS = ['id', 'name', 'url', 'thumbnail', 'subscriber_count', 'download_mode', 'max_days_old', 'enabled', 'in_feed', 'received_at', 'quality', 'notify', 'auto_delete_days',
          'playback_speed', 'last_checked', 'last_error', 'error_count', 'rate_limit_kbps', 'keep_last_n', 'max_storage_gb', 'max_video_duration', 'skip_shorts']


class FollowingTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')

    def follow(self, person, cid, **more):
        return following.follow(self.conn, person, {'id': cid, 'name': f'Channel {cid}', 'url': f'https://www.youtube.com/@{cid}', **more})

    def get(self, person, cid, *names):
        ch = following.channel(self.conn, person, cid)
        return [ch[n] for n in names]

    def ids(self, person):
        return [c['id'] for c in following.channels(self.conn, person)]

    def test_same_fields_and_order_as_2_2_0(self):
        self.follow(1, 'z', thumbnail='t.jpg', subscriber_count=5, download_mode='all', max_days_old='7')
        self.follow(1, 'a')
        self.assertEqual(self.ids(1), ['z', 'a'])  # the order of adding
        first, second = following.channels(self.conn, 1)
        self.assertEqual(list(first), FIELDS)
        self.assertEqual(list(first.values()), ['z', 'Channel z', 'https://www.youtube.com/@z', 't.jpg', 5, 'all', 7, True, True, '', None, False, None, 1.0, '', '', 0, 0, 0, 0.0, None, False])
        self.assertEqual((second['download_mode'], second['max_days_old'], second['subscriber_count']), ('latest', 0, None))
        self.assertEqual(first, following.channel(self.conn, 1, 'z'))
        self.assertIsNone(following.channel(self.conn, 1, 'nobodyknows'))
        self.assertFalse(self.follow(1, 'z', download_mode='latest'))  # followed already, nothing changes
        self.assertEqual(self.get(1, 'z', 'download_mode'), ['all'])

    def test_wishes_are_checked_as_before(self):
        self.follow(1, 'a')
        following.change(self.conn, 1, 'a', {'quality': '', 'notify': 1, 'auto_delete_days': '3', 'playback_speed': 9, 'rate_limit_kbps': -1, 'keep_last_n': None,
                                             'max_storage_gb': '2.5', 'max_video_duration': '', 'name': None, 'somethingelse': 1})
        self.assertEqual(self.get(1, 'a', 'quality', 'notify', 'auto_delete_days', 'playback_speed', 'rate_limit_kbps', 'keep_last_n', 'max_storage_gb', 'max_video_duration', 'name'),
                         [None, True, 3, 4.0, 0, 0, 2.5, None, ''])
        following.change(self.conn, 1, 'a', {'auto_delete_days': None, 'max_video_duration': 200000, 'quality': '1080', 'url': 'https://www.youtube.com/@other'})
        self.assertEqual(self.get(1, 'a', 'auto_delete_days', 'max_video_duration', 'quality', 'url'), [None, 100000, '1080', 'https://www.youtube.com/@other'])
        for wrong in ({'max_days_old': 'x'}, {'playback_speed': None}, {'keep_last_n': 'x'}):
            with self.subTest(wrong), self.assertRaises((TypeError, ValueError)):
                following.change(self.conn, 1, 'a', {'quality': '360', **wrong})
        self.assertEqual(self.get(1, 'a', 'quality'), ['1080'])  # all of it or nothing
        following.change(self.conn, 1, 'a', {})

    def test_two_people_two_wishes(self):
        self.follow(1, 'a', download_mode='all'); self.assertTrue(self.follow(self.noor, 'a', name='A new name', thumbnail='https://i.ytimg.com/a.jpg'))
        following.change(self.conn, 1, 'a', {'quality': '1080', 'notify': True, 'playback_speed': 1.5, 'rate_limit_kbps': 300})
        following.change(self.conn, self.noor, 'a', {'keep_last_n': 4, 'max_days_old': 9})
        self.assertEqual(self.get(1, 'a', 'download_mode', 'quality', 'notify', 'playback_speed', 'keep_last_n', 'max_days_old'), ['all', '1080', True, 1.5, 0, 0])
        self.assertEqual(self.get(self.noor, 'a', 'download_mode', 'quality', 'notify', 'playback_speed', 'keep_last_n', 'max_days_old'), ['latest', None, False, 1.0, 4, 9])
        self.assertEqual([self.get(who, 'a', 'name', 'thumbnail', 'rate_limit_kbps') for who in (1, self.noor)], [['Channel a', 'https://i.ytimg.com/a.jpg', 300]] * 2)
        for who in (1, self.noor): following.unfollow(self.conn, who, 'a')
        self.follow(1, 'a', name='A new name')  # nobody has it now
        self.assertEqual(self.get(1, 'a', 'name'), ['A new name'])

    def test_someone_who_does_not_follow_changes_nothing(self):
        self.follow(self.noor, 'a')
        following.change(self.conn, 1, 'a', {'name': 'Mine', 'quality': '360', 'enabled': False}); following.unfollow(self.conn, 1, 'a')
        self.assertIsNone(following.channel(self.conn, 1, 'a'))
        self.assertEqual(self.get(self.noor, 'a', 'name', 'quality', 'enabled'), ['Channel a', None, True])

    def test_a_failing_channel_is_paused_for_all_and_anyone_starts_it(self):
        self.follow(1, 'a'); self.follow(self.noor, 'a')
        for n in (1, 2):
            self.assertEqual(following.record(self.conn, 'a', 'HTTP Error 404', pause_after=3), {'name': 'Channel a', 'count': n, 'paused': False, 'was_failing': n > 1})
        self.assertEqual(self.get(1, 'a', 'enabled', 'error_count', 'last_error'), [True, 2, 'HTTP Error 404'])
        self.assertTrue(following.record(self.conn, 'a', 'x' * 500, pause_after=3)['paused'])
        self.assertEqual([self.get(who, 'a', 'enabled', 'error_count') for who in (1, self.noor)], [[False, 3]] * 2)
        self.assertEqual(len(self.get(1, 'a', 'last_error')[0]), 300)
        following.change(self.conn, 1, 'a', {'enabled': False, 'quality': '360'})  # a page that sends back what it showed is no wish
        following.change(self.conn, self.noor, 'a', {'enabled': True})
        self.assertEqual([self.get(who, 'a', 'enabled') for who in (1, self.noor)], [[True]] * 2)
        self.assertEqual(following.record(self.conn, 'a'), {'name': 'Channel a', 'count': 0, 'paused': False, 'was_failing': True})
        self.assertEqual(self.get(1, 'a', 'error_count', 'last_error'), [0, ''])
        self.assertAlmostEqual(kit.age(self.get(1, 'a', 'last_checked')[0]), 0, delta=5)
        self.assertFalse(following.record(self.conn, 'a', 'x' * 9, pause_after=0)['paused'])  # 0: never
        self.assertIsNone(following.record(self.conn, 'nobodyknows', 'x'))

    def test_following_a_paused_channel_starts_it(self):
        self.follow(1, 'a'); following.record(self.conn, 'a', 'gone', pause_after=1)
        self.follow(self.noor, 'a')
        self.assertEqual([self.get(who, 'a', 'enabled') for who in (1, self.noor)], [[True]] * 2)

    def test_my_pause_is_mine(self):
        self.follow(1, 'a'); self.follow(self.noor, 'a')
        following.change(self.conn, 1, 'a', {'enabled': 0})
        self.assertEqual([self.get(who, 'a', 'enabled') for who in (1, self.noor)], [[False], [True]])
        following.change(self.conn, self.noor, 'a', {'enabled': True})
        self.assertEqual(self.get(1, 'a', 'enabled'), [False])

    def test_what_to_check_and_for_whom(self):
        for cid in ('a', 'b', 'c', 'd'): self.follow(1, cid)
        for cid in ('e', 'b', 'c'): self.follow(self.noor, cid)
        following.singles(self.conn, 1)
        following.change(self.conn, 1, 'b', {'enabled': False}); following.change(self.conn, 1, 'd', {'enabled': False})
        self.conn.execute("UPDATE channels SET paused = 1 WHERE id = 'c'"); self.conn.commit()
        check = lambda *who: {c['id']: [f['person'] for f in c['followers']] for c in following.to_check(self.conn, *who)}  # noqa: E731
        self.assertEqual(list(check().items()), [('a', [1]), ('e', [self.noor]), ('b', [self.noor])])
        self.assertEqual([check('d', 1), check('b', 1), check('c', 1), check('c', self.noor), check('e', 1), check('nobodyknows', 1)], [{'d': [1]}, {'b': [1, self.noor]}, {'c': [1]}, {'c': [self.noor]}, {'e': [self.noor]}, {}])
        first = following.to_check(self.conn)[0]
        self.assertEqual((first['name'], first['url'], first['followers'][0]['wish']), ('Channel a', 'https://www.youtube.com/@a', following.channel(self.conn, 1, 'a')))

    def test_facts_stay_while_someone_follows_or_a_video_is_left(self):
        self.follow(1, 'a'); self.follow(self.noor, 'a')
        kit.fill(self.conn, 'videos', {'id': 'v', 'channel_id': 'a'}, {'id': 'w', 'channel_id': None}); self.conn.commit()
        mine, hers = (rules.make_tag(self.conn, who, 'x', '') for who in (1, self.noor))
        rules.tag_channel(self.conn, 1, 'a', mine); rules.tag_channel(self.conn, self.noor, 'a', hers)
        left = lambda: bool(following.facts(self.conn, 'a'))  # noqa: E731
        following.unfollow(self.conn, 1, 'a'); following.forget_unused(self.conn)
        self.assertEqual((self.ids(1), self.ids(self.noor), left()), ([], ['a'], True))
        self.assertEqual([len(rules.channel_tags(self.conn, who, 'a')) for who in (1, self.noor)], [0, 1])
        following.unfollow(self.conn, self.noor, 'a'); following.forget_unused(self.conn)
        self.assertTrue(left())
        self.conn.execute("DELETE FROM videos WHERE id = 'v'"); self.conn.commit()
        following.forget_unused(self.conn)
        self.assertFalse(left())

    def test_single_videos(self):
        first = following.singles(self.conn, 1)
        self.assertEqual([first[k] for k in ('id', 'name', 'url', 'download_mode', 'enabled')], ['uncategorized', 'Uncategorized', '', 'all', True])
        following.change(self.conn, 1, 'uncategorized', {'quality': '360'})
        self.assertEqual(following.singles(self.conn, 1)['quality'], '360')
        self.assertIsNone(following.singles(self.conn, self.noor)['quality'])
        self.assertEqual((self.ids(1), self.ids(self.noor)), (['uncategorized'], ['uncategorized']))


if __name__ == '__main__':
    unittest.main()
