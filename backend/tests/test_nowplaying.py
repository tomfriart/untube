"""Who watches what at this moment, for the admins: only while it plays, and never kept."""
import unittest
from unittest import mock

import conversions
import direct
import filmstream
import nowplaying
import people
from tests import kit, youtube
from tests.youtube import TRAIN

backend = kit.backend


class Playing(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self); self.who = kit.family(self.conn); nowplaying.forget(); self.addCleanup(nowplaying.forget)
        kit.fill(self.conn, 'videos', {'id': 'boat', 'title': 'Restoring a rowing boat', 'channel_id': 'UCa', 'channel_name': 'Harbour Workshop', 'duration': 600, 'thumbnail': 'https://i.ytimg.com/vi/boat/hq.jpg'})
        kit.film(self.conn, 1, 'f1', title='The night train', backdrop='b.jpg')
        self.time = 1_800_000_000.0; p = mock.patch.object(nowplaying, '_now', lambda: self.time); p.start(); self.addCleanup(p.stop)
        self.robin, self.noor, self.sam, self.finn = (kit.client(name) for name in ('Robin', 'Noor', 'Sam', 'Finn'))

    def tell(self, client, video='boat', tab='tab00001', code=200, **more):
        r = client.put(f'/api/now/{tab}', json={'video': video, 'time': 60, 'duration': 600, 'paused': False, 'made': 0, **more}); self.assertEqual(r.status_code, code, r.data[:200]); return r.get_json()

    def now(self, client=None, code=200):
        r = (client or self.robin).get('/api/now'); self.assertEqual(r.status_code, code, r.data[:200]); return r.get_json()

    def plays(self):
        return [(w['who']['name'], w['title'], w['of'], w['at'], w['paused']) for w in self.now()['plays']]


class WhatTests(Playing):
    def test_who_watches_what_and_where(self):
        self.assertEqual(self.now(), {'plays': [], 'chip': None, 'most': filmstream.MOST}); self.tell(self.noor); [w] = self.now()['plays']
        self.assertEqual({k: w[k] for k in ('title', 'of', 'at', 'duration', 'paused', 'how', 'device', 'thumbnail')}, {
            'title': 'Restoring a rowing boat', 'of': 'Harbour Workshop', 'at': 60, 'duration': 600, 'paused': False, 'how': 'copy', 'device': {'name': 'A browser', 'kind': 'computer'},
            'thumbnail': '/api/admin/videos/boat/thumb'}, 'the picture that UnTube has itself, also when the video is gone from YouTube')
        self.assertEqual(w['who'], people.card(self.conn, self.who['Noor'])); self.assertNotIn('film', w)

    def test_its_picture_comes_for_as_long_as_it_plays(self):
        """Also of what only one person has. Of nothing else: what somebody has is theirs."""
        backend.THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        for vid in ('boat', 'kite'): (backend.THUMBS_DIR / f'{vid}.jpg').write_bytes(b'picture')
        kit.fill(self.conn, 'videos', {'id': 'kite', 'title': 'Kites', 'channel_id': 'UCa', 'channel_name': 'Harbour Workshop', 'duration': 600})
        look = lambda who, vid='boat': who.get(f'/api/admin/videos/{vid}/thumb').status_code  # noqa: E731
        self.assertEqual(look(self.robin), 404); self.tell(self.noor); [w] = self.now()['plays']
        self.assertEqual((self.robin.get(w['thumbnail']).data, look(self.noor), look(self.robin, 'kite')), (b'picture', 403, 404))
        people.save_settings(self.conn, self.who['Noor'], {'incognito': True}, server=False); self.assertEqual(look(self.robin), 404)
        people.save_settings(self.conn, self.who['Noor'], {'incognito': False}, server=False); self.assertEqual(look(self.robin), 200); self.time += nowplaying.PLAYS + 1; self.assertEqual(look(self.robin), 404)

    def test_a_child_too(self):
        self.tell(self.finn); self.assertEqual(self.plays(), [('Finn', 'Restoring a rowing boat', 'Harbour Workshop', 60, False)])

    def test_a_film(self):
        self.tell(self.robin, 'f1', duration=6000); [w] = self.now()['plays']; self.assertEqual((w['title'], w['duration'], w['film']['kind'], w['film']['name'], w['film']['backdrop']), ('The night train', 6000, 'film', 'The night train', 'b.jpg'))

    def test_an_episode_says_of_which_series(self):
        kit.fill(self.conn, 'films', {'id': 2, 'key': 'series/2', 'folder': 'series', 'kind': 'series', 'name': 'Tidewatch', 'title': 'Tidewatch', 'added': kit.ago(days=1)}, )
        kit.fill(self.conn, 'film_videos', {'id': 'e4', 'film': 2, 'path': b'series/2/4.mkv', 'name': 'The north side', 'season': 1, 'episode': 4, 'size': 1, 'changed': 1, 'added': kit.ago(days=1)})
        self.tell(self.robin, 'e4'); film = self.now()['plays'][0]['film']; self.assertEqual([film[k] for k in ('kind', 'name', 'title', 'season', 'episode')], ['series', 'Tidewatch', 'The north side', 1, 4])

    def test_directly_from_youtube(self):
        tube = youtube.YouTube(lambda: self.time); direct.forget(); self.addCleanup(direct.forget)
        with mock.patch('direct._now', lambda: self.time), mock.patch.dict(backend.access.server.__dict__, look=tube.look):
            self.tell(self.noor, TRAIN); self.assertEqual(self.now()['plays'], [], 'nobody asked YouTube about it'); self.assertEqual(self.noor.get(f'/api/direct/{TRAIN}').status_code, 200); [w] = self.now()['plays']
        self.assertEqual((w['title'], w['of'], w['how']), ('The train through the kelp', 'Tidewatch', 'direct')); self.assertEqual(w['thumbnail'], tube.info['thumbnail'])

    def test_what_is_not_there_is_left_out(self):
        self.tell(self.noor, 'nothing'); self.tell(self.sam); self.assertEqual([p[0] for p in self.plays()], ['Sam'])


