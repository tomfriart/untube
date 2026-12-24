"""What the older look finds and leaves out: a search, new ones, not finished ones, and so many at a time."""
import unittest

import kids
import kit
import watching
from test_children import Home
from test_kids import Kids, at

NOON, NEARLY = at('12:00'), at('18:55')


class FindingTests(Kids):
    def setUp(self):
        super().setUp()
        for vid, title, name in (('a', 'De trein naar België', 'Slow Rails'), ('b', 'The LAST steam depot', 'Slow Rails'), ('c', 'Boten', 'Tidewatch')):
            self.conn.execute('UPDATE videos SET title = ?, channel_name = ?, duration = 2400 WHERE id = ?', (title, name, vid))

    def ids(self, now=NOON, **what):
        return sorted(c['id'] for c in kids.cards(self.conn, self.finn, now, **what))

    def test_by_words_of_the_title_and_the_channel(self):
        for q, found in (('belgie', 'a'), ('BELGIË', 'a'), ('last  steam', 'b'), ('steam last', 'b'), ('slow', 'ab'), ('rails depot', 'b'), ('tide', 'c'), ('plane', ''), ('  ', 'abc'), ('%', ''), ("'", '')):
            self.assertEqual(self.ids(q=q), list(found), q)

    def test_new_and_not_finished(self):
        watching.set_time(self.conn, self.finn, 'a', 300); watching.set_time(self.conn, self.finn, 'b', 2390)
        self.assertEqual([self.ids(only=o) for o in ('new', 'unfinished', '', 'other')], [['c'], ['a'], ['a', 'b', 'c'], ['a', 'b', 'c']])
        self.assertEqual((self.ids(only='unfinished', q='trein'), self.ids(only='new', q='trein')), (['a'], []))

    def test_only_its_own(self):
        kit.video(self.conn, 'other', self.robin); self.assertEqual(self.ids(q='other'), [])
        self.conn.execute("UPDATE library SET state = 'waiting' WHERE person = ? AND video = 'a'", (self.finn,)); self.assertEqual(self.ids(q='trein'), [])

    def test_so_many_at_a_time(self):
        for i in range(90): kit.video(self.conn, f'v{i:02}', self.finn)
        pages = [[c['id'] for c in kids.cards(self.conn, self.finn, NOON, start=s)] for s in (0, 40, 80, 120, -5)]
        self.assertEqual(([len(p) for p in pages], len({v for p in pages[:4] for v in p}), pages[4] == pages[0]), ([40, 40, 13, 0, 40], 93, True))

    def test_a_search_finds_no_long_one_in_the_evening(self):
        self.conn.execute("UPDATE videos SET duration = 300 WHERE id = 'b'")
        self.assertEqual([self.ids(NEARLY, **w) for w in ({}, {'q': 'trein'}, {'q': 'depot'}, {'only': 'new'})], [['b'], [], ['b'], ['b']])
        for i, vid in enumerate('abc'): self.conn.execute('UPDATE videos SET duration = ? WHERE id = ?', ((i + 4) * 600, vid))
        kit.video(self.conn, 'long', self.finn); self.conn.execute("UPDATE videos SET duration = 9000, title = 'A very long film' WHERE id = 'long'")
        self.assertEqual([self.ids(NEARLY, **w) for w in ({}, {'q': 'film'}, {'q': 'trein'})], [['a', 'b', 'c'], [], ['a']])

    def test_not_at_night(self):
        self.watched(60); self.assertEqual(self.ids(q='trein'), [])


class AskingTests(Home):
    def test_by_its_address(self):
        r, t = self.browser('Robin'), self.tablet(); self.give(robin=r)
        ids = lambda q: sorted(c['id'] for c in t.get(f'/kids/videos?{q}')[1])  # noqa: E731
        self.assertEqual((ids(''), ids('only=new'), ids('q=nothing'), ids('start=40'), ids('start=x'), ids('channel=UCa&only=new')), (['a1', 'a2', 'a3'],) * 2 + ([], []) + (['a1', 'a2', 'a3'],) * 2)

    def test_another_look_is_heard_on_the_tablet(self):
        r, t = self.browser('Robin'), self.tablet(); was = t.get('/kids')[1]
        self.assertEqual((was['look'], r.put(f'/children/{self.finn}', {'look': 'older'})[0]), ('younger', 200)); self.assertNotEqual(t.get('/kids/now')[1]['sign'], was['sign']); self.assertEqual(t.get('/kids')[1]['look'], 'older')


if __name__ == '__main__':
    unittest.main()
