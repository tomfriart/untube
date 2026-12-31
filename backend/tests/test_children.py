"""What a child reaches, and what who looks after it can do."""
import unittest
from datetime import datetime, timedelta
from unittest import mock

import cleaning
import downloads
import following
import kids
import kit
import library
import messages
import people
import schema
import signing
import watching
import wishes
from test_door import NOOR, ROBIN, Browser
from test_messages import Post

backend = kit.backend
NOT_FOR_KIDS = (403, {'error': 'This is not for a Kids profile.', 'kids': True})
NOT_FOUND = (404, {'error': 'Not found'})


class Home(unittest.TestCase):
    """Robin looks after Finn, Noor after Lou, and Sam after nobody. It is Thursday, ten o'clock."""

    def setUp(self):
        for patch in (mock.patch.object(backend, 'API_KEY', ''), mock.patch.object(kids, 'now', lambda: self.clock)):
            patch.start(); self.addCleanup(patch.stop)
        self.clock = datetime(2026, 12, 24, 10, 0)
        self.conn = kit.empty_library(self)
        self.who = {**kit.family(self.conn), 'Lou': people.add(self.conn, 'Lou', 'child')}
        self.robin, self.noor, self.sam, self.finn, self.lou = (self.who[n] for n in ('Robin', 'Noor', 'Sam', 'Finn', 'Lou'))
        kids.add(self.conn, self.finn, self.robin, 'en'); kids.add(self.conn, self.lou, self.noor, 'nl')
        for cid, name in (('UCa', 'Channel A'), ('UCb', 'Channel B')):
            following.follow(self.conn, self.robin, {'id': cid, 'name': name, 'thumbnail': f'https://yt3.ggpht.com/{cid}'})
        for vid in ('a1', 'a2', 'a3'):
            kit.video(self.conn, vid, self.robin, channel_id='UCa')
        kit.video(self.conn, 'b1', self.robin, channel_id='UCb')
        self.conn.commit()

    def browser(self, *names):
        """A browser on which these signed in, the last one still is in."""
        b = Browser()
        for name in names:
            self.assertEqual(b.sign_in(name, f'the password of {name}')[0], 200)
        return b

    def tablet(self, *names, child=None):
        """And which is open for a child."""
        b = self.browser(*(names or ('Robin',)))
        self.assertEqual(b.post('/door/open', {'person': child or self.finn})[0], 200)
        return b

    def give(self, cid='UCa', child=None, robin=None):
        got = (robin or self.browser('Robin')).put(f'/children/{child or self.finn}/channels/{cid}', {})
        self.assertEqual(got[0], 200, got)
        return got[1]


class OpenTests(Home):
    def test_a_tap_opens_a_child(self):
        b = self.browser('Robin')
        self.assertEqual([p['name'] for p in b.get('/me')[1]['children']], ['Finn'])
        status, got = b.post('/door/open', {'person': self.finn})
        self.assertEqual((status, got['person']), (200, self.finn))
        me = b.get('/me')[1]
        self.assertEqual((me['name'], me['role'], me['others'], me['children'], me['shared'], me['language']), ('Finn', 'child', [], [], True, 'en'))
        kids.change(self.conn, self.finn, language='nl')
        self.assertEqual(b.get('/me')[1]['language'], 'nl')  # that of its profile, not of whoever opened it
        self.assertEqual(b.get('/feed'), NOT_FOR_KIDS)

    def test_only_where_somebody_who_looks_after_it_signed_in(self):
        b = self.browser('Robin')
        self.assertEqual(b.post('/door/open', {'person': self.lou})[0], 404)
        self.assertEqual(Browser().post('/door/open', {'person': self.finn})[0], 401)
        b = self.browser('Robin', 'Noor')
        self.assertEqual({p['name']: (p['role'], p['pin']) for p in b.door()['people']}, {'Robin': ('admin', 0), 'Noor': ('member', 0), 'Finn': ('child', 0), 'Lou': ('child', 0)})
        self.assertEqual(b.post('/door/open', {'person': self.lou})[0], 200)
        self.assertEqual(b.post('/door/open', {'person': self.finn})[0], 200)  # as on "Who's watching?"

    def test_a_child_has_no_password_and_no_pin(self):
        for wrong in (lambda: signing.set_password(self.conn, self.finn, 'a long password', signing.now()), lambda: signing.set_pin(self.conn, self.finn, '1234')):
            with self.assertRaises(ValueError):
                wrong()
        self.assertEqual(Browser().sign_in('Finn', '')[0], 403)

    def test_it_closes_when_the_grown_up_signs_out(self):
        phone, tablet = self.browser('Robin'), self.tablet()
        self.assertEqual(tablet.get('/kids')[0], 200)
        signing.sign_out_everywhere(self.conn, self.robin)
        self.assertEqual(tablet.get('/kids'), (401, {'error': 'Sign in first.', 'door': 'sign-in'}))
        self.conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (self.finn, self.sam)); self.conn.commit()
        for others, door in ((('Sam', 'Robin'), 200), (('Noor', 'Robin'), 401)):  # Sam looks after Finn as well
            with self.subTest(others):
                tablet = self.tablet(*others)
                device = self.conn.execute('SELECT MAX(id) FROM devices').fetchone()[0]
                signing.sign_out(self.conn, {'id': device}, self.robin)
                self.assertEqual(tablet.get('/kids')[0], door)

    def test_the_way_out_asks_a_grown_up(self):
        b = self.tablet()
        for path in ('/door/leave', '/door/sign-out'):
            self.assertEqual(b.post(path), (403, {'error': 'A grown-up has to do this.', 'kids': True}))
        self.assertEqual(b.get('/kids')[1]['leave'], {'pin': False, 'people': [{'id': self.robin, 'name': 'Robin'}]})
        self.assertEqual(b.post('/kids/leave', {'pin': ''}), (403, {'error': 'Wrong PIN.', 'left': 4}))
        self.assertEqual(b.post('/kids/leave', {'person': self.robin, 'password': 'wrong'}), (403, {'error': 'Wrong password.', 'left': 4}))
        self.assertEqual(b.post('/kids/leave', {'person': self.noor, 'password': NOOR})[0], 404)  # never signed in here
        self.assertEqual(b.post('/kids/leave', {'person': self.robin, 'password': ROBIN}), (200, {'ok': True, 'at': 'who'}))
        # Whoever holds the device says who it is: nobody's UnTube is open.
        self.assertEqual((b.get('/kids'), b.get('/me')[0], b.get('/door')[1]['at']), ((401, {'error': 'Sign in first.', 'door': 'who'}), 401, 'who'))

    def test_out_with_a_pin(self):
        signing.set_pin(self.conn, self.robin, '1357'); signing.set_pin(self.conn, self.noor, '9999')
        self.browser('Robin').put(f'/children/{self.finn}/pin', {'pin': '246810'})
        b = self.tablet()
        self.assertEqual(b.get('/kids')[1]['leave']['pin'], True)
        self.assertEqual(b.post('/kids/leave', {'pin': '9999'})[0], 403)
        self.assertEqual(b.post('/kids/leave', {'pin': '1357'}), (200, {'ok': True, 'at': 'who'}))
        self.assertEqual(b.get('/me')[0], 401)
        # The PIN to leave may be known to a babysitter: it opens nobody's UnTube.
        b = self.tablet()
        self.assertEqual(b.post('/kids/leave', {'pin': '246810'}), (200, {'ok': True, 'at': 'who'}))
        self.assertEqual((b.get('/kids'), b.get('/me')[0]), ((401, {'error': 'Sign in first.', 'door': 'who'}), 401))
        self.browser('Robin').put(f'/children/{self.finn}/pin', {'pin': '1357'})  # the same digits as one's own
        self.assertEqual(self.tablet().post('/kids/leave', {'pin': '1357'})[1]['at'], 'who')
        b = self.tablet('Noor', 'Robin')
        self.assertEqual(b.post('/kids/leave', {'pin': '9999'}), (200, {'ok': True, 'at': 'who'}))  # others use it too
        self.assertEqual(b.get('/kids'), (401, {'error': 'Sign in first.', 'door': 'who'}))

    def test_guessing_the_pin(self):
        signing.set_pin(self.conn, self.robin, '1357')
        b = self.tablet()
        got = [b.post('/kids/leave', {'pin': '0000'}) for _ in range(5)]
        self.assertEqual(([g[0] for g in got], got[-1][1]['wait']), ([403] * 4 + [429], 30))
        self.assertEqual(b.post('/kids/leave', {'pin': '1357'})[0], 429)

    def test_only_a_child_leaves_this_way(self):
        b = self.browser('Robin')
        self.assertEqual([b.post('/kids/leave', {'pin': '1'}), b.get('/kids'), b.get('/kids/now'), b.post('/kids/playing', {'video': 'a1'})], [NOT_FOUND] * 4)