class HowTests(Playing):
    def test_converted_by_the_chip_or_not(self):
        self.tell(self.robin, 'f1', made=720); self.tell(self.noor, 'boat', made=480); self.tell(self.sam)
        with mock.patch.object(filmstream, 'chip', return_value={'name': 'Intel'}):
            got = self.now(); self.assertEqual(({w['who']['name']: (w['how'], w['made'], w['chip']) for w in got['plays']}, got['chip']), ({'Robin': ('made', 720, True), 'Noor': ('made', 480, True), 'Sam': ('copy', 0, False)}, 'Intel'))
        with mock.patch.object(filmstream, 'chip', return_value=None):
            got = self.now(); self.assertEqual(([w['chip'] for w in got['plays']], got['chip']), ([False] * 3, None))

    def test_what_really_converted_it_and_not_what_was_chosen(self):
        self.tell(self.robin, 'f1', made=720); self.tell(self.noor, 'boat', made=480); told = lambda: {w['who']['name']: w['chip'] for w in self.now()['plays']}
        going = lambda way: mock.patch.dict(conversions.running, {conversions.key('boat', 480, self.who['Noor']): {'ways': [way, 'processor']}}, clear=True)
        with mock.patch.object(filmstream, 'chip', return_value={'name': 'Intel'}):
            with mock.patch.dict(conversions.works, {'boat': 'processor'}, clear=True), mock.patch.dict(filmstream.works, {'f1': 'processor'}, clear=True):
                self.assertEqual(told(), {'Robin': False, 'Noor': False})  # the chip could not do these
            with going('processor'):
                self.assertEqual(told(), {'Robin': True, 'Noor': False})
        with mock.patch.object(filmstream, 'chip', return_value=None), going('half'):
            self.assertEqual(told(), {'Robin': False, 'Noor': True})  # the processor was chosen meanwhile, and what runs goes on

    def test_what_converts_at_this_moment(self):
        """Otherwise a graph that shows nothing looks broken: what was made before is used again, and a card works far ahead."""
        ask = lambda: self.robin.get('/api/now/card').get_json()
        with mock.patch.object(filmstream, 'chip', return_value={'name': 'Intel'}), mock.patch.object(nowplaying.cardload, 'of', lambda card: {'name': card['name'], 'points': []}):
            for feed, films, now in ((set(), set(), ''), ({'processor'}, set(), 'processor'), ({'processor'}, {'chip'}, 'chip'), (set(), {'chip'}, 'chip')):
                with self.subTest(now), mock.patch.object(conversions, 'converting', lambda: feed), mock.patch.object(filmstream, 'converting', lambda: films): self.assertEqual(ask()['now'], now)

    def test_the_chip_is_not_tried_for_nothing(self):
        self.tell(self.noor)
        with mock.patch.object(filmstream, 'chip') as chip:
            self.now(); chip.assert_not_called()


