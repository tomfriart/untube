"""Somebody who asks first wants what is not here yet, and an admin answers."""
import json
import threading
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import asking
import downloads
import following
import kit
import library
import people
import schema
from test_sharing import Family

backend = kit.backend
B = 'UCbbbbbbbbbbbbbbbbbbbbbb'
CHANNEL = {'id': B, 'name': 'Two Wheels North', 'url': 'https://www.youtube.com/@twowheels', 'thumbnail': 'https://i.ytimg.com/b.jpg', 'subscriber_count': 12}
FILM = 'filmfilm001'


class AskingCase(Family):
    """Sam asks first. Robin and Noor are admins; Noor became one just now."""

    def setUp(self):
        super().setUp()
        people.change(self.conn, self.who['Sam'], asks=True)
        people.change(self.conn, self.who['Noor'], role='admin')
        self.robin, self.noor = (kit.client(name, proved=True) for name in ('Robin', 'Noor'))
        self.looked_up, self.checked = mock.Mock(), mock.Mock()
        for name, fake in (('get_channel_info', lambda url: dict(CHANNEL)), ('_start_check', self.checked), ('_look_soon', self.looked_up),
                           ('fetch_video_stub', lambda vid, url=None: {'id': vid, 'title': 'Film ' + vid, 'duration': 600, 'thumbnail': 'https://i.ytimg.com/f.jpg', 'url': 'https://www.youtube.com/watch?v=' + vid})):
            patch = mock.patch.object(backend, name, fake); patch.start(); self.addCleanup(patch.stop)

    def post(self, client, path, **sent):
        r = client.post(path, json=sent)
        return r.status_code, r.get_json()

    def add(self, client=None, url='@twowheels', **sent):
        return self.post(client or self.sam, '/api/channels', url=url, **sent)

    def film(self, client=None, vid=FILM):
        return self.post(client or self.sam, '/api/downloads/oneoff', url='https://youtu.be/' + vid)

    def waiting(self, client=None):
        return (client or self.robin).get('/api/admin/requests').get_json()['waiting']

    def answered(self, client=None):
        return (client or self.robin).get('/api/admin/requests').get_json()['answered']

    def say(self, what, client=None, which=0):
        return self.post(client or self.robin, f"/api/admin/requests/{self.waiting()[which]['id']}", answer=what)

    def mine(self, client=None):
        return (client or self.sam).get('/api/me/requests').get_json()

    def wanted(self, name='Sam'):
        return sorted(vid for vid, state in library.states(self.conn, self.who[name]).items() if state == 'wanted')

    def wish(self, cid=B):
        return following.channel(self.conn, self.who['Sam'], cid)

    def later(self, days):
        asking.expire(self.conn, now=datetime.now(timezone.utc) + timedelta(days=days))


