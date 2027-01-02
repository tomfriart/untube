"""A channel of which a child only has what somebody picked: from everything it has on YouTube."""
import unittest
from unittest import mock

import kit
import access
import children
import downloads
import following
import helpers
import library
import people
import schema
from test_children import NOT_FOUND, Home

FAR, FAR2, LONG = 'farawayone1', 'farawaytwo2', 'farawaylong'


class Picked(Home):
    def setUp(self):
        super().setUp()
        self.r, self.at = self.browser('Robin'), f'/children/{self.finn}/channels'
        self.tube = [{'id': v, 'title': f'About {v}', 'duration': s, 'thumbnail': '', 'upload_date': '20261201'} for v, s in (('a1', 600), ('a2', 600), (FAR, 700), (FAR2, 800), (LONG, 9000))]
        self.asked = []
        for name, f in {'browse': lambda ch, words, n, start=0, shorts=False: self.asked.append((ch['id'], words, n)) or self.tube, 'wake': lambda: None, 'channel': lambda url: self.asked.append(url) or {'id': 'UCz', 'name': 'Tidepool Junior', 'url': 'https://www.youtube.com/@tidepool', 'thumbnail': '', 'subscriber_count': 0}}.items():
            p = mock.patch.object(access.server, name, f, create=True); p.start(); self.addCleanup(p.stop)

    def way(self, how='only', cid='UCa', **sent):
        got = self.r.put(f'{self.at}/{cid}', {'how': how, **sent}); self.assertEqual(got[0], 200, got); return next(c for c in got[1]['channels'] if c['id'] == cid)

    def pick(self, *vids, b=None, cid='UCa'):
        return (b or self.r).post(f'{self.at}/{cid}/picked', {'videos': [{'id': v, 'title': f'About {v}', 'duration': next((t['duration'] for t in self.tube if t['id'] == v), 60)} for v in vids]})

    def states(self):
        return library.states(self.conn, self.finn)

    def shown(self, **query):
        return {v['id']: v['status'] for v in self.r.get(f'{self.at}/UCa/browse' + (f"?q={query['q']}" if query else ''))[1]}


class ShortTests(Picked):
    def test_a_short_needs_no_question(self):
        """YouTube does not say in its list how long one is; asking for each took seconds."""
        with mock.patch.object(access.server, 'stub', side_effect=AssertionError('asks YouTube'), create=True):
            self.way(); got = self.r.post(f'{self.at}/UCa/picked', {'videos': [{'id': FAR, 'title': 'About snow', 'duration': None, 'short': True}]})
        self.assertEqual(got, (200, {'given': 0, 'coming': 1, 'too_long': 0})); self.assertEqual([tuple(r) for r in self.conn.execute('SELECT video_id, title, url, priority FROM downloads')], [(FAR, 'About snow', f'https://www.youtube.com/shorts/{FAR}', downloads.BY_HAND)])


