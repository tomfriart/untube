"""I look first: what comes for a child waits until somebody who looks after it says that it may have it."""
import threading
import unittest
from datetime import datetime, timedelta

import cleaning
import downloads
import following
import kids
import kit
import library
import messages
import people
import schema
import wishes
from test_kids import at
from test_messages import Post
from test_wishes import Wishes

backend = kit.backend
NOW = at('10:00')


class First(Wishes):
    """Finn and Lou both have the channel UCa. What comes for Finn, a grown-up looks at first."""

    def setUp(self):
        super().setUp()
        following.follow(self.conn, self.lou, {'id': 'UCa'})
        kids.look_first(self.conn, self.finn, 'UCa', True)

    def comes(self, *vids, **facts):
        """A check found it for both, and then it was downloaded."""
        for vid in vids:
            for child in (self.finn, self.lou):
                downloads.want(self.conn, child, {'id': vid, 'title': vid, 'url': vid}, 'UCa')
            self.arrives(vid, **facts)

    def arrives(self, vid, **facts):
        kit.video(self.conn, vid, None, bin_since=schema.now())  # the file
        downloads.arrive(self.conn, {**library.facts(self.conn, vid), 'downloaded_at': schema.now(), **facts})

    def states(self, vid):
        return tuple((library.line(self.conn, child, vid) or {}).get('state') for child in (self.finn, self.lou))

    def new(self, person=None):
        return [w['id'] for w in wishes.waiting(self.conn, person or self.robin, NOW) if w['kind'] == 'new']

    def judge(self, vid, what, person=None, child=None):
        return wishes.judge(self.conn, child or self.finn, vid, person or self.robin, what)

    def in_the_bin(self, vid):
        return bool(library.facts(self.conn, vid)['bin_since'])


class ComesTests(First):
    def test_it_waits_for_this_child_only(self):
        self.comes('n')
        self.assertEqual(self.states('n'), ('waiting', 'active'))
        self.assertFalse(kids.may_play(self.conn, self.finn, 'n', NOW)); self.assertNotIn('n', [c['id'] for c in kids.cards(self.conn, self.finn, NOW)])
        self.assertEqual((kids.looks_first(self.conn, self.finn), kids.looks_first(self.conn, self.lou)), ({'UCa'}, set()))

    def test_also_when_the_file_is_here_already(self):
        kit.video(self.conn, 'h', self.robin)
        for child in (self.finn, self.lou):
            self.assertEqual(downloads.want(self.conn, child, {'id': 'h'}, 'UCa'), 'active')
        self.assertEqual(self.states('h'), ('waiting', 'active'))

    def test_what_a_grown_up_sends_was_looked_at(self):
        downloads.want(self.conn, self.finn, {'id': 's', 'title': 's', 'url': 's'}, 'UCa', downloads.BY_HAND); library.sent(self.conn, self.robin, self.finn, 's')
        self.arrives('s'); self.assertEqual(self.states('s')[0], 'active')
        kit.video(self.conn, 't', self.robin); library.send(self.conn, self.robin, self.finn, 't', ''); self.assertEqual(self.states('t')[0], 'active')
        self.comes('n'); library.send(self.conn, self.noor, self.finn, 'n', ''); self.assertEqual((self.states('n')[0], self.new()), ('active', []))
        self.assertEqual(library.line(self.conn, self.finn, 'n')['sent_by'], self.noor)

    def test_18_and_over_waits_in_every_case(self):
        self.comes('x', adult=1); self.assertEqual(self.states('x'), ('waiting', 'waiting'))
        library.send(self.conn, self.robin, self.finn, 'x', ''); self.assertEqual(self.states('x')[0], 'waiting')
        self.assertEqual([(w['who']['name'], w['adult']) for w in wishes.waiting(self.conn, self.robin, NOW)], [('Finn', True), ('Lou', True)])
        self.assertEqual(self.judge('x', 'show', child=self.lou), 'done'); self.assertEqual(self.states('x'), ('waiting', 'active'))

    def test_all_at_once_again_shows_what_waits(self):
        self.comes('one', 'two'); self.comes('x', adult=1)
        kids.look_first(self.conn, self.finn, 'UCa', False)
        self.assertEqual([self.states(v)[0] for v in ('one', 'two', 'x')], ['active', 'active', 'waiting'])
        self.assertEqual([c['id'] for c in kids.cards(self.conn, self.finn, NOW)][:2], ['two', 'one'])
        self.comes('three'); self.assertEqual(self.states('three')[0], 'active')

    def test_looking_first_from_now_on_takes_nothing_away(self):
        self.assertEqual([self.states(v)[0] for v in 'abc'], ['active'] * 3)
        self.assertRaises(LookupError, kids.look_first, self.conn, self.finn, 'UCb', True)

    def test_cleaning_leaves_what_waits_alone(self):
        following.change(self.conn, self.finn, 'UCa', {'keep_last_n': 2, 'auto_delete_days': 7}); self.comes('n', upload_date='20261224')
        self.conn.execute("UPDATE library SET added = ? WHERE video = 'n'", (kit.ago(days=20),))
        self.assertEqual(cleaning.over_limit(self.conn, self.finn, lambda path: 1), {'UCa': ['c']}); self.assertEqual(cleaning.old(self.conn, self.finn, {}), [])
        self.judge('n', 'show')  # and from then on its days count
        self.assertEqual(cleaning.old(self.conn, self.finn, {}), []); self.assertEqual(len(cleaning.over_limit(self.conn, self.finn, lambda path: 1)['UCa']), 2)