class AskTests(AskingCase):
    def test_a_channel(self):
        self.assertEqual(self.add(download_mode='all'), (202, {'asked': True, 'name': 'Two Wheels North'}))
        self.assertIsNone(self.wish()); self.checked.assert_not_called()
        one = self.waiting()[0]
        self.assertEqual({k: one[k] for k in ('kind', 'subject', 'name', 'picture', 'older')}, {'kind': 'channel', 'subject': B, 'older': False, 'name': 'Two Wheels North', 'picture': 'https://i.ytimg.com/b.jpg'})
        self.assertEqual((one['who']['name'], one['made'][:10]), ('Sam', schema.now()[:10]))
        self.looked_up.assert_called_once_with(one['id'])

    def test_one_video(self):
        self.assertEqual(self.film(), (202, {'asked': True, 'name': 'Film ' + FILM}))
        self.assertEqual((self.wanted(), downloads.rows(self.conn)), ([], []))
        self.assertEqual([(q['kind'], q['subject'], q['name'], q['duration']) for q in self.waiting()], [('video', FILM, 'Film ' + FILM, 600)])

    def test_who_does_not_ask_first_gets_it(self):
        self.assertEqual(self.film(self.noor)[0], 200)
        people.change(self.conn, self.who['Sam'], asks=False)
        self.assertEqual((self.film()[0], self.add()[0]), (200, 201))
        self.assertEqual((self.wanted(), self.waiting()), ([FILM], []))

    def test_an_admin_never_asks(self):
        people.change(self.conn, self.who['Noor'], asks=True)
        self.assertEqual(self.film(self.noor)[0], 200)

    def test_alone_nobody_asks(self):
        kit.empty_library(self); conn = backend._get_conn(); conn.execute('UPDATE people SET asks = 1'); conn.commit()
        self.assertEqual(kit.client().post('/api/downloads/oneoff', json={'url': 'https://youtu.be/' + FILM}, headers=kit.KEY).status_code, 200)

    def test_what_is_here_or_on_its_way_is_not_asked(self):
        self.video(FILM, 'Robin')
        self.assertEqual(self.film(), (200, {'ok': True, 'video_id': FILM, 'title': 'Video ' + FILM, 'there': True}))
        self.film(self.noor, 'filmfilm002')
        self.assertEqual(self.film(vid='filmfilm002')[0], 200)
        self.assertEqual((self.wanted(), self.waiting()), (['filmfilm002'], []))

    def test_a_channel_that_is_here(self):
        """Its videos and new ones are free; the older ones are a question."""
        following.follow(self.conn, 1, {**CHANNEL, 'download_mode': 'latest'})
        self.video('b1', 'Robin', channel_id=B, channel_name='Two Wheels North')
        status, got = self.add(take='there')
        self.assertEqual((status, got['taken'], got.get('asked'), self.waiting()), (201, 1, None, []))
        following.unfollow(self.conn, self.who['Sam'], B); library.leave(self.conn, self.who['Sam'], B, keep=False)
        status, got = self.add(take='older')
        self.assertEqual((status, got['taken'], got['asked'], self.wish()['download_mode']), (201, 1, True, 'latest'))
        self.assertEqual([(q['subject'], q['older']) for q in self.waiting()], [(B, True)])

    def test_a_channel_that_is_left_over(self):
        """Its videos are still here, but nobody follows it: adding it would download its new ones for Sam alone."""
        following.follow(self.conn, 1, {**CHANNEL, 'download_mode': 'latest'})
        self.video('b1', 'Robin', channel_id=B, channel_name='Two Wheels North')
        library.leave(self.conn, 1, B, keep=True); following.unfollow(self.conn, 1, B)
        look = lambda who: who.get(f'/api/channels/look?url=https://www.youtube.com/channel/{B}').get_json()  # noqa: E731
        self.assertEqual((look(self.sam), look(self.noor)['there']), ({}, 1))
        for take in ({}, {'take': 'new'}, {'take': 'there'}):
            with self.subTest(take):
                self.assertEqual((self.add(**take)[0], self.wish()), (202, None))
        self.checked.assert_not_called()
        # With the yes comes what is here, at once.
        self.assertEqual(self.say('new'), (200, {'ok': True}))
        self.assertEqual((self.wish()['download_mode'], library.states(self.conn, self.who['Sam'])), ('latest', {'b1': 'active'}))
        self.checked.assert_called_once_with(B, self.who['Sam'])
        self.assertEqual(self.add(self.noor, take='there')[1]['taken'], 1)

    def test_a_channel_somebody_follows_without_videos(self):
        following.follow(self.conn, 1, {**CHANNEL, 'download_mode': 'latest'})
        status, got = self.add(download_mode='latest')
        self.assertEqual((status, got.get('asked'), self.wish()['download_mode'], self.waiting()), (201, None, 'latest', []))

    def test_all_videos_of_a_channel_one_follows(self):
        following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        put = lambda **what: (lambda r: (r.status_code, r.get_json()))(self.sam.put(f'/api/channels/{B}', json=what))
        status, got = put(download_mode='all', keep_last_n=5)
        self.assertEqual((status, got['asked'], got['download_mode'], got['keep_last_n']), (202, True, 'latest', 5))
        self.assertEqual(self.say('all'), (200, {'ok': True}))
        self.assertEqual(self.wish()['download_mode'], 'all'); self.checked.assert_called_once_with(B, self.who['Sam'])
        # Further back is more too; less is not.
        following.change(self.conn, self.who['Sam'], B, {'max_days_old': 30})
        self.assertEqual([put(max_days_old=days)[0] for days in (60, 0, 7, 7)], [202, 202, 200, 200])
        self.assertEqual((self.wish()['max_days_old'], len(self.waiting())), (7, 1))
        self.assertEqual(put(download_mode='latest', max_days_old=0)[0], 200)

    def test_browsing(self):
        following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        ids = [f'browse{n:05}' for n in range(11)]
        self.video(ids[0], 'Robin')
        get = lambda these: self.post(self.sam, '/api/videos/download', video_ids=these, channel_id=B)
        self.assertEqual(get(ids), (400, {'error': 'Ask for at most 10 videos at a time.'}))
        self.assertEqual(get(ids[:3]), (200, {'ok': True, 'queued': 1, 'asked': 2}))
        self.assertEqual((sorted(q['subject'] for q in self.waiting()), kit.state(ids[0], self.who['Sam'])), (ids[1:3], 'active'))
        self.assertEqual(self.say('yes')[0], 200)
        row = self.conn.execute("SELECT channel FROM library WHERE person = ? AND state = 'wanted'", (self.who['Sam'],)).fetchone()
        self.assertEqual(row['channel'], B)

    def test_what_browsing_showed_is_not_asked_for_again(self):
        """Eight chosen videos took half a minute, and were lost when the page was left."""
        following.follow(self.conn, self.who['Robin'], {**CHANNEL, 'download_mode': 'latest'}); following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        ids = [f'browse{n:05}' for n in range(8)]; shown = [{'id': vid, 'title': f'Ride {n}', 'url': f'https://www.youtube.com/watch?v={vid}', 'duration': 60 + n, 'thumbnail': ''} for n, vid in enumerate(ids)]
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=(shown[:5], '')), mock.patch.object(backend, 'search_channel', return_value=shown[5:]):
            self.robin.get(f'/api/channels/{B}/browse'); self.robin.get(f'/api/channels/{B}/browse?q=ride')
        with mock.patch.object(backend, 'fetch_video_stub', side_effect=AssertionError('asks YouTube')), mock.patch.object(backend, '_wake'):
            self.assertEqual(self.post(self.robin, '/api/videos/download', video_ids=ids, channel_id=B), (200, {'ok': True, 'queued': 8}))
            self.assertEqual(self.post(self.sam, '/api/videos/download', video_ids=ids[:1], channel_id=B)[1]['queued'], 1)
            # Sent again, because the answer got lost: they still wait, and nothing is there twice.
            self.assertEqual(self.post(self.robin, '/api/videos/download', video_ids=ids, channel_id=B), (200, {'ok': True, 'queued': 8}))
        self.assertEqual([tuple(r) for r in self.conn.execute('SELECT video_id, title, duration FROM downloads ORDER BY video_id')], [(vid, f'Ride {n}', 60 + n) for n, vid in enumerate(ids)])

    def test_it_does_not_remember_without_end(self):
        with mock.patch.object(backend, 'SEEN', 3):
            backend._saw([{'id': str(n)} for n in range(5)]); backend._saw([{'id': '3', 'title': 'again'}])
            self.assertEqual({k: v.get('title') for k, v in backend._seen.items()}, {'2': None, '4': None, '3': 'again'})

    def test_browsing_shows_what_was_asked(self):
        following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        ids = [f'browse{n:05}' for n in range(3)]
        self.video(ids[0], 'Robin')
        library.give(self.conn, self.who['Sam'], ids[0], B)
        self.post(self.sam, '/api/videos/download', video_ids=ids[1:2], channel_id=B)
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=([{'id': vid, 'title': vid} for vid in ids], '')):
            seen = lambda: [v['status'] for v in self.sam.get(f'/api/channels/{B}/browse').get_json()]
            self.assertEqual(seen(), ['downloaded', 'asked', 'available'])
            self.say('no')
            self.assertEqual(seen(), ['downloaded', 'available', 'available'])

    def test_taking_back_what_is_really_gone(self):
        following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        self.video(FILM, 'Sam', state='removed', channel_id=B, file_path='')
        self.assertEqual(self.post(self.sam, f'/api/videos/{FILM}/restore'), (202, {'asked': True, 'name': 'Video ' + FILM}))
        self.assertEqual((self.state(FILM, 'Sam'), len(self.waiting())), ('removed', 1))

    def test_importing_is_off(self):
        import io
        file = lambda text: {'file': (io.BytesIO(text.encode()), 'list.txt')}
        for path, sent in (('/api/import/takeout', {'data': file(f'https://www.youtube.com/channel/{B}')}), ('/api/import/opml', {'data': file('<opml/>')}), ('/api/playlists/import', {'json': {'videos': [{'id': FILM}]}})):
            with self.subTest(path):
                r = self.sam.post(path, **sent)
                self.assertEqual((r.status_code, r.get_json()), (403, {'error': 'Importing lists is not possible for you: an admin looks at what you add first.'}))
        self.assertEqual((following.channels(self.conn, self.who['Sam']), self.wanted()), ([], []))

    def test_the_same_question_stays_one(self):
        for _ in range(2):
            self.assertEqual((self.film()[0], self.add()[0]), (202, 202))
        self.assertEqual((len(self.waiting()), self.looked_up.call_count), (2, 1))
        self.say('no'); self.say('no')
        self.film(); self.add()  # after an answer it is a new one
        self.assertEqual((len(self.waiting()), len(self.answered())), (2, 2))

    def test_the_limits_come_first(self):
        backend.fetch_video_stub = lambda vid, url=None: {'id': vid, 'title': 'Long', 'duration': 10 * 3600}
        self.assertEqual((self.film()[0], self.waiting()), (400, []))