class WatchTests(Home):
    def setUp(self):
        super().setUp()
        self.give()
        self.b = self.tablet()

    def media(self, vid, b=None):
        path = self.conn.execute('SELECT file_path FROM videos WHERE id = ?', (vid,)).fetchone()[0]
        return (b or self.b).client.get('/media/' + path, base_url=self.b.at).status_code

    def test_what_a_child_sees(self):
        got = self.b.get('/kids')[1]
        self.assertEqual((got['language'], got['look'], got['aloud'], got['time']['left']), ('en', 'younger', True, 3600))
        self.assertEqual(got['channels'], [{'id': 'UCa', 'name': 'Channel A', 'picture': '/api/kids/channels/UCa/picture', 'videos': 3}])
        self.assertEqual({v['id'] for v in got['videos']}, {'a1', 'a2', 'a3'})
        self.assertEqual({k: got['videos'][0][k] for k in ('channel', 'duration', 'time')}, {'channel': 'UCa', 'duration': 300, 'time': 0})
        self.assertEqual(set(got['videos'][0]), {'id', 'title', 'channel', 'duration', 'time', 'file_path', 'codec', 'picture', 'star'})
        self.assertEqual({v['id'] for v in self.b.get('/kids/videos?channel=UCa')[1]}, {'a1', 'a2', 'a3'})
        self.assertEqual(self.b.get('/kids/videos?channel=UCb')[1], [])

    def test_the_order(self):
        for vid, place, minutes in (('a1', 100, 60), ('old', 300, 50), ('older', 290, 90), ('a2', 200, 5)):
            if vid.startswith('old'):
                kit.video(self.conn, vid, self.finn, channel_id='UCa', duration=300)
            watching.set_time(self.conn, self.finn, vid, place)
            self.conn.execute('UPDATE watch_progress SET updated_at = ? WHERE video_id = ?', (kit.ago(minutes=minutes), vid))
        following.follow(self.conn, self.finn, {'id': 'UCb'})
        for vid, days in (('b2', 4), ('b3', 5)):
            kit.video(self.conn, vid, self.finn, channel_id='UCb', placed=kit.ago(days=days))
        kit.video(self.conn, 'a4', self.finn, channel_id='UCa', placed=kit.ago(days=2))
        self.conn.commit()
        self.assertEqual([v['id'] for v in self.b.get('/kids')[1]['videos']], ['a2', 'a1', 'a3', 'b2', 'a4', 'b3', 'older', 'old'])
        self.assertEqual([v['id'] for v in self.b.get('/kids/videos?channel=UCa')[1]], ['a2', 'a1', 'a3', 'a4', 'older', 'old'])

    def test_in_the_evening_only_short_ones(self):
        for vid, minutes in (('film', 90), ('half', 50), ('long', 45), ('longer', 60)):
            kit.video(self.conn, vid, self.finn, channel_id='UCa', duration=minutes * 60)
        watching.set_time(self.conn, self.finn, 'half', 25 * 60)
        ids = lambda: [v['id'] for v in self.b.get('/kids')[1]['videos']]  # noqa: E731
        self.assertEqual(len(ids()), 7)
        self.clock = self.clock.replace(hour=18, minute=55)
        self.assertEqual(sorted(ids()), ['a1', 'a2', 'a3', 'half'])
        self.conn.execute("DELETE FROM library WHERE person = ? AND video IN ('a1', 'a2', 'a3', 'half')", (self.finn,)); self.conn.commit()
        kit.video(self.conn, 'endless', self.finn, channel_id='UCa', duration=99 * 60)
        self.assertEqual(sorted(ids()), ['film', 'long', 'longer'])
        self.clock = self.clock.replace(hour=20)
        got = self.b.get('/kids')[1]
        self.assertEqual((got['time']['part'], got['videos'], len(got['channels'])), ('night', [], 1))

    def test_nothing_else_exists(self):
        for vid, person, state in (('robins', self.robin, 'active'), ('rejected', self.finn, 'rejected'), ('waits', self.finn, 'waiting'), ('removed', self.finn, 'removed'), ('nobodys', None, '')):
            kit.video(self.conn, vid, person, state)
        for vid in ('robins', 'rejected', 'waits', 'removed', 'nobodys', 'b1', 'nothing'):
            with self.subTest(vid):
                self.assertEqual(self.b.get(f'/kids/videos/{vid}/picture')[0], 404)
                self.assertEqual(self.b.post('/kids/playing', {'video': vid, 'time': 10, 'seconds': 10}), NOT_FOUND)
                self.assertEqual(self.b.get(f'/kids/now?video={vid}')[1]['goes_on'], False)
                self.assertEqual(self.b.get(f'/sponsorblock/{vid}')[0], 404)
                if vid != 'nothing':
                    self.assertEqual(self.media(vid), 404)
        self.assertEqual((self.media('a1'), self.b.get('/kids/channels/UCb/picture')[0]), (200, 404))
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM watch_progress WHERE person = ?', (self.finn,)).fetchone()[0], 0)
        for path in ('/watch/a1', '/videos/a1/thumb', '/videos/a1/subtitles', '/thumb?url=https://i.ytimg.com/x', '/settings', '/changes', '/channels', '/children/%d' % self.finn, '/admin/people'):
            self.assertEqual(self.b.get(path), NOT_FOR_KIDS, path)

    def test_its_pictures(self):
        with mock.patch.object(backend, '_fetch_remote_image', return_value=(b'picture', 'image/jpeg')) as asked:
            self.conn.execute("UPDATE videos SET thumbnail = 'https://i.ytimg.com/vi/a1/hq.jpg' WHERE id = 'a1'"); self.conn.commit()
            for path in ('/kids/channels/UCa/picture', '/kids/videos/a1/picture'):
                self.b.get(path)
                self.assertEqual((self.b.last.status_code, self.b.last.data), (200, b'picture'), path)
            self.assertEqual([c.args[0] for c in asked.mock_calls], ['https://yt3.ggpht.com/UCa', 'https://i.ytimg.com/vi/a1/hq.jpg'])

    def test_playing_counts_and_ends(self):
        self.conn.execute('INSERT INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (self.finn, '2026-12-24', 3585)); self.conn.commit()
        got = self.b.post('/kids/playing', {'video': 'a1', 'time': 30, 'seconds': 10})[1]
        self.assertEqual((got['time']['left'], got['time']['part'], got['goes_on']), (5, 'evening', True))
        got = self.b.post('/kids/playing', {'video': 'a1', 'time': 40, 'seconds': 10})[1]
        self.assertEqual((got['time']['left'], got['time']['part'], got['goes_on']), (0, 'night', True))
        self.assertEqual((self.media('a1'), self.media('a2'), self.b.get('/kids/now?video=a2')[1]['goes_on']), (200, 404, False))
        self.clock += timedelta(minutes=30)
        self.assertEqual((self.media('a1'), self.b.post('/kids/playing', {'video': 'a1', 'time': 50, 'seconds': 10})[1]['goes_on']), (404, False))
        self.assertEqual(self.b.post('/kids/playing', {'video': 'a1'})[0], 200)
        for wrong in ({'video': 'a1', 'time': 'x'}, {'video': 'a1', 'seconds': None}, {'video': 'a1', 'time': float('inf')}):
            self.assertEqual(self.b.post('/kids/playing', wrong)[0], 400, wrong)

    def test_robin_is_not_held_up(self):
        self.browser('Robin').post(f'/children/{self.finn}/stop')
        self.assertEqual((self.media('a1'), self.media('a1', self.browser('Robin'))), (404, 200))

    def test_the_tablet_hears_of_changes(self):
        sign, robin = lambda: self.b.get('/kids/now')[1]['sign'], self.browser('Robin')
        seen = [sign()]
        self.assertEqual(sign(), seen[0])
        self.assertEqual(self.b.get('/kids')[1]['sign'], seen[0])
        for change in (lambda: self.give('UCb', robin=robin), lambda: robin.put(f'/children/{self.finn}', {'language': 'nl'}), lambda: robin.post(f'/children/{self.finn}/stop'),
                       lambda: robin.post(f'/children/{self.finn}/more', {'minutes': 15}), lambda: robin.ask('DELETE', f'/children/{self.finn}/channels/UCb')):
            change()
            seen.append(sign())
        self.assertEqual([a == b for a, b in zip(seen, seen[1:])], [False] * 5)


class OwnThingsTests(Post, Home):
    """The star, the own figure and asking."""

    def setUp(self):
        super().setUp()
        self.give()
        people.save_server(self.conn, {'ntfy_server': self.post_office(), 'app_url': 'https://tube.example.com/'})
        messages.turn(self.conn, self.robin, True); self.conn.commit()
        self.b = self.tablet()

    def cards(self, path=''):
        return self.b.get(path)[1] if path else self.b.get('/kids')[1]['videos']

    def test_the_star(self):
        self.assertEqual({c['id']: c['star'] for c in self.cards()}, {'a1': False, 'a2': False, 'a3': False})
        was = self.b.get('/kids')[1]['sign']
        got = self.b.put('/kids/videos/a2/star', {}); self.assertEqual((got[0], got[1]['ok']), (200, True)); self.assertNotEqual(got[1]['sign'], was)
        self.assertEqual(self.b.get('/kids')[1]['sign'], got[1]['sign'])
        self.assertEqual(([c['id'] for c in self.cards('/kids/videos?stars=1')], [c['id'] for c in self.cards() if c['star']]), (['a2'], ['a2']))
        self.assertEqual(self.b.delete('/kids/videos/a2/star')[1]['sign'], was); self.assertEqual(self.cards('/kids/videos?stars=1'), [])
        for vid in ('b1', 'nothing'):  # of Robin alone, and of nobody
            self.assertEqual((self.b.put(f'/kids/videos/{vid}/star', {}), self.b.delete(f'/kids/videos/{vid}/star')), (NOT_FOUND, NOT_FOUND))
        self.assertEqual(self.browser('Robin').put('/kids/videos/a1/star', {}), NOT_FOUND)

    def test_a_favourite_stays_when_there_is_cleaning(self):
        self.b.put('/kids/videos/a1/star', {})
        self.conn.execute("UPDATE library SET added = '2020-01-01T00:00:00+00:00' WHERE person = ?", (self.finn,))
        for vid in ('a1', 'a2'):
            self.conn.execute("INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?, ?, 300, '2020-01-01T00:00:00+00:00')", (self.finn, vid))
        following.change(self.conn, self.finn, 'UCa', {'keep_last_n': 1}); self.conn.commit()
        s = {**people.settings(self.conn, self.finn), 'auto_delete_days': 30, 'smart_retention_days': 1, 'smart_retention_protect_liked': False}
        self.assertEqual((cleaning.old(self.conn, self.finn, s), cleaning.watched(self.conn, self.finn, s)), (['a2', 'a3'], ['a2']))
        out, = cleaning.over_limit(self.conn, self.finn, lambda path: 1).values(); self.assertNotIn('a1', out); self.assertEqual(len(out), 1)

    def test_in_the_evening_favourites_are_short_too(self):
        self.conn.execute("UPDATE videos SET duration = CASE id WHEN 'a1' THEN 3600 ELSE 300 END"); self.conn.commit()
        for vid in ('a1', 'a2'):
            self.b.put(f'/kids/videos/{vid}/star', {})
        self.conn.execute('INSERT INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (self.finn, '2026-12-24', 55 * 60)); self.conn.commit()
        self.assertEqual([c['id'] for c in self.cards('/kids/videos?stars=1')], ['a2'])

    def test_what_was_sent_comes_first_until_it_is_watched(self):
        self.conn.execute("UPDATE library SET sent_by = ?, sent_at = '2026-12-24T09:00:00+00:00' WHERE person = ? AND video = 'a3'", (self.robin, self.finn))
        self.conn.execute("INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?, 'a1', 100, '2026-12-24T08:00:00+00:00')", (self.finn,)); self.conn.commit()
        cards = self.cards(); self.assertEqual([c['id'] for c in cards], ['a3', 'a1', 'a2']); self.assertEqual((cards[0]['sent'], 'sent' in cards[1]), ({'name': 'Robin', 'shape': '', 'tint': 0}, False))
        self.b.post('/kids/playing', {'video': 'a3', 'time': 20, 'seconds': 20}); self.assertNotIn('sent', next(c for c in self.cards() if c['id'] == 'a3'))

    def test_the_own_figure(self):
        was = self.b.get('/kids')[1]['sign']
        self.assertEqual(self.b.put('/kids/me', {'shape': 'c4', 'tint': 5})[0], 200)
        self.assertEqual({k: self.b.get('/me')[1][k] for k in ('shape', 'tint', 'name')}, {'shape': 'c4', 'tint': 5, 'name': 'Finn'}); self.assertNotEqual(self.b.get('/kids')[1]['sign'], was)
        for wrong in ({'shape': 'star', 'tint': 1}, {'shape': 'c4', 'tint': 8}, {'shape': 'c4', 'tint': True}, {'name': 'Boss'}, {}):
            self.assertEqual(self.b.put('/kids/me', wrong)[0], 400, wrong)
        self.assertEqual(self.browser('Robin').put('/kids/me', {'shape': 'c4', 'tint': 5}), NOT_FOUND)

    def test_what_it_wears(self):
        self.assertNotIn('wears', self.b.get('/me')[1]); was = self.b.get('/kids')[1]['sign']
        self.assertEqual(self.b.put('/kids/me', {'shape': 'c4', 'tint': 5, 'wears': 'crown/grin/ball'})[0], 200)
        self.assertEqual(self.b.get('/me')[1]['wears'], 'crown/grin/ball'); self.assertNotEqual(self.b.get('/kids')[1]['sign'], was)
        self.assertEqual(self.b.put('/kids/me', {'shape': 'c6', 'tint': 1})[0], 200); self.assertEqual(self.b.get('/me')[1]['wears'], 'crown/grin/ball', 'another shape takes nothing off')
        for wrong in ('crown', 'crown/grin', 'crown/grin/ball/ball', 'ball/grin/crown', 'helmet//', '<b>//', 5, None, ['crown', '', ''], {}):
            self.assertEqual(self.b.put('/kids/me', {'shape': 'c9', 'tint': 2, 'wears': wrong})[0], 400, wrong)
        self.assertEqual({k: self.b.get('/me')[1][k] for k in ('shape', 'tint', 'wears')}, {'shape': 'c6', 'tint': 1, 'wears': 'crown/grin/ball'})  # nothing of what was wrong
        self.assertEqual(next(c for c in self.browser('Robin').get('/me')[1]['children'] if c['id'] == self.finn)['wears'], 'crown/grin/ball')
        who = self.b.get('/kids')[1]['who']  # its pages never ask for /me
        self.assertEqual((who['id'], who['name'], who['shape'], who['tint'], who['wears']), (self.finn, 'Finn', 'c6', 1, 'crown/grin/ball'))
        self.assertEqual(self.b.put('/kids/me', {'shape': 'c6', 'tint': 1, 'wears': '//'})[0], 200); self.assertNotIn('wears', self.b.get('/me')[1])

    def test_asking_for_something_to_see(self):
        got = self.b.get('/kids')[1]; self.assertEqual((got['guardians'], got['asks']), (['Robin'], {'time': '', 'subjects': [], 'words': []}))
        said = [self.b.post('/kids/ask', {'subject': 'trains'}) for _ in range(10)]
        self.assertEqual({(s, tuple(g['asks']['subjects'])) for s, g in said}, {(200, ('trains',))}); self.assertEqual(self.b.get('/kids')[1]['sign'], said[0][1]['sign'])
        self.assertEqual([(h['title'], body, h['click']) for _, h, body in self.got], [('UnTube', 'One of your children would like to see something', f'https://tube.example.com/#child/{self.finn}')])
        self.assertEqual([self.b.post('/kids/ask', wrong)[0] for wrong in ({'subject': 'horses'}, {}, {'time': False})], [400] * 3)
        self.assertEqual(self.browser('Robin').post('/kids/ask', {'subject': 'trains'}), NOT_FOUND)

    def test_asking_for_more_time(self):
        self.assertEqual(self.b.post('/kids/ask', {'time': True})[0], 409); self.assertEqual(self.got, [])
        self.clock = self.clock.replace(hour=19, minute=30); self.assertEqual(self.b.get('/kids')[1]['asks']['time'], 'may')
        self.assertEqual([self.b.post('/kids/ask', {'time': True})[1]['asks']['time'] for _ in range(3)], ['asked'] * 3)
        self.assertEqual([body for _, _, body in self.got], ['One of your children asks for more time']); self.assertNotIn('Finn', str(self.got))

    def test_everybody_who_looks_after_the_child_hears_it(self):
        self.conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (self.finn, self.noor)); messages.turn(self.conn, self.noor, True); messages.turn(self.conn, self.sam, True); self.conn.commit()
        self.b.post('/kids/ask', {'subject': 'sea'})
        self.assertEqual(self.paths(), sorted(f"/{messages.about(self.conn, p)['topic']}" for p in (self.robin, self.noor))); self.assertEqual(self.b.get('/kids')[1]['guardians'], ['Robin', 'Noor'])


NEW = 'newvideo001'  # on YouTube, not here


class SinglesTests(Home):
    """Single videos: finding them, sending them and taking them back."""

    def setUp(self):
        super().setUp(); kids.change(self.conn, self.finn, wraps=False)  # presents have tests of their own
        self.asked = []
        def search(words, n):
            self.asked.append(words)
            return [{'id': NEW, 'title': 'Trains in the snow', 'channel': 'Rails', 'duration': 300}, {'id': 'a1a1a1a1a1a', 'title': 'Long', 'channel': 'Rails', 'duration': 9000}]
        for name, does in (('_search_youtube', search), ('fetch_video_stub', lambda vid, url=None: {'id': vid, 'title': 'From YouTube', 'duration': 200}), ('_wake', lambda: None)):
            patch = mock.patch.object(backend, name, side_effect=does); setattr(self, name, patch.start()); self.addCleanup(patch.stop)
        self.r = self.browser('Robin')
        self.conn.execute("UPDATE videos SET title = 'Night train' WHERE id = 'a1'"); self.conn.commit()

    def send(self, video=NEW, by=None, child=None, **more):
        return (by or self.r).post(f'/children/{child or self.finn}/videos', {'video': video, **more})

    def list(self, by=None):
        return {v['id']: v['state'] for v in (by or self.r).get(f'/children/{self.finn}/videos')[1]['videos']}

    def state(self, vid, person=None):
        return (library.line(self.conn, person or self.finn, vid) or {}).get('state')

    def test_find(self):
        self.assertEqual([[v['id'] for v in self.r.get(f'/children/{self.finn}/find?{q}')[1]] for q in ('subject=trains', 'q=night', 'q=nothing', 'q=')], [['a1'], ['a1'], [], []])
        self.assertEqual([self.r.get(f'/children/{self.finn}/find{more}?{q}')[0] for q in ('subject=horses', '') for more in ('', '/youtube')], [400] * 4)
        self.assertEqual(self.asked, [])
        found = self.r.get(f'/children/{self.finn}/find/youtube?subject=trains')[1]
        self.assertEqual([(v['id'], v['there']) for v in found], [(NEW, False)]); self.assertEqual(self.asked, ['trains for kids'])  # Finn's page is in English

    def test_their_pictures(self):
        """Of what the child has or had, also when it is not in one's own list; of nothing else, and for nobody else."""
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        for vid in ('a1', 'a2', 'b1'):
            (backend.THUMBS_DIR / f'{vid}.jpg').write_bytes(b'picture'); self.addCleanup((backend.THUMBS_DIR / f'{vid}.jpg').unlink, missing_ok=True)
        self.send('a1'); library.remove(self.conn, 1, ['a1']); self.conn.commit()
        at = lambda vid: f'/children/{self.finn}/videos/{vid}/thumb'
        self.assertEqual(self.r.get('/videos/b1/thumb')[0], 200)
        self.r.get(at('a1')); self.assertEqual((self.r.last.status_code, self.r.last.data), (200, b'picture'))
        has = {v for v in library.states(self.conn, self.finn)}
        self.assertNotIn('b1', has); self.assertEqual([self.r.get(at(v))[0] for v in ('b1', 'nothing')], [404, 404])
        self.assertEqual(self.browser('Sam').get(at('a1'))[0], 404)

    def test_youtube_does_not_answer(self):
        for wrong in (OSError('no way'), lambda *_: None):
            self._search_youtube.side_effect = wrong
            self.assertEqual(self.r.get(f'/children/{self.finn}/find/youtube?q=x'), (502, {'error': 'YouTube did not answer. Try again in a moment.'}))
        self.assertEqual(self.r.get(f'/children/{self.finn}/find?q=night')[0], 200)

    def test_one_that_is_here(self):
        self.assertEqual(self.send('a1')[0], 200)
        self.assertEqual((self.list(), self.state('a1')), ({'a1': 'active'}, 'active')); self.assertEqual(self.tablet().get('/kids')[1]['videos'][0]['sent']['name'], 'Robin')
        got = self.r.get(f'/children/{self.finn}/videos')[1]['videos'][0]
        self.assertEqual(set(got), {'id', 'title', 'thumbnail', 'duration', 'channel', 'state', 'watched', 'own', 'under', 'wrapped', 'file'}); self.assertEqual(self.r.get(f'/children/{self.finn}')[1]['singles'], 1)

    def test_one_from_youtube(self):
        self.assertEqual(self.send(title='Trains in the snow', duration=300)[0], 200); self.fetch_video_stub.assert_not_called(); self.assertTrue(self._wake.called)
        row = self.conn.execute('SELECT * FROM downloads').fetchone()
        self.assertEqual((row['video_id'], row['title'], row['duration'], row['thumbnail'], row['priority']), (NEW, 'Trains in the snow', 300, f'https://i.ytimg.com/vi/{NEW}/mqdefault.jpg', downloads.BY_HAND))
        self.assertEqual((self.list(), library.wanted_by(self.conn, NEW), self.tablet().get('/kids')[1]['videos']), ({NEW: 'wanted'}, [self.finn], []))
        self.assertEqual(self.r.get(f'/children/{self.finn}/videos')[1]['videos'][0]['title'], 'Trains in the snow')
        self.arrives(); self.assertEqual((self.list(), self.tablet().get('/kids')[1]['videos'][0]['sent']['name']), ({NEW: 'active'}, 'Robin'))

    def arrives(self, **kw):
        downloads.arrive(self.conn, {'id': NEW, 'title': 'Trains in the snow', 'channel_id': 'UCz', 'channel_name': 'Rails', 'duration': 300, 'file_path': '/downloads/Rails/new.mp4', 'downloaded_at': kit.ago(minutes=1), **kw}); self.conn.commit()

    def test_without_a_title(self):
        self.send(); self.assertEqual(self.conn.execute('SELECT title, duration FROM downloads').fetchone()[:], ('From YouTube', 200))

    def test_too_long_for_who_sends_it(self):
        self.assertEqual(self.send(title='x', duration=9000), (400, {'error': 'Video is 150 min long; the limit is 60 min'})); self.assertEqual(self.list(), {})
        self.r.put('/admin/settings', {'max_video_duration': 180}); self.assertEqual(self.send(title='x', duration=9000)[0], 200)
        self.assertEqual(following.channel(self.conn, self.finn, 'uncategorized')['max_video_duration'], 180)  # so the download does not refuse it either

    def test_there_already_and_thrown_away(self):
        self.give(); self.assertEqual(self.send('a1')[0], 200)
        self.assertEqual((self.state('a1'), self.conn.execute("SELECT COUNT(*) FROM library WHERE video = 'a1'").fetchone()[0]), ('active', 2))
        self.assertEqual(self.r.delete(f'/children/{self.finn}/videos/a1')[0], 200); self.assertEqual((self.state('a1'), self.list(), self.state('a1', self.robin)), ('removed', {}, 'active'))
        self.assertEqual(self.send('a1')[0], 200); self.assertEqual((self.state('a1'), self.list()), ('active', {'a1': 'active'}))

    def test_for_18_and_over(self):
        self.conn.execute("UPDATE videos SET adult = 1 WHERE id = 'a1'"); self.conn.commit()
        self.send('a1'); self.send(title='x', duration=60); self.arrives(adult=1)
        self.assertEqual((self.list(), self.tablet().get('/kids')[1]['videos'], [(w['kind'], w['id'], w['adult']) for w in self.r.get(f'/children/{self.finn}')[1]['wishes']]), ({'a1': 'waiting', NEW: 'waiting'}, [], [('new', 'a1', True), ('new', NEW, True)]))

    def test_taking_back(self):
        self.send(title='x', duration=60); self.assertEqual(self.r.delete(f'/children/{self.finn}/videos/{NEW}')[0], 200)
        self.assertEqual((self.list(), self.conn.execute('SELECT COUNT(*) FROM downloads').fetchone()[0]), ({}, 0))
        self.assertEqual([self.r.delete(f'/children/{self.finn}/videos/{vid}') for vid in (NEW, 'b1')], [NOT_FOUND] * 2); self.assertEqual(self.state('b1', self.robin), 'active')

    def test_only_who_looks_after_the_child(self):
        n = self.browser('Noor')
        for method, path, body in (('GET', '/find?q=x', None), ('GET', '/find/youtube?q=x', None), ('GET', '/videos', None), ('GET', '/watched', None), ('POST', '/videos', {'video': 'a1'}), ('DELETE', '/videos/a1', None)):
            self.assertEqual(n.ask(method, f'/children/{self.finn}{path}', *([body] if body else [])), NOT_FOUND, path)
        self.assertEqual((self.asked, self.list()), ([], {}))

    def test_what_is_no_video_and_what_is_of_somebody_else(self):
        self.assertEqual([self.send(wrong)[0] for wrong in (None, 5, '', '../../etc', 'ytsearch5:x', 'x' * 12)], [400] * 3 + [404] * 3)
        kit.video(self.conn, 'hersonly001', self.noor, title='A secret'); self.conn.commit()
        people.change(self.conn, self.sam, asks=True); kids.add(self.conn, people.add(self.conn, 'Tess', 'child'), self.sam, 'en'); tess = people.by_name(self.conn, 'Tess'); s = self.browser('Sam')
        for vid in ('hersonly001', NEW):  # whoever asks first learns nothing and fetches nothing
            self.assertEqual(self.send(vid, s, tess, title='x', duration=60), NOT_FOUND)
        self.assertEqual((s.get(f'/children/{tess}/find/youtube?q=x')[0], self.asked, s.get(f'/children/{tess}/find?q=secret')[1]), (409, [], []))
        kit.video(self.conn, 'of-sam-0001', self.sam); self.conn.commit(); self.assertEqual(self.send('of-sam-0001', s, tess)[0], 200)
        self.assertEqual(self.r.get(f'/children/{self.finn}/find?q=secret')[1], [])

    def test_a_question_is_answered_by_sending(self):
        i = wishes.ask_subject(self.conn, self.finn, 'trains'); other = wishes.ask_subject(self.conn, self.lou, 'trains'); self.conn.commit()
        self.assertEqual(self.send('a1', wish=other)[0], 200); self.assertEqual(self.r.get(f'/children/{self.finn}')[1]['wishes'][0]['id'], i)
        self.send('a2', wish=i); self.send('a3', wish=i)
        self.assertEqual((self.r.get(f'/children/{self.finn}')[1]['wishes'], [w['answer'] for w in wishes.answered(self.conn, self.robin)], len(wishes.waiting(self.conn, self.noor, self.clock))), ([], ['sent'], 1))
        self.assertEqual(set(self.list()), {'a1', 'a2', 'a3'})

    def test_watched_this_week(self):
        self.give()
        for vid, days in (('a1', 1), ('a2', 6), ('a3', 8)):
            self.conn.execute('INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?,?,100,?)', (self.finn, vid, kit.ago(days=days)))
        self.conn.execute("INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?,'b1',100,?)", (self.robin, kit.ago(days=1))); self.conn.commit()
        got = self.r.get(f'/children/{self.finn}/watched')[1]
        self.assertEqual([(v['id'], v['time']) for v in got], [('a1', 100), ('a2', 100)]); self.assertEqual(set(got[0]), {'id', 'title', 'thumbnail', 'at', 'time', 'duration', 'file'})

    def test_which_file_to_watch(self):
        """With every video that who looks after the child may open, and with nothing else."""
        path = lambda vid: self.conn.execute('SELECT file_path FROM videos WHERE id = ?', (vid,)).fetchone()[0]
        of = lambda where: {v['id']: v['file'] for v in (lambda got: got['videos'] if isinstance(got, dict) else got)(self.r.get(f'/children/{self.finn}/{where}')[1])}
        self.send('a1'); self.send(title='Trains in the snow', duration=300)
        self.assertEqual(of('videos'), {'a1': path('a1'), NEW: ''}); self.assertTrue(path('a1'))
        self.assertEqual(of('find?q=night'), {'a1': path('a1')}); self.assertEqual(of('find/youtube?q=trains'), {NEW: ''})
        for vid in ('a1', 'b1'):
            self.conn.execute('INSERT INTO watch_progress (person, video_id, time, updated_at) VALUES (?,?,100,?)', (self.finn, vid, kit.ago(days=1)))
        library.remove(self.conn, self.robin, ['b1']); self.conn.commit()
        self.assertEqual(of('watched'), {'a1': path('a1'), 'b1': ''})  # b1 is of nobody here any more
        library.remove(self.conn, self.robin, ['a1']); self.conn.commit()
        self.assertEqual(of('watched')['a1'], path('a1'))  # the child has it still

    def test_send_in_the_menu_of_a_video(self):
        said = [self.r.post('/videos/a1/send', {'to': to, 'note': 'For you'})[0] for to in (self.finn, self.lou)]
        self.assertEqual((said, self.list()), ([200, 400], {'a1': 'active'})); self.assertEqual(library.line(self.conn, self.finn, 'a1')['note'], '')


class AnswerTests(Home):
    def ask(self, subject='trains', child=None):
        i = wishes.ask_subject(self.conn, child or self.finn, subject); self.conn.commit(); return i

    def test_answering(self):
        r, n, i = self.browser('Robin'), self.browser('Noor'), self.ask()
        self.assertEqual([n.post(f'/children/wishes/{i}', {'answer': 'no'}), r.post(f'/children/wishes/{i}', {'answer': 'sent'})[0], r.post(f'/children/wishes/{i}', {})[0], r.post('/children/wishes/999', {'answer': 'no'})], [NOT_FOUND, 400, 400, NOT_FOUND])
        self.assertEqual([r.post(f'/children/wishes/{i}', {'answer': 'no'})[1] for _ in range(2)], [{'done': True}, {'done': False}])

    def test_the_list_of_questions(self):
        r = self.browser('Robin'); self.ask(); self.ask('sea', self.lou); r.post(f"/children/wishes/{self.ask('music')}", {'answer': 'no'})
        got = r.get('/children/wishes')[1]
        self.assertEqual(([(w['subject'], w['who']['name']) for w in got['waiting']], [(w['subject'], w['answer'], w['by']['name']) for w in got['answered']]), ([('trains', 'Finn')], [('music', 'no', 'Robin')]))

    def test_more_time(self):
        r, b = self.browser('Robin'), self.tablet(); self.give(); self.clock = self.clock.replace(hour=19, minute=30)
        self.assertEqual(b.post('/kids/ask', {'time': True})[0], 200); w, = r.get(f'/children/{self.finn}')[1]['wishes']
        self.assertEqual((w['kind'], w['closes']), ('time', '19:00')); self.assertEqual(r.post(f"/children/wishes/{w['id']}", {'answer': 'more'})[1], {'done': True}); self.assertEqual(b.get('/kids/now')[1]['time']['left'], 900)

    def test_giving_time_or_stopping_is_an_answer_too(self):
        r, b = self.browser('Robin'), self.tablet(); self.clock = self.clock.replace(hour=19, minute=30)
        for path, body, answer in (('more', {'minutes': 5}, 'more'), ('stop', {}, 'no')):
            self.assertEqual(b.post('/kids/ask', {'time': True})[1]['asks']['time'], 'asked'); self.assertEqual(r.post(f'/children/{self.finn}/{path}', body)[1]['wishes'], [])
            self.assertEqual(wishes.answered(self.conn, self.robin)[0]['answer'], answer); self.clock += timedelta(minutes=10)

    def test_the_day_begins_anew(self):
        r, b = self.browser('Robin'), self.tablet(); again = lambda: r.post(f'/children/{self.finn}/reset')  # noqa: E731
        r.post(f'/children/{self.finn}/stop'); self.assertEqual((again()[0], b.get('/kids/now')[1]['time']['left']), (200, 3600))
        r.post(f'/children/{self.finn}/stop'); self.assertEqual(again()[1]['time'], {**again()[1]['time'], 'left': 3600, 'watched': 0, 'most': 3600, 'why': ''})
        self.assertEqual([x.post(f'/children/{self.finn}/reset')[0] for x in (self.browser('Noor'), b)], [404, 403])

    def test_that_is_an_answer_too(self):
        r, b = self.browser('Robin'), self.tablet(); kids.change(self.conn, self.finn, school=0, weekend=0)
        self.assertEqual(b.post('/kids/ask', {'time': True})[1]['asks']['time'], 'asked'); self.assertEqual(r.post(f'/children/{self.finn}/reset')[1]['wishes'], [])

    def test_the_number_and_the_sign(self):
        r, n = self.browser('Robin'), self.browser('Noor'); got = lambda b: b.get('/changes')[1]  # noqa: E731
        was = got(r)['topics']['asked'], got(n)['topics']['asked']; self.ask(); self.ask('sea')
        self.assertEqual((got(r)['counts']['wishes'], got(n)['counts']['wishes']), ({str(self.finn): 2}, {})); self.assertEqual((got(r)['topics']['asked'] != was[0], got(n)['topics']['asked'] != was[1]), (True, False))


class LookingAfterTests(Home):
    def test_the_page_of_a_child(self):
        r = self.browser('Robin')
        self.give(robin=r)
        self.conn.execute('INSERT INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (self.finn, '2026-12-24', 1200)); self.conn.commit()
        got = r.get(f'/children/{self.finn}')[1]
        self.assertEqual({k: got[k] for k in ('name', 'role', 'school', 'weekend', 'opens', 'closes', 'finish', 'language', 'aloud', 'may_ask', 'leave_digits', 'look')},
                         {'name': 'Finn', 'role': 'child', 'school': 60, 'weekend': 90, 'opens': '07:00', 'closes': '19:00', 'finish': True, 'language': 'en', 'aloud': True, 'may_ask': True, 'leave_digits': 0, 'look': 'younger'})
        self.assertEqual((got['time']['left'], got['time']['watched'], got['space']['most'], got['space']['full']), (2400, 1200, 0, False))
        self.assertEqual([(c['id'], c['name'], c['how'], c['videos']) for c in got['channels']], [('UCa', 'Channel A', 'all', 3), ('UCb', 'Channel B', 'no', 1)])
        self.conn.execute('UPDATE people SET space_gb = 1e-9 WHERE id = ?', (self.finn,)); self.conn.execute('UPDATE videos SET size = 5'); self.conn.commit()
        self.assertTrue(r.get(f'/children/{self.finn}')[1]['space']['full'])

    def test_what_can_be_set(self):
        r, at = self.browser('Robin'), f'/children/{self.finn}'
        got = r.put(at, {'school': 30, 'weekend': 120, 'opens': '08:00', 'closes': '18:30', 'finish': False, 'language': 'nl', 'aloud': False})[1]
        self.assertEqual({k: got[k] for k in ('school', 'opens', 'finish', 'language')}, {'school': 30, 'opens': '08:00', 'finish': False, 'language': 'nl'})
        self.assertEqual(r.put(at, {'school': -5}), (400, {'error': 'Choose a number of minutes, at most a day.'}))
        self.assertEqual(r.put(at, {'role': 'admin'})[0], 400)
        self.assertEqual(r.post(at + '/more', {'minutes': 15})[1]['time']['left'], 45 * 60)
        self.assertEqual(r.post(at + '/stop')[1]['time']['why'], 'stopped')
        self.assertEqual((r.put(at + '/pin', {'pin': '4321'})[1]['leave_digits'], r.put(at + '/pin', {'pin': '12'})[0], r.put(at + '/pin', {'pin': ''})[1]['leave_digits']), (4, 400, 0))
        self.assertNotIn('4321', str(r.get(at)[1]))

    def test_only_who_looks_after_it(self):
        self.give()
        for b in (self.browser('Noor'), self.tablet()):
            wanted = NOT_FOR_KIDS if b.get('/me')[1]['role'] == 'child' else NOT_FOUND
            for method, path, body in (('GET', '', None), ('PUT', '', {'school': 1}), ('POST', '/more', {'minutes': 15}), ('POST', '/stop', {}), ('PUT', '/pin', {'pin': '1234'}),
                                       ('PUT', '/channels/UCa', {}), ('DELETE', '/channels/UCa', None), ('GET', '/channels/UCa/videos', None), ('PUT', '/channels/UCa/videos', {'videos': []}),
                                       ('PUT', '/channels/UCa/options', {'keep_last_n': 1}), ('POST', '/videos/a1', {'answer': 'skip'})):
                self.assertEqual(b.ask(method, f'/children/{self.finn}{path}', body), wanted, (method, path))
        self.assertEqual(self.browser('Robin').get(f'/children/{self.sam}'), NOT_FOUND)
        self.assertEqual(kids.of(self.conn, self.finn)['school'], 60)

    def test_giving_a_channel(self):
        r = self.browser('Robin')
        following.change(self.conn, self.robin, 'UCa', {'download_mode': 'all', 'max_days_old': 30, 'keep_last_n': 5, 'notify': 1, 'playback_speed': 2, 'skip_shorts': True})
        people.save_settings(self.conn, self.robin, {**people.settings(self.conn, self.robin), 'max_video_duration': 200})
        library.reject(self.conn, self.robin, ['a1']); library.remove(self.conn, self.robin, ['a2'])
        kit.video(self.conn, 'a5', self.noor, channel_id='UCa')  # here, but not Robin's
        kit.video(self.conn, 'a6', self.robin, channel_id='UCa', adult=1)
        self.conn.commit()
        self.give(robin=r)
        self.assertEqual({v: library.states(self.conn, self.finn).get(v) for v in ('a1', 'a2', 'a3', 'a5', 'a6')}, {'a1': 'skipped', 'a2': 'skipped', 'a3': 'active', 'a5': None, 'a6': 'waiting'})
        ch = following.channel(self.conn, self.finn, 'UCa')
        self.assertEqual({k: ch[k] for k in ('download_mode', 'max_days_old', 'keep_last_n', 'max_video_duration', 'notify', 'playback_speed', 'enabled', 'skip_shorts')},
                         {'skip_shorts': True, 'download_mode': 'latest', 'max_days_old': 30, 'keep_last_n': 5, 'max_video_duration': 200, 'notify': False, 'playback_speed': 1.0, 'enabled': True})
        self.assertEqual([w['id'] for w in r.get(f'/children/{self.finn}')[1]['wishes']], ['a6'])
        self.assertEqual(r.put(f'/children/{self.finn}/channels/UCa', {})[0], 200)  # twice is no harm
        self.assertEqual(r.put(f'/children/{self.finn}/channels/UCnone', {}), NOT_FOUND)
        self.assertEqual(r.put(f'/children/{self.finn}/channels/uncategorized', {}), NOT_FOUND)

    def test_taking_it_away(self):
        r = self.browser('Robin'); self.give(robin=r)
        watching.set_time(self.conn, self.finn, 'a1', 50); self.conn.commit()
        library.remove(self.conn, self.robin, ['a2']); self.conn.commit()
        got = r.ask('DELETE', f'/children/{self.finn}/channels/UCa')
        self.assertEqual((got[0], [c['how'] for c in got[1]['channels']], library.states(self.conn, self.finn)), (200, ['no', 'no'], {}))
        files = {v: (backend.DOWNLOADS_DIR / 'Channel A' / f'{v}.mp4').exists() for v in ('a1', 'a2')}
        self.assertEqual(files, {'a1': True, 'a2': False})  # a2 was kept for Finn only
        self.give(robin=r)
        self.assertEqual(library.states(self.conn, self.finn).get('a1'), 'active')
        self.assertEqual(watching.times(self.conn, self.finn), {'a1': 50})

    def test_a_channel_robin_no_longer_follows(self):
        r = self.browser('Robin'); self.give(robin=r)
        backend.remove_channel(self.robin, 'UCa')
        got = r.get(f'/children/{self.finn}')[1]['channels']
        self.assertEqual([(c['id'], c['how'], c['videos']) for c in got], [('UCb', 'no', 1), ('UCa', 'all', 3)])
        self.assertEqual(r.ask('DELETE', f'/children/{self.finn}/channels/UCa')[0], 200)


class LookingFirstTests(Home):
    """Robin and Noor look after Finn. Robin has a1, a2 and a3 of Channel A."""

    def setUp(self):
        super().setUp()
        self.conn.execute('INSERT INTO guardians (child, person) VALUES (?,?)', (self.finn, self.noor)); self.conn.commit()
        self.r, self.at = self.browser('Robin'), f'/children/{self.finn}'

    def first(self, *videos, b=None):
        got = (b or self.r).put(self.at + '/channels/UCa', {'how': 'first', 'videos': list(videos)})
        self.assertEqual(got[0], 200, got)
        return next(c for c in got[1]['channels'] if c['id'] == 'UCa')

    def comes(self, vid, **facts):
        """The check found it for whoever follows the channel, and it was downloaded."""
        for person in (self.robin, self.finn):
            downloads.want(self.conn, person, {'id': vid, 'title': vid, 'url': vid}, 'UCa')
        kit.video(self.conn, vid, None); downloads.arrive(self.conn, {**library.facts(self.conn, vid), **facts}); self.conn.commit()

    def states(self):
        return library.states(self.conn, self.finn)

    def list(self, b=None):
        return {v['id']: v['there'] for v in (b or self.r).get(self.at + '/channels/UCa/videos')[1]}

    def pick(self, *videos):
        got = self.r.put(self.at + '/channels/UCa/videos', {'videos': list(videos)}); self.assertEqual(got[0], 200, got); return got[1]

    def new(self, b=None):
        return [w['id'] for w in (b or self.r).get(self.at)[1]['wishes']]

    def test_only_what_was_picked(self):
        ch = self.first('a2'); self.assertEqual((ch['how'], ch['videos']), ('first', 1))
        self.assertEqual((self.states(), self.new()), ({'a1': 'skipped', 'a2': 'active', 'a3': 'skipped'}, []))
        self.comes('a4'); self.assertEqual((self.states()['a4'], self.new()), ('waiting', ['a4'])); self.assertEqual([c['id'] for c in self.tablet().get('/kids')[1]['videos']], ['a2'])

    def test_all_at_once_and_looking_first_from_now_on(self):
        self.give(robin=self.r); self.assertEqual(self.r.put(self.at + '/channels/UCa', {'how': 'first'})[0], 200)
        self.assertEqual(self.states(), {'a1': 'active', 'a2': 'active', 'a3': 'active'}); self.comes('a4'); self.assertEqual(self.states()['a4'], 'waiting')
        self.assertEqual(self.r.put(self.at + '/channels/UCa', {'how': 'all'})[0], 200); self.assertEqual((self.states()['a4'], self.new()), ('active', []))
        self.assertEqual(self.r.put(self.at + '/channels/UCa', {'how': 'some'})[0], 400)

    def by_hand(self, vid, priority=downloads.BY_HAND, **facts):
        """Robin chose it, and it was downloaded. Returns who has it."""
        downloads.want(self.conn, self.robin, {'id': vid, 'title': vid, 'url': vid}, 'UCa', priority)
        kit.video(self.conn, vid, None); who = downloads.arrive(self.conn, {**library.facts(self.conn, vid), **facts}); self.conn.commit()
        return who

    def test_all_at_once_is_also_what_a_grown_up_fetches_by_hand(self):
        self.by_hand('a0'); self.assertEqual(self.states(), {})  # Finn does not have the channel yet
        self.give(robin=self.r); self.assertEqual(self.by_hand('a4'), [self.robin, self.finn]); self.assertEqual(self.states()['a4'], 'active')
        self.assertIn('a4', [v['id'] for v in self.tablet().get('/kids')[1]['videos']]); self.assertEqual(library.states(self.conn, self.lou), {})
        # What is on the server already Robin has at once, and Finn too.
        kit.video(self.conn, 'a5', self.sam, channel_id='UCa'); self.assertEqual(downloads.want(self.conn, self.robin, {'id': 'a5'}, 'UCa', downloads.BY_HAND), 'active'); self.assertEqual(self.states()['a5'], 'active')
        # For 18 and over waits, as always.
        self.by_hand('a6', adult=1); self.assertEqual(self.states()['a6'], 'waiting')

    def test_out_of_the_feed_of_a_grown_up_is_not_out_of_what_the_child_sees(self):
        following.change(self.conn, self.robin, 'UCa', {'in_feed': False}); self.give(robin=self.r); self.assertIs(following.channel(self.conn, self.finn, 'UCa')['in_feed'], True)
        self.assertEqual({v['id'] for v in self.tablet().get('/kids')[1]['videos']}, {'a1', 'a2', 'a3'})

    def test_somebody_looks_first_at_what_was_fetched_by_hand(self):
        self.first('a1'); self.by_hand('a4'); self.assertEqual((self.states()['a4'], self.new()), ('waiting', ['a4']))

    def test_what_a_child_threw_away_does_not_come_back_by_hand(self):
        self.give(robin=self.r); library.remove(self.conn, self.finn, ['a1']); library.skip(self.conn, self.finn, 'a4', 'UCa', 'not picked'); self.conn.commit()
        self.assertEqual(self.by_hand('a4'), [self.robin]); library.give(self.conn, self.robin, 'a1', 'UCa'); downloads.want(self.conn, self.robin, {'id': 'a1'}, 'UCa', downloads.BY_HAND)
        self.assertEqual((self.states()['a1'], self.states()['a4']), ('removed', 'skipped'))

    def test_the_limits_of_a_child_hold_for_what_comes_by_itself(self):
        self.give(robin=self.r); following.change(self.conn, self.finn, 'UCa', {'max_video_duration': 1})
        self.assertEqual(self.by_hand('a4', 0), [self.robin]); self.assertEqual(self.by_hand('a5'), [self.robin, self.finn])  # five minutes each

    def test_singles_are_not_a_channel_of_a_child(self):
        following.singles(self.conn, self.robin); following.singles(self.conn, self.finn); downloads.want(self.conn, self.robin, {'id': 's1', 'title': 's1', 'url': 's1'}, 'uncategorized', downloads.BY_HAND)
        kit.video(self.conn, 's1', None); self.assertEqual(downloads.arrive(self.conn, library.facts(self.conn, 's1')), [self.robin])

    def test_an_older_library_gives_what_was_missed(self):
        """Until 3.3.0 a child did not get what was fetched by hand."""
        self.give(robin=self.r); self.first('a1'); self.r.put(self.at + '/channels/UCa', {'how': 'all'})
        for vid in ('a4', 'a5'): kit.video(self.conn, vid, self.robin, channel_id='UCa')
        kit.video(self.conn, 'a6', self.robin, channel_id='UCa', adult=1); kit.video(self.conn, 'n1', self.sam, channel_id='UCa'); library.remove(self.conn, self.robin, ['a5']); before = self.states()
        with schema.step(self.conn): self.conn.execute(schema.MISSED)
        self.assertEqual(self.states(), {**before, 'a4': 'active', 'a6': 'waiting'}); mine, his = (library.line(self.conn, p, 'a4') for p in (self.robin, self.finn)); self.assertEqual(his['placed'], mine['placed'])
        kids.look_first(self.conn, self.finn, 'UCa', True); kit.video(self.conn, 'a7', self.robin, channel_id='UCa')
        with schema.step(self.conn): self.conn.execute(schema.MISSED)
        self.assertNotIn('a7', self.states())

    def test_what_there_is_to_pick_from(self):
        self.first('a1'); self.comes('a4', adult=1); kit.video(self.conn, 'a5', self.noor, channel_id='UCa'); library.remove(self.conn, self.robin, ['a3']); self.conn.commit()
        got = self.r.get(self.at + '/channels/UCa/videos')[1]
        self.assertEqual({v['id']: (v['there'], v['adult']) for v in got}, {'a1': (True, False), 'a2': (False, False), 'a4': (False, True)})  # not what is only Noor's, nor what Robin threw away
        self.assertTrue(all(v['file'] for v in got))  # to watch it before it is ticked
        self.assertEqual({k: next(v for v in got if v['id'] == 'a1')[k] for k in ('title', 'duration', 'thumbnail')}, {'title': 'Video a1', 'duration': 300, 'thumbnail': ''})
        library.remove(self.conn, self.robin, ['a1']); self.conn.commit(); self.assertEqual(self.list()['a1'], True)  # Finn has it
        self.assertEqual(([(v['id'], v['there']) for v in self.r.get(self.at + '/channels/UCb/videos')[1]], self.r.put(self.at + '/channels/UCb/videos', {'videos': ['b1']})), ([('b1', False)], NOT_FOUND))  # to pick from before Finn has the channel
        self.assertEqual(self.browser('Noor').get(self.at + '/channels/UCb/videos'), NOT_FOUND)

    def test_exactly_these(self):
        self.first('a1'); self.comes('a4'); self.comes('a6', adult=1); watching.set_time(self.conn, self.finn, 'a1', 50); self.conn.commit()
        self.pick('a2', 'a4', 'a6'); self.assertEqual(self.states(), {'a1': 'removed', 'a2': 'active', 'a3': 'skipped', 'a4': 'active', 'a6': 'active'})  # who picks 18+ has decided
        self.assertEqual(self.list(), {'a1': False, 'a2': True, 'a3': False, 'a4': True, 'a6': True}); self.pick('a1', 'a2'); self.assertEqual(self.states()['a1'], 'active')
        self.pick(); self.assertEqual({v for v, there in self.list().items() if there}, set())

    def test_what_waits_and_was_not_picked_waits_on(self):
        self.first('a1'); self.comes('a4'); self.assertEqual([v['id'] for v in self.r.get(self.at + '/channels/UCa/videos')[1] if v['waits']], ['a4']); self.pick('a1', 'a2')
        self.assertEqual((self.states()['a4'], self.new()), ('waiting', ['a4']))

    def test_who_does_not_follow_the_channel_can_still_change_it(self):
        self.first('a1'); self.comes('a4'); n = self.browser('Noor'); self.assertEqual(n.put(self.at + '/channels/UCa', {'how': 'all'})[0], 200); self.assertEqual((self.states()['a4'], self.states()['a2']), ('active', 'skipped'))
        self.assertEqual(self.first(b=n)['videos'], 0); self.assertEqual(n.put(self.at + '/channels/UCb', {'how': 'all'}), NOT_FOUND)

    def test_picking_gives_nothing_of_somebody_else(self):
        kit.video(self.conn, 'hers', self.noor, channel_id='UCa'); self.conn.commit()
        self.first('hers', 'b1', 'nothing'); self.assertEqual({v for v, s in self.states().items() if s != 'skipped'}, set())
        self.pick('hers', 'b1', 'nothing', 'a1'); self.assertEqual({v for v, s in self.states().items() if s != 'skipped'}, {'a1'})
        for wrong in ({'videos': 'a1'}, {'videos': [1]}, {}): self.assertEqual(self.r.put(self.at + '/channels/UCa/videos', wrong)[0], 400, wrong)
        self.assertEqual(self.r.put(self.at + '/channels/UCb', {'how': 'first', 'videos': 'b1'})[0], 400); self.assertNotIn('UCb', [c['id'] for c in following.channels(self.conn, self.finn)])

    def test_the_first_answer_counts(self):
        self.first(); self.comes('a4'); n = self.browser('Noor'); self.assertEqual(self.new(n), ['a4'])
        self.assertEqual(self.r.post(self.at + '/videos/a4', {'answer': 'show'}), (200, {'done': True})); self.assertEqual(n.post(self.at + '/videos/a4', {'answer': 'skip'}), (200, {'done': False}))
        self.assertEqual((self.states()['a4'], self.new(n)), ('active', [])); self.assertEqual([c['id'] for c in self.tablet().get('/kids')[1]['videos']], ['a4'])
        self.assertEqual([(w['kind'], w['title'], w['answer']) for w in n.get('/children/wishes')[1]['answered']], [('new', 'Video a4', 'show')])
        self.assertEqual((self.r.post(self.at + '/videos/a4', {'answer': 'yes'})[0], self.r.post(self.at + '/videos/none', {'answer': 'show'})), (400, NOT_FOUND))

    def test_what_is_skipped_goes_when_nobody_else_has_it(self):
        self.first(); self.comes('a4'); self.comes('a5'); library.remove(self.conn, self.robin, ['a4']); self.conn.commit(); here = lambda v: (backend.DOWNLOADS_DIR / 'Channel A' / f'{v}.mp4').exists()  # noqa: E731
        self.assertTrue(here('a4')); self.r.post(self.at + '/videos/a4', {'answer': 'skip'}); self.r.post(self.at + '/videos/a5', {'answer': 'skip'}); self.assertEqual((here('a4'), here('a5')), (False, True))

    def test_who_may_play_what_waits(self):
        self.first(); self.comes('a4'); library.remove(self.conn, self.robin, ['a4']); self.conn.commit(); media = lambda b: b.client.get('/media/Channel%20A/a4.mp4', base_url=b.at).status_code  # noqa: E731
        t, n = self.tablet(), self.browser('Noor')
        self.assertEqual((media(self.r), media(n), media(self.browser('Sam')), media(t)), (200, 200, 404, 404))
        for method, path, body in (('GET', '/videos/a4/picture', None), ('PUT', '/videos/a4/star', {}), ('POST', '/playing', {'video': 'a4', 'time': 1, 'seconds': 1})): self.assertEqual(t.ask(method, '/kids' + path, body), NOT_FOUND, path)
        self.assertIn(t.get('/videos/a4/subtitles/en')[0], (403, 404)); self.assertNotIn('a4', str(t.get('/kids')[1]))
        self.conn.execute('DELETE FROM guardians WHERE person = ?', (self.noor,)); self.conn.commit(); self.assertEqual((media(n), n.get(self.at)), (404, NOT_FOUND))

    def test_options_of_a_channel(self):
        self.assertEqual(self.r.put(self.at + '/channels/UCa/options', {'keep_last_n': 5}), NOT_FOUND); self.give(robin=self.r)
        got = self.r.put(self.at + '/channels/UCa/options', {'keep_last_n': 5, 'max_storage_gb': 2.5}); self.assertEqual((got[0], [(c['keep_last_n'], c['max_storage_gb']) for c in got[1]['channels'] if c['id'] == 'UCa']), (200, [(5, 2.5)]))
        got = self.r.put(self.at + '/channels/UCa/options', {'skip_shorts': True}); self.assertEqual((got[0], [(c['skip_shorts'], c['keep_last_n']) for c in got[1]['channels'] if c['id'] == 'UCa']), (200, [(True, 5)]))
        for wrong in ({}, {'skip_shorts': 1}, {'keep_last_n': True}, {'keep_last_n': -1}, {'keep_last_n': 1.5}, {'keep_last_n': '5'}, {'max_storage_gb': True}, {'enabled': False}, {'keep_last_n': 1, 'url': 'x'}):
            self.assertEqual(self.r.put(self.at + '/channels/UCa/options', wrong)[0], 400, wrong)
        self.assertEqual(following.channel(self.conn, self.robin, 'UCa')['keep_last_n'], 0)

    def test_the_older_look_and_its_own_words(self):
        t = self.tablet(); was = t.get('/kids')[1]; self.assertEqual((was['look'], t.post('/kids/ask', {'words': 'volcanoes'})[0]), ('younger', 400))
        self.assertEqual(self.r.put(self.at, {'look': 'older'})[1]['look'], 'older'); now = t.get('/kids')[1]; self.assertEqual(now['look'], 'older'); self.assertNotEqual(now['sign'], was['sign'])
        got = t.post('/kids/ask', {'words': ' volcanoes '}); self.assertEqual((got[0], got[1]['asks']['words']), (200, ['volcanoes'])); self.assertNotEqual(got[1]['sign'], now['sign'])
        w = self.r.get(self.at)[1]['wishes'][0]; self.assertEqual((w['kind'], w['subject']), ('words', 'volcanoes'))
        self.assertEqual(self.r.post(self.at + '/videos', {'video': 'a1', 'wish': w['id']})[0], 200); self.assertEqual((self.new(), t.get('/kids')[1]['asks']['words']), ([], []))


class NewChildTests(Home):
    def test_an_admin_adds_a_child(self):
        r = self.browser('Robin')
        status, got = r.post('/admin/people', {'name': 'Mia', 'role': 'child', 'language': 'nl', 'space_gb': 20})
        self.assertEqual((status, got), (200, {'ok': True, 'person': got['person'], 'name': 'Mia'}))
        self.assertEqual((r.get(f"/children/{got['person']}")[1]['language'], [p['name'] for p in r.get('/me')[1]['children']]), ('nl', ['Finn', 'Mia']))
        row = next(p for p in r.get('/admin/people')[1] if p['name'] == 'Mia')
        self.assertEqual((row['role'], row['space']['most'], row['cared']), ('child', 20, ['Robin']))
        self.assertEqual(r.post('/admin/people', {'name': 'Kim', 'role': 'child', 'language': 'fr'})[0], 400)
        self.assertIsNone(people.by_name(self.conn, 'Kim'))

    def test_a_child_stays_one(self):
        r = self.browser('Robin'); at = f'/admin/people/{self.finn}'
        self.assertEqual(r.put(at, {'role': 'member'}), (409, {'error': 'A Kids profile stays one.'}))
        self.assertEqual(r.put(f'/admin/people/{self.noor}', {'role': 'child'})[0], 400)
        self.assertEqual(r.post(at + '/password'), (400, {'error': 'A Kids profile has no password.'}))
        self.assertEqual(r.put(at, {'space_gb': 5})[1]['space']['most'], 5)

    def test_removing(self):
        r = self.browser('Robin'); lou = self.tablet('Noor', child=self.lou)
        self.assertEqual(lou.get('/kids')[0], 200)
        self.assertEqual(r.ask('DELETE', f'/admin/people/{self.noor}')[0], 200)  # who looked after Lou
        self.assertEqual((lou.get('/kids')[0], kids.children_of(self.conn, self.robin)), (401, [self.finn, self.lou]))
        tablet = self.tablet()
        self.assertEqual(r.ask('DELETE', f'/admin/people/{self.finn}')[0], 200)
        self.assertEqual(tablet.get('/kids'), (401, {'error': 'Sign in first.', 'door': 'who'}))
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM kids WHERE person = ?', (self.finn,)).fetchone()[0], 0)


if __name__ == '__main__':
    unittest.main()