class JudgeTests(First):
    def test_what_waits(self):
        self.comes('one', 'two'); self.comes('x', adult=1); wishes.ask_subject(self.conn, self.finn, 'sea')
        got = wishes.waiting(self.conn, self.noor, NOW)
        self.assertEqual([(w['kind'], w['id'] if w['kind'] == 'new' else w['subject']) for w in got], [('subject', 'sea'), ('new', 'one'), ('new', 'two'), ('new', 'x')])
        self.assertEqual({k: got[1][k] for k in ('title', 'channel', 'duration', 'file', 'adult')}, {'title': 'Video one', 'channel': 'Channel A', 'duration': 300, 'file': 'Channel A/one.mp4', 'adult': False})
        self.assertEqual((got[1]['who']['name'], got[1]['made']), ('Finn', library.line(self.conn, self.finn, 'one')['since']))
        self.assertEqual((wishes.count(self.conn, self.noor, NOW), wishes.count(self.conn, self.robin, NOW), wishes.count(self.conn, self.sam, NOW)), ({self.finn: 4}, {self.finn: 4, self.lou: 1}, {}))
        self.assertEqual((wishes.waiting(self.conn, self.sam, NOW), [w['id'] for w in wishes.waiting(self.conn, self.robin, NOW, self.lou)]), ([], ['x']))

    def test_show_it(self):
        self.comes('one', 'two'); was = library.line(self.conn, self.finn, 'one')['placed']
        self.assertEqual(self.judge('one', 'show'), 'done')
        self.assertEqual((self.states('one')[0], self.new(self.noor)), ('active', ['two'])); self.assertGreater(library.line(self.conn, self.finn, 'one')['placed'], was)
        self.assertEqual(self.judge('one', 'skip', self.noor), 'late'); self.assertEqual(self.states('one')[0], 'active')
        self.assertEqual([(w['kind'], w['title'], w['answer'], w['by']['name'], w['who']['name']) for w in wishes.answered(self.conn, self.noor)], [('new', 'Video one', 'show', 'Robin', 'Finn')])

    def test_skip(self):
        self.comes('n'); self.assertEqual(self.judge('n', 'skip', self.noor), 'done')
        self.assertEqual((self.states('n'), self.in_the_bin('n'), self.new()), (('skipped', 'active'), False, []))  # Lou still has it
        self.assertEqual(self.judge('n', 'show'), 'late'); self.assertIn('n', library.known(self.conn, self.finn))
        kids.look_first(self.conn, self.lou, 'UCa', True); self.comes('m')
        self.judge('m', 'skip'); self.assertFalse(self.in_the_bin('m')); self.judge('m', 'skip', child=self.lou); self.assertTrue(self.in_the_bin('m'))

    def test_it_may_still_be_sent_after_that(self):
        self.comes('n'); self.judge('n', 'skip'); kit.fill(self.conn, 'library', {'person': self.robin, 'video': 'n', 'state': 'active', 'channel': 'UCa'})
        library.send(self.conn, self.robin, self.finn, 'n', ''); self.assertEqual(self.states('n')[0], 'active')

    def test_who_does_not_look_after_the_child(self):
        self.comes('n'); self.comes('x', adult=1)
        for person, child, vid in ((self.sam, self.finn, 'n'), (self.noor, self.lou, 'x'), (self.robin, self.finn, 'nothing')):
            self.assertRaises(LookupError, self.judge, vid, 'show', person, child)
        self.assertRaises(ValueError, self.judge, 'n', 'yes'); self.assertEqual(self.states('n')[0], 'waiting')

    def test_two_at_the_same_moment(self):
        self.comes('n'); self.conn.commit(); said, go = [], threading.Barrier(2)
        def one(person, what):
            conn = backend._get_conn(); go.wait(); said.append(wishes.judge(conn, self.finn, 'n', person, what)); conn.close()
        both = [threading.Thread(target=one, args=a) for a in ((self.robin, 'show'), (self.noor, 'skip'))]
        [t.start() for t in both]; [t.join() for t in both]
        self.assertEqual(sorted(said), ['done', 'late']); self.assertEqual(len(wishes.answered(self.conn, self.robin)), 1)

    def test_thirty_days_without_an_answer(self):
        self.comes('old', 'shown'); self.judge('shown', 'show')
        self.assertEqual(wishes.expire(self.conn, datetime.now() + timedelta(days=29)), []); self.assertEqual(self.new(), ['old'])
        self.assertEqual(wishes.expire(self.conn, datetime.now() + timedelta(days=31)), ['old'])
        self.assertEqual((self.states('old'), self.states('shown')[0]), (('skipped', 'active'), 'active'))
        self.assertEqual([(w['title'], w['answer'], w['by']) for w in wishes.answered(self.conn, self.robin)][0], ('Video old', 'late', None))

    def test_the_sign(self):
        signs = lambda: [wishes.signature(self.conn, p, NOW) for p in (self.robin, self.noor, self.sam)]  # noqa: E731
        was = signs(); self.comes('n'); now = signs(); self.assertEqual([a == b for a, b in zip(was, now)], [False, False, True])
        self.judge('n', 'skip'); self.assertNotEqual(signs()[1], now[1])


