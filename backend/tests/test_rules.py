import unittest

import kit
import people
import rules

backend = kit.backend


class RulesTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)
        self.noor = people.add(self.conn, 'Noor')
        for who in (1, self.noor):
            kit.video(self.conn, 'train', who, title='A night train', description='and a teaser'); kit.video(self.conn, 'sea', who, title='The sea', description='')
        self.conn.commit()

    def tagged(self, vid='train'):
        return [r[0] for r in self.conn.execute('SELECT tag_id FROM video_tags WHERE video_id = ? ORDER BY tag_id', (vid,))]

    def test_two_people_can_have_a_tag_of_the_same_name(self):
        mine, hers = rules.make_tag(self.conn, 1, 'Trains', '#111111'), rules.make_tag(self.conn, self.noor, 'Trains', '#222222')
        self.assertNotEqual(mine, hers)
        self.assertIsNone(rules.make_tag(self.conn, 1, 'Trains', '#333333'))
        self.assertEqual(rules.tags(self.conn, 1), [{'id': mine, 'name': 'Trains', 'color': '#111111', 'video_count': 0, 'channel_count': 0}])
        other = rules.make_tag(self.conn, 1, 'Boats', '#444444')
        self.assertFalse(rules.change_tag(self.conn, 1, other, name='Trains'))  # there already
        self.assertTrue(rules.change_tag(self.conn, 1, other, name=' Ships ', color='#555555'))
        self.assertEqual([(t['name'], t['color']) for t in rules.tags(self.conn, 1)], [('Ships', '#555555'), ('Trains', '#111111')])

    def test_tags_and_rules_of_somebody_else_do_not_exist(self):
        hers = rules.make_tag(self.conn, self.noor, 'Hers', '#222222')
        rule = rules.make_rule(self.conn, self.noor, name='Hers', pattern='train', tag_id=hers)
        rules.change_tag(self.conn, 1, hers, name='Mine')
        self.assertFalse(rules.tag_channel(self.conn, 1, 'UCx', hers))
        with self.assertRaises(ValueError):
            rules.make_rule(self.conn, 1, pattern='x', tag_id=hers)
        mine = rules.make_rule(self.conn, 1, pattern='x')
        with self.assertRaises(ValueError):
            rules.change_rule(self.conn, 1, mine, tag_id=hers)
        rules.change_rule(self.conn, 1, rule, pattern='changed')
        rules.delete_rule(self.conn, 1, rule); rules.delete_tag(self.conn, 1, hers)
        self.assertEqual([t['name'] for t in rules.tags(self.conn, self.noor)], ['Hers'])
        self.assertEqual([(r['pattern'], r['tag_id']) for r in rules.all_of(self.conn, self.noor)], [('train', hers)])
        self.assertEqual([r['id'] for r in rules.all_of(self.conn, 1)], [mine])
        self.assertNotIn('person', {**rules.all_of(self.conn, 1)[0], **rules.tags(self.conn, self.noor)[0]})

    def test_a_channel_carries_the_tags_of_each_person(self):
        mine, hers = rules.make_tag(self.conn, 1, 'Mine', ''), rules.make_tag(self.conn, self.noor, 'Hers', '')
        self.assertTrue(rules.tag_channel(self.conn, 1, 'UCx', mine)); self.assertTrue(rules.tag_channel(self.conn, self.noor, 'UCx', hers))
        self.assertEqual([t['name'] for t in rules.channel_tags(self.conn, 1, 'UCx')], ['Mine'])
        rules.untag_channel(self.conn, 1, 'UCx', hers)
        rules.untag_channel(self.conn, 1, 'UCx')  # all of mine
        self.assertEqual([len(rules.channel_tags(self.conn, who, 'UCx')) for who in (1, self.noor)], [0, 1])

    def test_only_own_rules_count(self):
        mine, hers = rules.make_tag(self.conn, 1, 'Mine', ''), rules.make_tag(self.conn, self.noor, 'Hers', '')
        rules.make_rule(self.conn, 1, pattern='train', tag_id=mine)
        rules.make_rule(self.conn, self.noor, pattern='train', tag_id=hers)
        rules.make_rule(self.conn, self.noor, pattern='train', action='reject')
        self.assertFalse(rules.apply(self.conn, 1, 'train'))
        self.assertEqual(self.tagged(), [mine])
        self.assertTrue(rules.apply(self.conn, self.noor, 'train'))
        self.assertEqual(self.tagged(), [mine, hers])
        self.assertFalse(rules.apply(self.conn, self.noor, 'sea'))
        self.assertFalse(rules.apply(self.conn, self.noor, 'nobodyknows'))

    def test_keep_beats_reject(self):
        rows = self.conn.execute('SELECT id, title, description FROM videos').fetchall()
        no = rules.make_rule(self.conn, 1, pattern='teaser', field='both', action='reject')
        self.assertTrue(rules.apply(self.conn, 1, 'train'))
        self.assertEqual(rules.kept(self.conn, 1, rows), set())
        keep = rules.make_rule(self.conn, 1, pattern='^a night', match_type='regex', action='keep')
        self.assertFalse(rules.apply(self.conn, 1, 'train'))
        self.assertEqual((rules.kept(self.conn, 1, rows), rules.kept(self.conn, self.noor, rows)), ({'train'}, set()))
        rules.change_rule(self.conn, 1, keep, enabled=False)
        self.assertTrue(rules.apply(self.conn, 1, 'train'))
        rules.change_rule(self.conn, 1, no, enabled=False)
        self.assertFalse(rules.apply(self.conn, 1, 'train'))
        with self.assertRaises(ValueError):
            rules.change_rule(self.conn, 1, no, action='explode')


class LogTests(unittest.TestCase):
    def test_lines_without_a_person_and_own_ones(self):
        conn = kit.empty_library(self)
        noor = people.add(conn, 'Noor')
        for who, what in ((None, 'about the server'), (1, 'about me'), (noor, 'about Noor')):
            backend.log_activity(who, 'info', 'storage', what)
        client = backend.app.test_client()
        self.assertEqual([r['message'] for r in client.get('/api/activity').get_json()], ['about me', 'about the server'])
        self.assertEqual([r['message'] for r in client.get('/api/activity?category=storage&level=info&limit=1').get_json()], ['about me'])
        self.assertEqual(client.get('/api/status').get_json()['last_activity']['message'], 'about me')
        self.assertNotIn('person', client.get('/api/activity').get_json()[0])


if __name__ == '__main__':
    unittest.main()