class AnswerTests(AskingCase):
    def test_a_channel(self):
        for what, mode in (('no', None), ('all', 'all'), ('new', 'latest')):
            with self.subTest(what):
                following.unfollow(self.conn, self.who['Sam'], B); self.checked.reset_mock(); self.add()
                self.assertEqual(self.say(what), (200, {'ok': True}))
                self.assertEqual((self.wish() or {}).get('download_mode'), mode)
                self.assertEqual(self.checked.call_args_list, [] if what == 'no' else [mock.call(B, self.who['Sam'])])
                self.assertEqual(self.waiting(), [])
        self.assertEqual((self.answered()[0]['answer'], self.answered()[0]['by']['name'], self.answered()[0]['who']['name']), ('new', 'Robin', 'Sam'))
        self.assertEqual((self.wish()['name'], self.wish()['thumbnail']), ('Two Wheels North', 'https://i.ytimg.com/b.jpg'))

    def test_one_video(self):
        self.film(); self.film(vid='filmfilm002')
        self.assertEqual([self.say(what)[0] for what in ('yes', 'no')], [200, 200])
        self.assertEqual(len(self.wanted()), 1)
        self.assertEqual(downloads.rows(self.conn)[0]['priority'], downloads.BY_HAND)
        self.assertEqual(self.conn.execute("SELECT channel FROM library WHERE state = 'wanted'").fetchone()['channel'], 'uncategorized')

    def test_what_is_not_an_answer(self):
        self.film(); film = self.waiting()[0]['id']; self.add()
        channel = next(q['id'] for q in self.waiting() if q['kind'] == 'channel')
        for request, what in ((film, 'all'), (film, 'new'), (film, ''), (film, None), (film, ['yes']), (channel, 'yes'), (channel, 'late')):
            with self.subTest(what):
                self.assertEqual(self.post(self.robin, f'/api/admin/requests/{request}', answer=what)[0], 400)
        self.assertEqual((self.post(self.robin, '/api/admin/requests/99', answer='no')[0], len(self.waiting())), (404, 2))

    def test_only_admins(self):
        self.add(); one = self.waiting()[0]['id']
        self.assertEqual((self.sam.get('/api/admin/requests').status_code, self.post(self.sam, f'/api/admin/requests/{one}', answer='all')[0]), (403, 403))

    def test_the_first_answer_counts(self):
        self.add(); one = self.waiting()[0]['id']
        self.assertEqual(self.post(self.noor, f'/api/admin/requests/{one}', answer='new')[0], 200)
        status, got = self.post(self.robin, f'/api/admin/requests/{one}', answer='no')
        self.assertEqual((status, got['by']['name'], got['answer']), (409, 'Noor', 'new'))
        self.assertEqual(self.wish()['download_mode'], 'latest')

    def test_two_at_the_same_moment(self):
        for n in range(5):
            self.film(vid=f'atonce{n:05}'); one, got, start = self.waiting()[0]['id'], [], threading.Barrier(2)

            def say(client, what):
                start.wait(); got.append(self.post(client, f'/api/admin/requests/{one}', answer=what)[0])
            both = [threading.Thread(target=say, args=a) for a in ((self.robin, 'yes'), (self.noor, 'no'))]
            for t in both: t.start()
            for t in both: t.join()
            self.assertEqual(sorted(got), [200, 409])
            self.assertEqual(f'atonce{n:05}' in self.wanted(), self.answered()[0]['answer'] == 'yes')

    def test_the_person_is_gone(self):
        self.add(); one = self.waiting()[0]['id']; people.remove(self.conn, self.who['Sam'])
        self.assertEqual((self.waiting(), self.post(self.robin, f'/api/admin/requests/{one}', answer='all')[0]), ([], 404))

    def test_they_have_it_meanwhile(self):
        """No admin has to look at a question that no longer matters."""
        self.film(); self.add(); people.change(self.conn, self.who['Sam'], asks=False)
        self.assertEqual(len(self.waiting()), 2)  # may add freely now, but did not
        self.add(download_mode='all'); self.video(FILM, 'Sam')
        self.assertEqual((self.waiting(), self.mine(), self.robin.get('/api/changes').get_json()['counts']['requests']), ([], [], 0))

    def test_they_added_it_themselves_and_want_more(self):
        """The old question is settled by that, the new one is another."""
        self.add(); people.change(self.conn, self.who['Sam'], asks=False); self.add(download_mode='latest')
        self.assertEqual(self.waiting(), [])
        people.change(self.conn, self.who['Sam'], asks=True)
        self.sam.put(f'/api/channels/{B}', json={'download_mode': 'all'})
        self.assertEqual([q['older'] for q in self.waiting()], [True])

    def test_somebody_else_follows_it_meanwhile(self):
        self.add(); self.add(self.noor); self.video('b1', 'Noor', channel_id=B)
        self.assertEqual(self.say('all')[0], 200)
        self.assertEqual((self.wish()['download_mode'], following.followers(self.conn, B)), ('all', [self.who['Noor'], self.who['Sam']]))

    def test_the_video_came_meanwhile(self):
        self.film(); self.video(FILM, 'Noor')
        self.assertEqual((self.say('yes')[0], self.state(FILM, 'Sam'), self.wanted()), (200, 'active', []))

    def test_the_channel_of_a_video_is_not_followed_any_more(self):
        following.follow(self.conn, self.who['Sam'], {**CHANNEL, 'download_mode': 'latest'})
        self.post(self.sam, '/api/videos/download', video_ids=[FILM], channel_id=B); following.unfollow(self.conn, self.who['Sam'], B)
        self.assertEqual(self.say('yes')[0], 200)
        self.assertEqual(self.conn.execute("SELECT channel FROM library WHERE state = 'wanted'").fetchone()['channel'], 'uncategorized')

    def test_who_answered_is_gone(self):
        self.add(); self.say('no', self.noor); people.remove(self.conn, self.who['Noor'])
        self.assertEqual((self.answered()[0]['answer'], self.answered()[0]['by']), ('no', None))

    def test_after_thirty_days(self):
        self.add(); self.film(); self.say('no')
        self.later(29); self.assertEqual(len(self.waiting()), 1)
        self.later(31); self.assertEqual(self.waiting(), [])
        self.assertEqual(sorted((q['answer'], q['by'] and q['by']['name']) for q in self.answered()), [('late', None), ('no', 'Robin')])
        self.conn.execute("UPDATE requests SET answered = ?", ((datetime.now(timezone.utc) - timedelta(days=31)).isoformat(),)); self.conn.commit()
        self.assertEqual(self.answered(), [])

    def test_the_one_who_asked_sees_the_answer(self):
        self.add(); self.film()
        self.assertEqual([(q['name'], q['answer']) for q in self.mine()], [('Film ' + FILM, ''), ('Two Wheels North', '')])
        self.say('no')
        self.assertEqual({q['name']: (q['answer'], q['by'] and q['by']['name']) for q in self.mine()}, {'Film ' + FILM: ('', None), 'Two Wheels North': ('no', 'Robin')})
        self.assertEqual((self.mine(self.noor), self.mine(self.robin)), ([], []))
        self.conn.execute("UPDATE requests SET answered = ? WHERE answer != ''", (kit.ago(days=8),)); self.conn.commit()
        self.assertEqual([q['name'] for q in self.mine()], ['Film ' + FILM])

    def test_the_page_hears_of_it(self):
        changes = lambda client: client.get('/api/changes').get_json()
        topic = lambda client: changes(client)['topics']['asked']
        before = {name: topic(c) for name, c in (('robin', self.robin), ('sam', self.sam))}
        self.add()
        self.assertEqual([changes(c)['counts']['requests'] for c in (self.robin, self.noor, self.sam)], [1, 1, 0])
        self.assertNotEqual(topic(self.robin), before['robin']); self.assertNotEqual(topic(self.sam), before['sam'])
        now = topic(self.sam); self.say('no'); self.assertNotEqual(topic(self.sam), now)
        # Somebody else who only asks hears nothing of it.
        people.change(self.conn, self.who['Noor'], role='member', asks=True); now = topic(self.noor); self.film(); self.assertEqual(topic(self.noor), now)