class WordsTests(First):
    def setUp(self):
        super().setUp(); kids.change(self.conn, self.finn, look='older')

    def ask(self, text, child=None):
        return wishes.ask_words(self.conn, child or self.finn, text)

    def test_as_they_were_typed(self):
        i = self.ask('  Volcanoes   under \n the SEA '); self.assertIsNone(self.ask('Volcanoes under the SEA'))
        self.assertEqual([(w['kind'], w['subject'], w['id']) for w in wishes.waiting(self.conn, self.noor, NOW)], [('words', 'Volcanoes under the SEA', i)])
        self.assertEqual(wishes.how(self.conn, self.finn, NOW), {'time': '', 'subjects': [], 'words': ['Volcanoes under the SEA']})
        self.assertRaises(ValueError, wishes.answer, self.conn, i, self.robin, 'more', NOW)
        self.assertEqual(wishes.answer(self.conn, i, self.robin, 'sent', NOW), 'done'); self.assertTrue(self.ask('Volcanoes under the SEA'))
        self.assertEqual([(w['kind'], w['subject'], w['answer']) for w in wishes.answered(self.conn, self.noor)], [('words', 'Volcanoes under the SEA', 'sent')])

    def test_what_is_no_question(self):
        for wrong in ('', '   ', 'x' * 81, None, 3, ['sea']):
            self.assertRaises(ValueError, self.ask, wrong)
        self.assertRaises(ValueError, self.ask, 'volcanoes', self.lou)  # it has the younger look
        self.assertRaises(ValueError, kids.change, self.conn, self.lou, look='oldest'); self.assertTrue(self.ask('x' * 80))

    def test_five_at_a_time(self):
        first = [self.ask(f'wish {n}') for n in range(5)][0]; self.assertRaises(ValueError, self.ask, 'one more'); self.assertIsNone(self.ask('wish 3'))
        self.assertTrue(wishes.ask_subject(self.conn, self.finn, 'sea')); wishes.answer(self.conn, first, self.robin, 'no', NOW); self.assertTrue(self.ask('one more'))

    def test_thirty_days(self):
        self.ask('volcanoes'); wishes.expire(self.conn, datetime.now() + timedelta(days=31)); self.assertEqual(self.kinds(self.robin), [])


