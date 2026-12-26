"""What was sent to a child waits in a present until it opens it."""
import unittest
from datetime import datetime, timedelta

import downloads
import kids
import kit
import library
import people
import presents
import wishes
from test_children import NOT_FOUND, Home


class Presents(Home):
    def setUp(self):
        super().setUp()
        self.b, self.t = self.browser('Robin'), self.tablet()

    def send(self, *vids, **more):
        for vid in vids:
            self.assertEqual(self.b.post(f'/children/{self.finn}/videos', {'video': vid, **more})[0], 200)

    def hill(self):
        return self.t.get('/kids')[1]

    def seen(self):
        return [v['id'] for v in self.hill()['videos']]

    def open(self):
        return self.t.post('/kids/present', {})

    def lasts(self, vid, seconds):
        self.conn.execute('UPDATE videos SET duration = ? WHERE id = ?', (seconds, vid)); self.conn.commit()

    def child(self):
        return self.b.get(f'/children/{self.finn}')[1]


class Waiting(Presents):
    def test_what_was_sent_is_not_on_the_hill_yet(self):
        self.assertIsNone(self.hill()['present']); self.send('a1', 'b1'); got = self.hill()
        self.assertEqual((got['present'], got['videos'], got['channels'], got['coming']), ({'videos': 2, 'later': 0, 'from': ['Robin']}, [], [], None))

    def test_nobody_reaches_it_before_it_is_open(self):
        self.send('a1')
        for path in ('/kids/videos/a1/picture', '/kids/now?video=a1'):
            got = self.t.get(path); self.assertTrue(got == NOT_FOUND or got[1]['goes_on'] is False, path)
        self.assertEqual(self.t.post('/kids/playing', {'video': 'a1', 'time': 5, 'seconds': 5})[0], 404); self.assertEqual(self.t.put('/kids/videos/a1/star', {})[0], 404)
        self.assertEqual((self.t.get('/kids/videos?q=a1')[1], self.t.get('/kids/videos?only=new')[1]), ([], []))

    def test_the_hill_is_another_one(self):
        signs = [self.t.get('/kids/now')[1]['sign']]
        for act in (lambda: self.send('a1'), lambda: self.send('b1'), self.open):
            act(); signs.append(self.t.get('/kids/now')[1]['sign'])
        self.assertEqual(len(set(signs)), 4); self.assertIsNone(self.t.get('/kids/now')[1]['present'])

    def test_a_channel_goes_on_as_it_did(self):
        self.give(); self.assertEqual((len(self.seen()), self.hill()['present']), (3, None))
        kit.video(self.conn, 'a4', self.robin, channel_id='UCa'); downloads.pass_on(self.conn, self.robin, 'a4', 'UCa', False, added='2026-12-24T09:00:00+00:00', placed='2026-12-24T09:00:00+00:00'); self.conn.commit()
        self.assertEqual((len(self.seen()), self.hill()['present']), (4, None))

    def test_what_it_sees_already_stays(self):
        self.give(); self.send('a2'); got = self.hill(); self.assertEqual((got['present'], got['videos'][0]['id'], got['videos'][0]['sent']['name'], len(got['videos'])), (None, 'a2', 'Robin', 3))

    def test_sent_twice_is_in_it_once(self):
        self.send('a1', 'a1'); self.assertEqual(self.hill()['present']['videos'], 1)

    def test_what_a_grown_up_did_not_look_at_yet(self):
        self.conn.execute('UPDATE videos SET adult = 1 WHERE id = ?', ('a1',)); self.conn.commit(); self.send('a1'); self.assertIsNone(self.hill()['present'])

    def test_from_a_member(self):
        self.assertEqual(self.b.post('/videos/a1/send', {'to': self.finn})[0], 200); self.assertEqual((self.hill()['present']['videos'], self.seen()), (1, []))

    def test_to_a_member_nothing_is_wrapped(self):
        self.assertEqual(self.b.post('/videos/a1/send', {'to': self.sam})[0], 200); self.assertEqual(library.line(self.conn, self.sam, 'a1')['wrapped'], 0)

    def test_in_a_channel_that_was_made_for_it(self):
        own = self.b.post(f'/children/{self.finn}/own', {'name': 'Trains'})[1]['own'][0]['id']; self.send('a1', own=own); self.assertEqual((self.hill()['channels'], self.hill()['present']['videos']), ([], 1))
        self.open(); self.assertEqual([(c['name'], c['videos']) for c in self.hill()['channels']], [('Trains', 1)])

    def test_the_file_is_gone(self):
        self.send('a1'); self.conn.execute("UPDATE videos SET file_path = '' WHERE id = 'a1'"); self.conn.commit(); self.assertIsNone(self.hill()['present'])


class OnItsWay(Presents):
    def setUp(self):
        super().setUp()
        for vid in ('n1', 'n2'):
            library.wish(self.conn, self.finn, vid, 'uncategorized'); library.sent(self.conn, self.robin, self.finn, vid, asked=vid == 'n2')
        self.conn.commit()

    def arrives(self, vid):
        downloads.arrive(self.conn, {'id': vid, 'title': vid, 'channel_id': 'UCz', 'channel_name': 'Z', 'duration': 300, 'file_path': f'/d/{vid}.mp4', 'downloaded_at': '2026-12-24T09:00:00+00:00'}); self.conn.commit()

    def test_it_is_in_the_present_when_it_is_there(self):
        self.assertIsNone(self.hill()['present']); self.arrives('n1'); self.assertEqual((self.hill()['present'], self.seen()), ({'videos': 1, 'later': 0, 'from': ['Robin']}, []))
        self.assertEqual(library.line(self.conn, self.finn, 'n1')['wrapped'], 1); self.arrives('n2'); self.assertEqual(library.line(self.conn, self.finn, 'n2')['wrapped'], 2)

    def test_turned_off_meanwhile(self):
        self.b.put(f'/children/{self.finn}', {'wraps': False}); self.arrives('n1'); self.assertEqual((self.hill()['present'], self.seen()), (None, ['n1']))