class SpaceTests(AskingCase):
    """What a question says about the space."""

    def setUp(self):
        super().setUp()
        self.video('one', 'Robin', duration=600, size=100 * 1024 ** 2); self.video('two', 'Robin', duration=600, size=300 * 1024 ** 2)  # 20 MB a minute

    def test_from_the_size_per_minute_here(self):
        self.add(); one = self.waiting()[0]
        self.assertEqual([one[k] for k in ('videos', 'space', 'monthly')], [None, None, None])
        asking.learn(self.conn, one['id'], {'videos': 212, 'minutes': 1000, 'monthly': 50})
        one = self.waiting()[0]
        self.assertEqual([one[k] for k in ('videos', 'space', 'monthly')], [212, 1000 * 20 * 1024 ** 2, 50 * 20 * 1024 ** 2])

    def test_one_video(self):
        self.film()
        self.assertEqual(self.waiting()[0]['space'], 10 * 20 * 1024 ** 2)

    def test_an_empty_library_knows_no_space(self):
        self.conn.execute("UPDATE videos SET size = 0"); self.conn.commit(); self.film()
        self.assertIsNone(self.waiting()[0]['space'])

    def looks(self, stubs, ages, err=''):
        self.add(); one = self.waiting()[0]['id']
        with mock.patch.object(backend, 'fetch_channel_videos', return_value=(stubs, err)) as asked, mock.patch.object(backend, '_look_up', side_effect=lambda s: (s, ages.get(s['id']))):
            backend._look_into(one)
        self.asked_for = asked.call_args[0]
        return json.loads(self.conn.execute('SELECT facts FROM requests').fetchone()[0])

    def test_looking_it_up(self):
        stubs = [{'id': f's{n}', 'title': '', 'duration': 300} for n in range(40)] + [{'id': 'live', 'title': '', 'duration': None}, {'id': 'long', 'title': '', 'duration': 9 * 3600}, {'id': 'short', 'title': '', 'duration': 30}]
        got = self.looks(stubs, {'s19': 60})
        # Twenty videos in 60 days are ten a month, five minutes each. Too long and too short ones would not come.
        self.assertEqual((got['videos'], got['minutes'], got['monthly'], got['name']), (40, 200, 50, 'Two Wheels North'))
        self.assertEqual((self.asked_for, got['newest']), (('https://www.youtube.com/@twowheels', 100), False))

    def test_only_as_many_as_a_check_takes(self):
        """"All videos" are the newest hundred, or what the admin set."""
        people.save_server(self.conn, {'check_fetch_count': 40})
        got = self.looks([{'id': f's{n}', 'title': '', 'duration': 300} for n in range(40)], {'s19': 60})
        self.assertEqual((self.asked_for[1], got['videos'], got['newest'], self.waiting()[0]['newest']), (40, 40, True, True))

    def test_youtube_does_not_answer(self):
        got = self.looks([], {}, 'no answer')
        self.assertEqual({k: got.get(k) for k in ('videos', 'minutes', 'monthly')}, {'videos': None, 'minutes': None, 'monthly': None})

    def test_how_old_is_not_known(self):
        got = self.looks([{'id': 's0', 'title': '', 'duration': 300}], {'s0': None})
        self.assertEqual((got['videos'], got.get('monthly')), (1, None))


if __name__ == '__main__':
    unittest.main()
