"""What kind of picture a file has, for devices that do not play all of them; and who may have a video converted."""
import unittest
from unittest import mock

import conversions
import following
import kids
import kit
import library
from test_children import NOT_FOR_KIDS, Home
from test_playing import HERS, FileCase

backend = kit.backend
SEEN = {'duration': 300.0, 'size': 1000, 'height': 720, 'width': 1280, 'codec': 'av1'}


class KnownTests(unittest.TestCase):
    def setUp(self):
        self.conn = kit.empty_library(self)

    def codec(self, vid):
        return library.facts(self.conn, vid)['codec']

    def test_a_download_says_it(self):
        kit.youtube(self); following.singles(self.conn, 1); self.conn.commit(); stub = {'id': 'new', 'title': 'x', 'url': 'https://www.youtube.com/watch?v=new'}
        with mock.patch.object(backend, '_probe_media', return_value=SEEN):
            backend._download(kit.job(stub, 'uncategorized'))
        self.assertEqual(self.codec('new'), 'av1')

    def test_of_older_files_it_is_found_out_once(self):
        for vid, more in (('a', {}), ('b', {'codec': 'h264'}), ('c', {}), ('gone', {'file': False})):
            kit.video(self.conn, vid, **more)
        with mock.patch.object(backend, '_probe_media', side_effect=lambda p: None if p.stem == 'c' else SEEN) as asked:
            backend._learn_codecs(); self.assertEqual([self.codec(v) for v in ('a', 'b', 'c', 'gone')], ['av1', 'h264', '', '']); self.assertEqual(sorted(c.args[0].stem for c in asked.mock_calls), ['a', 'c'])
            asked.reset_mock(); backend._learn_codecs(); self.assertEqual([c.args[0].stem for c in asked.mock_calls], ['c'])  # what could not be read is tried again the next time

    def test_one_that_was_replaced_meanwhile_keeps_what_is_new(self):
        kit.video(self.conn, 'a')
        def during(path): self.conn.execute("UPDATE videos SET file_path = 'Channel A/other.mp4', codec = 'h264' WHERE id = 'a'"); self.conn.commit(); return SEEN  # noqa: E704
        with mock.patch.object(backend, '_probe_media', side_effect=during):
            backend._learn_codecs()
        self.assertEqual(self.codec('a'), 'h264')

    def test_the_page_of_a_video_says_it(self):
        kit.video(self.conn, 'a', codec='av1'); self.assertEqual(kit.client().get('/api/watch/a').get_json()['codec'], 'av1')


class ForAChildTests(Home):
    def setUp(self):
        super().setUp(); self.give(); self.t = self.tablet(); self.addCleanup(conversions.running.clear)
        for person in (self.finn, self.robin):
            folder = backend._video_pieces() / conversions.key('a1', 720, person); folder.mkdir(parents=True, exist_ok=True); (folder / 'seg_00000.ts').write_bytes(b'piece')

    def ask(self, vid, what='index.m3u8', b=None):
        b = b or self.t
        with b.client.get(f'/api/hls/{vid}/720/{what}', base_url=b.at) as r:
            return r.status_code

    def test_its_cards_say_it(self):
        self.conn.execute("UPDATE videos SET codec = 'av1' WHERE id = 'a1'"); self.conn.commit()
        self.assertEqual({v['id']: v['codec'] for v in self.t.get('/kids')[1]['videos']}, {'a1': 'av1', 'a2': '', 'a3': ''})

    def test_what_it_may_play_it_may_have_converted(self):
        self.assertEqual([self.ask('a1'), self.ask('a1', 'seg_00000.ts'), self.ask('b1'), self.ask('b1', 'seg_00000.ts'), self.ask('nothing')], [200, 200, 404, 404, 404])
        with mock.patch.object(conversions, 'stop') as stop:
            self.assertEqual(self.t.post('/hls/a1/720/stop', {})[0], 200)
        stop.assert_called_once_with('a1', 720, self.finn)

    def test_not_once_its_time_is_over(self):
        kids.change(self.conn, self.finn, finish=False)
        self.conn.execute('INSERT INTO watch_stats (person, date, seconds_watched) VALUES (?,?,?)', (self.finn, '2026-12-24', 99999)); self.conn.commit()
        self.assertEqual([self.ask('a1'), self.ask('a1', 'seg_00000.ts')], [404, 404])

    def test_nothing_else_of_a_video_is_for_a_child(self):
        self.assertEqual(self.t.get('/watch/a1'), NOT_FOR_KIDS)

    def test_who_looks_after_it_may_too(self):
        library.remove(self.conn, self.robin, ['a1']); self.conn.commit()
        self.assertEqual([self.ask('a1', b=self.browser(n)) for n in ('Robin', 'Noor', 'Sam')], [200, 404, 404])


class NobodyElseTests(FileCase):
    def test_not_what_is_in_no_list_of_theirs(self):
        self.assertEqual([self.status(kit.client(n), f'/api/hls/{HERS}/720/index.m3u8') for n in ('Noor', 'Sam', 'Finn')], [200, 404, 404])


if __name__ == '__main__':
    unittest.main()