class WayTests(Picked):
    def test_nothing_comes_by_itself(self):
        ch = self.way(); self.assertEqual((ch['how'], ch['videos'], self.states()), ('only', 0, {}))
        self.assertEqual([[f['person'] for f in c['followers']] for c in following.to_check(self.conn, 'UCa')], [[self.robin]])  # the check brings it nothing
        downloads.want(self.conn, self.robin, {'id': 'a4', 'title': 'a4', 'url': 'a4'}, 'UCa'); kit.video(self.conn, 'a4', None); downloads.arrive(self.conn, library.facts(self.conn, 'a4')); self.conn.commit()
        self.assertEqual((library.states(self.conn, self.robin)['a4'], self.states()), ('active', {}))  # nor does what Robin gets

    def test_a_channel_only_the_child_has_is_not_looked_through(self):
        self.way(); following.unfollow(self.conn, self.robin, 'UCa'); self.assertEqual(following.to_check(self.conn, 'UCa'), [])

    def test_what_it_had_stays(self):
        for before in ({'how': 'all'}, {'how': 'first', 'videos': ['a1', 'a2', 'a3']}):
            with self.subTest(before):
                self.way(**before); self.assertEqual((self.way()['how'], self.way()['videos']), ('only', 3))

    def test_what_waits_goes_on_waiting(self):
        self.way('first', videos=['a1']); downloads.want(self.conn, self.robin, {'id': 'a4', 'title': 'a4', 'url': 'a4'}, 'UCa'); kit.video(self.conn, 'a4', None); downloads.arrive(self.conn, library.facts(self.conn, 'a4')); self.conn.commit()
        self.assertEqual(self.states()['a4'], 'waiting'); self.way(); self.assertEqual(self.states()['a4'], 'waiting')

    def test_what_is_picked_does_not_wait(self):
        self.way('first', videos=[]); self.way(); self.pick(FAR); kit.video(self.conn, FAR, None); downloads.arrive(self.conn, library.facts(self.conn, FAR)); self.conn.commit(); self.assertEqual(self.states()[FAR], 'active')

    def test_and_back(self):
        self.way(); self.pick('a1'); self.assertEqual((self.way('all')['how'], set(self.states().values()), len(self.states())), ('all', {'active'}, 3))
        self.way(); self.assertEqual(self.way('first')['how'], 'first')

    def test_grown_up(self):
        import kids
        self.way(); kids.grown(self.conn, self.finn); self.assertEqual(kids.picks(self.conn, self.finn), set())


class PickTests(Picked):
    def setUp(self):
        super().setUp(); self.way()

    def test_everything_the_channel_has(self):
        self.pick('a1', FAR); self.assertEqual(self.shown(), {'a1': 'downloaded', 'a2': 'available', FAR: 'downloading', FAR2: 'available', LONG: 'available'}); self.shown(q='tide')
        self.assertEqual([(cid, words) for cid, words, _ in self.asked], [('UCa', ''), ('UCa', 'tide')])
        files = {v['id']: v['file'] for v in self.r.get(f'{self.at}/UCa/browse')[1]}; self.assertTrue(files['a1'] and files['a2']); self.assertEqual(files[FAR], '')

    def test_youtube_does_not_answer(self):
        self.tube = None; self.assertEqual(self.r.get(f'{self.at}/UCa/browse'), (502, {'error': 'YouTube does not answer. Try again in a moment.'}))

    def test_what_is_here_and_what_is_not(self):
        self.assertEqual(self.pick('a1', FAR), (200, {'given': 1, 'coming': 1, 'too_long': 0})); self.assertEqual(self.states(), {'a1': 'active', FAR: 'wanted'})
        self.assertEqual({library.line(self.conn, self.finn, v)['channel'] for v in ('a1', FAR)}, {'UCa'}); self.assertNotIn(FAR, library.states(self.conn, self.robin))
        self.assertEqual([(c['name'], c['videos']) for c in self.tablet().get('/kids')[1]['channels']], [('Channel A', 1)])

    def test_no_present(self):
        self.pick('a1'); self.assertFalse(library.line(self.conn, self.finn, 'a1')['wrapped']); self.assertIn('a1', [v['id'] for v in self.tablet().get('/kids')[1]['videos']])

    def test_again_changes_nothing(self):
        self.pick('a1', FAR); self.assertEqual(self.pick('a1', FAR), (200, {'given': 0, 'coming': 0, 'too_long': 0}))

    def test_one_taken_back_can_be_picked_again(self):
        self.pick('a1'); self.assertEqual(self.r.delete(f'/children/{self.finn}/videos/a1')[0], 200); self.assertEqual(self.shown()['a1'], 'available'); self.assertEqual(self.pick('a1')[1]['given'], 1); self.assertEqual(self.states()['a1'], 'active')

    def test_a_loose_one_goes_under_its_channel(self):
        library.give(self.conn, self.finn, 'a2', following.singles(self.conn, self.finn)['id'], looked=True); self.conn.commit(); self.assertEqual(self.shown()['a2'], 'single')
        self.assertEqual(self.pick('a2'), (200, {'given': 1, 'coming': 0, 'too_long': 0})); self.assertEqual(library.line(self.conn, self.finn, 'a2')['channel'], 'UCa'); self.assertEqual(self.shown()['a2'], 'downloaded')

    def test_for_18_and_over_somebody_decided_about_it(self):
        self.conn.execute("UPDATE videos SET adult = 1 WHERE id = 'a1'"); self.conn.commit(); self.pick('a1'); self.assertEqual(self.states()['a1'], 'active')

    def test_too_long(self):
        people.save_settings(self.conn, self.robin, {**people.settings(self.conn, self.robin), 'max_video_duration': 60}); self.conn.commit()
        self.assertEqual(self.pick(FAR, LONG), (200, {'given': 0, 'coming': 1, 'too_long': 1})); self.assertEqual(self.states(), {FAR: 'wanted'})

    def test_what_is_no_list_of_videos(self):
        for sent in ({}, {'videos': 'a1'}, {'videos': [1]}, {'videos': [{'id': 5}]}, {'videos': [{'id': '../x', 'title': 'x', 'duration': 5}]}, {'videos': [{'id': FAR, 'title': 'x', 'duration': 5}] * 201}):
            self.assertEqual(self.r.post(f'{self.at}/UCa/picked', sent)[0], 400, str(sent)[:60])
        self.assertEqual(self.states(), {})

    def test_only_of_a_channel_the_child_has(self):
        self.assertEqual((self.pick('b1', cid='UCb'), self.r.get(f'{self.at}/UCb/browse'), self.r.get(f'{self.at}/uncategorized/browse')), (NOT_FOUND,) * 3)

    def test_who_does_not_look_after_it(self):
        n = self.browser('Noor'); self.assertEqual((self.pick('a1', b=n), n.get(f'{self.at}/UCa/browse'), n.post(self.at, {'url': '@tidepool'})), (NOT_FOUND,) * 3)


