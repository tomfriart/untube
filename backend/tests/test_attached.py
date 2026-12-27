"""A single video that a grown-up puts under a YouTube channel of a child: it stands there like the videos of that channel."""
import unittest
from unittest import mock

import cleaning
import downloads
import following
import kit
import library
import schema
import wishes
from test_children import NEW, NOT_FOUND
from test_shelves import Shelves


class Attached(Shelves):
    def setUp(self):
        super().setUp(); self.give('UCa'); self.at = f'/children/{self.finn}/videos'

    def put_under(self, vid, cid, b=None):
        return (b or self.r).put(f'{self.at}/{vid}/channel', {'channel': cid})

    def send(self, vid, **more):
        got = self.r.post(self.at, {'video': vid, **more}); self.assertEqual(got[0], 200, got)

    def singles(self):
        return {v['id']: v['under'] for v in self.r.get(self.at)[1]['videos']}

    def of(self, cid):
        return sorted(v['id'] for v in self.tablet().get(f'/kids/videos?channel={cid}')[1])


class PutTests(Attached):
    def test_it_stands_under_the_channel(self):
        self.send('b1'); self.assertEqual((self.singles(), self.of('UCa')), ({'b1': ''}, ['a1', 'a2', 'a3']))
        self.assertEqual(self.put_under('b1', 'UCa')[0], 200); self.assertEqual((self.singles(), self.of('UCa')), ({'b1': 'UCa'}, ['a1', 'a2', 'a3', 'b1']))
        there = self.hill(); self.assertEqual([(c['id'], c['videos']) for c in there['channels']], [('UCa', 4)]); self.assertEqual({v['id']: v['channel'] for v in there['videos']}['b1'], 'UCa')
        self.assertEqual(library.line(self.conn, self.robin, 'b1')['channel'], 'UCb')  # for others it stays where it was

    def test_in_another_one_and_out_again(self):
        self.send('b1'); following.follow(self.conn, self.finn, {'id': 'UCz', 'name': 'Tidepool'}); self.conn.commit()
        for cid, want in (('UCa', 'UCa'), ('UCz', 'UCz'), ('', '')):
            self.assertEqual(self.put_under('b1', cid)[0], 200); self.assertEqual((self.singles(), library.line(self.conn, self.finn, 'b1')['state']), ({'b1': want}, 'active'))

    def test_one_of_the_channel_itself_stays_too(self):
        self.send('b1'); following.follow(self.conn, self.finn, {'id': 'UCb', 'name': 'Channel B'}); library.opened(self.conn, self.finn, 'b1'); self.conn.commit()
        self.put_under('b1', 'UCb'); self.assertEqual((self.singles(), self.of('UCb')), ({'b1': 'UCb'}, ['b1'])); self.assertEqual(library.line(self.conn, self.finn, 'b1')['was'], 'kept')
        with self.conn: self.conn.execute("UPDATE library SET added = '2020-01-01T00:00:00' WHERE person = ? AND video = 'b1'", (self.finn,)); self.conn.execute("UPDATE subscriptions SET auto_delete_days = 1, max_storage_gb = 0.000001 WHERE person = ? AND channel = 'UCb'", (self.finn,))  # noqa: E701, E702
        self.assertEqual(cleaning.old(self.conn, self.finn, {}), []); self.assertEqual(cleaning.over_limit(self.conn, self.finn, lambda path: 10 ** 9), {})
        self.put_under('b1', ''); self.assertEqual(self.singles(), {'b1': ''})

    def test_an_older_one_of_the_channel_itself_comes_from_youtube_and_stays(self):
        got = self.r.post(self.at, {'video': NEW, 'title': 'Snow', 'duration': 300, 'channel': 'UCa', 'under': 'UCa'}); self.assertEqual(got[0], 200, got); self.assertEqual(self.singles(), {NEW: 'UCa'})
        self.arrives(channel_id='UCa'); library.opened(self.conn, self.finn, NEW); self.conn.commit(); self.assertEqual((self.singles(), library.line(self.conn, self.finn, NEW)['state']), ({NEW: 'UCa'}, 'active'))

    def test_what_comes_with_a_channel_stays_there(self):
        following.follow(self.conn, self.finn, {'id': 'UCz', 'name': 'Tidepool'}); self.conn.commit()
        self.assertEqual([self.put_under('a1', c) for c in ('UCz', '')], [NOT_FOUND] * 2); self.assertEqual(library.line(self.conn, self.finn, 'a1')['channel'], 'UCa')
        self.r.post(self.at, {'video': 'a1'}); self.assertEqual(self.singles(), {'a1': None})  # sent, and still one of its channel

    def test_what_its_channel_is_bringing_is_no_single_one(self):
        downloads.want(self.conn, self.finn, {'id': 'coming', 'title': 'x'}, 'UCa'); self.conn.commit(); self.assertEqual(self.singles(), {}); self.assertEqual(self.put_under('coming', ''), NOT_FOUND)
        self.r.delete(f'/children/{self.finn}/channels/UCa'); self.assertEqual((downloads.rows(self.conn), self.singles()), ([], {}))  # and it goes with its channel

    def test_not_where_the_child_has_nothing(self):
        self.send('b1'); self.assertEqual([self.put_under('b1', 'UCb'), self.put_under('b1', 'uncategorized'), self.put_under('a9', 'UCa')], [NOT_FOUND] * 3); self.assertEqual([self.put_under('b1', x)[0] for x in (None, 7, ['UCa'])], [400] * 3)
        self.assertEqual([self.put_under('b1', 'UCa', self.browser(n)) for n in ('Noor', 'Sam')], [NOT_FOUND] * 2); self.assertEqual(self.singles(), {'b1': ''})

    def test_sent_right_into_it(self):
        self.send('b1', under='UCa'); self.assertEqual(self.singles(), {'b1': 'UCa'}); self.assertEqual(self.r.post(self.at, {'video': 'b1', 'under': 'UCb'}), NOT_FOUND)

    def test_into_another_one_than_its_own(self):
        """Whoever sends it says where; what came with its channel stays there."""
        following.follow(self.conn, self.finn, {'id': 'UCz', 'name': 'Tidepool'}); following.follow(self.conn, self.finn, {'id': 'UCb', 'name': 'Channel B'}); self.conn.commit()
        self.send('b1', under='UCz'); self.send(NEW, title='Snow', duration=300, channel='UCb', under='UCz'); self.assertEqual(self.singles(), {'b1': 'UCz', NEW: 'UCz'}); self.assertEqual(self.of('UCz'), ['b1'])
        self.assertEqual(self.r.post(self.at, {'video': 'a1', 'under': 'UCz'}), (409, {'error': 'This video came with its own channel already.'})); self.assertEqual(library.line(self.conn, self.finn, 'a1')['channel'], 'UCa'); self.send('a1', under='UCa')

    def test_one_it_has_already_is_not_sent_again(self):
        self.send('b1'); library.opened(self.conn, self.finn, 'b1'); self.conn.commit(); self.send('b1', under='UCa')
        self.assertEqual((self.singles(), library.line(self.conn, self.finn, 'b1')['sent_at']), ({'b1': 'UCa'}, ''))

    def test_from_youtube_it_comes_there(self):
        self.send(NEW, title='Snow', duration=300, under='UCa'); self.assertEqual((self.singles(), [d['channel_id'] for d in downloads.rows(self.conn)]), ({NEW: 'UCa'}, ['uncategorized']))
        self.arrives(channel_id='uncategorized'); self.assertEqual((self.singles(), self.of('UCa')), ({NEW: 'UCa'}, sorted(['a1', 'a2', 'a3', NEW])))

    def test_on_its_way_it_can_be_put_too(self):
        self.send(NEW, title='Snow', duration=300); self.assertEqual(self.put_under(NEW, 'UCa')[0], 200); self.arrives(channel_id='uncategorized'); self.assertIn(NEW, self.of('UCa'))

    def test_a_question_is_answered_too(self):
        i = wishes.ask_subject(self.conn, self.finn, 'trains'); self.conn.commit(); self.send('b1', under='UCa', wish=i); self.assertEqual([w['answer'] for w in wishes.answered(self.conn, self.robin)], ['sent'])

    def test_searching_says_where_the_child_has_it(self):
        self.send('b1', under='UCa'); find = lambda q: {v['id']: v['stands'] + ' fixed' * v['fixed'] for v in self.r.get(f'/children/{self.finn}/find?q={q}')[1]}  # noqa: E731
        self.assertEqual(find('Video'), {'a1': 'UCa fixed', 'a2': 'UCa fixed', 'a3': 'UCa fixed', 'b1': 'UCa'}); self.put_under('b1', ''); library.remove(self.conn, self.finn, ['a1']); self.conn.commit(); self.assertEqual({v: at for v, at in find('Video').items() if v in ('a1', 'b1')}, {'a1': '', 'b1': 'uncategorized'})

    def test_the_tablet_hears_of_it(self):
        self.send('b1'); following.follow(self.conn, self.finn, {'id': 'UCz', 'name': 'Tidepool'}); self.conn.commit(); t, signs = self.tablet(), []
        for cid in ('', 'UCa', 'UCz'):
            self.put_under('b1', cid); signs.append(t.get('/kids/now')[1]['sign'])
        self.assertEqual(len(set(signs)), 3)