class WhileTests(Playing):
    def test_the_time_goes_on_between_two_words(self):
        self.tell(self.noor); self.time += 12; self.assertEqual(self.plays()[0][3], 72); self.tell(self.noor, time=595); self.time += 12; self.assertEqual(self.plays()[0][3], 600, 'not past its end')
        self.tell(self.noor, time=100, paused=True); self.time += 12; self.assertEqual(self.plays()[0][3:], (100, True))

    def test_gone_when_nothing_is_heard_any_more(self):
        """A device that sleeps says nothing. One that is paused says it once."""
        self.tell(self.noor); self.tell(self.sam, paused=True); self.time += nowplaying.PLAYS; self.assertEqual([p[0] for p in self.plays()], ['Noor', 'Sam']); self.time += 1; self.assertEqual([p[0] for p in self.plays()], ['Sam'])
        self.time += nowplaying.RESTS; self.assertEqual(self.plays(), []); self.assertEqual(nowplaying.how_many(), 0)

    def test_gone_when_it_is_closed(self):
        self.tell(self.noor); self.tell(self.noor, 'f1', tab='tab00002'); self.assertEqual(len(self.plays()), 2); self.assertEqual(self.noor.delete('/api/now/tab00001').status_code, 200); self.assertEqual([p[1] for p in self.plays()], ['The night train']); self.assertEqual(self.noor.delete('/api/now/tab00001').status_code, 200)

    def test_another_video_takes_its_place(self):
        self.tell(self.noor); self.tell(self.noor, 'f1'); self.assertEqual([p[1] for p in self.plays()], ['The night train'])

    def test_one_can_only_speak_for_oneself(self):
        self.tell(self.noor); self.tell(self.sam); self.sam.delete('/api/now/tab00001'); self.assertEqual([p[0] for p in self.plays()], ['Noor'])

    def test_in_the_order_in_which_they_began(self):
        for client in (self.sam, self.noor, self.finn):
            self.tell(client); self.time += 1
        self.tell(self.sam); self.assertEqual([p[0] for p in self.plays()], ['Sam', 'Noor', 'Finn'])

    def test_not_more_than_a_few_for_each(self):
        for i in range(20):
            self.tell(self.noor, tab=f'tab000{i:02}')
        self.tell(self.sam); self.assertEqual([p[0] for p in self.plays()].count('Noor'), nowplaying.EACH); self.assertEqual(self.plays()[-1][0], 'Sam')


class PrivateTests(Playing):
    def test_only_for_admins(self):
        self.tell(self.noor); self.now(self.noor, 403); self.now(self.finn, 403); self.now(kit.client(), 401); self.assertEqual(len(self.now()['plays']), 1)

    def test_not_in_incognito(self):
        """Also when a page did not know yet that it was switched on."""
        self.tell(self.noor); people.save_settings(self.conn, self.who['Noor'], {'incognito': True}, server=False); self.conn.commit(); self.assertEqual(self.plays(), []); self.tell(self.noor); self.assertEqual(nowplaying.how_many(), 0)

    def test_nothing_of_it_is_written_down(self):
        tables = [r[0] for r in self.conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'") if r[0] != 'devices']; all_of_it = lambda: {t: [tuple(r) for r in self.conn.execute(f'SELECT * FROM {t}')] for t in tables}  # noqa: E731
        was = all_of_it(); self.tell(self.noor); self.now(); self.noor.delete('/api/now/tab00001'); self.assertEqual(all_of_it(), was)

    def test_somebody_who_was_removed(self):
        self.tell(self.sam); self.tell(self.noor); people.remove(self.conn, self.who['Sam']); self.conn.commit(); self.assertEqual([p[0] for p in self.plays()], ['Noor'])

    def test_while_nobody_signs_in(self):
        kit.alone(self.conn); client = kit.client(); self.assertEqual(client.put('/api/now/tab00001', json={'video': 'boat'}, headers={'X-API-Key': 'testkey'}).status_code, 200); self.assertEqual(nowplaying.how_many(), 0); self.assertEqual(client.get('/api/now').get_json()['plays'], [])

    def test_nonsense(self):
        for more in ({'video': 5}, {'video': ''}, {'video': 'x' * 200}, {'time': 'a'}, {'time': -1}, {'duration': None}, {'duration': float('inf')}, {'made': 1.5}, {'made': True}, {'made': -720}):
            with self.subTest(more):
                self.tell(self.noor, code=400, **more)
        self.assertEqual(self.noor.put('/api/now/tab00001', data='[]', content_type='application/json').status_code, 400); self.assertEqual(self.noor.put('/api/now/a b', json={}).status_code, 404); self.assertEqual(self.plays(), [])


if __name__ == '__main__':
    unittest.main()
