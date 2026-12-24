"""What people share: removing what others still have, taking it back, adding what is already there, sending."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import downloads
import feed
import following
import kit
import library
import people
import rules
import wastebin

backend = kit.backend


class Family(unittest.TestCase):
    """Robin, Noor and Sam sign in. Robin and Noor follow channel A."""

    def setUp(self):
        self.conn = kit.empty_library(self)
        self.who = kit.family(self.conn)
        people.save_server(self.conn, {'bin_days': 7})
        for name in ('Robin', 'Noor'):
            following.follow(self.conn, self.who[name], {'id': 'UCa', 'name': 'Channel A', 'url': 'https://www.youtube.com/@a', 'download_mode': 'latest'})
        self.robin, self.noor, self.sam = (kit.client(name) for name in ('Robin', 'Noor', 'Sam'))

    def video(self, vid, *names, state='active', **facts):
        for name in names:
            kit.video(self.conn, vid, self.who[name], state, **facts)

    def state(self, vid, name):
        return kit.state(vid, self.who[name])

    def card(self, vid, client):
        return next((v for v in client.get('/api/feed').get_json()['videos'] if v['id'] == vid), None)

    def days_pass(self, days):
        wastebin.sweep(self.conn, backend._files(), days=7, in_use=lambda vid: False, now=datetime.now(timezone.utc) + timedelta(days=days))


class RemovingTests(Family):
    def test_the_question_says_whether_someone_else_keeps_it(self):
        self.video('both', 'Robin', 'Noor'); self.video('mine', 'Noor')
        ask = lambda vid, client=self.noor: client.get(f'/api/videos/{vid}/kept')
        self.assertEqual(ask('both').get_json(), {'others': True, 'days': 7})
        self.assertEqual(ask('mine').get_json(), {'others': False, 'days': 7})
        self.assertEqual([ask(vid, self.sam).status_code for vid in ('both', 'mine', 'nope')], [404] * 3)
        people.save_server(self.conn, {'bin_days': 0})
        self.assertEqual(ask('mine').get_json(), {'others': False, 'days': 0})

    def test_only_who_has_its_file_keeps_it(self):
        for state, keeps in (('active', True), ('rejected', True), ('waiting', True), ('removed', False), ('gone', False), ('skipped', False)):
            with self.subTest(state):
                self.video('v-' + state, 'Noor'); self.video('v-' + state, 'Sam', state=state)
                self.assertEqual(self.noor.get(f'/api/videos/v-{state}/kept').get_json()['others'], keeps)

    def test_alone_the_file_goes_at_once(self):
        kit.empty_library(self); kit.video(backend._get_conn(), 'v')
        self.assertEqual(kit.client().get('/api/videos/v/kept').get_json(), {'others': False, 'days': 0})

    def test_a_channel_says_how_many_of_its_videos_others_keep(self):
        for vid, names in (('one', ['Robin', 'Noor']), ('two', ['Noor']), ('three', ['Noor'])):
            self.video(vid, *names)
        self.video('gone', 'Noor', state='removed'); self.video('hers', 'Robin'); self.video('elsewhere', 'Noor', 'Robin', channel_id='UCb')
        self.assertEqual(self.noor.get('/api/channels/UCa/kept').get_json(), {'videos': 3, 'others': 1, 'days': 7})
        self.assertEqual(self.robin.get('/api/channels/UCa/kept').get_json(), {'videos': 2, 'others': 1, 'days': 7})
        self.assertEqual([self.sam.get(f'/api/channels/{cid}/kept').status_code for cid in ('UCa', 'nope')], [404, 404])


class TakingBackTests(Family):
    def test_the_grey_card_knows_whether_its_file_is_there(self):
        self.video('v', 'Robin', 'Noor')
        self.assertIs(self.card('v', self.noor)['there'], False)  # only said of what was removed
        self.noor.delete('/api/videos/v')
        self.assertEqual([self.card('v', self.noor)[k] for k in ('ghost', 'there')], [True, True])
        self.assertEqual([self.noor.get('/api/watch/v').get_json()[k] for k in ('ghost', 'there', 'file_path')], [True, True, ''])
        self.robin.delete('/api/videos/v')  # in the bin
        self.assertIs(self.card('v', self.noor)['there'], True)
        before = self.noor.get('/api/changes').get_json()['topics']['videos']
        self.days_pass(8)
        self.assertEqual([self.card('v', self.noor)[k] for k in ('ghost', 'there')], [True, False])
        self.assertNotEqual(self.noor.get('/api/changes').get_json()['topics']['videos'], before)  # so the page hears of it

    def test_it_is_back_at_once_where_it_was(self):
        self.video('newer', 'Noor'); self.video('v', 'Robin', 'Noor', downloaded_at=kit.ago(days=5))
        for out_of in ('a list of someone else', 'the bin'):
            with self.subTest(out_of):
                self.noor.delete('/api/videos/v')
                self.assertEqual(self.noor.post('/api/videos/v/restore').get_json(), {'ok': True, 'there': True})
                self.assertEqual([v['id'] for v in self.noor.get('/api/feed').get_json()['videos']], ['newer', 'v'])
                line = kit.line('v', self.who['Noor'])
                self.assertEqual((line['state'], line['was'], kit.waiting('v')), ('active', '', None))
                self.assertLess(kit.age(line['added']), 60)  # cleaning counts from now on, or it would go again tonight
                self.assertEqual(library.facts(self.conn, 'v')['bin_since'], '')
            self.robin.delete('/api/videos/v')
        self.assertTrue((backend.DOWNLOADS_DIR / 'Channel A/v.mp4').exists())

    def test_one_that_was_rejected_comes_back_into_the_feed(self):
        self.video('v', 'Noor', 'Robin'); self.noor.post('/api/videos/v/archive'); self.noor.delete('/api/videos/v')
        library.take_back(self.conn, self.who['Noor'], 'v')
        self.assertIsNotNone(self.card('v', self.noor))

    def test_no_rule_takes_it_away_again(self):
        self.video('v', 'Noor', 'Robin')
        rules.make_rule(self.conn, self.who['Noor'], name='No', pattern='Video', action='reject')
        self.noor.delete('/api/videos/v'); self.noor.post('/api/videos/v/restore')
        self.assertEqual(self.state('v', 'Noor'), 'active')

    def test_also_when_its_channel_is_not_followed_any_more(self):
        self.video('v', 'Noor', 'Robin'); self.noor.delete('/api/videos/v')
        following.unfollow(self.conn, self.who['Noor'], 'UCa')
        self.assertEqual(self.noor.post('/api/videos/v/restore').get_json(), {'ok': True, 'there': True})

    def test_without_its_file_it_is_downloaded_again(self):
        self.video('v', 'Noor'); self.noor.delete('/api/videos/v'); self.days_pass(8)
        self.assertEqual(self.noor.post('/api/videos/v/restore').get_json(), {'ok': True})
        self.assertEqual((self.state('v', 'Noor'), kit.waiting('v')['state']), ('wanted', 'queued'))

    def test_only_what_was_removed_comes_back(self):
        for state in ('gone', 'skipped'):
            self.video('v-' + state, 'Robin'); self.video('v-' + state, 'Noor', state=state)
            self.assertFalse(library.take_back(self.conn, self.who['Noor'], 'v-' + state))
            self.assertEqual(self.noor.post(f'/api/videos/v-{state}/restore').status_code, 404)
        self.assertFalse(library.take_back(self.conn, self.who['Sam'], 'v-gone'))


A = 'UC' + 'a' * 22


class AlreadyThereTests(Family):
    """Robin follows channel A: three videos, one too long and one too short for others. Sam adds it."""

    def setUp(self):
        super().setUp()
        self.info = {'id': A, 'name': 'Slow Rails', 'url': 'https://www.youtube.com/@slowrails', 'thumbnail': 'https://i.ytimg.com/a.jpg', 'subscriber_count': 12}
        following.follow(self.conn, 1, {**self.info, 'download_mode': 'all'})
        for vid, days, seconds in (('a1', 60, 300), ('a2', 10, 300), ('a3', 1, 300), ('long', 5, 90 * 60), ('short', 5, 40)):
            self.video(vid, 'Robin', channel_id=A, channel_name='Slow Rails', downloaded_at=kit.ago(days=days), duration=seconds)
        self.asked = mock.Mock(return_value=dict(self.info)); self.started = mock.Mock()
        for name, fake in (('get_channel_info', self.asked), ('_start_check', self.started)):
            patch = mock.patch.object(backend, name, fake); patch.start(); self.addCleanup(patch.stop)

    def add(self, client=None, url='@slowrails', **sent):
        r = (client or self.sam).post('/api/channels', json={'url': url, **sent})
        return r.status_code, r.get_json()

    def look(self, url, client=None):
        return (client or self.sam).get('/api/channels/look', query_string={'url': url}).get_json()

    def feed(self, client=None):
        return [v['id'] for v in (client or self.sam).get('/api/feed').get_json()['videos']]

    def wish(self, name='Sam'):
        return following.channel(self.conn, self.who[name], A)

    def check(self, *on_youtube):
        """The next check, while YouTube shows these: (id, days old). Returns how many it was asked for."""
        ages = dict(on_youtube)
        stubs = [{'id': vid, 'title': f'Video {vid}', 'duration': 300, 'url': f'https://www.youtube.com/watch?v={vid}', 'thumbnail': ''} for vid in ages]
        with mock.patch.object(backend, 'fetch_channel_videos', side_effect=lambda url, most: (stubs[:most], None)) as asked, mock.patch.object(backend, '_look_up', side_effect=lambda s: (s, ages[s['id']])), mock.patch.object(backend.time, 'sleep'):
            backend.check_for_new_videos(A, person=self.who['Sam'])
        return asked.call_args[0][1]

    def wanted(self):
        return sorted(vid for vid, state in library.states(self.conn, self.who['Sam']).items() if state == 'wanted')

    def test_a_link_is_recognised_without_asking_youtube(self):
        found = {'id': A, 'name': 'Slow Rails', 'thumbnail': 'https://i.ytimg.com/a.jpg', 'there': 3, 'mine': False}
        for link in ('@slowrails', '@SlowRails', 'https://www.youtube.com/@slowrails/videos', 'm.youtube.com/@slowrails', f'https://www.youtube.com/channel/{A}', A):
            with self.subTest(link):
                self.assertEqual(self.look(link), found)
        for link in ('', '@someone', 'https://youtu.be/a1', 'https://www.youtube.com/watch?v=a1', 'uncategorized', 'https://example.com/@slowrails', 'https://www.youtube.com'):
            with self.subTest(link):
                self.assertEqual(self.look(link), {})
        self.assertIs(self.look('@slowrails', self.robin)['mine'], True)
        self.asked.assert_not_called()

    def test_it_counts_what_my_limits_allow(self):
        people.save_server(self.conn, {'skip_shorts': False, 'max_video_duration': 0})
        self.assertEqual(self.look(A)['there'], 5)

    def test_it_does_not_count_what_i_have_or_never_want_again(self):
        self.video('a1', 'Sam', state='gone', channel_id=A); self.video('a2', 'Sam', channel_id='uncategorized')
        self.assertEqual(self.look(A)['there'], 1)
        self.add(take='there')
        self.assertEqual((sorted(self.feed()), kit.line('a2', self.who['Sam'])['channel']), (['a2', 'a3'], 'uncategorized'))

    def test_one_has_to_say_which(self):
        for link in ('@slowrails', 'https://www.youtube.com/c/OldName'):  # the other one only YouTube knows
            with self.subTest(link):
                status, said = self.add(url=link)
                self.assertEqual((status, said['there'], said['channel']), (409, 3, {'id': A, 'name': 'Slow Rails', 'thumbnail': 'https://i.ytimg.com/a.jpg'}))
        self.assertEqual((self.wish(), self.asked.call_count), (None, 1))
        self.assertEqual(self.add(take='everything')[0], 400)

    def test_all_that_is_there(self):
        self.video('own', 'Sam', downloaded_at=kit.ago(days=30))
        with mock.patch.object(backend.messages, 'new_video') as told:
            status, said = self.add(take='there')
            self.assertEqual((status, said['id'], said['taken']), (201, A, 3))
            self.assertEqual(self.feed(), ['a3', 'a2', 'own', 'a1'])  # each at the day it was downloaded
            self.assertEqual((self.wish()['download_mode'], self.wish()['max_days_old'], downloads.rows(self.conn)), ('latest', 0, []))
            self.assertLess(kit.age(kit.line('a1', self.who['Sam'])['added']), 60)  # cleaning counts from now on
            self.asked.assert_not_called(); self.started.assert_called_once_with(A, self.who['Sam'])
            self.check(('a3', 1), ('b1', 20), ('a2', 10), ('b2', 50), ('a1', 60))
            self.assertEqual(self.wanted(), [])  # nothing old
            self.check(('new', 0), ('a3', 1), ('b1', 20))
            self.assertEqual(self.wanted(), ['new'])
        told.assert_not_called()

    def test_only_new_ones(self):
        self.assertEqual(self.add(take='new')[1]['taken'], 0)
        self.assertEqual((self.feed(), self.wish()['download_mode']), ([], 'latest'))
        self.check(('b1', 20), ('a2', 10), ('b2', 50))
        self.assertEqual((self.feed(), self.wanted()), ([], []))

    def as_admin(self):
        """Older ones are for admins."""
        self.conn.execute("UPDATE people SET role = 'admin' WHERE id = ?", (self.who['Sam'],)); self.conn.commit()

    def test_older_ones_too(self):
        self.as_admin()
        self.assertEqual(self.add(take='older', max_days_old=30)[1]['taken'], 3)
        self.assertEqual((self.feed(), self.wish()['download_mode'], self.wish()['max_days_old']), (['a3', 'a2', 'a1'], 'all', 30))
        on_youtube = (('a3', 1), ('a2', 10), ('b1', 20), ('b2', 50), ('a1', 60))
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=([], 'planted error')), mock.patch.object(backend.time, 'sleep'):
            backend.check_for_new_videos(A)
        self.assertEqual(self.check(*on_youtube), 100)  # also after a check that failed
        self.assertEqual((self.wanted(), self.wish()['download_mode']), (['b1'], 'latest'))
        downloads.cancel(self.conn, self.who['Sam'], 'b1')
        self.check(*on_youtube)
        self.assertEqual(self.wanted(), [])  # once

    def test_older_ones_of_any_age(self):
        self.as_admin()
        self.add(take='older')
        self.check(('a3', 1), ('b1', 20), ('b2', 50), ('b3', 900))
        self.assertEqual((self.wanted(), self.wish()['download_mode']), (['b1', 'b2', 'b3'], 'all'))

    def test_my_rules_look_at_it(self):
        rules.make_rule(self.conn, self.who['Sam'], name='No', pattern='Video a2', action='reject')
        self.add(take='there')
        self.assertEqual((self.feed(), self.state('a2', 'Sam')), (['a3', 'a1'], 'rejected'))

    def test_also_out_of_the_bin(self):
        for vid in ('a1', 'a2', 'a3', 'long', 'short'):
            self.robin.delete(f'/api/videos/{vid}')
        self.robin.delete(f'/api/channels/{A}')
        self.assertEqual(self.look('@slowrails')['there'], 3)
        self.add(take='there')
        self.assertEqual((self.feed(), [library.facts(self.conn, v)['bin_since'] for v in ('a1', 'a2', 'a3')]), (['a3', 'a2', 'a1'], ['', '', '']))
        self.days_pass(8)
        self.assertEqual([bool(library.facts(self.conn, 'a1')['file_path']), (library.facts(self.conn, 'long') or {}).get('file_path')], [True, None])

    def test_a_file_that_went_meanwhile(self):
        for vid in ('a1', 'a2', 'a3'):
            library.remove_for_all(self.conn, vid)
        status, said = self.add(take='there')
        self.assertEqual((status, said['taken'], self.feed()), (201, 0, []))

    def test_twice(self):
        self.add(take='there')
        self.assertEqual(self.add(take='there'), (409, {'error': 'Already added'}))
        self.assertEqual(self.add(), (409, {'error': 'Already added'}))

    def test_what_is_not_here_is_added_as_ever(self):
        self.as_admin()
        self.asked.return_value = {'id': 'UCother', 'name': 'Tidewatch', 'url': 'https://www.youtube.com/@tidewatch', 'thumbnail': '', 'subscriber_count': None}
        status, said = self.add(url='@tidewatch', download_mode='all', max_days_old=9)
        self.assertEqual((status, said['name'], 'taken' in said), (201, 'Tidewatch', False))
        self.assertEqual([following.channel(self.conn, self.who['Sam'], 'UCother')[k] for k in ('download_mode', 'max_days_old')], ['all', 9])

    def test_alone_nobody_asks(self):
        conn = kit.empty_library(self)
        kit.video(conn, 'one', channel_id=A); following.follow(conn, 1, {'id': 'UCb', 'name': 'B'})
        conn.execute("INSERT INTO channels (id, name, url) VALUES (?, 'Slow Rails', 'https://www.youtube.com/@slowrails')", (A,)); conn.commit()
        self.assertEqual(self.look('@slowrails', kit.client()), {})
        r = kit.client().post('/api/channels', json={'url': '@slowrails'}, headers=kit.KEY)
        self.assertEqual((r.status_code, 'taken' in r.get_json(), self.asked.call_count), (201, False, 1))


class ByLinkTests(Family):
    def test_a_video_that_is_there_is_in_the_feed_at_once(self):
        self.video('newer', 'Sam'); self.video('v', 'Robin', downloaded_at=kit.ago(days=40), title='The night train')
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=AssertionError('asks YouTube')):
            r = self.sam.post('/api/downloads/oneoff', json={'url': 'https://youtu.be/v'})
        self.assertEqual(r.get_json(), {'ok': True, 'video_id': 'v', 'title': 'The night train', 'there': True})
        self.assertEqual([v['id'] for v in self.sam.get('/api/feed').get_json()['videos']], ['v', 'newer'])

    def test_one_that_is_not_there_is_downloaded(self):
        with mock.patch.object(backend, 'fetch_video_stub', return_value={'id': 'v', 'title': 'The night train', 'duration': 60}):
            r = self.sam.post('/api/downloads/oneoff', json={'url': 'https://youtu.be/v'})
        self.assertEqual((r.get_json(), self.state('v', 'Sam')), ({'ok': True, 'video_id': 'v', 'title': 'The night train'}, 'wanted'))


if __name__ == '__main__':
    unittest.main()


class SendingTests(Family):
    """Robin sends Noor and Sam videos."""

    def setUp(self):
        super().setUp()
        self.video('v', 'Robin', title='One pan', channel_id='UCa')

    def send(self, to='Noor', vid='v', note='For Saturday?', client=None):
        r = (client or self.robin).post(f'/api/videos/{vid}/send', json={'to': self.who.get(to, to) if isinstance(to, str) else to, 'note': note})
        return r.status_code, r.get_json()

    def sent(self, client=None):
        return [(v['id'], v['from'] and v['from']['name'], v['note']) for v in (client or self.noor).get('/api/feed?list=sent').get_json()['videos']]

    def feed(self, client=None, **query):
        return [v['id'] for v in (client or self.noor).get('/api/feed', query_string=query).get_json()['videos']]

    def number(self, client=None):
        return (client or self.noor).get('/api/changes').get_json()['counts']['sent']

    def test_it_is_there_at_once(self):
        self.video('newest', 'Noor'); before = self.noor.get('/api/changes').get_json()['topics']
        self.assertEqual(self.send(), (200, {'ok': True}))
        self.assertEqual((self.sent(), self.number(), self.sent(self.sam), self.number(self.sam)), ([('v', 'Robin', 'For Saturday?')], 1, [], 0))
        card = self.noor.get('/api/feed?list=sent').get_json()['videos'][0]
        self.assertEqual((card['title'], card['ghost'], card['channel_id'], sorted(card['from']), kit.age(card['sent_at']) < 60), ('One pan', False, 'UCa', ['id', 'name', 'photo', 'role', 'shape', 'tint'], True))
        self.assertNotEqual(self.noor.get('/api/changes').get_json()['topics']['sent'], before['sent'])
        self.assertEqual(downloads.rows(self.conn), [])
        self.assertEqual(self.noor.get('/api/watch/v').status_code, 200)

    def test_until_it_is_opened_it_is_not_in_the_plain_feed_too(self):
        self.video('other', 'Noor', channel_id='UCa', downloaded_at=kit.ago(days=1)); self.send()
        self.assertEqual((self.feed(), self.feed(sort='channel')), (['other'], ['other']))
        self.assertEqual(self.noor.get('/api/feed').get_json()['total'], 1)
        self.assertEqual((self.feed(channel_id='UCa'), self.feed(q='one pan'), self.feed(filter='New')), (['v', 'other'], ['v'], ['v', 'other']))
        self.assertEqual(self.noor.get('/api/watch/v').get_json()['sent'], True)
        self.assertEqual(self.noor.delete('/api/sent/v').get_json(), {'ok': True})
        self.assertEqual((self.feed(), self.sent(), self.number()), (['v', 'other'], [], 0))  # on top: it came last
        self.assertEqual(self.noor.get('/api/watch/v').get_json()['sent'], False)
        self.assertEqual(self.noor.delete('/api/sent/v').status_code, 200)  # twice, from another device

    def test_whatever_it_was_to_them(self):
        for state in ('active', 'rejected', 'removed', 'gone', 'skipped', 'wanted'):
            with self.subTest(state):
                self.conn.execute('DELETE FROM library WHERE person = ?', (self.who['Noor'],)); self.conn.commit()
                self.video('v', 'Noor', state=state, channel_id='UCa')
                self.assertEqual(self.send(), (200, {'ok': True}))  # the same each time: who sends does not learn whether they had it
                self.assertEqual((self.state('v', 'Noor'), self.sent()), ('active', [('v', 'Robin', 'For Saturday?')]))
                self.noor.delete('/api/sent/v'); self.assertEqual(self.feed(), ['v'])

    def test_who_has_it_only_gets_the_note(self):
        self.video('mine', 'Noor'); self.video('v', 'Noor', channel_id='UCa', downloaded_at=kit.ago(days=20)); self.noor.put('/api/progress/v', json={'time': 100})
        before = kit.line('v', self.who['Noor']); self.send(); after = kit.line('v', self.who['Noor'])
        self.assertEqual({k: v for k, v in before.items() if v != after[k]}, {'sent_by': None, 'note': '', 'sent_at': ''})
        self.noor.delete('/api/sent/v')
        self.assertEqual((self.feed(), self.noor.get('/api/watch/v').get_json()['time'], kit.line('v', self.who['Noor'])), (['mine', 'v'], 100, before))

    def test_where_it_stands(self):
        self.send(); self.assertEqual(kit.line('v', self.who['Noor'])['channel'], 'UCa')  # Noor follows it
        self.send('Sam'); self.assertEqual(kit.line('v', self.who['Sam'])['channel'], 'uncategorized')
        self.assertEqual([c['id'] for c in self.sam.get('/api/channels').get_json()], ['uncategorized'])

    def test_the_last_one_who_sends_it_counts(self):
        self.send(); self.video('v', 'Sam'); self.assertEqual(self.send(note='Look!', client=self.sam)[0], 200)
        self.assertEqual((self.sent(), self.number()), ([('v', 'Sam', 'Look!')], 1))

    def test_the_newest_first(self):
        self.video('w', 'Robin'); self.send(); self.send(vid='w', note='')
        self.assertEqual(self.sent(), [('w', 'Robin', ''), ('v', 'Robin', 'For Saturday?')])

    def test_what_can_not_be_sent(self):
        self.video('hers', 'Noor'); self.video('grey', 'Robin', state='removed'); self.video('out', 'Robin', state='rejected')
        people.add(self.conn, 'Lou', 'child'); lou = people.by_name(self.conn, 'Lou')
        self.assertEqual([self.send('Sam', vid)[0] for vid in ('hers', 'grey', 'nope', 'out')], [404, 404, 404, 200])
        for to in ('Robin', lou, 99, None, 'Noor2', True, [1]):
            with self.subTest(to):
                self.assertEqual(self.send(to)[0], 400)
        self.assertEqual([self.send(note=note)[0] for note in ('x' * 201, 5, 'x' * 200, '  ', None)], [400, 400, 200, 200, 200])
        self.assertEqual(self.sent(), [('v', 'Robin', '')])
        self.assertEqual(self.robin.post('/api/videos/v/send', json=[1]).status_code, 400)

    def test_a_full_person_gets_it_too(self):
        self.conn.execute('UPDATE people SET space_gb = 0.001 WHERE id = ?', (self.who['Sam'],)); self.video('big', 'Sam', size=2 ** 30)
        self.assertEqual((self.send('Sam')[0], self.sent(self.sam)), (200, [('v', 'Robin', 'For Saturday?')]))

    def test_rules_put_tags_on_it_but_do_not_refuse_it(self):
        noor = self.who['Noor']; tag = rules.make_tag(self.conn, noor, 'Food', '#00bcd4')
        rules.make_rule(self.conn, noor, name='Food', pattern='pan', tag_id=tag); rules.make_rule(self.conn, noor, name='No', pattern='pan', action='reject')
        self.send()
        self.assertEqual((self.state('v', 'Noor'), self.conn.execute('SELECT tag_id FROM video_tags').fetchall()[0][0]), ('active', tag))

    def test_removed_or_rejected_before_it_was_opened(self):
        for path, method in (('/api/videos/v', 'DELETE'), ('/api/videos/v/archive', 'POST')):
            with self.subTest(path):
                self.send(); self.noor.open(path, method=method)
                self.assertEqual((self.sent(), self.number()), ([], 0))
                self.noor.post('/api/videos/v/restore')
                self.assertEqual((self.sent(), self.state('v', 'Noor')), ([], 'active'))

    def test_who_sent_it_is_gone(self):
        self.send(client=self.robin); self.video('v', 'Sam'); self.send(client=self.sam, note='Look!')
        people.remove(self.conn, self.who['Sam'])
        self.assertEqual(self.sent(), [('v', None, 'Look!')])

    def test_the_file_stays_when_the_sender_removes_it(self):
        self.send('Sam'); self.robin.delete('/api/videos/v'); self.days_pass(8)
        self.assertTrue(library.facts(self.conn, 'v')['file_path']); self.assertEqual(self.sent(self.sam), [('v', 'Robin', 'For Saturday?')])

    def test_marking_all_as_watched_leaves_it_out(self):
        self.video('other', 'Noor'); self.send(); self.noor.post('/api/feed/watched', json={})
        self.assertEqual((self.noor.get('/api/watch/other').get_json()['watched'], self.noor.get('/api/watch/v').get_json()['watched']), (True, False))