class StaysTests(Attached):
    def setUp(self):
        super().setUp(); self.send('b1', under='UCa'); library.opened(self.conn, self.finn, 'b1'); self.conn.commit()

    def test_cleaning_leaves_it_alone(self):
        following.change(self.conn, self.finn, 'UCa', {'keep_last_n': 1, 'auto_delete_days': 1}); self.conn.execute('UPDATE library SET added = ? WHERE person = ?', (kit.ago(days=9), self.finn))
        old, over = cleaning.old(self.conn, self.finn, {}), sum(cleaning.over_limit(self.conn, self.finn, lambda p: 1).values(), [])
        self.assertEqual((old, len(over), 'b1' in over), (['a1', 'a2', 'a3'], 2, False))

    def test_without_the_channel_it_is_a_single_one_again(self):
        self.assertEqual(self.r.delete(f'/children/{self.finn}/channels/UCa')[0], 200); self.assertEqual((self.singles(), library.states(self.conn, self.finn)['b1']), ({'b1': ''}, 'active'))

    def test_taken_back_it_is_gone(self):
        self.assertEqual(self.r.delete(f'{self.at}/b1')[0], 200); self.assertEqual((self.singles(), self.of('UCa')), ({}, ['a1', 'a2', 'a3']))

    def test_the_channel_that_brings_it_later_leaves_it(self):
        following.follow(self.conn, self.finn, {'id': 'UCb', 'name': 'Channel B'}); downloads.pass_on(self.conn, self.robin, 'b1', 'UCb', False); self.conn.commit(); self.assertEqual(self.singles(), {'b1': 'UCa'})


if __name__ == '__main__':
    unittest.main()