class AloneTests(Picked):
    """A channel that nobody else has."""

    def test_only_for_the_child(self):
        status, got = self.r.post(self.at, {'url': '@tidepool'}); self.assertEqual((status, got['channel']), (200, 'UCz')); self.assertEqual(self.asked, ['@tidepool'])
        self.assertEqual([(c['name'], c['how']) for c in got['child']['channels'] if c['id'] == 'UCz'], [('Tidepool Junior', 'only')]); self.assertIsNone(following.channel(self.conn, self.robin, 'UCz'))
        self.assertEqual(self.pick(FAR, cid='UCz')[1]['coming'], 1)

    def test_one_it_has_stays_as_it_is(self):
        self.way('all'); access.server.channel = lambda url: {'id': 'UCa', 'name': 'Channel A', 'url': '', 'thumbnail': ''}; got = self.r.post(self.at, {'url': '@a'})[1]
        self.assertEqual([(got['channel'], c['how']) for c in got['child']['channels'] if c['id'] == 'UCa'], [('UCa', 'all')])

    def test_what_is_no_channel(self):
        self.assertEqual([self.r.post(self.at, s)[0] for s in ({}, {'url': ''}, {'url': 5})], [400] * 3); access.server.channel = lambda url: None
        self.assertEqual(self.r.post(self.at, {'url': '@nobody'}), (400, {'error': 'There is no such channel on YouTube.'}))

    def test_when_youtube_can_not_be_reached(self):
        """That says nothing about the channel."""
        access.server.channel = mock.Mock(side_effect=helpers.NoAnswer)
        self.assertEqual(self.r.post(self.at, {'url': '@tidepool'}), (502, {'error': 'YouTube does not answer. Try again in a moment.'}))

    def test_who_asks_an_admin_first(self):
        with mock.patch.object(children, 'asks', lambda: True):
            self.assertEqual(self.r.post(self.at, {'url': '@tidepool'}), (409, {'error': 'New videos ask an admin first.'})); self.way()
            self.assertEqual(self.pick('a1')[1], {'given': 1, 'coming': 0, 'too_long': 0}); self.assertEqual(self.pick('a2', FAR), (409, {'error': 'New videos ask an admin first.'})); self.assertEqual(self.states(), {'a1': 'active'})