class MessageTests(Post, First):
    def setUp(self):
        super().setUp()
        people.save_server(self.conn, {'ntfy_server': self.post_office(), 'app_url': 'https://tube.example.com/'})
        for person in (self.robin, self.noor, self.sam):
            messages.turn(self.conn, person, True)

    def hour_later(self):
        """Everything that was, was an hour earlier."""
        earlier = lambda moment: moment and (datetime.fromisoformat(moment) - timedelta(minutes=61)).isoformat()  # noqa: E731
        for table, column in (('kids', 'told'), ('library', 'since')):
            for n, moment in self.conn.execute(f'SELECT rowid, {column} FROM {table}').fetchall():
                self.conn.execute(f'UPDATE {table} SET {column} = ? WHERE rowid = ?', (earlier(moment), n))
        messages.new_ones(self.conn)

    def test_once_an_hour_and_never_a_name(self):
        messages.new_ones(self.conn); self.assertEqual(self.got, [])
        self.comes('one'); messages.new_ones(self.conn); messages.new_ones(self.conn)
        self.assertEqual(self.paths(), sorted(f"/{messages.about(self.conn, p)['topic']}" for p in (self.robin, self.noor)))
        self.assertEqual({(body, h['click']) for _, h, body in self.got}, {('New videos wait until you have looked at them', f'https://tube.example.com/#child/{self.finn}')}); self.assertNotIn('Finn', str(self.got))
        self.comes('two', 'three'); messages.new_ones(self.conn); self.assertEqual(len(self.got), 2)
        self.hour_later(); self.assertEqual(len(self.got), 4)
        self.hour_later(); self.assertEqual(len(self.got), 4)  # nothing came since

    def test_not_about_what_was_answered_meanwhile(self):
        self.comes('one'); messages.new_ones(self.conn); self.comes('two'); self.judge('two', 'show'); self.hour_later()
        self.assertEqual(len(self.got), 2)

    def test_after_a_download_and_after_a_check(self):
        kit.youtube(self); downloads.want(self.conn, self.finn, {'id': 'newvideo001', 'title': 'x', 'url': 'https://www.youtube.com/watch?v=newvideo001'}, 'UCa')
        backend._download(backend._next_download()); self.assertEqual((self.states('newvideo001')[0], len(self.got)), ('waiting', 2))
        self.conn.execute("UPDATE kids SET told = ''"); self.conn.commit(); backend.check_for_new_videos('UCnothing'); self.assertEqual(len(self.got), 4)


class NightTests(First):
    def test_the_night_skips_what_nobody_answered(self):
        people.save_server(self.conn, {'bin_days': 7})
        self.comes('n'); library.remove(self.conn, self.lou, ['n'])
        self.conn.execute("UPDATE library SET since = ? WHERE video = 'n' AND state = 'waiting'", (kit.ago(days=31),)); self.conn.commit()
        backend._auto_delete_rejected()
        self.assertEqual((self.states('n')[0], self.in_the_bin('n'), self.new()), ('skipped', True, []))


if __name__ == '__main__':
    unittest.main()