class Opening(Presents):
    def test_it_comes_out(self):
        self.send('a1', 'b1'); status, got = self.open(); self.assertEqual((status, sorted(f['id'] for f in got['films']), {f['sent']['name'] for f in got['films']}), (200, ['a1', 'b1'], {'Robin'}))
        self.assertEqual((got['sign'], self.hill()['present'], sorted(self.seen())), (self.hill()['sign'], None, ['a1', 'b1'])); self.assertEqual(self.t.post('/kids/playing', {'video': 'a1', 'time': 5, 'seconds': 5})[0], 200)

    def test_nothing_in_it(self):
        self.assertEqual(self.open()[1]['films'], [])

    def test_only_for_a_child(self):
        self.assertEqual(self.b.post('/kids/present', {})[0], 404)

    def test_its_own(self):
        self.send('a1'); lou = self.tablet('Noor', child=self.lou); self.assertEqual(lou.post('/kids/present', {})[1]['films'], []); self.assertEqual(self.hill()['present']['videos'], 1)

    def test_in_the_evening_only_what_is_short(self):
        self.send('a1', 'a2', 'a3'); self.lasts('a1', 600); self.lasts('a2', 3600); self.lasts('a3', 0); kids.change(self.conn, self.finn, school=9)
        self.assertEqual(self.hill()['present'], {'videos': 1, 'later': 2, 'from': ['Robin']}); self.assertEqual([f['id'] for f in self.open()[1]['films']], ['a1'])
        self.assertEqual((self.hill()['present'], self.seen()), ({'videos': 0, 'later': 2, 'from': ['Robin']}, ['a1'])); self.assertEqual(self.open()[1]['films'], [])
        self.clock += timedelta(days=1); kids.change(self.conn, self.finn, school=60); self.assertEqual(self.hill()['present']['videos'], 2)

    def test_at_night_it_sleeps(self):
        self.send('a1'); kids.change(self.conn, self.finn, school=0); self.assertEqual(self.hill()['present'], {'videos': 0, 'later': 1, 'from': ['Robin']})
        self.assertEqual(self.open()[1]['films'], []); self.assertEqual(library.line(self.conn, self.finn, 'a1')['wrapped'], 1)

    def test_very_many(self):
        for i in range(50): kit.video(self.conn, f'm{i:02}', self.robin, channel_id='UCa')
        self.conn.commit(); self.send(*(f'm{i:02}' for i in range(50))); self.assertEqual((self.hill()['present']['videos'], len(self.open()[1]['films'])), (50, 40)); self.assertIsNone(self.hill()['present'])
        self.assertEqual(len(self.t.get('/kids/videos?start=40')[1]), 10)


class GrownUps(Presents):
    def test_they_see_what_waits(self):
        self.assertEqual((self.child()['present'], self.child()['wraps']), ([], True)); self.send('a1'); kids.change(self.conn, self.finn, look='older'); wishes.ask_words(self.conn, self.finn, 'trains'); self.conn.commit()
        self.send('b1', wish=self.child()['wishes'][0]['id']); got = {v['id']: v for v in self.child()['present']}
        self.assertEqual({k: (v['title'], v['by'], v['asked']) for k, v in got.items()}, {'a1': ('Video a1', self.robin, False), 'b1': ('Video b1', self.robin, True)}); self.assertTrue(all(v['at'] and v['duration'] for v in got.values()))
        self.open(); self.assertEqual(self.child()['present'], [])

    def test_show_it_now(self):
        self.send('a1', 'a2'); status, got = self.b.post(f'/children/{self.finn}/present', {}); self.assertEqual((status, got['present'], self.hill()['present'], sorted(self.seen())), (200, [], None, ['a1', 'a2'])); self.assertEqual(self.hill()['videos'][0]['sent']['name'], 'Robin')
        self.assertEqual(self.browser('Noor').post(f'/children/{self.finn}/present', {}), NOT_FOUND)

    def test_no_presents(self):
        self.send('a1'); got = self.b.put(f'/children/{self.finn}', {'wraps': False})[1]; self.assertEqual((got['wraps'], got['present'], self.seen()), (False, [], ['a1']))
        self.send('a2'); self.assertEqual((self.hill()['present'], self.seen()[0]), (None, 'a2')); self.assertEqual(self.b.put(f'/children/{self.finn}', {'wraps': 'x'})[0], 400)

    def test_taken_back_and_given_again(self):
        self.send('a1'); self.assertEqual(self.b.delete(f'/children/{self.finn}/videos/a1')[0], 200); self.assertIsNone(self.hill()['present']); self.assertEqual(library.line(self.conn, self.finn, 'a1')['wrapped'], 0)
        library.take_back(self.conn, self.finn, 'a1'); self.conn.commit(); self.assertEqual(self.seen(), ['a1'])

    def test_who_grows_up_has_nothing_wrapped(self):
        self.send('a1'); kids.grown(self.conn, self.finn); self.conn.commit(); self.assertEqual(library.line(self.conn, self.finn, 'a1')['wrapped'], 0)

    def test_the_singles_say_so(self):
        self.send('a1'); self.assertEqual([(v['id'], v['wrapped']) for v in self.b.get(f'/children/{self.finn}/videos')[1]['videos']], [('a1', True)]); self.open(); self.assertFalse(self.b.get(f'/children/{self.finn}/videos')[1]['videos'][0]['wrapped'])


if __name__ == '__main__':
    unittest.main()