class LinkTests(unittest.TestCase):
    def test_what_somebody_types(self):
        with mock.patch.object(kit.backend, 'get_channel_info', side_effect=lambda url, **_: {'id': 'UCz', 'name': url, 'more': 1}) as asked:
            self.assertEqual([kit.backend._channel_of(t)['name'] for t in ('@tide', 'youtube.com/@tide', 'https://www.youtube.com/channel/UCz')], ['https://www.youtube.com/@tide', 'https://youtube.com/@tide', 'https://www.youtube.com/channel/UCz'])
            self.assertNotIn('more', kit.backend._channel_of('@tide')); asked.reset_mock(); self.assertEqual([kit.backend._channel_of(t) for t in ('https://elsewhere.example/@tide', 'https://[x')], [None, None]); asked.assert_not_called()

    def test_there_is_none_or_youtube_says_nothing(self):
        said, backend = [], kit.backend; kit.empty_library(self)
        def page(url, download): said.append(url.rpartition('/')[2]); raise backend.yt_dlp.utils.DownloadError(f'ERROR: [youtube:tab] @x: {wrong}')  # noqa: E704
        with mock.patch.object(backend.yt_dlp, 'YoutubeDL') as tube, mock.patch.object(backend.time, 'sleep'):
            tube.return_value.__enter__.return_value.extract_info = page
            for wrong in ('Unable to download API page: HTTP Error 404: Not Found (caused by <HTTPError 404: Not Found>)', 'YouTube said: This channel does not exist.', 'This channel does not have a streams tab'):
                with self.subTest(wrong): said.clear(); self.assertIsNone(backend._channel_of('@x')); self.assertEqual(said, ['videos', 'shorts', 'streams'])
            for wrong in ("Unable to download API page: HTTPSConnection(host='www.youtube.com', port=443): Failed to resolve", 'HTTP Error 429: Too Many Requests', 'The read operation timed out'):
                with self.subTest(wrong), self.assertRaises(helpers.NoAnswer): backend._channel_of('@x')
                with self.subTest(wrong): self.assertIsNone(backend.get_channel_info('https://www.youtube.com/@x'))
            for link in ('https://youtu.be/aaaaaaaaaaa',):
                with self.assertRaises(helpers.NoAnswer): backend._channel_of(link)
                wrong = 'Private video. Sign in if you have been given access to this video'; self.assertIsNone(backend._channel_of(link))


class SingleTests(Picked):
    def test_one_that_was_found_goes_under_its_channel(self):
        send = lambda vid, channel: self.r.post(f'/children/{self.finn}/videos', {'video': vid, 'title': 'x', 'duration': 60, 'channel': channel})[0]  # noqa: E731
        self.way(); self.assertEqual([send(FAR, 'UCa'), send(FAR2, 'UCb'), send(LONG, 5)], [200] * 3)
        self.assertEqual([library.line(self.conn, self.finn, v)['channel'] for v in (FAR, FAR2, LONG)], ['UCa', 'uncategorized', 'uncategorized'])


class MoveTests(unittest.TestCase):
    def test_the_move_to_this_form_of_the_library(self):
        conn = kit.older(25)
        with schema.step(conn): schema.add(conn, 25)
        self.assertIn('picked', [r[1] for r in conn.execute('PRAGMA table_info(subscriptions)')]); conn.close()


if __name__ == '__main__':
    unittest.main()
